# Asset Library 2E — brama przesuwna i czujniki ogrodowe

Wersja `0.3.0-beta.28-local.73` z 2026-11-23. Źródła są w drzewie roboczym
gałęzi `codex/ha3d-covers-2b`, baza `47bbf6d5`.

Trzy modele są w **Items → Outdoor**. Każdy ma niezależne sloty Body i Panel.
Przypisania są w **Edit → Home Assistant**.

- **Sliding Driveway Gate** przyjmuje `cover`. Skrzydło przesuwa się wzdłuż
  prowadnicy na podstawie potwierdzonej pozycji HA. Słupki i prowadnica są
  nieruchome. Gdy encja zgłasza ruch bez pozycji albo staje się niedostępna,
  model zachowuje ostatnią znaną pozycję. Polecenia otwarcia, zamknięcia,
  zatrzymania i ustawienia pozycji zależą od funkcji danej encji.
- **Soil Moisture Sensor** pokazuje odczyt `sensor` z klasą `moisture`
  i jednostką otrzymaną z HA.
- **Rain Sensor** pokazuje **Wet** lub **Dry** z encji `binary_sensor`
  z klasą `moisture`.

Kompilator sceny w wersji 17 odtwarza starsze artefakty Dashboardu.

## Odbiór na Home Assistant

W projekcie **HA3D TEST - Brama i ogrod 2E** (`3a675f4acf766808`, rewizja 8)
zamontowano wszystkie modele na planie 2D i przypisano encje testowe
`cover.ha3d_test_driveway`, `sensor.ha3d_test_soil_moisture` oraz
`binary_sensor.ha3d_test_rain`. W Edit sprawdzono otwarcie, zamknięcie,
ustawienie 50% i przycisk Stop. W Dashboardzie potwierdzono pozycję 50% po
odświeżeniu, wilgotność 38% → 62% i stan Dry → Wet. Brama pozostała w tej
samej pozycji w stanie Unavailable. Po przywróceniu dostępności zamknięto ją
natywną kontrolką HA w Dashboardzie i przywrócono początkowe odczyty testowe.
Klip w zapisanym GLB zmienia wyłącznie położenie skrzydła.

Przeszło 85 testów Bun i 696 asercji, zakresowy TypeScript, Biome, cztery
pakiety frontendowe i walidacja konfiguracji HA. HA Core wrócił po restarcie.
Zweryfikowano 497 plików instalacji, a osiem wcześniejszych projektów
porównano z kopią sprzed wdrożenia. Wszystkie były zgodne.

## Paczka i cofnięcie wdrożenia

Paczka `dist/ha_3d_dashboard-v0.3.0-beta.28-local.73.zip` ma SHA256
`d7c15749f32fa00b813283c9220f19b82972bc4bc690b2feaea715ba1058fcc9`.
Build ID `b1e538ddc562de6470da7bcd9ecac24d3f42ff99c5f5610ff05afb81ee544fc4`.
Świeża kopia konfiguracji, projektów i pięciu zmienionych plików integracji
jest w `dist/ha3d-devices/local73/ha-before/`. Pakiet testowy HA to
`ha3d_outdoor_test.yaml`.

`python dist/ha3d-devices/local73/deploy.py rollback` przywraca pliki local.72.
Następnie trzeba ponownie uruchomić HA Core. Cofnięcie zachowuje projekty,
nowe pliki modeli i testowe encje. Animacja bramy wymaga local.73.
