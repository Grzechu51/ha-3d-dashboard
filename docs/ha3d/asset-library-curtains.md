# Asset Library 2B — zasłona, local.48, 2026-10-26

Branch: `codex/ha3d-covers-2b`, baza `390ccad9`. Etap 2B pozostaje IN PROGRESS.
Checkpoint obejmuje odbiór Painting/transformacji czterech wcześniejszych osłon
oraz pierwszą zasłonę, wdrożoną na rzeczywistym HA.

## Model i zachowanie

Items → **Blinds & Shades** zawiera **Curtain** (`ha3d-curtain`): dwie połówki
plisowanej tkaniny i nieruchomą szynę, 2.4 × 2.4 × 0.16 m. Montaż `wall-side`,
obrót, uchwyty wymiarów i zapis korzystają z istniejącego ItemNode. Osobne sloty
`body` i `fabric` pozwalają malować szynę i obie połówki tkaniny.

`current_position` 0 zamyka zasłonę pośrodku, 100 zbiera materiał przy obu bokach.
Wysokość tkaniny i głębokość plis nie zmieniają się podczas ruchu; szerokość każdej
połówki maleje do 16% szerokości zamkniętej. To stylizowane zbieranie, bez symulacji
fizyki tkaniny. Szerokość modelu dopasowuje rozpiętość obu połówek z zachowaniem
40 mm marginesu przy końcach szyny. Ruch ma osobne węzły podrzędne, więc nie cofa
dopasowania szerokości. Wysokość/głębokość nadal korzystają ze skali osi.

Zasłona używa dotychczasowych `CoverAnimation`, resolvera stanu i kontrolera HA:
interpolacja aktualizacji, brak wymyślonych procentów, zatrzymanie pozy przy
unknown/unavailable i wyłączenie sterowania. Tilt nie zmienia tkaniny.
Edit i Dashboard korzystają z tej samej funkcji pozy części. Nie dodano schematu,
narzędzia, osobnego silnika animacji ani zależności HA do core/viewer.
Compiler version pozostaje 5; nowy model trafia do nowej rewizji projektu.

Autorski `curtain-pleated.glb`: 37 848 B, 1556 trójkątów, 12 plis na połówkę,
UV w metrach i przezroczysta miniatura SVG. Źródło: `scripts/author-ha3d-covers.ts`;
licencja i SHA256 w `cover-provenance.json`. Cztery wcześniejsze GLB i miniatury
pozostają bajtowo niezmienione.

## Odbiór i poprawka Painting

Na local.46 sprawdzono przez UI osobne malowanie obudowy i tkaniny/lameli czterech
osłon, obrót 45°, skalę i pozycję, zapis oraz Dashboard po pełnym reloadzie.
Projekt **HA3D TEST - Wymiary modeli** ma rev 25; pozostałe projekty zachowano.

Robocza local.47 przeszła testy ruchu i wdrożenie, ale odbiór Painting wykazał,
że prawa połowa zasłony znika po nałożeniu materiału jednostronnego. Początkowy
GLB miał otwartą powierzchnię, a lustrzana połówka przeciwny kierunek trójkątów;
autorski materiał dwustronny maskował problem. Local.48 zamyka tkaninę grubością
2 mm i nadaje obu połówkom prawidłowe zewnętrzne powierzchnie. Nowy test promieni
z obu stron z materiałem FrontSide najpierw odtworzył błąd, potem przeszedł.
Nowy plik assetu omija cache roboczej wersji. Wymieniono wyłącznie roboczy model
w izolowanym projekcie testowym; nie migrowano projektów właściciela.

**31 testów / 15 835 asercji / 0 fail**, sześć plików: pięć rzeczywistych GLB,
sloty/wymiary, zapis, semantyka HA, zgodność Three/PlayCanvas, zachowanie po
zmianie szerokości i obrocie, niezależność instancji, późne ładowanie, zmiana
bindingu i jego usunięcie oraz widoczność pomalowanej tkaniny z obu stron.
Zakresowy TypeScript: 0 błędów na HEAD i w bieżących źródłach. Biome, cztery
bundle i ZIP: PASS. Build ponowiono po przejściowym Windows EPERM podczas rename;
pozostały zastane uwagi Bun `directory mismatch` i JSX w rendererze wymiarów.

