# HA 3D Dashboard

HA 3D Dashboard adds an interactive 3D view of your home to Home Assistant.
Build a floor plan, place devices, and link them to Home Assistant entities.
Use the **HA 3D** sidebar panel to control lights, blinds and climate or see
sensor states on the model. Home Assistant stores your projects.

## Install with HACS

Requires Home Assistant **2026.9.0+** and HACS **2.0.0+**.

1. In HACS, open **⋮ → Custom repositories**.
2. Enter `https://github.com/Grzechu51/ha-3d-dashboard` and select **Integration**.
3. Open **HA 3D Dashboard** and select **Download**. Choose the [current beta](https://github.com/Grzechu51/ha-3d-dashboard/releases) in the version picker if needed.
4. Restart Home Assistant, then go to **Settings → Devices & services → Add integration** and select **HA 3D Dashboard**.
5. Open **HA 3D** in the sidebar and create a project.

HA 3D Dashboard is available for beta evaluation under the [HA 3D beta license](HA3D_EVALUATION_LICENSE.md).
It is built on [Pascal Editor](https://github.com/pascalorg/editor), which retains its [MIT license](LICENSES/PASCAL-MIT.txt).

[Manual installation](docs/ha3d/manual-install.md) · [Pascal developer tools](skills/README.md) · [Report a problem](https://github.com/Grzechu51/ha-3d-dashboard/issues)
