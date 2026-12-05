# Asset Library 2D — temperatura, zalanie i otwarcie

Wersja `0.3.0-beta.28-local.63`, gałąź `codex/ha3d-covers-2b`, baza `47bbf6d5`.
Zmiany local.53–63 są w drzewie roboczym. Wdrożenie dotyczy lokalnego HA.

W **Items → Electrical & Sensors** są trzy kolejne autorskie modele. Każdy
ma osobne sloty **Body** i **Panel**. Sumy ich GLB są w `devices-provenance.json`.

| Model | Montaż | Encja do przypisania w Edit → Home Assistant |
| --- | --- | --- |
| Temperature Sensor | Strona ściany | `sensor` klasy `temperature` |
| Water Leak Sensor | Podłoże | `binary_sensor` klasy `moisture` |
| Opening Contact Sensor | Strona ściany | `binary_sensor` klasy `door`, `window`, `opening` lub `garage_door` |

**View tools → Labels** pokazuje temperaturę wraz z jednostką zgłoszoną
przez HA oraz stany **Dry/Wet** i **Closed/Open**. Przy braku danych etykieta
pokazuje `unavailable` albo `unknown`. Dotknięcie etykiety otwiera szczegóły
encji. Kontaktron jest modelem do obserwacji stanu, z nieruchomą obudową
i magnesem w jednym obiekcie.

## Odbiór na Home Assistant

Projekt **HA3D TEST - Temperatura zalanie i otwarcie 2D**, ID
`d2fddac1bd49a531`, rewizja 5. Wszystkie modele wstawiono z katalogu,
a encje przypisano w edytorze. Filtr modelu zalania wykluczył encję klasy `window`.
Dashboard pokazał zmianę z 21,5 na 24,0 °C, **Dry → Wet** i **Closed → Open**.
Odczyty i położenia modeli zachowały się po pełnym przeładowaniu.
Potwierdzono `unavailable` dla wszystkich trzech encji i przywrócono ich
początkowe odczyty. Natywny dialog szczegółów kontaktronu się otworzył.
W konsoli wystąpiła próba ponownej rejestracji `lit-virtualizer` w skryptach
frontendu HA. Ten sam błąd wystąpił na natywnej stronie pomocników HA.

- 36 testów Bun i 162 asercje, zakresowy TypeScript, Biome i build przeszły.
- Walidacja konfiguracji HA i restart Core przeszły. 458 plików instalacji
  zgodnych z ZIP. Wszystkie 17 wcześniejszych projektów zgodne ze świeżą kopią.
- Próby wykonano w przeglądarce Codex na izolowanych encjach. Montaż odebrano
  w 3D, a sloty materiałów zweryfikowano w testach GLB.

Zrzuty `edit-binding.jpg`, `dashboard-live.jpg`, `dashboard-unavailable.jpg`
i `dashboard-final.jpg` są w `dist/ha3d-devices/local63/`.

## Paczka i cofnięcie wdrożenia

Paczka `dist/ha_3d_dashboard-v0.3.0-beta.28-local.63.zip` ma SHA256
`fce3f4a036ed089e7d50d37ca6ccaaf4b2a0f387223991fc17aabe3b8bd94f4c`.
Build ID `bcfbf52bfac2d63429922fde4a2eaa2d257e27d36d51ebd498b9a3bab08c5a4b`.

Kopia projektów, konfiguracji i pięciu zaktualizowanych plików jest w
`dist/ha3d-devices/local63/ha-before/`. Do instalacji dodano sześć plików
GLB i miniatur oraz izolowany pakiet `ha3d_sensors_test.yaml`.
Polecenie `python dist/ha3d-devices/local63/deploy.py rollback` przywraca
pliki local.62. Następnie trzeba ponownie uruchomić HA Core. Cofnięcie
zachowuje projekty, pliki modeli używanych przez nową scenę i pomocniki.

Następny fragment 2D obejmuje czujnik dymu i termostat.
