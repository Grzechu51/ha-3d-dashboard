"""Exercise the real storage adapter with a controlled Home Assistant Store port."""

from __future__ import annotations

import asyncio
from copy import deepcopy
import importlib.util
from pathlib import Path
import sys
from types import ModuleType
import unittest
from unittest.mock import patch


class FakeStore:
    def __class_getitem__(cls, _item):
        return cls

    def __init__(self, *_args, **_kwargs):
        self.raw = None
        self.save_error = False
        self.read_error = False
        self.drop_write = False
        self.writes = []
        self.block = None
        self.started = asyncio.Event()

    async def async_load(self):
        if self.read_error:
            raise OSError("read failed")
        return deepcopy(self.raw)

    async def async_save(self, payload):
        self.writes.append(deepcopy(payload))
        self.started.set()
        if self.block:
            await self.block.wait()
        if self.save_error:
            raise OSError("write failed")
        if not self.drop_write:
            self.raw = deepcopy(payload)


def load_storage_module():
    base = Path(__file__).parents[1]
    package = ModuleType("ha3d_storage_test")
    package.__path__ = [str(base)]
    core = ModuleType("homeassistant.core")
    core.HomeAssistant = object
    storage = ModuleType("homeassistant.helpers.storage")
    storage.Store = FakeStore
    modules = {
        "ha3d_storage_test": package,
        "homeassistant": ModuleType("homeassistant"),
        "homeassistant.core": core,
        "homeassistant.helpers": ModuleType("homeassistant.helpers"),
        "homeassistant.helpers.storage": storage,
    }
    with patch.dict(sys.modules, modules):
        spec = importlib.util.spec_from_file_location("ha3d_storage_test.storage", base / "storage.py")
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        return module, sys.modules["ha3d_storage_test.project_model"]


_STORAGE, _MODEL = load_storage_module()


class StorageTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        original = _MODEL.ProjectCollection()
        original.create(project_id="healthy", name="Healthy")
        original.create(project_id="future", name="Future")
        self.raw = original.export()
        self.raw["projects"]["future"]["ha_config"]["version"] = 2
        self.raw["projects"]["future"]["opaque"] = {"recover": [1, 2, 3]}
        self.adapter = _STORAGE.HomeAssistantProjectStore(object())
        self.store = self.adapter._store
        self.store.raw = deepcopy(self.raw)
        await self.adapter.async_load()

    async def test_all_mutations_preserve_unreadable_records_on_disk(self):
        await self.adapter.async_save_project("healthy", expected_revision=1, name="Renamed")
        await self.adapter.async_save_project("healthy", expected_revision=2,
                                             scene={"nodes": {}, "rootNodeIds": []})
        await self.adapter.async_create_project(project_id="new", name="New")
        await self.adapter.async_delete_project("healthy", expected_revision=3)
        for payload in self.store.writes:
            self.assertEqual(payload["projects"]["future"], self.raw["projects"]["future"])

    async def test_unsupported_root_never_calls_store_save(self):
        self.store.raw = {"schema_version": 2, "opaque": ["recover"]}
        await self.adapter.async_load()
        with self.assertRaises(_MODEL.InvalidProjectError):
            await self.adapter.async_create_project(project_id="new", name="New")
        self.assertEqual(self.store.writes, [])
        self.assertEqual(self.adapter._projects.export(), self.store.raw)

    async def test_store_failure_rolls_back_ram_and_keeps_raw_records(self):
        for failure in ("save_error", "read_error", "drop_write"):
            with self.subTest(failure=failure):
                setattr(self.store, failure, True)
                with self.assertRaises((OSError, _STORAGE.ProjectPersistenceError)):
                    await self.adapter.async_save_project("healthy", expected_revision=1, name="Lost")
                self.assertEqual(self.adapter.get_project("healthy")["revision"], 1)
                self.assertEqual(self.adapter._projects.export(), self.raw)
                setattr(self.store, failure, False)
                self.store.raw = deepcopy(self.raw)

    async def test_failed_create_and_delete_roll_back_ram(self):
        self.store.save_error = True
        with self.assertRaises(OSError):
            await self.adapter.async_create_project(project_id="new", name="New")
        with self.assertRaises(_MODEL.ProjectNotFoundError):
            self.adapter.get_project("new")
        with self.assertRaises(OSError):
            await self.adapter.async_delete_project("healthy", expected_revision=1)
        self.assertEqual(self.adapter._projects.export(), self.raw)

    async def test_mutation_lock_serializes_writes_and_checks_revision(self):
        self.store.block = asyncio.Event()
        first = asyncio.create_task(self.adapter.async_save_project(
            "healthy", expected_revision=1, name="First"))
        await self.store.started.wait()
        second = asyncio.create_task(self.adapter.async_save_project(
            "healthy", expected_revision=1, name="Stale"))
        await asyncio.sleep(0)
        self.assertEqual(len(self.store.writes), 1)
        self.store.block.set()
        await first
        with self.assertRaises(_MODEL.ProjectVersionConflictError):
            await second
        self.assertEqual(len(self.store.writes), 1)
        self.assertEqual(self.adapter.get_project("healthy")["name"], "First")


if __name__ == "__main__":
    unittest.main()
