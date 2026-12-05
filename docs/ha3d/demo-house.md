# HA3D Demo — Dom z ogrodem

Projekt pokazowy do odbioru Spatial Workspace na Home Assistant.
Zawiera parter, piętro, schody, garaż, taras, podjazd i ogród. Po aktualizacji
sceny na local.93 model ma 129 węzłów, 45 egzemplarzy modeli katalogowych
HA3D oraz 54 przypisania do 41 różnych encji.

## Sterowanie

Otwórz **HA 3D → Projects → HA3D Demo — Dom z ogrodem**. W Dashboardzie
użyj listy urządzeń, żeby znaleźć sterowanie po nazwie. W Edit możesz
sprawdzić przypisania oraz osadzenie modeli na obu kondygnacjach.

W **Ustawienia → Urządzenia oraz usługi → Pomocnicy** wyszukaj `HA3D Demo`.
Pakiet obejmuje 48 pomocników skonfigurowanych w YAML i 40 encji
szablonowych. Wszystkie przypisania sceny mają prefiks `ha3d_demo_`.

| Co sprawdzić | Sterowanie w projekcie lub pomocnik |
| --- | --- |
| Lampa, jasność i podwójny łącznik | Lampa nad stołem i LED pod szafką są przypisane do osobnych klawiszy łącznika. |
| Osłony i bramy | Każda ma własną pozycję. Żaluzja w gabinecie i fasadowa mają też osobny suwak lameli. |
| Kontaktrony i alarmy | Pomocniki symulują drzwi i furtkę, rozwarcie, uchył i przesuw okna, ruch, dym, zalanie oraz deszcz. |
| Temperaturę i wilgotność gleby | Zmień pomocniki **Temperatura w domu** i **Wilgotność gleby**. |
| Klimatyzator, termostat i wentylację | Ustaw tryb, nastawę lub prędkość. Pomocniki **praca aktywna** symulują pracę klimatyzatora i termostatu. |
| KNX i panel ścienny | Naciśnięcie KNX zmienia stan listwy LED w salonie. Panel grupuje cztery encje. |
| Ogród | **Strefa ogrodu** włącza elektrozawór i dwa zraszacze. **Pompa nawadniania** ma własne sterowanie. |
| Utratę dostępności | Wyłącz pomocnik **Dostępność urządzeń**, sprawdź stan i włącz go ponownie. |

Zwykłe gniazdo pozostaje modelem statycznym. Zostały użyte istniejące
modele biblioteki oraz obsługiwane rodziny encji. Pomocniki symulują
polecenia i odczyty bez połączeń z fizycznymi urządzeniami.

## Odbiór w Home Assistant

HA zwrócił 88 encji demonstracyjnych. Potwierdzono ustawienie jasności,
pozycji i kąta lameli, zmianę stanu kontaktronu, prędkości wentylatora,
trybu i nastawy klimatyzatora, strefy nawadniania, przycisku KNX i symulację
utraconej dostępności. Po próbach przywrócono początkowe stany.

W Dashboardzie przełączono kinkiet i strefę nawadniania w obie strony.
W Edit otwarto drzewo sceny i wybrano piętro. Pierwsze wejście do Edit
zapisało standardową migrację materiałów i wysokość biegu schodów jako
rewizję 2. Po odświeżeniu projekt zachował 125 węzłów i wszystkie 54
przypisania. Konsola przeglądarki nie zgłosiła błędów sceny HA3D.

### Korekta montażu i bryły domu

Rewizja 3 ustawia piętro 3 m nad parterem i dopasowuje do niego schody.
Żaluzja fasadowa, roleta zewnętrzna i oprawa tarasowa są zwrócone na
zewnątrz od lica ścian. Podwójny łącznik jest zwrócony w stronę kuchni.
Segmenty bramy cofają się pod sufit garażu. Ścieżka i trawnik stykają
się krawędziami.

Odbiór na HA objął widok Dashboardu o szerokości 390 px, obie elewacje
z osłonami, pełne i częściowe otwarcie bramy oraz odświeżenie projektu.
W Edit potwierdzono brak dodatkowego przesunięcia piętra. Artefakt 3D
rewizji 3 ma poziomy na wysokościach 0 i 3 m. Powiązania encji i oba
pozostałe projekty są zgodne z kopią sprzed korekty.

Rewizja 8 domyka garaż i piętro osobnymi płaskimi dachami. Przenosi szafkę
spod kuchennego okna pod wewnętrzną ścianę oraz odsuwa biurko z krzesłem od
żaluzji w gabinecie. Wszystkie 54 przypisania zostały zachowane. Włącz
**Dashboard → View settings → Show roofs and ceilings**, aby obejrzeć
pełną bryłę domu. Wyłącz widoczność dachów, aby zajrzeć do wnętrza. Widok
z dachami sprawdzono na HA local.94 przy szerokości 390 px.

## Dane i przywracanie

Branch `codex/ha3d-covers-2b`, baza `47bbf6d5`, aktualny runtime `local.94`.
Źródło sceny, pakiet YAML i kopia sprzed zmiany są w `dist/ha3d-demo/`.
Projekt zapisano przez magazyn HA3D z normalną kontrolą rewizji.

Archiwum `.ha3d-demo-archive/20261125T091042Z` w konfiguracji HA zawiera
poprzedni projekt odbiorowy i 21 pakietów wycofanych z aktywnej konfiguracji.
Z rejestru HA wycofano 77 nieużywanych wpisów z tych pakietów. Oba wcześniejsze
projekty są identyczne z kopią. Plik startowy integracji ma oryginalną sumę.
Pozostały aktywne `ha3d_covers_test.yaml`, `ha3d_covers_exterior_test.yaml`
i `ha3d_devices_test.yaml`, z których korzystają dwa wcześniejsze projekty.
W razie przywracania poszczególne pakiety można przenieść z archiwum do
`packages/` i zweryfikować konfigurację przed restartem. Kopia całego
magazynu służy jako punkt odniesienia. Przy przywracaniu starej sceny
użyj jej zachowanego dokumentu jako osobnego projektu.

Kopia sprzed korekty bryły jest w `dist/ha3d-demo/layout-before/20261125T100015Z/`.
Aby cofnąć wyłącznie tę korektę, przygotuj zapis przez
`python -B dist/ha3d-demo/revise-layout.py stage --rollback-from dist/ha3d-demo/layout-before/20261125T100015Z/checkpoint.json`,
sprawdź konfigurację HA, uruchom ponownie Core i wykonaj
`python -B dist/ha3d-demo/revise-layout.py finish`. Cofnięcie wymaga tej
samej wersji sceny, żeby chronić późniejsze edycje.
