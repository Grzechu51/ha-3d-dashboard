# Asset Library 2B — rolety i żaluzje

## Local.42 — pierwsza para, 2026-10-25

Właściciel jawnie rozpoczął 2B po zamknięciu oświetlenia local.41.
Branch: `codex/ha3d-covers-2b`, baza: `c1c1e156`.
Status: **IN PROGRESS**, pierwsza para wdrożona na HA i gotowa do testów właściciela.
Kod modeli/ruchu: commit `c97ebdca`.

### Modele i obsługa

- Items → **Blinds & Shades**: Roller Blind oraz Venetian Blind.
- Oba modele 1.2 × 1.6 × 0.1 m, istniejący montaż `wall-side`, orientacja i Scale.
  Nie dodano nowego narzędzia ani automatycznego dopasowania do wymiarów okna.
- Malowane sloty: `body` oraz `fabric` / `slats`. Materiały bazowe i UV w metrach
  są zapisane w GLB; miniatury SVG mają przezroczyste tło.
- Autorskie modele: `scripts/author-ha3d-covers.ts`, źródło/licencja/hash w
  `apps/editor/public/ha3d-assets/v1/cover-provenance.json`. Roleta: 5388 B / 36
  trójkątów. Żaluzja: 9264 B / 408 trójkątów, 32 lamele ze współdzielonym meshem.
- Przypisanie encji przez istniejący panel Home Assistant; sterowanie Open/Close,
  Stop i pozycją, a gdy raportowany jest tilt — osobny suwak kąta lameli.
  Kontrolki respektują `supported_features`; unavailable wyłącza sterowanie.
- Ruchomy materiał/dolna listwa i lamele; nieruchoma obudowa. `coverMotion.durationMs`
  steruje wygładzaniem aktualizacji HA. Dla tych modeli nie stosuje się przesunięcia
  całego obiektu ani osi z konfiguracji ogólnego bindingu cover.

### Kontrakt stanu i renderowania

`current_position`: 0 = zamknięte, 100 = otwarte. Tilt ma niezależny odczyt
`current_tilt_position`; 0 oznacza zamknięte lamele, 100 poziome/otwarte.
To wizualna kalibracja modelu, a nie informacja o kącie konkretnego silnika.

Procenty w panelu i etykietach pochodzą wyłącznie z raportowanych liczb. Bez nich
stan open/closed ma umowną wizualizację krańcową, bez etykiety 0/100%.
Opening/closing bez pozycji nie wyznacza celu ani czasu dojazdu. Tilt nie jest
wyliczany z pozycji. Jeśli atrybut tilt znika, model zachowuje ostatnie znane
nachylenie. unknown/unavailable lub brak encji zamraża aktualną pozę, odrzuca stare
atrybuty i pozostaje jawnie nieznany w etykiecie. Pierwszy odczyt ustawia pozę
bez animacji od wymyślonego stanu początkowego.

Edit korzysta z ruchomych części źródłowego GLB, synchronizowanych do PlayCanvas.
Dashboard porusza tymi samymi nazwanymi częściami w skompilowanym GLB. Oba używają
`CoverAnimation` i `coverPartPose`; stan nie zmienia węzłów/sceny ani historii.
Renderer nie przebudowuje materiałów i cache światła dla samego ruchu części.
Nie dodano fizycznego modelowania zacienienia od poruszającej się osłony.

Semantyka modelu jest przenoszona w manifeście i walidowana względem assetu sceny.
Compiler version 4 wymusza ponowną konwersję starszych artefaktów i cache;
zapisane projekty oraz bindingi zachowują dotychczasowy schemat.
Zmiany należą do `apps/editor`; core/viewer nie otrzymują zależności HA.

### Weryfikacja

- **91 testów / 1320 asercji / 0 fail**, 13 plików: odczyt pozycji i tilt,
  granice/NaN/null, unknown/unavailable, brak predykcji ruchu, rzeczywiste GLB,
  wymiary/UV/sloty, wspólne transformacje Three/PlayCanvas, izolacja instancji,
  brak ruchu dla wyłączonego bindingu, zapis/reload, semantyka manifestu i cache.
- Test komponentu: spóźnione załadowanie modelu, aktualizacja HA, zmiana encji,
  usunięcie bindingu i przywrócenie autorskiej pozy. Brak wywołań usług HA.
- Zakresowy TypeScript i Biome 18 plików: PASS.
- Cztery bundle i lokalny ZIP: PASS. Bun na Windows wymagał wykonania builda
  poza sandboxem (`EPERM` dla katalogu roboczego); pozostało jego diagnostyczne
  ostrzeżenie `directory mismatch` oraz istniejąca uwaga JSX w rendererze wymiarów.
