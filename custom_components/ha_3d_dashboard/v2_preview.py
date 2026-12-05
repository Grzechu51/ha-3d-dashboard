"""Private delivery and atomic caching of derived V2 scene artifacts."""

from __future__ import annotations

import asyncio
import hashlib
import json
import os
from pathlib import Path
import re
import struct
import tempfile
from typing import Any
import zipfile

from aiohttp import web
from homeassistant.components.http import HomeAssistantView
from homeassistant.core import HomeAssistant

from .const import DATA_PROJECT_STORE, DOMAIN
from .project_model import ProjectNotFoundError

_HEADERS = {"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"}
_MAX_MANIFEST = 2 * 1024 * 1024
_MAX_GLB = 128 * 1024 * 1024
_GENERATED = "generated.zip"


def _folder(base: Path, project_id: str) -> Path:
    if not re.fullmatch(r"[a-zA-Z0-9_-]{1,128}", project_id):
        raise FileNotFoundError
    root = base.resolve()
    folder = (root / project_id).resolve()
    if not folder.is_relative_to(root):
        raise FileNotFoundError
    return folder


def _manifest(data: bytes, project_id: str, revision: int) -> dict[str, Any]:
    if len(data) > _MAX_MANIFEST:
        raise ValueError("Scene manifest exceeds 2 MiB")
    manifest = json.loads(data)
    source = manifest.get("source", {})
    if manifest.get("version") != 1 or source.get("id") != project_id or source.get("revision") != revision:
        raise ValueError("Scene does not match the current project revision")
    return manifest


def _glb(data: bytes, manifest: dict[str, Any]) -> None:
    identity = manifest.get("glb", {})
    if len(data) < 20 or len(data) > _MAX_GLB or len(data) != identity.get("bytes"):
        raise ValueError("Invalid scene GLB size")
    if hashlib.sha256(data).hexdigest() != identity.get("sha256"):
        raise ValueError("Scene GLB hash mismatch")
    magic, version, size, length, chunk = struct.unpack_from("<5I", data)
    if magic != 0x46546C67 or version != 2 or size != len(data) or chunk != 0x4E4F534A or length > size - 20:
        raise ValueError("Invalid GLB header")
    document = json.loads(data[20:20 + length])
    if any(asset.get("uri") for asset in document.get("buffers", []) + document.get("images", [])):
        raise ValueError("Scene resources must be embedded")
    names = {node.get("name") for node in document.get("nodes", [])}
    if not manifest.get("objects") or any(obj["id"] not in names for obj in manifest["objects"]):
        raise ValueError("GLB is missing scene objects")


def write_preview_artifacts(base: Path, project_id: str, revision: int, manifest: bytes, glb: bytes) -> None:
    """Replace one complete derived pair; never touch manually installed artifacts."""
    folder = _folder(base, project_id)
    parsed = _manifest(manifest, project_id, revision)
    _glb(glb, parsed)
    folder.mkdir(parents=True, exist_ok=True)
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(dir=folder, prefix=".generated-", suffix=".tmp", delete=False) as handle:
            temporary = Path(handle.name)
            with zipfile.ZipFile(handle, "w", compression=zipfile.ZIP_STORED) as archive:
                archive.writestr("manifest.json", manifest)
                archive.writestr("scene.glb", glb)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temporary, folder / _GENERATED)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


def read_preview_artifact(base: Path, project_id: str, revision: int, asset: str) -> bytes:
    """Read only a named embedded artifact belonging to the current project revision."""
    if asset not in ("manifest.json", "scene.glb"):
        raise FileNotFoundError
    folder = _folder(base, project_id)
    generated = folder / _GENERATED
    if generated.exists():
        if not generated.resolve().is_relative_to(folder) or generated.stat().st_size > _MAX_GLB + _MAX_MANIFEST + 4096:
            raise ValueError("Invalid generated scene cache")
        try:
            with zipfile.ZipFile(generated) as archive:
                if sorted(archive.namelist()) != ["manifest.json", "scene.glb"]:
                    raise ValueError("Invalid generated scene entries")
                if archive.getinfo("manifest.json").file_size > _MAX_MANIFEST or archive.getinfo("scene.glb").file_size > _MAX_GLB:
                    raise ValueError("Generated scene exceeds size limit")
                manifest_bytes = archive.read("manifest.json")
                manifest = _manifest(manifest_bytes, project_id, revision)
                if asset == "manifest.json":
                    return manifest_bytes
                data = archive.read("scene.glb")
                _glb(data, manifest)
                return data
        except zipfile.BadZipFile as error:
            raise ValueError("Invalid generated scene cache") from error
    path = (folder / asset).resolve()
    manifest_path = (folder / "manifest.json").resolve()
    if not path.is_relative_to(folder) or not manifest_path.is_relative_to(folder):
        raise FileNotFoundError
    if manifest_path.stat().st_size > _MAX_MANIFEST:
        raise ValueError("Preview manifest exceeds 2 MiB")
    manifest_bytes = manifest_path.read_bytes()
    manifest = _manifest(manifest_bytes, project_id, revision)
    if asset == "manifest.json":
        return manifest_bytes
    identity = manifest.get("glb", {})
    size = path.stat().st_size
    if size < 20 or size > _MAX_GLB or size != identity.get("bytes"):
        raise ValueError("Invalid preview GLB size")
    data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != identity.get("sha256"):
        raise ValueError("Preview GLB hash mismatch")
    return data


