# Asset Library 2E — pompa nawadniania

Wersja `0.3.0-beta.28-local.70` z 2026-11-22. Źródła są w drzewie roboczym
gałęzi `codex/ha3d-covers-2b`, baza `47bbf6d5`.

**Irrigation Pump** w **Items → Outdoor** montuje się na podłożu. W **Edit →
Home Assistant** przyjmuje `switch` i `input_boolean`. Potwierdzone `on` daje
**Running**, obrót wentylatora silnika i zieloną kontrolkę. `off` daje
**Stopped** i czerwoną kontrolkę. Brak potwierdzonego stanu daje **Unavailable**,
bursztynową kontrolkę i zatrzymanie wentylatora. Korpus i pokrywa mają osobne
sloty materiałowe. Stan pompy i elektrozaworu jest obliczany przez wspólny
adapter. Kompilator sceny w wersji 14 odtwarza starsze artefakty Dashboardu.

## Odbiór na Home Assistant

W projekcie **HA3D TEST - Pompa 2E** (`3abb365117804eba`, rewizja 7) dodano
pompę i zraszacz z katalogu na planie 2D. Obie pozycje przypisano do
`switch.ha3d_test_irrigation_pump_zone`. W Edit 3D i Dashboardzie potwierdzono
**Running** oraz strumień zraszacza. Dashboard zachował stan i powiązania po
odświeżeniu. Przy **Unavailable** strumień zgasł. Po przywróceniu dostępności
etykieta pompy pozwoliła wyłączyć strefę z Dashboardu. Testowa strefa została
dostępna i wyłączona. Odbiór korzystał z pomocników HA.

Test renderera potwierdził obrót tylko przy potwierdzonym `on` i widocznym
modelu. W artefakcie zapisanym przez HA sprawdzono osobne węzły wentylatora
i kontrolki. Łącznie przeszło 86 testów Bun i 513 asercji, zakresowy TypeScript,
Biome, cztery pakiety frontendowe i ZIP. Konfiguracja HA przeszła walidację,
a Core wstał po restarcie. Zweryfikowano 479 plików instalacji i zgodność
wszystkich pięciu wcześniejszych projektów z kopią. Fizyczna pompa pozostaje
poza zakresem odbioru.

## Paczka i cofnięcie wdrożenia

Paczka `dist/ha_3d_dashboard-v0.3.0-beta.28-local.70.zip` ma SHA256
`f5606b5a05d204afacca91a4b8a19e90e5105f4b498b9ea7413c851bb12859c8`.
Build ID `a61bf5e5d6e58caf4b989ecdb9c8ba41c23fa69095251e3fa3f7a3991147a210`.
Kopia projektów, konfiguracji i pięciu plików integracji jest w
`dist/ha3d-devices/local70/ha-before/`. Pakiet pomocników HA to
`ha3d_irrigation_pump_test.yaml`.

`python dist/ha3d-devices/local70/deploy.py rollback` przywraca pliki local.69.
Następnie trzeba ponownie uruchomić HA Core. Cofnięcie zachowuje projekty,
pliki modelu i pomocniki. W local.69 zapisana pompa jest statycznym modelem.