## Odbiór na Home Assistant

Po backupie, kontroli konfiguracji i restarcie Core panel ładuje local.48.
Wszystkie **440 plików** instalacji zgodne z paczką, w tym 84 ikony przez HTTP.
Nowy pakiet [`curtain-test-package.yaml`](examples/curtain-test-package.yaml)
trafił do `/config/packages/ha3d_curtain_test.yaml`:

| Encja | Zastosowanie |
|---|---|
| `cover.ha3d_test_curtain` | Open/Close/Stop/Position zasłony |
| `input_number.ha3d_test_curtain_position` | Pozycja 0–100%, początkowo 50% |
| `input_boolean.ha3d_test_curtain_available` | ON = dostępna, OFF = unavailable |

Pakiet steruje wyłącznie własnym pomocnikiem; Stop zachowuje jego pozycję.
Główna konfiguracja i dwa wcześniejsze pakiety osłon pozostały niezmienione.

Projekt **HA3D TEST - Zaslona 2B**, `ffa33342ce3fa82d`, rev 13: montaż z katalogu,
pozycja 2.5/0.15/0.075 m, szerokość zmieniona do 2.88 m bez zmiany wysokości,
obrót 45° i powrót, binding, tkanina Teal i szyna Cream. Pozycje 0/50/100%, Stop,
unavailable i przywrócenie dostępności: PASS. Brak pozycji przy unavailable usuwa
suwak i procent, a Open/Close/Stop są wyłączone. Kliknięcie modelu w Dashboardzie
otwiera natywny panel HA; potwierdzono z niego pełne otwarcie. Pomocnik pozycji
ustawia 50%, a pełny reload zachowuje wygląd, wymiary i binding bez błędów JS.
Artefakt Dashboardu ma prawidłową rewizję i po 772 trójkąty każdej połówki.

Oba projekty właściciela otwierają się w Dashboard/Edit. Pięć wcześniejszych
projektów pozostaje bajtowo niezmienionych względem backupu przed local.48:
rewizje 257/278/3/10/25. Zmiany Painting w testowym projekcie wymiarów są jawnie
oddzielone od niezmienionych projektów właściciela. Nie sterowano urządzeniami
fizycznymi. Dowody i prywatne kopie pozostają wyłącznie w ignorowanym `dist/`.

## Paczka i rollback

Paczka: `dist/ha_3d_dashboard-v0.3.0-beta.28-local.48.zip`, **26 285 060 B**.
SHA256: `bf902e27ad900512ad91448efe392948fc8b42460302b7086d3dd6d113080e77`.
Build ID: `c623a0a39f86b23e910778d168af8c5c2beaa6fadf357e205efdbc3527e969dc`.

Dowody: `dist/ha3d-covers/local48/`; zachowany backup roboczej local.47 ma
440 plików. Backup ostatniej odebranej local.46 i kopia pięciu wcześniejszych
projektów: `dist/ha3d-covers/local47/`, 438 zweryfikowanych plików.
Powrót do ostatniego odebranego runtime:
`python dist/ha3d-covers/local48/rollback-to46.py`, następnie restart Core.
Zachowuje bieżące projekty, nowe assety i pomocniki; local.46 wyświetla zasłonę
statycznie i nie obsługuje jej nowego ruchu. Nie przywraca starszych rewizji scen.

Do dalszego 2B: feedback właściciela, opcjonalna firana, odbiór pozostałych stron
montażu i urządzeń bez pozycji/tylko z tilt oraz rzeczywistych urządzeń mobilnych.
Nie jest to zamknięcie całego 2B. Bez push, PR, Actions i release; beta lock,
licencja ewaluacyjna oraz noty Pascal/third-party pozostają zachowane.
