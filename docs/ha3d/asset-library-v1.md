# Asset Library v1 — 2A.1

2026-10-20. Plan nadrzędny: [ROADMAP](ROADMAP.md). Baza: local.32.
Branch: `codex/ha3d-asset-library-v1`. Checkpoint: **local.41, zakończenie oświetlenia
2A.2 i odbiór LED w 2D/3D**. Pierwotny odbiór local.33 oraz regresje opisano niżej.

## Kontrakt katalogu

Nie powstaje nowy system sceny ani drugi katalog. `lighting-assets.ts` zawiera
zwykłe `AssetInput`; `asset-library.ts` kuratoruje dotychczasowe `CATALOG_ITEMS`
i przekazuje je do istniejącego `ItemsPanel` z obsługiwaną już taksonomią funkcji.
`Edit → Items → Lighting` wybiera oprawę przez ten sam `activateCatalogItem`
i narzędzie `item`. Pozostałe kategorie i import własnego modelu pozostają dostępne.
Przy włączeniu taksonomii poprawiono istniejący lokalny search oraz respektowanie
`showSourceFilter`; to mechanizmy wspólnego panelu, nie oddzielny panel HA.

| ID | Model | Wymiary nominalne (m) | Montaż |
|---|---|---|---|
| `ha3d-led-strip` | LED Strip | 1.20 × .025 × .045 | sufit |
| `ha3d-wall-sconce` | Wall Sconce | .18 × .28 × .12 | ściana |
| `ha3d-wall-up-down` | Wall Sconce Up / Down | .12 × .26 × .13 | ściana |
| `recessed-light` | Downlight | .18 × .06 × .18 | wpuszczany sufit |
| `ha3d-ceiling-flush` | Ceiling Flush Light | .40 × .065 × .40 | sufit |
| `ceiling-lamp` | Pendant Light | .30 × .75 × .30 | sufit |
| `ha3d-ceiling-spot` | Ceiling Spot (2A.2) | .16 × .24 × .16 | sufit |
| `ha3d-floor-lamp` | Floor Lamp (2A.2) | .36 × 1.55 × .36 | podłoga |
| `ha3d-led-corner` | Corner LED (2A.2) | 1.20 × .025 × 1.20 | sufit |
| `ha3d-led-recessed` | Recessed LED (2A.2) | 1.20 × .06 × .06 | wpuszczany sufit |
| `ha3d-outdoor-bollard` | Outdoor Bollard (2A.2) | .18 × .80 × .18 | podłoże |
| `ha3d-outdoor-wall` | Outdoor Wall Light (2A.2) | .20 × .30 × .10 | ściana |
| `ha3d-led-under-cabinet` | Under Cabinet LED (2A.2) | .50 × .015 × .025 | spód wiszącej szafki |

Istniejące identyfikatory `recessed-light` i `ceiling-lamp` pozostają. Nowy wybór
z katalogu używa modelu HA3D; stare projekty mają własny kompletny `node.asset`
i zachowują poprzedni URL, rozmiary, materiały i zachowania. Nie ma migracji plików.

Jednostka GLB = metr, Y do góry. Oprawy zwykłe mają dół na Y=0 i środek X/Z;
sufitowe korzystają z istniejącego odsunięcia `−scaledHeight` w pozie montażowej.
Wpuszczane downlight i LED mają kołnierz pod Y=0 i korpus nad nim, zgodnie z `recessed`.
Ścienne mają tył na Z=0, przód w +Z i dół na Y=0; system `wall-side` stosuje
grubość ściany i stronę montażu. Skala instancji uwzględniana jest też w pozycji
emitera — poprawiono wspólny `buildManifest`, używany w Edit i kompilacji.

Modele są autorskimi, teksturami niezależnymi GLB z dwoma połączonymi siatkami:
`slot_body` = malowana obudowa, `ha3d_emitter` = stały dyfuzor. UV obudowy
projektowane w metrach. Painting zapisuje zwykłe `node.slots.body`; reset wraca
do autorskiego koloru. Nie maluje dyfuzora ani kopii innej oprawy.

`applyStylizedMaterials` wybiera na obiekcie z oznaczonym dyfuzorem tylko materiał
`ha3d_emitter` jako odbiorcę emisji. Modele bez tego oznaczenia zachowują bieżące
zachowanie. To samo oznaczenie przechodzi przez materiał edytora i eksport GLB.

## Wspólne światło i powiązania HA

Wszystkie modele deklarują `interactive.effects[kind=light]`. Istniejące bindingi
HA są w sidecarze `ha_config.bindings`, a nie w domenowej geometrii.
`normalizePreviewLight` obsługuje ON/OFF, brightness, RGB/RGBW i temperaturę
barwową; aktywny `color_mode=color_temp` ma pierwszeństwo przed zachowanym RGB.
Unknown/unavailable nie włącza światła. Możliwości zależą od faktycznej encji.

`buildManifest → PreviewLighting → SurfaceResponse` pozostaje wspólną ścieżką
obu widoków. Każda oprawa ma jeden emiter, bez dynamicznej shadow mapy. LED
ma ciągłą siatkę dyfuzora, bez szeregu źródeł. Modele LED: liniowy 24,
narożny 48 i wpuszczany 36 trójkątów łącznie z obudową.
Wskaźniki i lokalne plamy nadal korzystają z istniejącego systemu okluzji/cache;
aktualizacja stanu nie przebudowuje geometrii sceny.

**Granica pierwotnego 2A.1 (local.33):** Surface Response był lokalną odpowiedzią punktową,
także dla LED i oprawy góra/dół. Nie jest fotometrią linii ani profilami IES;
dyfuzory są poprawnie rozdzielone i ciągłe, ale nie dodano kierunkowych stożków.
Nie dodano RGBWW, nowych kontrolek temperatury ani osobnych silników opraw.
Wymiary/kolor używają już dostępnych paneli Scale/Painting; brak osobnego selektora
wariantów. Kolejne warianty należą do 2A.2 po akceptacji fundamentu.

## Minimalny kontrakt ruchomych części dla 2B/2C

Repo ma już `RecipeSchema` v2, `parts`, `joints`, `placeParts`,
`EvaluatedMotion` i `ProceduralMotionController`. Nie dodawać konkurencyjnego
frameworka. Ruchoma część ma stałe `part.id`, opcjonalne `parent/frame`, a joint:

```json
{
  "child": "sash",
  "kind": "revolute",
  "origin": [0, 0, 0],
  "axis": [0, 1, 0],
  "rest": 0,
  "open": 1.57,
  "range": [0, 1.57],
  "duration": 0.45,
  "easing": "smooth"
}
```

