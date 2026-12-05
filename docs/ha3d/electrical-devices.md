# Asset Library 2D — gniazdo smart, łącznik i PIR

Wersja `0.3.0-beta.28-local.62`, gałąź `codex/ha3d-covers-2b`, baza `47bbf6d5`.
Zmiany local.53–62 są w drzewie roboczym. Wdrożenie dotyczy lokalnego HA.

W **Items → Electrical & Sensors** są trzy autorskie modele z montażem po
wybranej stronie ściany oraz osobnymi slotami **Body** i **Panel**.
Pochodzenie i sumy GLB zapisano w `apps/editor/public/ha3d-assets/v1/devices-provenance.json`.

| Model | Encja do przypisania w Edit → Home Assistant |
| --- | --- |
| Smart Outlet | `switch` albo `input_boolean` |
| Wall Switch | `switch`, `light` albo `input_boolean` |
| PIR Motion Sensor | `binary_sensor` klasy `motion`, `occupancy` albo `presence` |

Panel przypisania filtruje listę encji według modelu. **View tools → Labels**
pokazuje stany w Dashboardzie. Naciśnięcie etykiety gniazda lub łącznika
domyślnie przełącza powiązaną encję. PIR pokazuje `Clear`, `Detected` albo stan
niedostępny i otwiera szczegóły encji. Modele są statyczne. Etykiety odświeżają
się zgodnie z odczytem HA. Przypisanie i kolor zapisują się w projekcie.

## Odbiór na Home Assistant

Projekt **HA3D TEST - Gniazdo lacznik i PIR 2D**, ID `d537266f1d7af86c`, rewizja 8.
Na osobnej ścianie umieszczono wszystkie trzy modele bezpośrednio z katalogu.
Panel PIR odrzucił wyszukanie testowego czujnika klasy `window`, a przyjął
`binary_sensor.ha3d_test_pir`. Łącznik włączono w Edit i wyłączono jego etykietą
w Dashboardzie. Gniazdo włączono i wyłączono etykietą. Obie próby sterowania
używały izolowanych `input_boolean`. Dla PIR sprawdzono `Clear`, `Detected`,
`unavailable` i powrót odczytu. Kolor Terracotta na klawiszu łącznika oraz trzy
etykiety pozostały po pełnym odświeżeniu. Konsola bez błędów.

- 33 testy Bun i 116 asercji, zakresowy TypeScript, Biome i budowa ZIP przeszły.
- Kontrola konfiguracji HA i restart Core przeszły. 452 pliki instalacji
  zgodne z ZIP. Wszystkie 16 wcześniejszych projektów zgodne ze świeżą kopią.
- Odbiór montażu wykonano w 3D na scenie testowej. Fizyczne urządzenia,
  montaż w planie 2D i ekran dotykowy poza tą próbą.

Zrzuty w `dist/ha3d-devices/local62/` obejmują `edit-painted.jpg`,
`dashboard-live.jpg` i `dashboard-final.jpg`.

## Paczka i cofnięcie wdrożenia

Paczka `dist/ha_3d_dashboard-v0.3.0-beta.28-local.62.zip` ma SHA256
`07159fcd8d36e109111ebc81ee0a32b43adcba7dae876c9b73ee921828447dd4`.
Build ID `03cc522887f5569d23b69fc52bd7304254917f057337f76ca5fab3e74e60f8ae`.

Kopia projektów, konfiguracji i czterech zmienionych plików jest w
`dist/ha3d-devices/local62/ha-before/`. Wdrożenie dodało siedem plików modeli,
miniatur i pochodzenia oraz pakiet izolowanych pomocników `ha3d_devices_test.yaml`.
`python dist/ha3d-devices/local62/deploy.py rollback` przywraca pliki local.61.
Potem trzeba uruchomić ponownie HA Core. Cofnięcie zachowuje projekty, pomocniki
i pliki modeli używane przez nową scenę.
