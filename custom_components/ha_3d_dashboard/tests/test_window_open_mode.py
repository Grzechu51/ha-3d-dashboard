"""Contact pose persistence without Home Assistant dependencies."""

import importlib.util
from pathlib import Path
import unittest

_SPEC = importlib.util.spec_from_file_location("ha3d_window_mode_model", Path(__file__).parents[1] / "project_model.py")
assert _SPEC is not None and _SPEC.loader is not None
_MODEL = importlib.util.module_from_spec(_SPEC)
_SPEC.loader.exec_module(_MODEL)


class WindowOpenModeTests(unittest.TestCase):
    def test_door_angle_round_trip_and_validation(self):
        for angle in (0, 35, 90, -1, 91, True, "30", None):
            config = {"version": 1, "bindings": [{
                "nodeId": "item_gate", "entityId": "binary_sensor.test",
                "doorOpenAngle": angle,
            }]}
            collection = _MODEL.ProjectCollection()
            if type(angle) is int and 0 <= angle <= 90:
                collection.create(project_id="gate", name="Gate", ha_config=config)
                restored, ignored = _MODEL.ProjectCollection.from_storage(collection.export())
                self.assertEqual(ignored, ())
                self.assertEqual(restored.get("gate")["ha_config"]["bindings"][0]["doorOpenAngle"], angle)
            else:
                with self.assertRaisesRegex(_MODEL.InvalidProjectError, "doorOpenAngle"):
                    collection.create(project_id="gate", name="Gate", ha_config=config)

    def test_modes_survive_save_and_storage_reload(self):
        collection = _MODEL.ProjectCollection()
        collection.create(project_id="test", name="Test")
        for revision, mode in enumerate(("turn", "tilt"), start=1):
            collection.save("test", expected_revision=revision, ha_config={
                "version": 1, "bindings": [{"nodeId": "window_test", "entityId": "binary_sensor.test", "windowOpenMode": mode}],
            })
            restored, ignored = _MODEL.ProjectCollection.from_storage(collection.export())
            self.assertEqual(ignored, ())
            self.assertEqual(restored.get("test")["ha_config"]["bindings"][0]["windowOpenMode"], mode)

    def test_invalid_modes_and_domains_are_rejected(self):
        for mode, entity in [("auto", "binary_sensor.test"), (None, "binary_sensor.test"), ([], "binary_sensor.test"), ("tilt", "cover.test")]:
            with self.subTest(mode=mode, entity=entity), self.assertRaises(_MODEL.InvalidProjectError):
                _MODEL.ProjectCollection().create(project_id="test", name="Test", ha_config={
                    "version": 1, "bindings": [{"nodeId": "window_test", "entityId": entity, "windowOpenMode": mode}],
                })