To fragment istniejącej receptury v2, nie nowa struktura projektu. `origin`
to pivot w ramie części, `child` wybiera ruchomą geometrię, `rest` pozycję
początkową, `range` ogranicza transformację; `revolute` ma radiany, `prismatic`
metry. Źródło HA pozostaje istniejącym bindingiem obiektu i odczytem stanu,
bez utrwalania snapshotów stanów. W 2B potrzebny będzie adapter liczbowej pozycji
na ten sam oceniony transform (obecny kontroler przyjmuje cele boolowskie).
Rozdzielić kanał podnoszenia i obrotu lameli. Pozycję 0–100 mapować tylko gdy
raportowana; kontaktron mapuje wyłącznie closed/open, unavailable = brak nowego celu.
Interpolacja dotyczy prezentacji w granicach jointu, nigdy per-frame `useScene`.
Nie implementowano w 2A.1 animacji rolet ani okien.

## Pochodzenie i biblioteki zewnętrzne

Sprawdzono 2026-10-20:

- [Kenney Furniture Kit](https://kenney.nl/assets/furniture-kit): 140 modeli,
  strona konkretnego pakietu wskazuje CC0; dobry kandydat na proste wyposażenie.
- [Quaternius Ultimate House Interior](https://quaternius.com/packs/ultimatehomeinterior.html):
  123 modele, FBX/OBJ/Blend, ta konkretna strona wskazuje CC0. Przydatny na wnętrza,
  drzwi/okna; wymaga przeglądu pivotów, materiałów i eksportu do GLB. Nie rozszerzać
  tego ustalenia na inne pakiety i płatne Source kits.
- [Poly Pizza](https://poly.pizza/): wyszukiwarka low poly; źródła i autorzy są różni.
  Nie wybrano modelu z potwierdzoną konkretną licencją do 2A.1. Nie importować na
  podstawie samej obecności w katalogu; zachować autora/licencję danego modelu.
- [Poly Haven models](https://polyhaven.com/models) i
  [licencja assetów](https://polyhaven.com/license): CC0, dopuszczona redystrybucja
  assetów; ocena przydatności: modele bardziej realistyczne mogą wymagać redukcji
  tekstur/geometrii i dopasowania do Soft Premium. Renderów podglądowych i treści
  witryny nie traktować jak assetów CC0.

Biblioteka nie dołącza żadnego zewnętrznego modelu. Dwanaście GLB i miniatury SVG tworzy
`scripts/author-ha3d-lighting.ts`; źródło, licencja ewaluacyjna, SHA256, rozmiar
i liczba trójkątów każdego GLB zapisują się w
`apps/editor/public/ha3d-assets/v1/provenance.json`. Licencja HA3D nie zmienia
licencji Pascal ani innych dotychczasowych assetów.

Dodawanie następnego modelu: sprawdzić prawa → przygotować skalę/pivot i sloty →
dodać zwykły AssetInput → sprawdzić montaż/zapis/kolor/HA w obu widokach →
uzupełnić provenance. Assety wersjonowane w URL; zmieniony publiczny asset
otrzymuje nową ścieżkę, żeby nie podmieniać zapisanych projektów.

## Weryfikacja i checkpoint

- 14 testów / 317 asercji / 0 fail: sześć GLB i ich wymiary, sloty, zgodność
  edytora/eksportu, zachowanie historycznych ID/URL, serializacja transformacji,
  malowania i zachowań, skalowane emitery, adapter stanów oraz regresje kolorów.
- Zakresowy TypeScript (katalog, compiler, wspólne materiały i panel Items),
  Biome siedmiu plików oraz build trzech bundli: PASS. Pozostały istniejące
  ostrzeżenia Bun o directory mismatch i JSX key po spreadzie.
- Rzeczywiste kliknięcia w produkcyjnym module na syntetycznej scenie: wyszukanie
  kinkietów; montaż kinkietu na ścianie i LED na suficie; obrót 45°, wysokość
  1.60 m i skala 1.25 kinkietu; Painting `body=library:preset-cream`; przypisanie
  encji do obu nowych obiektów; zapis do rev10, automatyczna konwersja i pełny
  reload. Pozostało 8 opraw i 8 bindingów; transformacje i kolor zachowane.
- HA ON/OFF, dim, RGB/RGBW, CCT i unknown/unavailable: targeted tests i zmiany
  stanów atrapy. Osobny test pikseli ukrywa emisję/wskaźniki i potwierdza reakcję
  samych powierzchni. W całym cyklu cache generation = 1; 0 komend rzeczywistego HA,
  0 wywołań usług nawet w atrapie i 0 błędów JS w końcowym odbiorze.
- Krótki test 18 opraw / Medium / 1280×664 / WebGL2 na Windows, RTX 3070 Ti:
  164.6 FPS, P95 6.2 ms, 49 draw calls i około 7.1 MB alokacji według silnika
  (nie pomiar VRAM). 0 dynamicznych shadow maps. To test bazowy, nie odbiór
  tabletu/telefonu; nie powtarzano testu 100 lamp ani pełnego zestawu V2.
- Dowody poza Git: `dist/ha3d-assets/local33/`: `editor.jpg`, `dashboard.jpg`,
  `dashboard-rgb.jpg`, `reload-*-audit.json`, `saved-project.json`, `acceptance-base.json`
  i `acceptance-many.json`. Scena jest syntetyczna. Nie wdrażano do rzeczywistego HA.

Paczka: `dist/ha_3d_dashboard-v0.3.0-beta.28-local.33.zip`, 26 217 818 B,
414 wpisów. SHA256:
`454a92259e4cbf817cf65cb96064c40500894c0b20cdf3f1d282a4603574feba`.
Build ID: `98ae0bd20a5cd0882beb8fec3aee0e4a1af2d853c1b53103c77d92e5d6c2d945`.
CRC, zgodność bajtowa bundli i 14 plików assetów, licencje/beta lock, brak
prywatnych scen oraz niezmienność 32 starszych ZIP-ów: PASS.

Rollback: zachowana paczka local.32 oraz kopia stanu wyjściowego w
`dist/ha3d-assets/local33/baseline-working-files.zip` i `baseline.patch`.
Przy ewentualnej instalacji wrócić do runtime local.32, zachowując aktualny
magazyn projektów. Stare projekty działają; nowo dodane URL-e biblioteki wymagają
local.33, więc należy zachować ich pliki, jeżeli projekt ich używa.

Lokalny commit źródeł ma tytuł `feat(ha3d): checkpoint asset library 2A.1`.
Obejmuje również istniejące, wcześniej niezatwierdzone źródła local.25–32,
od których zależy wspólny PlayCanvas Edit/Dashboard. Wygenerowane bundle,
lokalne pomiary, prywatne dane i runnery nie trafiają do commitu.
`git diff --check` źródeł: PASS; wygenerowany bundle zawiera whitespace w
shaderach zależności i pozostaje poza stagingiem zgodnie z instrukcją.

**CI: nie uruchamiano. Bez push, PR, merge, Actions i release. STOP po 2A.1;
2A.2 dopiero po akceptacji właściciela.**

## Regresje i wdrożenie local.34 — 2026-10-22

Po zgłoszeniu brakujących ikon, jasnego tła nowych miniatur i błędu
`Non-finite position: geometry_0` sprawdzono instalację bezpośrednio na HA.
Brakowało katalogu `frontend/icons`. Build panelu odtwarza teraz komplet
`icons`, `material` i `ha3d-assets`, więc skopiowanie zbudowanego frontendu
nie pomija zasobów dodawanych wcześniej dopiero przez packager. ZIP nadal
pobiera ikony i materiały z ich źródeł; pomija ich zbudowane kopie przy
zbieraniu plików integracji, aby nie tworzyć podwójnych wpisów.

Generator sześciu SVG nie rysuje już beżowego prostokąta i podłoża. Katalog
używa rewizji miniatur `?v=2`, aby odświeżyć zapisane w cache obrazy. GLB,
identyfikatory, zapisane transformacje i modele istniejących projektów nie zmieniły się.

Błąd projektu był fałszywym alarmem walidatora. Model katalogowy używa
interleaved position i spakowanego RGBA w jednym buforze. Sprawdzanie całego
`attribute.array` interpretowało bajty koloru jako liczby zmiennoprzecinkowe.
Walidacja czyta teraz tylko komponenty danego atrybutu przez `getComponent`.
Prawdziwe NaN w position/normal/uv/uv1 nadal blokują eksport, a komunikat
zawiera typ, etykietę i identyfikator obiektu sceny. Nie naprawiano ani nie
nadpisywano JSON projektów.

Weryfikacja local.34:

- 13 testów / 291 asercji / 0 fail, w tym interleaved RGBA, rzeczywiste NaN,
  istniejący katalog, sloty, transformacje, adapter HA i wspólna prezentacja.
- Zakresowy TypeScript, Biome pięciu plików, build trzech bundli i kontrola
  ZIP: PASS. Zachowano istniejące ostrzeżenia Bun opisane przy local.33.
- Oba istniejące projekty przeszły lokalną kompilację swoich kopii, następnie
  otwarcie Dashboard i Edit na rzeczywistym HA. Brak błędów JS w odbiorze.
- Wszystkie 84 ikony sprawdzono przez HTTP względem bajtów źródeł; w panelu
  Lighting 25 obrazków interfejsu/miniatur załadowało się poprawnie.
  Widok Furniture potwierdził wspólne tło nowych i starych miniatur.
- Pełny ZIP rozpakowano terminalem HA po błędzie dostępu SMB do nowego katalogu.
  Sumy SHA256 wszystkich 414 plików na HA: PASS. Aktywacja przez `ha core restart`.
- Kopia runtime i magazynu projektów powstała przed wdrożeniem. Magazyn był
  bajtowo niezmieniony po instalacji i odbiorze. Nie wywoływano usług urządzeń.

Paczka: `dist/ha_3d_dashboard-v0.3.0-beta.28-local.34.zip`, 26 217 462 B,
414 wpisów. SHA256:
`9ba0a7fb334a0912f01fd520814a2d80d4555e84ec66c2c730a39c3b70415574`.
Build ID: `270692e71cb4708bd0feb8b3270d0570c75708643f0512e93368464e66a5fc8a`.

Dowody i prywatne kopie wyłącznie poza Git: `dist/ha3d-regressions/local34/`.
Screenshoty: `ha-lighting-fixed.jpg`, `ha-library-fixed.jpg`,
`ha-project-0-dashboard.jpg`, `ha-project-1-dashboard.jpg`. Rollback runtime:
`ha-before/`; zachować bieżący magazyn projektów i dostępne zasoby katalogu.
Nie nadpisano paczki local.33. Lokalny commit:
`fix(ha3d): restore assets and validate interleaved geometry`.

To odbiór zgłoszonych regresji na desktopie, bez ponawiania pełnej macierzy
oświetlenia i testów mobilnych. CI, push, PR i release nie uruchamiano.
2A.2 pozostaje wstrzymane do akceptacji właściciela.

## Światło i zacięcia edycji — local.35, 2026-10-22

Zgłoszenie: niektóre lampy nie świecą, LED jest zbyt słaby, dodawanie okien
i urządzeń powoduje duże pauzy. Na kopiach bieżących projektów odtworzono
dwa kinkiety bez odpowiedzi powierzchni poza strefami oraz projekt bez żadnych
stref, w którym cały efekt na podłodze był pomijany. Poprawka korzysta z rzeczywistej
geometrii płyt jako odbiorcy również poza opisanymi pokojami. Zachowuje
kondygnacje, otwory, testy okluzji i pierwszeństwo istniejących masek pokoi.
Nie dopisuje stref ani innych danych do projektu. Dalsze obszary podłoża są
odrzucane przed zagęszczaniem siatki; nie powstaje odpowiedź poza płytami.

LED ma kalibrację odpowiedzi powierzchni ×3 względem poprzedniej wartości;
emiter nadal jest jeden. Pole `intensityCandela` pozostaje kalibracją prezentacji,
nie wynikiem pomiaru fotometrycznego. Dedykowany `ha3d_emitter` ma jaśniejszą
emisję, bez rozjaśniania obudowy. Brightness, kolory, OFF i unavailable nadal
korzystają ze wspólnego adaptera HA; stare oprawy zachowują swoją kalibrację.

Obliczenia próbek i wag okluzji były synchroniczne i blokowały edycję na setki
milisekund. `ha3d-response-worker.js` liczy cache poza głównym wątkiem. Gotowe
bufory są przekazywane z przeniesieniem własności. Nowe żądania zastępują
oczekujące; przestarzały wynik nie nadpisuje nowszej geometrii. Zmiana stanu HA
korzysta z gotowych wag, a unmount kończy worker. Nie dodano drugiego silnika
światła ani dynamicznych shadow maps. Worker jest wymaganym zasobem paczki
i częścią tożsamości builda.

Materiał może być współdzielony przez zgodne części jednego obiektu; różne lampy
zachowują niezależną emisję. Poprzednie materiały są zwalniane po pierwszej klatce
ich zamienników, aby zachować warianty shaderów. Diagnostyka canvasu rozdziela
czas synchronizacji geometrii, prezentacji i wysłania renderu.

Odbiór lokalny na kopiach projektów, syntetyczne stany ON i brak usług HA:

- Obie sceny: 9/9 istniejących emiterów z niezerową odpowiedzią powierzchni.
  Dwa kinkiety wcześniej miały 0 próbek; teraz mają odpowiednio 2155 i 3770.
  Maksymalna waga LED zmieniła się z 0.361 na 1.083 przy tych samych ustawieniach.
- Porównywalne nagrania dodania jednego okna, Windows / WebGL2 / Medium:
  local.34 40.0 s, P95 12.1 ms, maks. 533.4 ms; local.35 41.5 s,
  P95 6.2 ms, maks. 133.3 ms. To test jednego scenariusza, nie gwarancja FPS
  na innych urządzeniach. Krótsze pauzy CSG/synchronizacji i materiałów nadal występują.
  Wgranie gotowego cache w głównym wątku zajmowało około 15–24 ms;
  koszt obliczeń w workerze nadal wynosi setki milisekund.
- 86 testów / 3983 asercje / 0 fail; zakresowy TypeScript, Biome i cztery bundle:
  PASS. Testy obejmują brak/częściowe strefy, ściany i kondygnacje, ograniczanie
  zagęszczania, transfer buforów, kalibrację LED oraz niezależność materiałów lamp.
- Bun na Windows dwukrotnie odrzucił nadpisanie bundla (`EUNKNOWN`). Ten sam
  skrypt uruchomiony przez `node --experimental-strip-types` zbudował paczkę;
  same bundle nadal kompiluje Bun. Nie zmieniono zależności ani workflow CI.

Paczka: `dist/ha_3d_dashboard-v0.3.0-beta.28-local.35.zip`, 26 227 257 B,
415 wpisów. SHA256:
`a078d49e4c7ceeab70c29fed4479079426f52fc4951f37cbdb1574a4f78b1c39`.
Build ID: `75f14ff9b80a34e6931c668df38a0ece09b99b70e663a60974f5e0db402ccd6e`.
Kopia integracji i projektów oraz pomiary tylko w ignorowanym
`dist/ha3d-lighting-performance/local35/`. Rollback: runtime local.34 z `ha-before/`
lub zachowana paczka local.34; zachować aktualny magazyn projektów.

415 sum plików po instalacji na HA: PASS; magazyn projektów bajtowo niezmieniony.
Aktywacja przez restart HA Core. Końcowy odbiór na HA 2026-10-23: obie sceny
otwierają się w Dashboard i Edit. Każda ma 9/9 aktywnych rzeczywistych źródeł,
`unsupportedSources=0`, gotowy cache i brak błędów workera. Instalacja cache
w Edit: 19.2 ms oraz 16.3 ms; obliczenia workera: 339.5 ms oraz 520.5 ms.
24/24 obrazy katalogu Lighting załadowane, 0 błędów JS. Bez edycji projektów
i wywołań usług urządzeń; magazyn nadal bajtowo zgodny z kopią sprzed instalacji.
Dowody w tym samym katalogu lokalnym: `ha-acceptance-2026-10-23.json`,
`ha-project-0-dashboard.jpg`, `ha-project-1-editor.jpg` i `ha-library-lighting.jpg`.
Lokalny commit: `fix(ha3d): restore unzoned lighting and reduce editing stalls`.
Bez push, PR, Actions i release. Nie rozpoczynano 2A.2 ani automatyki rolet.

## Liniowy LED, krawędzie światła i pierwsze warianty 2A.2 — local.36, 2026-10-23

Właściciel zgłosił nadal zbyt słaby LED, schodkowaną ciemną plamę przed domem
i polecił wykonać następny krok. Odtworzono plamę na tej samej kopii projektu.
Odbiór local.35 nie wykrył, że Dashboard mógł zachować starszą kalibrację w
artefakcie sceny. Sam numer/revizja projektu nie odróżniał wyników kompilatorów.

`SCENE_COMPILER_VERSION=2` jest wspólne dla eksportu, walidacji i klucza IndexedDB.
Starszy artefakt na HA lub w przeglądarce jest automatycznie przygotowywany ponownie.
Nie zmieniono formatu zapisanych projektów ani ich rewizji. Test obejmuje sceny
z brakującą/starszą wersją kompilatora, poprawne ponowne przygotowanie i brak zapisu projektu.

LED eksportuje jeden emiter z odcinkiem uwzględniającym długość, skalę i obrót.
Surface Response używa najbliższego punktu odcinka dla każdej próbki, również
w przechodzących przez odcinek strefach. Nie mnoży źródeł ani promieni per próbka.
Kalibracja LED wynosi 300 zamiast 150; emisja jego dyfuzora 3 zamiast 1.5.
Pozostałe oprawy zachowują kalibrację. To aproksymacja prezentacyjna, nie pomiar
lumenów ani całka fotometryczna linii. Stan HA nadal określa jasność, kolor i OFF.

Próbki współdzielą pozycje z tolerancją numeryczną; granice uwzględniają połączenia
trójkątów o różnej wielkości. Nie powstają sztuczne ciemne szwy wewnątrz podłogi.
Zablokowane próbki pozostają zerowe, a po stronie widocznej światło zanika na
odcinku 0.65 m. Usuwa to schodkowane odcięcie widoczne przed domem bez rozświetlania
obszarów za ścianą. Cache nadal powstaje w workerze; stany HA używają gotowych wag.

Pierwszy fragment 2A.2 to spot sufitowy i lampa stojąca. Zwykłe AssetInput/ItemNode,
dwa materiały, istniejący montaż i slot `body`, wspólne przypisania HA; bez nowego
narzędzia, schematu node ani silnika zachowań. Nowe autorskie GLB/SVG i provenance
w `v1/`; sześć wcześniejszych modeli/miniatur pozostało bajtowo niezmienionych.
Spot nadal korzysta z odpowiedzi punktowej, bez regulowanego stożka lub IES.
Pozostałe warianty 2A.2 oraz odbiór mobilny pozostają do wykonania.

Weryfikacja:

- 93 testy / 4280 asercji / 0 fail; zakresowy TypeScript, Biome i cztery bundle: PASS.
  Osiem GLB ma poprawne wymiary/pivoty/UV i rozdzielone obudowy/dyfuzory; wspólne
  testy obejmują adapter stanów, zapis transformacji i materiałów oraz emisję.
- Rzeczywiste kliknięcia na lokalnej kopii: montaż lampy na podłodze i spotu na
  suficie, powiązanie obu z atrapą encji, obrót lampy 45°, zapis i pełny reload.
  11/11 emiterów z niezerową odpowiedzią powierzchni, 0 usług HA i błędów JS.
- Porównanie tej samej kopii: LED ma 4688 oświetlonych próbek zamiast 2954;
  maksimum wagi 2.143 zamiast 0.361 w użytym wcześniej artefakcie. To dane wag,
  nie deklaracja wzrostu jasności obrazu ani lumenów. Screenshoty pokazują
  równą odpowiedź wzdłuż LED oraz łagodniejszą plamę przy elewacji.
- Obliczenia cache na scenie 9–11 lamp zajmowały około 0.5–1.0 s w workerze;
  instalacja w głównym wątku około 20–53 ms. Nie wykonano nowego benchmarku FPS
  ani pełnego testu 100 lamp; karty tła podlegają throttlingowi przeglądarki.
- Build nadpisujący plik po Bun ponownie zgłosił błąd Windows. Zapis oznaczonego
  bundla do pliku tymczasowego i rename zastąpił bezpośrednie nadpisywanie pliku;
  build uruchomiony przez Node zakończył się poprawnie. Bez zmian zależności/CI.

Paczka: `dist/ha_3d_dashboard-v0.3.0-beta.28-local.36.zip`, 26 240 598 B,
419 wpisów. SHA256:
`f2b14bc9d808071828f3a3e71a7e7d9f5cd12ec0e63e8ba6e40318ab1cde0da4`.
Build ID: `76fa301d0da9c865c9e65d02e6aa53084cd8d9f0f9b8104a5cbd6787a27a327c`.
419 sum plików po instalacji na HA: PASS; aktywacja przez restart HA Core.
W wygenerowanym artefakcie HA potwierdzono compilerVersion=2, LED `kind=line`,
kalibrację 300 i odcinek 5.88 m, przy niezmienionej rewizji projektu 176.
Oba rzeczywiste projekty otwierają się w Dashboard i Edit; po 9/9 aktywnych
źródeł z odpowiedzią powierzchni, cache gotowy i bez błędów workera.
Magazyn projektów po odbiorze pozostaje bajtowo zgodny z kopią sprzed wdrożenia.
21/21 obrazów katalogu Lighting załadowanych. Log karty zachował dwa wpisy
sprzed ponownego otwarcia panelu podczas restartu; po załadowaniu local.36 brak nowych błędów JS.

Dowody i prywatne kopie wyłącznie w ignorowanym `dist/ha3d-lighting-performance/local36/`:
`before-dashboard.jpg`, `after-dashboard.jpg`, `new-models-reload-audit.json`,
`ha-project-0-dashboard.jpg`, `ha-library-local36.jpg` i `ha-generated-artifact-audit.json`.
Rollback: zachowana paczka local.35 i jej runtime w `ha-before/`; zachować aktualny
magazyn projektów i pliki nowych modeli użytych od local.36. Nie nadpisano starych ZIP-ów.
Lokalny commit: `feat(ha3d): refine LED response and add lighting variants`.
Bez push, PR, Actions i release. Nie rozpoczynano rolet ani pozostałej automatyki.

## LED narożny i wpuszczany — local.37, 2026-10-23

Kolejny mały fragment 2A.2 po poleceniu kontynuacji planu: Corner LED i Recessed LED.
Oba są zwykłymi AssetInput/ItemNode w istniejącym Lighting. Narożny model ma
dwa połączone ramiona 1.2 m, środek X/Z i montaż pod sufitem. Wpuszczany używa
istniejącego `recessed`, z kołnierzem/dyfuzorem pod płaszczyzną i korpusem nad nią.
Nie dodano nowego narzędzia, systemu node, wiązań ani oddzielnego renderera.
GLB: odpowiednio 5460 B / 48 trójkątów i 4628 B / 36 trójkątów; dwa materiały,
slot `body`, metrowe UV i przezroczyste miniatury. Pochodzenie/licencja w provenance.
Wcześniejsze osiem GLB i ich SVG pozostało bajtowo niezmienionych.

`HA3D_LED_PATHS` opisuje punkty względem offsetu emitera, w częściach wymiarów
modelu. Compiler przelicza je na świat z aktualną skalą i obrotem instancji.
Pochodny manifest używa `path` z 2–3 punktami zamiast `segment`; compiler version 3
unieważnia wcześniejsze artefakty i cache. Nie ma migracji danych projektu ani
podtrzymywania konkurencyjnych reprezentacji. Stary liniowy LED zachowuje kształt
ścieżki i kalibrację local.36. Narożny ma jeden emiter i wspólny najbliższy punkt
na obu ramionach, bez świetlnej przekątnej. Obsługa stref/przycinanie siatki obejmuje
całą ścieżkę. Cache w workerze; nie dodano promieni per próbka ani shadow maps.
Jest to nadal aproksymacja Surface Response, bez fotometrii IES.

Weryfikacja:

- 96 testów / 4371 asercji / 0 fail; zakresowy TypeScript, Biome 13 plików,
  cztery bundle i ZIP: PASS. Dziesięć modeli przechodzi wymiary, pivoty, UV,
  sloty/dyfuzory, serializację kolorów/transformacji i wspólny adapter HA.
- Nowe testy: narożna ścieżka po obrocie i niejednolitej skali, brak skrótu
  po przekątnej, wsparcie stref przy obu ramionach i najwyżej jeden promień na próbkę.
- Kliknięcia w lokalnej kopii: montaż obu na suficie, przypisanie atrap encji,
  obrót narożnego o 45°, zapis do rev182 i pełny reload Dashboardu.
  11/11 emiterów z odpowiedzią powierzchni, cache gotowy, 0 błędów JS/usług HA.
  Worker 930.6 ms, instalacja cache 16.2 ms w tym odbiorze. Bez nowego benchmarku
  FPS, testu 100 lamp ani odbioru na urządzeniach mobilnych.
- LED podszafkowy pozostaje PLANNED. Obecne narzędzie nie zapewnia automatycznego
  mocowania do spodu szafki; nie zastąpiono go ręcznym offsetem ani innym modelem.
- Odbiór na rzeczywistym HA po restarcie Core: obie istniejące sceny otwierają
  Dashboard i Edit, po 9/9 aktywnych źródeł, gotowy cache bez błędów i 0 źródeł
  bez obsługi odpowiedzi. Instalacja cache w Edit: 14.2 i 20.6 ms; worker:
  494.8 i 631.5 ms. Artefakt pierwszej sceny ma compiler version 3 i zachowuje
  ścieżkę/kalibrację wcześniejszego LED. W katalogu oba nowe modele są dostępne,
  13/13 obrazów widoku wyszukiwania LED załadowanych, 0 błędów konsoli.

Paczka: `dist/ha_3d_dashboard-v0.3.0-beta.28-local.37.zip`, 26 245 828 B,
423 wpisy. SHA256:
`452a079fe88517cd8ba20352cbc2887814588cbe2f8a75bd0eeaf9f24c60e743`.
Build ID: `320196149d832bd2b83720e377adab8f271a26ab3a920918fff161e0660e705a`.
423 sumy zainstalowanych plików na HA: PASS; magazyn projektów bajtowo niezmieniony
po aktywacji i końcowym odbiorze obu scen. Kopia projektów, rollback local.36, pomiary i screenshoty tylko
w ignorowanym `dist/ha3d-lighting-performance/local37/`. Dowody:
`new-led-editor.jpg`, `new-led-dashboard-reload.jpg`, `new-led-reload-audit.json`,
`ha-library-local37.jpg`, `ha-library-audit.json`, `ha-project-*-editor.json`
i `ha-final-store-audit.json`.
Zachowano paczkę local.36. Przy rollbacku zachować magazyn projektów i nowe pliki
modeli, jeżeli zostały już użyte. Lokalny commit:
`feat(ha3d): add corner and recessed LED variants`.
Bez push, PR, Actions i release. Następna mała grupa: oprawy zewnętrzne w 2A.2.

## Oprawy zewnętrzne — local.38, 2026-10-24

Mały fragment 2A.2: Outdoor Bollard i Outdoor Wall Light w istniejącym Lighting.
Słupek ma wysokość 0.8 m, podstawę na Y=0 i montaż na podłożu. Kinkiet ma tył
na Z=0, przód w +Z i używa istniejącego `wall-side`, ze stroną i grubością ściany.
Nie zmieniono narzędzi, schematów node, renderera ani kompilatora oświetlenia.
Każdy model ma jeden emiter, wspólny adapter HA i Surface Response, slot `body`
oraz oddzielny `ha3d_emitter`. Obudowy zachowują metrowe UV, a miniatury SVG
nie mają tła. Pochodzenie i licencja w provenance; odpowiednio 5464 B / 48
trójkątów oraz 7152 B / 72 trójkąty. Wcześniejsze dziesięć GLB/SVG nie zmieniło bajtów.

Weryfikacja:

- 96 testów / 4423 asercje / 0 fail: rozszerzony parametryczny odbiór wszystkich
  dwunastu modeli, wymiary/pivoty, sloty/dyfuzory, serializacja transformacji
  i malowania, skalowane emitery oraz wspólny adapter OFF/brightness/RGB/RGBW/CCT.
  Zakresowy TypeScript, Biome trzech plików, cztery bundle i ZIP: PASS.
- Kliknięcia w lokalnej kopii: słupek na terenie, kinkiet na elewacji z rodzicem
  ściany i obrotem 180°, przypisanie atrap encji do obu modeli, zapis do rev181
  i pełny reload Dashboardu. 11/11 źródeł z niezerową odpowiedzią powierzchni,
  gotowy cache, 0 usług HA i błędów JS. Worker 627.6 ms, instalacja cache 10.9 ms.
  Nie powtarzano benchmarków ani odbioru mobilnego; światło pozostaje wspólną
  aproksymacją punktową bez fotometrii IES i nowych shadow maps.
- Instalacja na rzeczywistym HA: 427 plików zgodnych z paczką. SMB ukrywa
  katalog `icons`, mimo że pliki istnieją i są serwowane poprawnie. Po przerwaniu
  pierwszego zapisu dokończono pozostałe pliki; 84 niezmienione ikony pobrano
  do backupu i zweryfikowano bajtowo przez HTTP. Core zrestartowano po kontroli
  kompletnej instalacji. Nie zmieniano konfiguracji SMB ani zabezpieczeń.
- Odbiór po restarcie: oba istniejące projekty w Dashboard/Edit, 14 i 9 źródeł
  (4 i 2 aktywne zgodnie z rzeczywistymi stanami), gotowy cache i 0 nieobsługiwanych
  źródeł/błędów cache. Obie nowe miniatury katalogu załadowane. Brak błędów HA3D;
  log karty zawiera trzy ogólne wpisy HA z ekranu restartu, sprzed końcowego odbioru.
  Magazyn projektów bajtowo niezmieniony po instalacji, restarcie i odbiorze.
  Nie dodawano modeli do rzeczywistych projektów ani nie wywoływano usług urządzeń.

Paczka: `dist/ha_3d_dashboard-v0.3.0-beta.28-local.38.zip`, 26 250 996 B,
427 wpisów. SHA256:
`7cb7ea3b33568b7e714c90bf7d4429fbf9043ec4ecf21cb959a4071bc52ed6f3`.
Build ID: `e5bf6c05d544c807395424f521a9448d86acee21f5a9089fb058b9be39c1908b`.

Backup runtime local.37, magazyn projektów i dowody tylko w ignorowanym
`dist/ha3d-lighting-performance/local38/`: `ha-before/`, `ha-projects-before.json`,
`outdoor-reload-audit.json`, `outdoor-dashboard-reload.png`, `ha-outdoor-library.png`,
`ha-project-*-editor.json`, `ha-final-store-audit.json` i `deployment.json`.
Rollback: `python dist/ha3d-lighting-performance/local38/verify-deploy.py --rollback`,
następnie restart HA Core; instrukcja w `ROLLBACK.txt`. Zachowuje aktualny magazyn
projektów i nowe pliki modeli, jeżeli projekty zdążyły ich użyć. Paczka local.37
pozostaje niezmieniona. Lokalny commit: `feat(ha3d): add outdoor lighting fixtures`.
Bez buildów i prywatnych danych w commicie, bez push, PR, Actions i release.
Beta lock i licencje zachowane. STOP po tym checkpoincie; LED podszafkowy nadal
wymaga poprawnego mocowania do spodu szafki. Nie rozpoczęto rolet ani automatyki.

## LED pod szafką i światło przy ścianach — local.39, 2026-10-24

Właściciel polecił kontynuować 2A.2 oraz zgłosił odstęp światła od ścian przy
lampie stojącej w narożniku. Kolejny mały fragment to Under Cabinet LED w tym
samym Lighting, z autorskim GLB 3760 B / 24 trójkąty, slotem `body`, oddzielnym
dyfuzorem `ha3d_emitter`, metrowymi UV, przezroczystym SVG i provenance/licencją.
Wcześniejsze dwanaście GLB/SVG pozostało bajtowo niezmienionych.

`asset.attachTo=underside` rozszerza istniejący kontrakt powierzchni. Provider
szafki deklaruje rzeczywiste dno standardowego modułu wiszącego, uwzględniając
jego pozycję, obrót, boki, głębokość i cokół. Wspólny resolver ustawia górę LED
pod płytą; nie ma ręcznego offsetu wysokości szafki. Rodzicem jest cabinet.
Brak dna, moduł urządzenia, szafka stojąca i obrys wychodzący poza płytę odmawiają
montażu. Nie ma zastępczego montażu na podłodze ani obsługi spodów dowolnych GLB.
Narzędzie item używa tego resolvera podczas dodawania i przenoszenia; plan 2D
korzysta z tej samej logiki bez wymagania zarejestrowanej siatki. Zmiana zajętego
dna przenosi LED w pionie albo odmawia usunięcia/zmniejszenia płyty.

Wspólna odpowiedź lamp na podłodze nie stosuje już pasa wygaszania 0.8 m przy
obrysie pokoju. Zasłonięta próbka na granicy nie wymazuje całej widocznej komórki
obok ściany ani nie rozpoczyna dodatkowego szerokiego cienia. Wewnętrzne przeszkody
nadal mają miękką krawędź 0.65 m, a próbki za ścianą pozostają zablokowane.
Światło okien zachowuje dotychczasowe wygaszanie. Cache nadal liczy worker;
nie dodano shadow maps, odbiorców na pionowych ścianach ani fotometrii IES.

Weryfikacja:

- 182 testy / 5738 asercji / 0 fail w 21 plikach. Oprócz trzynastu modeli:
  rzeczywista geometria dna, skala LED, obrót/podniesienie szafki, zgodność 2D/3D,
  odmowa przekroczenia obrysu, brak płyty oraz utrzymanie/odmowa zmian hosta.
  Regresje blatów, półek, okluzji, narożników, bindingów i materiałów: PASS.
  Zakresowy TypeScript, Biome 16 plików, cztery bundle i ZIP: PASS.
- Odbiór w przeglądarce na izolowanej scenie: montaż pod wiszącym modułem,
  przypisanie syntetycznej encji, anulowanie i ponowne zatwierdzenie przenoszenia,
  zapis do rev9 oraz pełny reload Dashboardu. Parent cabinet, lokalne Y = −0.015 m,
  brak transient metadata, binding zachowany. 1/1 źródeł z odpowiedzią powierzchni,
  3072 oświetlone próbki, gotowy cache, 0 usług HA i błędów JS. Odbiór wykrył
  pętlę React przy ponownym publikowaniu kopii draftu jako źródła gestu i brak
  obsługi anulowania; obie poprawiono i sprawdzono przed paczką/wdrożeniem.
  Plan 2D sprawdzono testami danych; nie wykonano pełnego odbioru UI 2D.
- Ta sama kopia istniejącego projektu z włączoną wyłącznie narożną `floor-lamp`:
  local.38 344, local.39 592 oświetlone próbki; maksimum wagi 1.978 → 1.988.
  To poszerzenie kontaktu plamy z krawędzią podłogi, nie podbicie mocy lampy
  ani pomiar lumenów. Bez wywołań usług urządzeń i zmiany oryginalnego projektu.
- Po instalacji i restarcie Core: oba rzeczywiste projekty otwierają Dashboard/Edit,
  odpowiednio 14 i 9 źródeł (4 i 9 aktywnych w momentach odbioru), gotowy cache,
  0 nieobsługiwanych źródeł/błędów cache. Nowa miniatura na HA załadowana.
  W końcowym logu brak error; zachowano ostrzeżenia deprecacji, niezmienionego
  limitu pomocniczego podglądu Three i starej referencji `asset://` do rzutu.
  V2 przygotował wszystkie źródła. Nie modyfikowano tych wcześniejszych danych.
- 429 plików na HA zgodnych z ZIP; 84 niezmienione ikony przez HTTP, pozostałe
  przez SMB. Magazyn projektów bajtowo zgodny z backupem, rewizje 195 i 278
  zachowane. Bez dodawania modeli do rzeczywistych projektów i sterowania urządzeniami.
  Nie powtarzano benchmarku FPS/100 lamp ani odbioru mobilnego.

Paczka: `dist/ha_3d_dashboard-v0.3.0-beta.28-local.39.zip`, 26 257 516 B,
429 wpisów. SHA256:
`5a10815c2a80fd22ea062c35dd00b98a5c6d95caf1305e068b8044ea9ce57ae8`.
Build ID: `8d35a41a2070881bc07cfc178fa4c2f8c6959a7ecf84e929e84c9f6d80a2ee8a`.

Backup i prywatne dowody tylko w ignorowanym `dist/ha3d-lighting-performance/local39/`:
`ha-before/`, `ha-projects-before.json`, `corner-comparison.json`,
`corner-after-audit.json`, `under-cabinet-reload-audit.json`,
`under-cabinet-dashboard-reload.png`, `ha-under-cabinet-library.png`,
`ha-project-*-editor.json`, `ha-final-browser-log.json`, `ha-final-store-audit.json`
i `deployment.json`. Backup odpowiada wszystkim 427 plikom paczki local.38.

Rollback: `python dist/ha3d-lighting-performance/local39/verify-deploy.py --rollback`,
następnie restart Core; szczegóły w `ROLLBACK.txt`. Zachowuje aktualne projekty
i nowe pliki modeli. Istniejące projekty są zgodne z local.38. Jeżeli później
zapisano w nich montaż `underside`, skrypt odmówi cofnięcia: starszy frontend
nie zna tej rodziny montażu. Wtedy potrzebna jest korekta builda albo wcześniejsze
przeniesienie/usunięcie tych obiektów przez właściciela, nie podmiana magazynu
na starszy backup. Zachowano poprzednią paczkę. Lokalny commit:
`feat(ha3d): mount under-cabinet LED and fix light borders`.
Bez buildów i prywatnych danych w commicie, bez push, PR, Actions i release.
Beta lock i licencje zachowane. STOP po tym checkpoincie 2A.2; rolety i pozostała
automatyka pozostają PLANNED.

## Regresja poszarpanych granic światła — local.40, 2026-10-24

Właściciel zgłosił pogorszenie oświetlenia przy ścianach po wdrożeniu local.39.
Widok rzeczywistego HA potwierdził ostre „zęby” na podłodze wzdłuż ściany i duże
schodki plamy przed wejściem. Poprzedni odbiór zbyt mocno opierał się na liczbie
oświetlonych próbek i przeoczył wygląd całej granicy.

W trybie kontaktu przywrócono zerowe wagi na granicach siatki odbiorcy oraz
uwzględnianie wszystkich wykluczonych komórek we wspólnym wygładzaniu 0.65 m.
Usunięto wyjątek dla komórek dotykających brzegu, który odsłaniał ostre odcięcia.
Lampy nadal pomijają dodatkowe wygaszanie 0.8 m względem obrysu pokoju;
nie cofnięto poprawki jasności narożnika ani montażu LED pod szafką.
Nie zmieniono geometrii sceny, kalibracji emiterów, modeli, adaptera HA ani okien.
Światło pozostaje stylizowaną odpowiedzią na podłodze; brak nowych odbiorców ściennych.

Weryfikacja:

- Test regresji nie przechodzi na local.39 i przechodzi po poprawce: zerowa waga
  brzegu, płynna dodatnia waga w pobliżu i pełna waga dalej od krawędzi.
  Test narożnika i blokowania światła za ścianą pozostaje zielony.
  98 testów / 4678 asercji / 0 fail w 17 plikach, zakresowy TypeScript,
  Biome dwóch plików i cztery bundle: PASS. Nie powtarzano odbioru montażu,
  benchmarków ani testów urządzeń mobilnych, bo ta poprawka ich nie zmienia.
- Dwa lokalne widoki tej samej kopii: local.39 i local.40, identyczna kamera,
  rozdzielczość, noc/Medium i 14 syntetycznie włączonych źródeł. Sprawdzono cały
  pokój i teren przed elewacją. Granice są płynne, bez ostrych odcięć widocznych
  w local.39; cache gotowy, wszystkie źródła obsługiwane, 0 usług HA i błędów JS.
  Narożna lampa zachowuje 592 oświetlone próbki i maksimum wagi 1.988.
- Na rzeczywistym HA po restarcie Core: obie istniejące sceny w Dashboard/Edit,
  14 i 9 źródeł, gotowy cache, 0 nieobsługiwanych źródeł i błędów cache.
  Poprawiony widok ściany i wejścia zapisano w `ha-border-after.png`.
  429 plików instalacji zgodnych z ZIP, w tym 84 niezmienione ikony przez HTTP.
  Magazyn projektów bajtowo niezmieniony; rewizje 195 i 278 zachowane.
  Nie sterowano rzeczywistymi urządzeniami ani nie edytowano projektów.

Paczka: `dist/ha_3d_dashboard-v0.3.0-beta.28-local.40.zip`, 26 257 452 B,
429 wpisów. SHA256:
`c06cea66dc14c9f5490ad2ad7b9522d4237d7350154461c541526e91644266dd`.
Build ID: `480d0a74c58d24677f5fea04128386e881a2c059465cebd7a4e9d8740abebae9`.

Backup runtime local.39, snapshot projektów i dowody tylko w ignorowanym
`dist/ha3d-lighting-performance/local40/`: `ha-before/`, `ha-projects-before.json`,
`borders-before.png`, `borders-after.png`, `comparison.json`, `before-lighting.json`,
`after-lighting.json`, `ha-border-before.png`, `ha-border-after.png`,
`ha-project-*-editor.json`, `ha-final-store-audit.json` i `deployment.json`.
Rollback: `python dist/ha3d-lighting-performance/local40/verify-deploy.py --rollback`,
następnie restart HA Core. Zachowuje aktualne projekty i modele; local.39 obsługuje
montaż `underside`, ale przywraca również znaną regresję krawędzi. Starszy backup
local.38 i jego zabezpieczona instrukcja z checkpointu local.39 nadal dostępne.
Lokalny commit: `fix(ha3d): smooth receiver and shadow borders`.
Bez buildów/prywatnych danych w commicie, bez push, PR, Actions i release.
Beta lock i licencje zachowane. STOP po naprawie regresji 2A.2.

## Zamknięcie oświetlenia 2A.2 — local.41, 2026-10-25

Zakończono zakres wariantów oświetlenia: 13 modeli w istniejącym Lighting obejmuje
LED liniowy, narożny, wpuszczany i podszafkowy, spot, lampę stojącą oraz dwie oprawy
zewnętrzne. RGB/RGBW/CCT są możliwościami wspólnego adaptera rzeczywistej encji,
a rozmiar i kolor używają istniejących Scale/Painting. Nie dodano kolejnych kopii
modeli ani nowego silnika zachowań. GLB, miniatury, ikony i licencje z local.40
pozostają identyczne. Poprawka granic światła local.40 również pozostaje identyczna.

Odbiór ujawnił brak przełącznika istniejących widoków w pasku HA oraz błąd ruchu
planu w osadzonym panelu. Udostępniono 2D/3D/Split. Overlay odnajduje scenę SVG
w swoim Document/ShadowRoot, zamiast szukać poza panelem. Podczas katalogowego
montażu ustępuje narzędziu rejestru. Jawna orientacja nowego LED dociera do resolvera
przed utworzeniem podglądu i nie jest zastępowana poprzednią pozą. Ruch spodniej
oprawy czyści flagi robocze, zachowując autorskie metadane i rodzica cabinet.
Typ parametru montażu we wspólnym helperze pochodzi z `AssetInput`.

Weryfikacja:

- 220 testów / 5850 asercji / 0 fail w 23 plikach: modele i wspólny adapter,
  Surface Response, hosting, resize oraz interakcje planu. Nowe regresje sprawdzają
  orientację przed pierwszym podglądem i zatwierdzenie ruchu bez utraty montażu,
  autorskich metadanych ani pozostawienia `isTransient`. Zakresowy TypeScript
  obejmuje bezpośrednio zmienione komponenty i narzędzie; PASS. Biome bez błędów,
  zachowana wcześniejsza informacja o zależności `levelSignature` w toolbarze.
- Lokalna kopia z izolowaną szafką: dodanie LED w 2D, obrót 45°, przypisanie
  syntetycznej encji HA, zatwierdzenie ruchu i Esc, przełączenia 2D/3D/Split,
  skala 0.8 (długość 0.4 m), Painting `body=library:preset-cream` na osobnej
  instancji bez zmiany drugiej lampy. Zapis i pełny reload zachowują dane.
  Dashboard: 1/1 źródeł z odpowiedzią, gotowy cache, 0 nieobsługiwanych źródeł,
  błędów JS i wywołań usług. Nie sterowano rzeczywistymi urządzeniami.
- Paczka i backup zweryfikowane przed wdrożeniem. 429 wpisów, 84 ikony przez
  HTTP, reszta plików przez SMB; identyczne modele i materiały względem local.40.
  Przed wdrożeniem pobrano świeży snapshot projektów po zmianach właściciela:
  rewizje 201 i 278. Wcześniejszy snapshot odbioru zachowano osobno.
- Po restarcie Core oba projekty działają w Dashboard/Edit: 16 i 9 źródeł,
  wszystkie przygotowane, gotowy cache, 0 nieobsługiwanych źródeł i błędów cache.
  W głównym projekcie sprawdzono przełączniki 2D, Split i powrót do 3D.
  Nie edytowano scen. Magazyn projektów bajtowo niezmieniony względem świeżego
  backupu, SHA256 `c1dae3feb6ae11c0675c0732c8aad5ec81abad97675dd731e601be48c24e9e43`.
  Rewizje 201/278 zachowane. Log obejmuje wcześniejsze błędy strony ustawień
  podczas restartu oraz znane ostrzeżenia pomocniczego Three/starej referencji
  rzutu; brak nowego błędu HA3D. Dowody: `ha-project-*-dashboard.png`,
  `ha-project-*-editor.json`, `ha-project-0-plan.png`, `ha-final-browser-log.json`
  i `ha-final-store-audit.json` w tym samym ignorowanym katalogu.

Paczka: `dist/ha_3d_dashboard-v0.3.0-beta.28-local.41.zip`, 26 257 695 B,
429 wpisów. SHA256:
`6a6c9d7fec9f694b00055121ed28b477b588d2ddc699f5aab43f1c9053a6fdfb`.
Build ID: `174c332514db98293de350ea018a39ddcd91d49c880667ad9b0a4401b7d5abfe`.

Backup i dowody tylko w ignorowanym `dist/ha3d-lighting-performance/local41/`:
`ha-before/`, `ha-projects-before.json`, `ha-projects-before-2026-10-24.json`,
`under-led-acceptance.json`, `under-led-dashboard-reload.png`, `after-lighting.json`,
`tests.log`, `types.log`, `deployment.json` i `ROLLBACK.txt`.
Rollback: `python dist/ha3d-lighting-performance/local41/verify-deploy.py --rollback`,
następnie restart HA Core. Przywraca runtime local.40, zachowuje bieżące projekty
i modele. Nie przywraca starszego magazynu projektów.

Lokalny commit: `fix(ha3d): complete lighting placement acceptance`.
Bez buildów/prywatnych danych w commicie, bez push, PR, Actions i publicznego release.
Beta lock i licencje zachowane. Nie wykonano odbioru wszystkich narzędzi Foundation,
urządzeń mobilnych ani fotometrii IES. Światło nadal ma odbiorców podłogowych;
nie dodano oświetlania pionowych ścian. STOP po 2A.2; 2B–2E pozostają PLANNED.
