# Asset Library 2E — elektrozawór nawadniania

Wersja `0.3.0-beta.28-local.69` z 2026-11-22. Zmiany są w drzewie roboczym
gałęzi `codex/ha3d-covers-2b`, baza `47bbf6d5`.

**Irrigation Solenoid Valve** w **Items → Outdoor** montuje się na podłożu.
W **Edit → Home Assistant** można przypisać do niego `switch` lub
`input_boolean`. Model odpowiada elektrozaworowi normalnie zamkniętemu,
więc stan `on` oznacza **Open**, a `off` oznacza **Closed**. Brak
potwierdzonego stanu daje **Unavailable**. Soczewka zmienia kolor razem z
etykietą stanu. Korpus i cewka mają osobne sloty materiałowe.

Przypisanie tej samej encji do elektrozaworu i zraszaczy pozwala pokazać pracę
strefy w jednej scenie. Stan jest odczytywany z HA. Po utracie dostępności
zraszacze gaszą strumienie, a przycisk zasilania zaworu w Edit jest nieaktywny.

## Odbiór na Home Assistant

Projekt **HA3D TEST - Elektrozawor 2E**, ID `4fcb96ed7257a2b1`, rewizja 5.
Elektrozawór wstawiono z katalogu na planie 2D i przypisano do
`switch.ha3d_test_irrigation_valve_zone`. Tę samą encję przypisano do dwóch
zraszaczy. W Edit i Dashboardzie potwierdzono **Open** i oba aktywne strumienie
oraz zapis po odświeżeniu. Odłączono dostępność przełącznika, gdy był włączony.
Przy **Unavailable** oba strumienie zniknęły. Po przywróceniu dostępności
Dashboard ponownie pokazał **Open**. Wyłączenie z etykiety zaworu ustawiło
**Closed** i wygasiło oba zraszacze. Testowa strefa została dostępna i wyłączona.
Odbiór obejmował wizualizację i sterowanie pomocnikami HA.

Przeszło 65 testów Bun i 404 asercje. Zakresowy TypeScript, Biome, cztery
pakiety frontendowe i ZIP przeszły. Walidacja konfiguracji i restart
HA Core przeszły. 476 plików instalacji odpowiada paczce. Cztery wcześniejsze
projekty są zgodne ze świeżą kopią sprzed wdrożenia. Weryfikacje dotyczyły
lokalnego HA.

## Paczka i cofnięcie wdrożenia

Paczka `dist/ha_3d_dashboard-v0.3.0-beta.28-local.69.zip` ma SHA256
`0047ff1561960d5e7030de51f975c64230a518dd676e783c54dd6aefe5d5c3bd`.
Build ID `96c7b5a5d2078bb476fa5be0ebb05f60c90570e8c5fbb9af363fd0d1efaeb6de`.
Kopia projektów, konfiguracji i pięciu plików integracji jest w
`dist/ha3d-devices/local69/ha-before/`. Pakiet testowy HA to
`ha3d_irrigation_valve_test.yaml`.

`python dist/ha3d-devices/local69/deploy.py rollback` przywraca pliki local.68.
Następnie trzeba ponownie uruchomić HA Core. Cofnięcie zachowuje projekty,
pliki modelu i pomocniki. Zapisany model w local.68 wyświetla się statycznie.
