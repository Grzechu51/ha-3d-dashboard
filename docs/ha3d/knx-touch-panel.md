# Asset Library 2D — przycisk KNX i panel dotykowy

Wersja `0.3.0-beta.28-local.66`, gałąź `codex/ha3d-covers-2b`, baza `47bbf6d5`.
Zmiany local.53–66 są w drzewie roboczym. Wdrożenie dotyczy lokalnego HA.

W **Items → Electrical & Sensors** są dwa autorskie modele ścienne ze slotami
**Body** i **Panel**. Przypisania ustawia się w **Edit → Home Assistant**.

- **KNX Push Button** przyjmuje `button` lub `input_button`. Wybór modelu
  otwiera sterowanie w Dashboardzie. **Press** wysyła akcję do przypisanej encji.
  Stan zmienia się z **Never pressed** na **Last press** z czasem z HA.
- **Wall Touch Panel** otwiera listę przypisanych urządzeń po wybraniu modelu
  lub etykiety. Przyjmuje po jednej encji z każdej z domen `light`, `switch`,
  `input_boolean`, `climate`, `sensor`, `binary_sensor`, `button`
  i `input_button`. Ekran modelu jest statyczny, a odczyty i akcje są
  dostępne na liście. Przypisanie światła służy do sterowania nim z panelu.

## Odbiór na Home Assistant

Projekt **HA3D TEST - KNX i panel dotykowy 2D**, ID `0ac13cc201076a26`, rewizja 6.
Oba modele zamontowano w 3D z katalogu. Do przycisku przypisano
`input_button.ha3d_test_knx_press`. Po wybraniu modelu nadal było widoczne
**Never pressed**. Po **Press** HA zwrócił godzinę ostatniego naciśnięcia.

Do panelu przypisano `input_boolean.ha3d_test_touch_panel_light` i
`sensor.ha3d_test_thermostat_room_temp`. Panel pokazał odczyt 21,5 °C.
Włączono pomocnik oświetlenia i po odświeżeniu potwierdzono stan **On**,
odczyt temperatury i czas naciśnięcia przycisku. Pomocnik przywrócono do **Off**.
Próba interakcji odbyła się w przeglądarce Codex na pomocnikach HA. Magistrala
KNX, fizyczne urządzenia i ekran dotykowy pozostają bez odbioru sprzętowego.

- 54 testy Bun, 283 asercje i 17 testów Python przeszły. Zakresowy TypeScript,
  Biome i budowa ZIP przeszły.
- Walidacja konfiguracji i restart Core przeszły. Sprawdzono 470 plików instalacji
  względem paczki i 20 wcześniejszych projektów względem świeżej kopii.
- Zrzuty `dashboard-button.jpg` i `dashboard-panel.jpg` są w
  `dist/ha3d-devices/local66/`.

## Paczka i cofnięcie wdrożenia

Paczka `dist/ha_3d_dashboard-v0.3.0-beta.28-local.66.zip` ma SHA256
`2aa4e689738e423941051684707d773abb210b2ea83f1983f9017ef0acfa7b09`.
Build ID `5d86b39fa6daaf47cf9126b1f39e01d9d3d3ae2fdf175551fa7bcdb8df7e6ec2`.

Kopia projektów, konfiguracji i siedmiu zaktualizowanych plików jest w
`dist/ha3d-devices/local66/ha-before/`. Instalacja dodała cztery pliki modeli
i miniatur oraz pakiet `ha3d_knx_touch_panel_test.yaml`.
Polecenie `python dist/ha3d-devices/local66/deploy.py rollback` przywraca
pliki local.65. Następnie trzeba ponownie uruchomić HA Core. Cofnięcie zachowuje
magazyn projektów, pliki nowych modeli i pomocniki. Projekty z przypisaniami
`button` lub `input_button` wymagają local.66 lub nowszej wersji do otwarcia.

Etap 2D został odebrany w całości. Etap 2E pozostaje zaplanowany.