class V2PreviewView(HomeAssistantView):
    """Use the same authenticated project-read boundary as the existing WS API."""

    url = "/api/ha_3d_dashboard/v2-preview/{project_id}/{asset}"
    name = "api:ha_3d_dashboard:v2-preview"
    requires_auth = True

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self._cache_lock = asyncio.Lock()

    async def get(self, request: web.Request, project_id: str, asset: str) -> web.Response:
        """Serve private bytes without registering any public static path."""
        if not request.get("hass_user"):
            raise web.HTTPUnauthorized(headers=_HEADERS)
        store = self.hass.data[DOMAIN][DATA_PROJECT_STORE]
        try:
            project = store.get_project(project_id)
            data = await self.hass.async_add_executor_job(
                read_preview_artifact, Path(self.hass.config.path("ha3d_v2_preview")),
                project_id, project["revision"], asset,
            )
            if store.get_project(project_id)["revision"] != project["revision"]:
                raise ValueError("Project changed during preview loading")
        except (FileNotFoundError, ProjectNotFoundError):
            raise web.HTTPNotFound(headers=_HEADERS) from None
        except (ValueError, TypeError, AttributeError, KeyError, struct.error):
            raise web.HTTPConflict(text="Scene invalid or stale. Reload V2 to prepare it automatically.", headers=_HEADERS) from None
        except OSError:
            raise web.HTTPServiceUnavailable(headers=_HEADERS) from None
        return web.Response(body=data, headers=_HEADERS,
                            content_type="application/json" if asset == "manifest.json" else "model/gltf-binary")

    async def post(self, request: web.Request, project_id: str, asset: str) -> web.Response:
        """Only project administrators may share a generated scene with other clients."""
        user = request.get("hass_user")
        if user is None:
            raise web.HTTPUnauthorized(headers=_HEADERS)
        if not user.is_admin:
            raise web.HTTPForbidden(headers=_HEADERS)
        if asset != "scene":
            raise web.HTTPNotFound(headers=_HEADERS)
        store = self.hass.data[DOMAIN][DATA_PROJECT_STORE]
        try:
            _folder(Path(self.hass.config.path("ha3d_v2_preview")), project_id)
            project = store.get_project(project_id)
            if request.content_type != "multipart/form-data":
                raise ValueError("Expected a multipart scene upload")
            reader = await request.multipart()
            parts = {}
            for name, limit in [("manifest", _MAX_MANIFEST), ("glb", _MAX_GLB)]:
                part = await reader.next()
                if part is None or part.name != name:
                    raise ValueError("Expected manifest and GLB")
                data = bytearray()
                while chunk := await part.read_chunk():
                    if len(data) + len(chunk) > limit:
                        raise ValueError("Scene upload exceeds size limit")
                    data.extend(chunk)
                parts[name] = bytes(data)
            if await reader.next() is not None:
                raise ValueError("Unexpected scene upload part")
            async with self._cache_lock:
                if store.get_project(project_id)["revision"] != project["revision"]:
                    raise ValueError("Project changed during upload")
                await self.hass.async_add_executor_job(
                    write_preview_artifacts, Path(self.hass.config.path("ha3d_v2_preview")),
                    project_id, project["revision"], parts["manifest"], parts["glb"],
                )
                if store.get_project(project_id)["revision"] != project["revision"]:
                    raise ValueError("Project changed during scene caching")
        except (FileNotFoundError, ProjectNotFoundError):
            raise web.HTTPNotFound(headers=_HEADERS) from None
        except (ValueError, TypeError, AttributeError, KeyError, UnicodeError, struct.error):
            raise web.HTTPConflict(text="Scene invalid or project changed. Reload V2 to retry.", headers=_HEADERS) from None
        except OSError:
            raise web.HTTPServiceUnavailable(headers=_HEADERS) from None
        return web.Response(status=204, headers=_HEADERS)