- Przeglądarka, syntetyczna scena lokalna: oba modele Dashboard/Edit,
  podnoszenie 0/50/100 i niezależny tilt. Dodano trzecią roletę z katalogu na ścianie,
  przypisano `cover.roller`, zapisano rev 3 i ponownie otwarto Dashboard.
  unavailable usuwa suwak/procent pozycji i wyłącza przyciski. Zmiany stanu bez
  przebudowy prezentacji Edit (6 → 6). 0 błędów JS i 0 usług HA.

Po korekcie właściciela wykonano również wdrożenie na rzeczywistym HA, kontrolę
konfiguracji w UI i restart Core. Zweryfikowano 434 pliki instalacji, w tym 84
niezmienione ikony przez HTTP. Oba wcześniejsze projekty pozostały niezmienione
(rewizje 201/278); dodano osobny projekt **HA3D TEST - Rolety i zaluzje 2B**, rev 3,
z dwoma modelami nad oknami i przypisaniami do testowych encji.
W późniejszej kontynuacji zastano rewizję 231 pierwszego projektu; właściciel
potwierdził własną równoległą edycję. Zachowano ten zapis, bez przywracania rewizji
201. Oba wcześniejsze projekty otwarto w Dashboard/Edit bez edytowania ich scen.

Odbiór na HA: roleta 0/100/50%, żaluzja 0/100/50%, niezależny tilt
100/35/65%, Stop, wyłączenie/włączenie dostępności i pełny reload Dashboardu.
Kliknięcie modelu otwiera natywny panel HA; z niego potwierdzono pozycję 75%
i tilt 25%. Sterowano wyłącznie pomocnikami testowymi, bez fizycznych napędów.

Testy sprawdzają trwałość transformacji i odrębne sloty; pełny odbiór Painting oraz
transformacji obu modeli przez UI, montażu na różnych stronach ściany, urządzeń
bez pozycji/tylko z tilt i urządzeń mobilnych pozostaje do wykonania.
To nie zamknięcie całego 2B.

### Encje do natychmiastowych testów

Pakiet `/config/packages/ha3d_covers_test.yaml` pochodzi z publicznego przykładu
[`examples/covers-test-package.yaml`](examples/covers-test-package.yaml).
Istniejące `homeassistant.packages` dołącza ten katalog; głównej konfiguracji
ani dotychczasowych automatyzacji nie zmieniano. Pakiet ma wyłącznie własne cele
`input_number.ha3d_test_*` i nie odwołuje się do fizycznych urządzeń.

| Encja | Zastosowanie |
|---|---|
| `cover.ha3d_test_roller_blind` | Roleta materiałowa: open/close/stop/position |
| `cover.ha3d_test_venetian_blind` | Żaluzja: pozycja i osobny tilt |
| `input_number.ha3d_test_roller_position` | Suwak pozycji rolety 0–100 |
| `input_number.ha3d_test_venetian_position` | Suwak pozycji żaluzji 0–100 |
| `input_number.ha3d_test_venetian_tilt` | Suwak kąta lameli 0–100 |
| `input_boolean.ha3d_test_covers_available` | ON = dostępne, OFF = unavailable |

To symulatory z natychmiastową zmianą stanu HA; interpolacja obrazu należy do HA3D.
Stop zachowuje bieżącą pozycję pomocnika. Pakiet ustawia po restarcie początkowo
35% pozycji obu osłon, 65% tilt i dostępność ON.

### Paczka i kontynuacja

Paczka: `dist/ha_3d_dashboard-v0.3.0-beta.28-local.42.zip`, 26 265 225 B.
SHA256: `dc2788f1e87038d226e8bcd679aa9ced4ad7514fd14e32926e61c9dcfe707b82`.
Build ID: `97272f980b72e46a8b9346dcce82d0b943215233938b556cb6e4def78543b6e5`.
Dowody lokalne: `dist/ha3d-covers/local42/` — testy, TypeScript, build, pakowanie,
syntetyczna scena i zapis odbiorowy. Nie są częścią commita.

Backup zainstalowanego local.41: `dist/ha3d-covers/local42/ha-before/`,
429 zweryfikowanych plików. Prywatna kopia projektów i konfiguracji jest wyłącznie
w ignorowanym katalogu dowodów; nic z niej nie trafia do commita.
Rollback: `python dist/ha3d-covers/local42/rollback-ha42.py`, następnie restart Core.
Przywraca runtime local.41, zachowując bieżące projekty, nowe GLB i pomocniki.
Stary runtime nie ma nowego zachowania części; rollback służy odzyskaniu działania,
nie odbiorowi rolet. Nie usuwa modeli ani nie odtwarza starego magazynu projektów.
Szczegóły: `ROLLBACK.txt`, `ha-deployment.json`, `ha-final-verification.json`
i `ha-browser-acceptance.json` w katalogu dowodów.

