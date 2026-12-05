"""Test private artifact reads and the HA view using controlled HTTP/HA ports."""

from __future__ import annotations

import asyncio
import hashlib
import importlib.util
import json
from pathlib import Path
import struct
import sys
import tempfile
from types import ModuleType, SimpleNamespace
import unittest
from unittest.mock import patch


class Response:
    def __init__(self, **kwargs):
        self.__dict__.update(kwargs)


class HttpError(Exception):
    def __init__(self, **kwargs):
        self.__dict__.update(kwargs)


def load_view():
    base = Path(__file__).parents[1]
    package = ModuleType("ha3d_preview_test")
    package.__path__ = [str(base)]
    http = ModuleType("homeassistant.components.http")
    http.HomeAssistantView = object
    core = ModuleType("homeassistant.core")
    core.HomeAssistant = object
    aiohttp = ModuleType("aiohttp")
    aiohttp.web = SimpleNamespace(Request=dict, Response=Response,
        **{name: type(name, (HttpError,), {}) for name in
           ["HTTPUnauthorized", "HTTPForbidden", "HTTPNotFound", "HTTPConflict", "HTTPServiceUnavailable"]})
    with patch.dict(sys.modules, {"ha3d_preview_test": package, "aiohttp": aiohttp,
        "homeassistant": ModuleType("homeassistant"), "homeassistant.core": core,
        "homeassistant.components": ModuleType("homeassistant.components"),
        "homeassistant.components.http": http}):
        spec = importlib.util.spec_from_file_location("ha3d_preview_test.v2_preview", base / "v2_preview.py")
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        return module


_VIEW = load_view()


class Upload(dict):
    content_type = "multipart/form-data"

    def __init__(self, manifest, glb, admin=True):
        super().__init__(hass_user=SimpleNamespace(is_admin=admin))
        self.parts = [("manifest", manifest), ("glb", glb)]

    async def multipart(self):
        return self

    async def next(self):
        if not self.parts:
            return None
        name, data = self.parts.pop(0)
        async def read_chunk():
            nonlocal data
            chunk, data = data[:8192], data[8192:]
            return chunk
        return SimpleNamespace(name=name, read_chunk=read_chunk)


class PreviewTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.base = Path(self.temp.name)
        self.folder = self.base / "home"
        self.folder.mkdir()
        self.glb = b"glTF" + bytes(32)
        self.manifest = {"version": 1, "source": {"id": "home", "revision": 131},
            "glb": {"bytes": len(self.glb), "sha256": hashlib.sha256(self.glb).hexdigest()}}
        self.write_files()
        self.revision = 131
        self.store = SimpleNamespace(get_project=lambda project_id: {"revision": self.revision})

        async def executor(func, *args):
            return await asyncio.to_thread(func, *args)

        hass = SimpleNamespace(data={"ha_3d_dashboard": {"project_store": self.store}},
            config=SimpleNamespace(path=lambda _: str(self.base)), async_add_executor_job=executor)
        self.view = _VIEW.V2PreviewView(hass)

    def upload(self, revision=131):
        document = json.dumps({"asset": {"version": "2.0"}, "nodes": [{"name": "site"}]}).encode()
        document += b" " * (-len(document) % 4)
        glb = struct.pack("<5I", 0x46546C67, 2, 20 + len(document), len(document), 0x4E4F534A) + document
        manifest = {"version": 1, "source": {"id": "home", "revision": revision},
            "objects": [{"id": "site"}],
            "glb": {"bytes": len(glb), "sha256": hashlib.sha256(glb).hexdigest()}}
        return Upload(json.dumps(manifest).encode(), glb)

    def write_files(self):
        (self.folder / "manifest.json").write_text(json.dumps(self.manifest), encoding="utf-8")
        (self.folder / "scene.glb").write_bytes(self.glb)

    async def test_authenticated_current_project_has_private_nostore_bytes(self):
        response = await self.view.get({"hass_user": object()}, "home", "scene.glb")
        self.assertEqual(response.body, self.glb)
        self.assertEqual(response.headers["Cache-Control"], "private, no-store")
        self.assertEqual(response.headers["X-Content-Type-Options"], "nosniff")
        self.assertTrue(self.view.requires_auth)

    async def test_unauthenticated_request_does_not_read_files_or_store(self):
        self.store.get_project = lambda _: self.fail("Unauthenticated store read")
        with self.assertRaises(_VIEW.web.HTTPUnauthorized):
            await self.view.get({}, "home", "manifest.json")

    async def test_stale_or_wrong_project_is_rejected(self):
        for field, value in [("id", "other"), ("revision", 130)]:
            with self.subTest(field=field):
                original = self.manifest["source"][field]
                self.manifest["source"][field] = value
                self.write_files()
                with self.assertRaises(_VIEW.web.HTTPConflict):
                    await self.view.get({"hass_user": object()}, "home", "scene.glb")
                self.manifest["source"][field] = original

    async def test_traversal_and_unlisted_assets_are_rejected(self):
        for project_id, asset in [("../home", "scene.glb"), ("home", "../scene.glb"), ("home", "project.json")]:
            with self.assertRaises(_VIEW.web.HTTPNotFound):
                await self.view.get({"hass_user": object()}, project_id, asset)

    async def test_missing_and_corrupt_artifacts_fail_closed(self):
        (self.folder / "scene.glb").unlink()
        with self.assertRaises(_VIEW.web.HTTPNotFound):
            await self.view.get({"hass_user": object()}, "home", "scene.glb")
        self.write_files()
        (self.folder / "scene.glb").write_bytes(b"bad!" + bytes(32))
        with self.assertRaises(_VIEW.web.HTTPConflict):
            await self.view.get({"hass_user": object()}, "home", "scene.glb")

    async def test_oversized_manifest_and_malformed_json_fail_closed(self):
        for payload in [b"x" * (2 * 1024 * 1024 + 1), b"{", b"[]"]:
            (self.folder / "manifest.json").write_bytes(payload)
            with self.assertRaises(_VIEW.web.HTTPConflict):
                await self.view.get({"hass_user": object()}, "home", "manifest.json")

    async def test_revision_change_during_io_is_rejected(self):
        async def executor(func, *args):
            data = func(*args)
            self.revision += 1
            return data
        self.view.hass.async_add_executor_job = executor
        with self.assertRaises(_VIEW.web.HTTPConflict):
            await self.view.get({"hass_user": object()}, "home", "scene.glb")

    async def test_admin_upload_is_shared_and_preserves_manual_files_and_project(self):
        original = (self.folder / "scene.glb").read_bytes()
        request = self.upload()
        expected = request.parts[1][1]
        response = await self.view.post(request, "home", "scene")
        self.assertEqual(response.status, 204)
        result = await self.view.get({"hass_user": object()}, "home", "scene.glb")
        self.assertEqual(result.body, expected)
        self.assertEqual((self.folder / "scene.glb").read_bytes(), original)
        self.assertEqual(self.revision, 131)

    async def test_unauthenticated_and_nonadmin_uploads_never_read_body_or_write(self):
        request = self.upload()
        request.clear()
        with self.assertRaises(_VIEW.web.HTTPUnauthorized):
            await self.view.post(request, "home", "scene")
        request["hass_user"] = SimpleNamespace(is_admin=False)
        with self.assertRaises(_VIEW.web.HTTPForbidden):
            await self.view.post(request, "home", "scene")
        self.assertEqual(len(request.parts), 2)
        self.assertFalse((self.folder / "generated.zip").exists())

    async def test_upload_rejects_stale_corrupt_external_and_incomplete_scenes(self):
        stale = self.upload(130)
        corrupt = self.upload()
        corrupt.parts[1] = ("glb", b"bad data")
        incomplete = self.upload()
        incomplete.parts.pop()
        extra = self.upload()
        extra.parts.append(("other", b"extra"))
        external = self.upload()
        document = json.dumps({"buffers": [{"uri": "https://example.invalid/private.glb"}],
            "nodes": [{"name": "site"}]}).encode()
        document += b" " * (-len(document) % 4)
        glb = struct.pack("<5I", 0x46546C67, 2, 20 + len(document), len(document), 0x4E4F534A) + document
        manifest = json.loads(external.parts[0][1])
        manifest["glb"] = {"bytes": len(glb), "sha256": hashlib.sha256(glb).hexdigest()}
        external.parts = [("manifest", json.dumps(manifest).encode()), ("glb", glb)]
        for request in [stale, corrupt, incomplete, extra, external]:
            with self.assertRaises(_VIEW.web.HTTPConflict):
                await self.view.post(request, "home", "scene")
            self.assertFalse((self.folder / "generated.zip").exists())

    async def test_upload_limit_and_paths_are_checked_before_writing(self):
        with patch.object(_VIEW, "_MAX_GLB", 32):
            with self.assertRaises(_VIEW.web.HTTPConflict):
                await self.view.post(self.upload(), "home", "scene")
        for project_id, asset in [("../other", "scene"), ("home", "project.json")]:
            with self.assertRaises(_VIEW.web.HTTPNotFound):
                await self.view.post(self.upload(), project_id, asset)
        self.assertFalse((self.folder / "generated.zip").exists())

    async def test_nonmultipart_request_is_rejected_without_reading(self):
        request = self.upload()
        request.content_type = "application/json"
        with self.assertRaises(_VIEW.web.HTTPConflict):
            await self.view.post(request, "home", "scene")
        self.assertEqual(len(request.parts), 2)

    async def test_failed_atomic_replace_preserves_previous_complete_pair(self):
        await self.view.post(self.upload(), "home", "scene")
        before = (self.folder / "generated.zip").read_bytes()
        with patch.object(_VIEW.os, "replace", side_effect=OSError("Disk full")):
            with self.assertRaises(_VIEW.web.HTTPServiceUnavailable):
                await self.view.post(self.upload(), "home", "scene")
        self.assertEqual((self.folder / "generated.zip").read_bytes(), before)
        self.assertEqual(list(self.folder.glob("*.tmp")), [])

    async def test_saved_revision_invalidates_old_generated_scene(self):
        await self.view.post(self.upload(), "home", "scene")
        self.revision = 132
        with self.assertRaises(_VIEW.web.HTTPConflict):
            await self.view.get({"hass_user": object()}, "home", "manifest.json")
        await self.view.post(self.upload(132), "home", "scene")
        result = await self.view.get({"hass_user": object()}, "home", "manifest.json")
        self.assertEqual(json.loads(result.body)["source"]["revision"], 132)

    async def test_project_change_during_upload_never_accepts_old_scene(self):
        request = self.upload()
        original = request.multipart
        async def multipart():
            self.revision = 132
            return await original()
        request.multipart = multipart
        with self.assertRaises(_VIEW.web.HTTPConflict):
            await self.view.post(request, "home", "scene")
        self.assertFalse((self.folder / "generated.zip").exists())

    async def test_concurrent_uploads_cannot_replace_a_newer_scene_with_an_older_one(self):
        started, release = asyncio.Event(), asyncio.Event()
        original = self.view.hass.async_add_executor_job
        async def executor(func, *args):
            if func is _VIEW.write_preview_artifacts and args[2] == 131:
                started.set()
                await release.wait()
            return await original(func, *args)
        self.view.hass.async_add_executor_job = executor
        old = asyncio.create_task(self.view.post(self.upload(), "home", "scene"))
        await asyncio.wait_for(started.wait(), 2)
        self.revision = 132
        new = asyncio.create_task(self.view.post(self.upload(132), "home", "scene"))
        release.set()
        with self.assertRaises(_VIEW.web.HTTPConflict):
            await old
        self.assertEqual((await new).status, 204)
        result = await self.view.get({"hass_user": object()}, "home", "manifest.json")
        self.assertEqual(json.loads(result.body)["source"]["revision"], 132)
