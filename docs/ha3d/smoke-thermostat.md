# Asset Library 2D — czujnik dymu i termostat

Wersja `0.3.0-beta.28-local.64`, gałąź `codex/ha3d-covers-2b`, baza `47bbf6d5`.
Zmiany local.53–64 są w drzewie roboczym. Wdrożenie dotyczy lokalnego HA.

W **Items → Electrical & Sensors** są dwa nowe autorskie modele ze slotami
**Body** i **Panel**. Pochodzenie i sumy GLB są w `devices-provenance.json`.

| Model | Montaż | Powiązanie w Edit → Home Assistant |
| --- | --- | --- |
| Smoke Detector | Spód sufitu | `binary_sensor` klasy `smoke` |
| Wall Thermostat | Strona ściany | `climate` |

**View tools → Labels** pokazuje stan czujnika **Clear / Smoke detected**
albo `unavailable`. Etykieta termostatu pokazuje bieżący odczyt.
W Edit można zmienić temperaturę zadaną i tryb oferowany przez encję.
Etykieta termostatu otwiera natywny dialog HA z odczytem i sterowaniem.

## Odbiór na Home Assistant

Projekt **HA3D TEST - Dym i termostat 2D**, ID `4bd81872c063d9b0`, rewizja 6.
Oba modele zamontowano z katalogu, a encje przypisano w edytorze. Filtr czujnika
dymu odrzucił testową encję zalania. Dashboard pokazał **Clear → Smoke detected**,
ponownie wyświetlił alarm po pełnym przeładowaniu i poprawnie zgłosił utratę
oraz powrót odczytu.

Testowy termostat pokazał 21,5 °C. Zmieniono nastawę z 22 na 23 °C w Edit,
a następnie na 23,5 °C w natywnym dialogu. Tryb grzania włączał wyłącznie
`input_boolean.ha3d_test_thermostat_demand`. Po próbie przywrócono 22 °C,
wyłączono termostat i potwierdzono stan wyłączony wirtualnego przełącznika.
Czujnik dymu wrócił do **Clear**. Pakiet używa testowego odczytu temperatury
i [Generic Thermostat](https://www.home-assistant.io/integrations/generic_thermostat/).

- 39 testów Bun i 202 asercje, zakresowy TypeScript, Biome i build przeszły.
- Walidacja konfiguracji HA i restart Core przeszły. 462 pliki instalacji
  zgodne z ZIP. Wszystkie 18 wcześniejszych projektów zgodne ze świeżą kopią.
- Odbiór wykonano w przeglądarce Codex na izolowanych encjach. Montaż
  sprawdzono w 3D. Próba nie obejmowała fizycznych czujników ani ogrzewania.

Zrzuty `edit-thermostat.jpg`, `dashboard-smoke.jpg`, `dashboard-thermostat.jpg`,
`dashboard-unavailable.jpg` i `dashboard-final.jpg` są w `dist/ha3d-devices/local64/`.

## Paczka i cofnięcie wdrożenia

Paczka `dist/ha_3d_dashboard-v0.3.0-beta.28-local.64.zip` ma SHA256
`2f3f95ec3985f81979ee68c205f1601e9fa6f32384f4e87a19efc32db5cb5f44`.
Build ID `4a33dd8c36524bb9d657c33f51c020c4221581676e1a9b1f4f4cb49c0f82567b`.

Kopia projektów, konfiguracji i sześciu zaktualizowanych plików jest w
`dist/ha3d-devices/local64/ha-before/`. Instalacja dodała cztery pliki modeli
i miniatur oraz izolowany pakiet `ha3d_smoke_thermostat_test.yaml`.
Polecenie `python dist/ha3d-devices/local64/deploy.py rollback` przywraca
pliki local.63. Następnie trzeba ponownie uruchomić HA Core. Cofnięcie
zachowuje projekty, pliki nowych modeli i pomocniki testowe.

Do zamknięcia 2D pozostały odbiór zwykłego gniazda oraz podwójny łącznik,
przycisk KNX i panel dotykowy.
