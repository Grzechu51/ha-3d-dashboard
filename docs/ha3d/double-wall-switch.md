# Asset Library 2D — zwykłe gniazdo i podwójny łącznik

Wersja `0.3.0-beta.28-local.65`, gałąź `codex/ha3d-covers-2b`, baza `47bbf6d5`.
Zmiany local.53–65 są w drzewie roboczym. Wdrożenie dotyczy lokalnego HA.

W **Items → Electrical & Sensors** są dwa nowe autorskie modele ścienne ze
slotami **Body** i **Panel**. **Standard Outlet** ma lokalny plik GLB, więc do
wyświetlenia wystarcza serwer HA. Model służy do rozplanowania zwykłych gniazd.
**Double Wall Switch** ma dwie pozycje w **Edit → Home Assistant → Switch rocker**.
Wybierz **Left rocker** lub **Right rocker**, a potem przypisz `switch`, `light`
albo `input_boolean`. Oba klawisze mogą używać różnych encji tej samej domeny.

W Dashboardzie dotknięcie modelu lub jego etykiety otwiera wybór klawisza.
Każde sterowanie pokazuje własny odczyt HA i wysyła polecenie do wybranej encji.
Włączenie światła przez przypisany klawisz nie tworzy źródła światła na ścianie.
Położenie klawiszy w modelu jest statyczne, a stany są widoczne w panelu.

## Odbiór na Home Assistant

Projekt **HA3D TEST - Gniazdo i podwojny lacznik 2D**, ID `0b5ee2efefdd27cd`,
rewizja 5. Oba modele zamontowano z katalogu w 3D. Gniazdo wyświetla informację
o braku sterowania. Do lewego i prawego klawisza przypisano odpowiednio
`input_boolean.ha3d_test_rocker_left` i `input_boolean.ha3d_test_rocker_right`.
Panel zablokował ponowny wybór już zajętej encji dla drugiego klawisza.
Przełączono oba klawisze niezależnie, odświeżono Dashboard przy stanach Off/On
i potwierdzono oba kanały bezpośrednio w magazynie projektów. Oba pomocniki
wróciły do Off. Odbiór wykonano na pomocnikach i w przeglądarce Codex.

- 52 testy Bun, 271 asercji i 17 testów Python przeszło. Zakresowy TypeScript,
  Biome i budowa ZIP przeszły. Testy obejmują wymianę i usunięcie jednego kanału.
- Walidacja konfiguracji i restart Core przeszły. 466 plików instalacji zgodnych
  z ZIP. Wszystkie 19 wcześniejszych projektów zgodne ze świeżą kopią.
- Przełączanie w przeglądarce sprawdzono na `input_boolean`. Urządzenia fizyczne
  i obsługa dotykowa nie były częścią tej próby.

Zrzuty `edit-bindings.jpg` i `dashboard-rockers.jpg` są w `dist/ha3d-devices/local65/`.

## Paczka i cofnięcie wdrożenia

Paczka `dist/ha_3d_dashboard-v0.3.0-beta.28-local.65.zip` ma SHA256
`834d5e01cf6fa2f02e1bbb820596a3fb182c4bdbba1fd1a7c3fd87c89ac7347c`.
Build ID `7f50dd38c2b6fd58079463551f48f06c12493b597ca9a2d782505ab0c9604c2c`.

Kopia projektów, konfiguracji i siedmiu zaktualizowanych plików jest w
`dist/ha3d-devices/local65/ha-before/`. Instalacja dodała cztery pliki modeli
i miniatur oraz izolowany pakiet `ha3d_double_switch_test.yaml`.
Polecenie `python dist/ha3d-devices/local65/deploy.py rollback` przywraca
pliki local.64. Następnie trzeba ponownie uruchomić HA Core. Cofnięcie
zachowuje projekty, pliki nowych modeli i pomocniki testowe. Przed edycją
projektu z podwójnym łącznikiem trzeba wrócić do local.65 lub nowszej wersji,
bo edytor local.64 zapisuje jedno przypisanie na domenę.

Do zamknięcia 2D pozostały przycisk KNX i panel dotykowy.