Następny krok: feedback właściciela z HA, następnie roleta zewnętrzna i żaluzja fasadowa;
zasłony/firana później w 2B. Bez push, PR, Actions i publicznego release.
Beta lock oraz wszystkie licencje/noty zachowane.

Właściciel polecił usunąć claude-mem i używać pamięci Codexa. Wtyczka została
odinstalowana, `features.memories = true` ustawiono w konfiguracji użytkownika.
Roadmapa i ten checkpoint pozostają źródłem stanu projektu.
Właściciel ustalił również, że kolejne checkpointy mają kończyć się działającym
wdrożeniem na jego HA i potrzebnymi encjami testowymi. Zasadę zapisano w `AGENTS.md`.

## Local.43 — stały rozstaw lameli, 2026-10-25

Właściciel zgłosił, że przy podnoszeniu maleje odstęp wszystkich lameli i zanika
czytelność ich otwarcia. W local.42 rozstaw był interpolowany jednocześnie dla
całej żaluzji; zgodność obu rendererów nie wykrywała tego wspólnego błędu ruchu.

Wisząca część zachowuje teraz autorski rozstaw 45 mm i kąt raportowany przez HA.
Dolna belka zbiera kolejne lamele od dołu w pakiet o rozstawie 4.5 mm. Tylko
zbierane lamele łagodnie składają się do poziomu; reszta nadal pokazuje niezależny
tilt. Pakiet mieści wszystkie 32 lamele pod obudową. Ten sam resolver pozy działa
w Edit i Dashboard, bez zmiany GLB, schematu sceny ani wersji kompilatora.

Weryfikacja lokalna: **16 testów / 13 427 asercji / 0 fail**, pięć plików.
Nowe regresje sprawdzają stałą szczelinę, zbieranie od dołu, niezależny tilt
wiszących lameli, pełny pakiet oraz ciągłość i kolejność przez cały zakres ruchu.
Zachowano testy rzeczywistych GLB, zgodności Three/PlayCanvas, izolacji bindingów
i cyklu życia komponentu. Zakresowy TypeScript, Biome, cztery bundle i ZIP: PASS.

Wdrożono na rzeczywistym HA po zweryfikowaniu kopii wszystkich 434 plików
local.42. Kontrola konfiguracji i restart Core: PASS. Frontend raportuje local.43.
Odbiór w osobnym projekcie testowym: stała kamera z przodu, pozycje 25/75% przy
tilt 100%, pozycja 50% z tilt 0/100%, skrajne 0/100%, powrót do 50%, Dashboard
i pełny reload. Wiszące szczeliny pozostają takie same, pakiet narasta od dołu;
przy pełnym podniesieniu wszystkie lamele mieszczą się pod obudową.
Sterowano wyłącznie `cover.ha3d_test_venetian_blind`. Instalacja po restarcie:
434 pliki zgodne, magazyn wszystkich trzech projektów bajtowo niezmieniony,
pomocniki i główna konfiguracja zachowane. Nie odtwarzano wcześniejszych rewizji.

Paczka: `dist/ha_3d_dashboard-v0.3.0-beta.28-local.43.zip`, 26 265 505 B.
SHA256: `5d4334d5774c83c5fca9832bbcc0fdb54479455c43186075303e7d2ff28cbe07`.
Build ID: `65792273aac7adf440dc94884e5a5c2f897b1db0bab32b1c7f5cc5a267bbe0fc`.
Dowody i prywatny backup local.42: `dist/ha3d-covers/local43/`.
Rollback: `python dist/ha3d-covers/local43/deploy-ha43.py rollback`, potem restart
Core. Przywraca runtime local.42, zachowując bieżące projekty i pomocniki;
przywraca też opisany błąd odstępów. Bez push, PR, Actions i release.

## Local.44 — osłony zewnętrzne, 2026-10-25

Kolejna mała partia 2B po akceptacji poprawki rozstawu: **Exterior Roller Shutter**
i **Facade Venetian Blind** w Items → Blinds & Shades. Oba modele mają wymiary
1.2 × 1.7 × 0.2 m, kasetę, nieruchome prowadnice, dolną belkę oraz osobne sloty
`body` i `slats`. Korzystają z dotychczasowego montażu `wall-side`, transformacji,
Painting, przypisania encji i zapisu sceny. Bez nowego narzędzia i schematu.

Roleta zewnętrzna ma 32 panele pancerza przesuwane ze stałym rozstawem do kasety.
Tylko fragment wchodzący do kasety jest skracany; schowane panele pozostają
zamaskowane jej obudową. Nie modeluje się fizycznego zwoju wewnątrz kasety.
Żaluzja fasadowa ma 20 lameli o głębokości 85 mm, stały rozstaw wiszący 70 mm
i pakiet o rozstawie 7 mm. Zbieranie od dołu oraz niezależny tilt korzystają
z tej samej funkcji co żaluzja wewnętrzna. Wspólne wymiary lameli są używane
przez generator GLB i runtime. Istniejące dwa GLB i miniatury pozostały niezmienione.

