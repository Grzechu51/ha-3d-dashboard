"""Unit tests for the pure HA 3D project model."""

from __future__ import annotations

import importlib.util
from copy import deepcopy
from pathlib import Path
import sys
import unittest

_MODULE_PATH = Path(__file__).parents[1] / "project_model.py"
_SPEC = importlib.util.spec_from_file_location("ha3d_project_model", _MODULE_PATH)
assert _SPEC is not None and _SPEC.loader is not None
_MODEL = importlib.util.module_from_spec(_SPEC)
sys.modules[_SPEC.name] = _MODEL
_SPEC.loader.exec_module(_MODEL)

EmptySceneRejectedError = _MODEL.EmptySceneRejectedError
InvalidProjectError = _MODEL.InvalidProjectError
ProjectAlreadyExistsError = _MODEL.ProjectAlreadyExistsError
ProjectCollection = _MODEL.ProjectCollection
ProjectNotFoundError = _MODEL.ProjectNotFoundError
ProjectVersionConflictError = _MODEL.ProjectVersionConflictError


class ProjectCollectionTests(unittest.TestCase):
    def test_switch_channels_round_trip_and_validate(self) -> None:
        bindings = [
            {"nodeId": "item_double", "entityId": f"switch.{channel}", "channel": channel}
            for channel in ("left", "right")
        ]
        collection = ProjectCollection()
        collection.create(project_id="double", name="Double switch", ha_config={"version": 1, "bindings": bindings})
        restored, ignored = ProjectCollection.from_storage(collection.export())
        self.assertEqual(ignored, ())
        self.assertEqual(restored.get("double")["ha_config"]["bindings"], bindings)
        for patch in ({"channel": "center"}, {"entityId": "cover.invalid"}, {"channel": None}):
            with self.subTest(patch=patch), self.assertRaisesRegex(InvalidProjectError, "channel"):
                ProjectCollection().create(project_id="double", name="Double switch", ha_config={
                    "version": 1, "bindings": [{**bindings[0], **patch}],
                })

    def test_create_list_and_get_are_defensive(self) -> None:
        collection = ProjectCollection(clock=lambda: "2026-09-29T10:00:00+00:00")
        created = collection.create(
            project_id="main_house",
            name=" Main house ",
            scene={"nodes": {"site": {"type": "site"}}, "rootNodeIds": ["site"]},
        )

        self.assertEqual(created["name"], "Main house")
        self.assertEqual(created["revision"], 1)
        self.assertEqual(
            created["ha_config"]["structureMappings"], {"floors": [], "areas": []}
        )
        self.assertEqual(
            created["ha_config"]["dashboardMenu"],
            {
                "mode": "auto",
                "lovelaceCard": {"type": "vertical-stack", "cards": []},
            },
        )
        self.assertEqual(collection.list_metadata()[0]["id"], "main_house")

        loaded = collection.get("main_house")
        loaded["scene"]["nodes"].clear()
        self.assertIn("site", collection.get("main_house")["scene"]["nodes"])

    def test_duplicate_and_missing_projects_are_explicit(self) -> None:
        collection = ProjectCollection(clock=lambda: "2026-09-29T10:00:00+00:00")
        collection.create(project_id="main", name="Main")

        with self.assertRaises(ProjectAlreadyExistsError):
            collection.create(project_id="main", name="Again")
        with self.assertRaises(ProjectNotFoundError):
            collection.get("missing")

    def test_save_increments_revision_only_when_content_changes(self) -> None:
        times = iter(
            [
                "2026-09-29T10:00:00+00:00",
                "2026-09-29T10:01:00+00:00",
            ]
        )
        collection = ProjectCollection(clock=lambda: next(times))
        collection.create(project_id="main", name="Main")

        unchanged = collection.save("main", expected_revision=1, name="Main")
        self.assertEqual(unchanged["revision"], 1)

        updated = collection.save(
            "main",
            expected_revision=1,
            ha_config={
                "version": 1,
                "bindings": [{"nodeId": "lamp", "entityId": "light.salon"}],
            },
        )
        self.assertEqual(updated["revision"], 2)
        self.assertEqual(updated["updated_at"], "2026-09-29T10:01:00+00:00")

    def test_populated_scene_cannot_be_silently_replaced_with_empty_scene(self) -> None:
        collection = ProjectCollection(clock=lambda: "2026-09-29T10:00:00+00:00")
        collection.create(
            project_id="main",
            name="Main",
            scene={"nodes": {"site": {"type": "site"}}, "rootNodeIds": ["site"]},
        )

        with self.assertRaises(EmptySceneRejectedError):
            collection.save(
                "main",
                expected_revision=1,
                scene={"nodes": {}, "rootNodeIds": []},
            )

        updated = collection.save(
            "main",
            expected_revision=1,
            scene={"nodes": {}, "rootNodeIds": []},
            force_empty_scene=True,
        )
        self.assertEqual(updated["revision"], 2)

    def test_stale_save_and_delete_are_rejected(self) -> None:
        times = iter(
            [
                "2026-09-29T10:00:00+00:00",
                "2026-09-29T10:01:00+00:00",
            ]
        )
        collection = ProjectCollection(clock=lambda: next(times))
        collection.create(project_id="main", name="Main")
        collection.save("main", expected_revision=1, name="Renamed")

        with self.assertRaises(ProjectVersionConflictError) as save_error:
            collection.save("main", expected_revision=1, name="Stale")
        self.assertEqual(save_error.exception.current_revision, 2)

        with self.assertRaises(ProjectVersionConflictError):
            collection.delete("main", expected_revision=1)
        self.assertEqual(collection.get("main")["revision"], 2)

        collection.delete("main", expected_revision=2)
        with self.assertRaises(ProjectNotFoundError):
            collection.get("main")

    def test_validation_rejects_invalid_identifiers_names_and_non_json_values(self) -> None:
        collection = ProjectCollection(clock=lambda: "2026-09-29T10:00:00+00:00")

        with self.assertRaises(InvalidProjectError):
            collection.create(project_id="../bad", name="Bad")
        with self.assertRaises(InvalidProjectError):
            collection.create(project_id="good", name="   ")
        with self.assertRaises(InvalidProjectError):
            collection.create(
                project_id="good",
                name="Good",
                scene={"nodes": {}, "rootNodeIds": [], "bad": float("nan")},
            )
        with self.assertRaises(InvalidProjectError):
            collection.create(
                project_id="good",
                name="Good",
                scene={},
            )
        with self.assertRaises(InvalidProjectError):
            collection.create(
                project_id="good",
                name="Good",
                scene={"nodes": {}, "rootNodeIds": ["missing"]},
            )
        with self.assertRaises(InvalidProjectError):
            collection.create(
                project_id="good",
                name="Good",
                ha_config={"version": 999, "bindings": []},
            )
        with self.assertRaises(InvalidProjectError):
            collection.create(
                project_id="bad_mapping",
                name="Bad mapping",
                ha_config={"version": 1, "bindings": [], "structureMappings": []},
            )
        with self.assertRaises(InvalidProjectError):
            collection.create(
                project_id="good",
                name="Good",
                ha_config={
                    "version": 1,
                    "bindings": [
                        {
                            "nodeId": "lamp",
                            "entityId": "light.salon",
                            "domain": "light",
                            "coverMotion": {
                                "axis": "y",
                                "openOffsetMeters": 1.8,
                                "durationMs": 800,
                            },
                        }
                    ],
                },
            )

    def test_common_helper_bindings_are_supported(self) -> None:
        collection = ProjectCollection(clock=lambda: "2026-09-29T10:00:00+00:00")
        created = collection.create(
            project_id="helpers",
            name="Helpers",
            ha_config={
                "version": 1,
                "bindings": [
                    {"nodeId": "mode", "entityId": "input_boolean.night_mode"},
                    {"nodeId": "target", "entityId": "input_number.target_temperature"},
                    {"nodeId": "scene", "entityId": "input_select.scene"},
                    {"nodeId": "knx", "entityId": "button.knx_scene"},
                    {"nodeId": "helper", "entityId": "input_button.press_test"},
                    {"nodeId": "floor_fan", "entityId": "fan.terrace"},
                ],
            },
        )

        self.assertEqual(
            [binding["entityId"] for binding in created["ha_config"]["bindings"]],
            [
                "input_boolean.night_mode",
                "input_number.target_temperature",
                "input_select.scene",
                "button.knx_scene",
                "input_button.press_test",
                "fan.terrace",
            ],
        )

    def test_legacy_ha3d_tiles_migrate_to_native_tile_cards(self) -> None:
        collection = ProjectCollection(clock=lambda: "2026-09-29T10:00:00+00:00")
        created = collection.create(
            project_id="menu",
            name="Menu",
            ha_config={
                "version": 1,
                "bindings": [],
                "dashboardMenu": {
                    "mode": "custom",
                    "items": [
                        {"entityId": "light.salon", "span": 2},
                        {"entityId": "sensor.co2", "span": 1},
                    ],
                },
            },
        )

        self.assertEqual(
            created["ha_config"]["dashboardMenu"],
            {
                "mode": "lovelace",
                "lovelaceCard": {
                    "type": "vertical-stack",
                    "cards": [
                        {"type": "tile", "entity": "light.salon"},
                        {"type": "tile", "entity": "sensor.co2"},
                    ],
                },
            },
        )

        with self.assertRaises(InvalidProjectError):
            collection.create(
                project_id="bad_menu",
                name="Bad menu",
                ha_config={
                    "version": 1,
                    "bindings": [],
                    "dashboardMenu": {
                        "mode": "custom",
                        "items": [
                            {"entityId": "light.salon"},
                            {"entityId": "light.salon"},
                        ],
                    },
                },
            )

        for malformed_menu in (
            {"mode": [], "items": []},
            {"mode": "custom", "items": [{"entityId": "invalid"}]},
        ):
            with self.assertRaises(InvalidProjectError):
                collection.create(
                    project_id=f"bad_menu_{len(collection.list_metadata())}",
                    name="Bad menu",
                    ha_config={
                        "version": 1,
                        "bindings": [],
                        "dashboardMenu": malformed_menu,
                    },
                )

    def test_lovelace_dashboard_menu_persists_and_validates(self) -> None:
        collection = ProjectCollection(clock=lambda: "2026-09-29T10:00:00+00:00")
        created = collection.create(
            project_id="lovelace_menu",
            name="Lovelace menu",
            ha_config={
                "version": 1,
                "bindings": [],
                "dashboardMenu": {
                    "mode": "lovelace",
                    "lovelaceCard": {
                        "type": "vertical-stack",
                        "cards": [
                            {
                                "type": "custom:mushroom-light-card",
                                "entity": "light.cct",
                                "show_brightness_control": True,
                            }
                        ],
                        "visibility": [
                            {
                                "condition": "state",
                                "entity": "input_select.urzadzenia",
                                "state": "Oświetlenie",
                            }
                        ],
                    },
                },
            },
        )

        self.assertEqual(
            created["ha_config"]["dashboardMenu"]["lovelaceCard"]["cards"][0]["type"],
            "custom:mushroom-light-card",
        )

        for lovelace_card in ([], {}, {"cards": []}):
            with self.assertRaises(InvalidProjectError):
                collection.create(
                    project_id=f"bad_lovelace_{len(collection.list_metadata())}",
                    name="Bad Lovelace",
                    ha_config={
                        "version": 1,
                        "bindings": [],
                        "dashboardMenu": {
                            "mode": "lovelace",
                            "lovelaceCard": lovelace_card,
                        },
                    },
                )

    def test_legacy_config_save_preserves_existing_dashboard_menu(self) -> None:
        collection = ProjectCollection(clock=lambda: "2026-09-29T10:00:00+00:00")
        collection.create(
            project_id="menu",
            name="Menu",
            ha_config={
                "version": 1,
                "bindings": [],
                "dashboardMenu": {
                    "mode": "custom",
                    "items": [{"entityId": "light.salon", "span": 2}],
                },
            },
        )

        updated = collection.save(
            "menu",
            expected_revision=1,
            ha_config={
                "version": 1,
                "bindings": [{"nodeId": "lamp", "entityId": "light.salon"}],
            },
        )

        self.assertEqual(
            updated["ha_config"]["dashboardMenu"],
            {
                "mode": "lovelace",
                "lovelaceCard": {
                    "type": "vertical-stack",
                    "cards": [{"type": "tile", "entity": "light.salon"}],
                },
            },
        )

    def test_structure_mappings_persist(self) -> None:
        collection = ProjectCollection(clock=lambda: "2026-09-29T10:00:00+00:00")
        created = collection.create(
            project_id="mapped",
            name="Mapped",
            ha_config={
                "version": 1,
                "bindings": [],
                "structureMappings": {
                    "floors": [{"floorId": "ground", "levelNodeId": "level_ground"}],
                    "areas": [{"areaId": "living", "zoneNodeId": "zone_living"}],
                },
            },
        )

        self.assertEqual(
            created["ha_config"]["structureMappings"]["areas"][0]["zoneNodeId"],
            "zone_living",
        )

    def test_legacy_config_save_preserves_existing_structure_mappings(self) -> None:
        collection = ProjectCollection(clock=lambda: "2026-09-29T10:00:00+00:00")
        collection.create(
            project_id="mapped",
            name="Mapped",
            ha_config={
                "version": 1,
                "bindings": [],
                "structureMappings": {
                    "floors": [{"floorId": "ground", "levelNodeId": "level_ground"}],
                    "areas": [{"areaId": "living", "zoneNodeId": "zone_living"}],
                },
            },
        )

        updated = collection.save(
            "mapped",
            expected_revision=1,
            ha_config={
                "version": 1,
                "bindings": [{"nodeId": "lamp", "entityId": "light.salon"}],
            },
        )

        self.assertEqual(
            updated["ha_config"]["structureMappings"],
            {
                "floors": [{"floorId": "ground", "levelNodeId": "level_ground"}],
                "areas": [{"areaId": "living", "zoneNodeId": "zone_living"}],
            },
        )

    def test_duplicate_structure_mapping_targets_are_rejected(self) -> None:
        collection = ProjectCollection(clock=lambda: "2026-09-29T10:00:00+00:00")

        with self.assertRaises(InvalidProjectError):
            collection.create(
                project_id="duplicate_mapping",
                name="Duplicate mapping",
                ha_config={
                    "version": 1,
                    "bindings": [],
                    "structureMappings": {
                        "floors": [
                            {"floorId": "ground", "levelNodeId": "level_shared"},
                            {"floorId": "upper", "levelNodeId": "level_shared"},
                        ],
                        "areas": [],
                    },
                },
            )

    def test_storage_reload_keeps_good_projects_and_preserves_bad_entries(self) -> None:
        collection = ProjectCollection(clock=lambda: "2026-09-29T10:00:00+00:00")
        collection.create(project_id="main", name="Main")
        payload = collection.export()
        payload["projects"]["broken"] = {
            "schema_version": 999,
            "id": "broken",
        }

        restored, ignored = ProjectCollection.from_storage(payload)

        self.assertEqual(restored.get("main")["name"], "Main")
        self.assertEqual(ignored, ("broken",))
        self.assertEqual(restored.export(), payload)

    def test_unknown_records_survive_all_healthy_mutations(self) -> None:
        for schema in ("project", "ha_config"):
            for operation in ("rename", "save", "create", "delete"):
                with self.subTest(schema=schema, operation=operation):
                    original = ProjectCollection()
                    original.create(project_id="healthy", name="Healthy")
                    original.create(project_id="future", name="Future")
                    payload = original.export()
                    future = payload["projects"]["future"]
                    if schema == "project":
                        future["schema_version"] = 2
                    else:
                        future["ha_config"]["version"] = 2
                    future["recovery"] = {"opaque": [1, {"value": "keep me"}]}
                    payload["future_root_field"] = {"unknown": True}
                    expected = deepcopy(future)
                    restored, ignored = ProjectCollection.from_storage(payload)
                    self.assertEqual(ignored, ("future",))
                    payload["projects"]["future"]["recovery"] = None
                    if operation == "rename":
                        restored.save("healthy", expected_revision=1, name="Renamed")
                    elif operation == "save":
                        restored.save("healthy", expected_revision=1,
                                      scene={"nodes": {}, "rootNodeIds": []})
                    elif operation == "create":
                        restored.create(project_id="new", name="New")
                    else:
                        restored.delete("healthy", expected_revision=1)
                    exported = restored.export()
                    self.assertEqual(exported["projects"]["future"], expected)
                    self.assertEqual(exported["future_root_field"], {"unknown": True})
                    with self.assertRaises(ProjectAlreadyExistsError):
                        restored.create(project_id="future", name="Replacement")

    def test_unknown_root_is_preserved_and_blocks_mutations(self) -> None:
        for raw in ({"schema_version": 2, "projects": {"future": {"opaque": 1}}},
                    {"schema_version": 1, "projects": []}, ["opaque"], {}):
            with self.subTest(raw=raw):
                restored, ignored = ProjectCollection.from_storage(raw)
                self.assertEqual(ignored, ("<root>",))
                for mutate in (
                    lambda: restored.create(project_id="new", name="New"),
                    lambda: restored.save("future", expected_revision=1, name="Renamed"),
                    lambda: restored.delete("future", expected_revision=1),
                ):
                    with self.assertRaises(InvalidProjectError):
                        mutate()
                self.assertEqual(restored.export(), raw)


if __name__ == "__main__":
    unittest.main()