Nowe autorskie GLB: roleta 9264 B / 432 trójkąty; fasadowa 9508 B / 288 trójkątów.
Źródło, licencja, sloty i SHA256 w `cover-provenance.json`. Miniatury SVG mają
przezroczyste tło. Compiler version pozostaje 4; nowe assety trafiają do nowych
rewizji scen i tego samego kontraktu manifestu. Projekty nie wymagają migracji.

Weryfikacja: **31 testów / 14 754 asercje / 0 fail**, pięć plików. Rzeczywiste
GLB i ich wymiary/sloty, zapis node/config, manifest, zgodność części w Three
i PlayCanvas dla wszystkich czterech osłon, nieruchome prowadnice, izolacja
bindingów, brak wymyślanych procentów, stały rozstaw pancerza i lameli, chowanie
do kasety oraz niezależny tilt. Zakresowy TypeScript, Biome, cztery bundle i ZIP:
PASS. Nie powtarzano benchmarków oświetlenia ani pełnego odbioru mobilnego.

Pakiet testowy: [`examples/covers-exterior-test-package.yaml`](examples/covers-exterior-test-package.yaml),
wdrażany do `/config/packages/ha3d_covers_exterior_test.yaml` obok poprzedniego:

| Encja | Zastosowanie |
|---|---|
| `cover.ha3d_test_shutter_blind` | Roleta zewnętrzna: pozycja i open/close/stop |
| `cover.ha3d_test_facade_blind` | Żaluzja fasadowa: pozycja i niezależny tilt |
| `input_number.ha3d_test_shutter_position` | Pozycja rolety 0–100 |
| `input_number.ha3d_test_facade_position` | Pozycja żaluzji 0–100 |
| `input_number.ha3d_test_facade_tilt` | Kąt lameli 0–100 |
| `input_boolean.ha3d_test_exterior_covers_available` | ON = dostępne, OFF = unavailable |

Pakiet odwołuje się wyłącznie do własnych pomocników; symuluje pozycję od razu,
a interpolacja należy do HA3D. Po restarcie pozycje 35%, tilt 65%, dostępność ON.
Poprzednie pomocniki i główna konfiguracja pozostają bez zmian.

Odbiór na rzeczywistym HA po kontroli konfiguracji i restarcie Core: oba modele
zamontowano z katalogu na ścianie, ustawiono wysokość 0.65 m przez właściwości
i przypisano nowe encje. Projekt **HA3D TEST - Oslony zewnetrzne 2B**,
`0961b1d0baf8be88`, rev 10, pozostaje gotowy do użycia. Roleta: Close/Open,
0/100/50% i Stop; fasadowa: 0/100/50%, tilt 0/100%, pełny pakiet i stały rozstaw.
Dashboard, kliknięcie modelu → natywne sterowanie HA oraz pełny reload: PASS,
0 błędów HA3D po reloadzie. Na koniec obie pozycje 50%, tilt fasadowej 100%.
Sterowano wyłącznie nowymi pomocnikami testowymi.

Po odbiorze zweryfikowano 438 plików instalacji. Trzy wcześniejsze projekty są
identyczne z aktualnym backupem: rewizje 244/278/3. Rewizję 244 właściciela
zachowano, nie przywracano starszej 231. W magazynie są teraz cztery projekty.
Pełne Painting/transformacje osłon przez UI, pozostałe strony ściany, warianty
bez pozycji/tylko z tilt i odbiór mobilny pozostają do wykonania przed zamknięciem 2B.

Paczka: `dist/ha_3d_dashboard-v0.3.0-beta.28-local.44.zip`, 26 270 958 B.
SHA256: `80e3f9b151d759bf2883e89874ca2aeaddd702f35294ac672949588fbed508fb`.
Build ID: `6a5edb132f49dc1021eaff098ee20e910a98ea68e4bdfdcf51dbc8703b992f2a`.
Dowody i prywatny backup wszystkich 434 plików local.43:
`dist/ha3d-covers/local44/`. Rollback:
`python dist/ha3d-covers/local44/deploy-ha44.py rollback`, potem restart Core.
Zachowuje bieżące projekty, nowe modele i pomocniki. Runtime local.43 nie animuje
nowych osłon; to powrót awaryjny, bez cofania zapisów właściciela.

2B pozostaje IN PROGRESS; następnie odbiór Painting/transformacji i zasłona,
opcjonalnie firana. Nie rozpoczynać 2C–2E.
Bez push, PR, Actions i release. Beta lock i licencje zachowane.
