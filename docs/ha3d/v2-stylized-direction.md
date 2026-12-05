# HA3D V2 — stylized architectural direction

Audyt i pomiary: 2026-10-14; zamknięcie raportu: 2026-10-15. Baza: `c38c3f18`, V2-1 PlayCanvas/WebGL2. Branch: `codex/ha3d-v2-stylized-direction`. Implementacja lokalnego proof-of-direction: **FIXED**. Odbiór wizualny dla klienta: **PARTIAL**. Żywy HA, iPad/iPhone: **AWAITING REAL DEVICE TEST**. Brak blokera wymagającego decyzji architektonicznej.

## Co pozostaje z V2-1

Import niezmienionego prywatnego GLB i manifestu, semantyczne ID, walidacja projektu/rewizji/hash, obecne API HA i `fetchWithAuth`, adapter RGB/RGBW/CCT/brightness, kamera orbit/pan/zoom/Fit/top/iso/perspective/ortho, resize/disposal/context recovery oraz diagnostyka. V1 jest domyślny; Preview pozostaje świadomie wybierane przez `ha3d_v2=1`. Nie zmieniamy schematu projektu, przypisań, compiler geometrii ani bibliotek materiałów V1.

## Co przeszkadzało

V2-1 używał fizycznego światła 50 cd na emiter, ekspozycji z POC i zerowego ambient. Dawało to jasne wnętrza i bardzo ciemne nieoświetlone bryły. Tekstury, metalness i transmisja podkreślały fotorealistyczny charakter, bez właściwego IBL i kalibracji. Atlas 16 shadow lights rozwiązał wcześniejsze zanikanie, lecz pozostawiał budżet map cieni i nie odpowiadał nowemu celowi wielu punktów stanu.

## Materiały

Własne warianty materiałów tylko w runtime V2: matowe ściany ivory, ciepłe neutralne podłogi, spokojne szarości/sage wyposażenia i joinery, uproszczone szkło. Ograniczamy kontrast kolorów, metalness i połysk, pomijamy tekstury/normal maps oraz refrakcyjną kopię sceny. Geometria, transformacje i oryginalny artefakt pozostają zachowane. Po przypisaniu własnych wariantów nieużywane tekstury container asset są zwalniane. Pierwszy import nadal pobiera ten sam GLB i ma jego początkowy koszt.

## Wybrany model hybrydowy

**A:** jeden szeroki directional key bez mapy cienia + ambient; przewidywalne Day/Night z czytelną nocą i ograniczoną ekspozycją. To baza modelująca bryły, nie symulacja słońca ani GI.

**B:** każdy emiter zachowuje fizyczną pozycję. Oprawa ma subtelne emissive; dodatkowe małe punkty są jednym zbiorczym meshem. Lokalny miękki wpływ jest próbkowany na istniejącej geometrii podłóg i składany do jednego response mesh na pomieszczenie. To przestrzenny rozkład wokół konkretnej lampy, nie jednolity kolor pokoju. Sumowanie ma ograniczoną amplitudę, aby 100 nakładających się wkładów nie dawało nieograniczonej jasności.

Spadek wkładu zależy od odległości i kąta względem podłogi, z zasięgiem ograniczonym do 4 m. Nakładanie wkładów ma asymptotyczny limit alpha 0,32 Day / 0,50 Night. RGB/RGBW/CCT i brightness zmieniają kolor oraz amplitudę. To czytelna wizualizacja stanu, bez deklaracji zgodności z lumenami/luksami. Rzeczywiste pozycje nie są korygowane. Generator STRESS używa własnych kopii danych; wyłącznie testowy punkt bez wspieranej powierzchni może zostać przeniesiony nad wolną komórkę podłogi w tym samym pokoju.

**C:** widoczność source→surface jest liczona poza pętlą klatek przez BVH trójkątów strukturalnych z GLB: ściany, slabs, sufity/dachy, drzwi i nieprzezroczyste części okien. Pełne ściany blokują promienie. Wkład jest dodatkowo ograniczony do pomieszczenia i poziomu źródła. Mieszana komórka widoczności jest odrzucana, żeby interpolacja nie przenosiła energii na blokowaną stronę. Sam kolor, ON/OFF i brightness zmieniają bufory kolorów, nie maski widoczności.

Budżet jest jawny: **0 lokalnych real shadow lights, 0 shadow maps**, jedno światło bazowe. Wszystkie punkty pozostają w modelu, bez wyboru zależnego od kamery. Low/Medium/High/Ultra zmieniają DPR i maksymalną krawędź komórki odpowiednio 0,60 / 0,35 / 0,25 / 0,18 m. REAL zachowuje fizyczne emitery; STRESS ma 16 punktów, STRESS100 — 100, z jednoznacznym oznaczeniem dodatkowych źródeł testowych. Lampy testowe nie są zapisywane do HA.

Maski są przygotowywane przyrostowo: start REAL liczy sześć fizycznych źródeł. Przełączenie STRESS/STRESS100 przygotowuje brakujące wkłady, które zostają w cache. Pętla klatek nie liczy promieni ani buforów response. Aktualizacja stanu przelicza kolory zbiorczych meshów. Dom ma sześć response meshów i jeden mesh markerów zarówno dla sześciu, jak i stu lamp.

Zmiana geometrii lub pozycji źródła wymaga ponownego przygotowania masek. Jawne `invalidateGeometry`, `moveSource` i Refresh light response zachowują tę granicę. Nie udajemy, że nieruchomy cache obsługuje przyszłe animacje drzwi.

## Granice prototypu

Lokalny response obejmuje podłogi; oddzielne plamy na ścianach mogą być kolejnym małym rozszerzeniem. Brak transferu przez otwarte drzwi/okna jest konserwatywną regułą room mask. Przesłanianie przez meble i fotometryczna dokładność nie są celem tej wersji. Słabo opisany emiter bez odpowiedniego pomieszczenia/podłogi ma jawny brak surface response, zamiast nieokludowanego światła. Niedokładności przy bardzo małych otworach i granicach komórek wymagają testu geometrii oraz obrazu.

Etykiety punktów są lekką warstwą prezentacji, aktualizowaną przy zmianie kamery/stanu, z uwzględnieniem przesłaniania przez strukturę. Promienie etykiet odpowiadają projekcji perspective/orthographic; Low zachowuje współrzędne CSS mimo niższego DPR. Widoczne oprawy pozostają depth-tested przez renderer. Nie dodano picking ani komend HA. Brak automatycznego układania kolidujących etykiet: przy dużym oddaleniu lub 100 testowych punktach mogą się nakładać; można wyłączyć je przyciskiem Labels. Rzeczywisty iPad/iPhone i żywy HA nadal mają status **AWAITING REAL DEVICE TEST**.

Przygotowanie jest synchroniczne. Medium wymaga około 0,3 s dla REAL i około 2 s po przygotowaniu 100 źródeł; Ultra/100 może zatrzymać UI na około 8 s przy zmianie jakości. To koszt zmiany geometrii/profilu, a nie ustalonej klatki. Ten punkt oraz peak RAM importu wymagają odbioru na słabszym urządzeniu. Cache CPU i pamięć procesu nie zostały zmierzone. Oryginalny GLB nadal ma 21 509 468 B i osadzone tekstury podczas pierwszego importu.

API native mesh / vertex colors potwierdzono w zainstalowanym PlayCanvas 2.23.2 i dokumentacji: [Mesh](https://api.playcanvas.com/engine/classes/Mesh.html), [StandardMaterial](https://api.playcanvas.com/engine/classes/StandardMaterial.html). Nie wprowadzamy własnego rozbudowanego shadera ani nowego silnika.

## Weryfikacja i końcowy checkpoint

### Analiza i granice zmian

Wykonano wymagany audyt Git: status/branch/log -5/diff --check/stat/name-status/listę untracked, przeczytano V2-1, materiały POC, runtime V2 i reguły materials/themes oraz layers. Początkowo poza commitami były trzy wygenerowane bundle V2-1; skopiowano je wraz z tożsamościami do ignorowanego `dist/ha3d-v2-stylized/baseline-local.15`. Zachowano stary ZIP, jego rozpakowaną kopię i prywatne artefakty. Nie wykonano resetu ani migracji projektu.

Zmiany dotyczą runtime/UI V2, diagnostycznego harnessu oraz lokalnego numeru paczki. `packages/core`, `packages/viewer`, compiler geometrii, V1 i backend transportu pozostały bez zmian. Sufity/dachy mogą być ukryte przed kamerą; nadal należą do strukturalnej okluzji lokalnego response. Nie są już shadow casterami dla aktywnych map, ponieważ ten wariant nie używa map cieni.

### Dowód lokalnych powierzchni i okluzji

Na niezmienionym rzeczywistym GLB: 3333 trójkąty struktur blokujących, 41 trójkątów bazowych podłóg, sześć response meshów. Medium ma 17 115 wierzchołków response. Każda komórka sprawdza trzy narożniki, trzy środki krawędzi i centroid; choćby jedna blokowana próbka usuwa jej wkład danej lampy.

Test obrazu wyłącza wszystkie markery, emissive opraw i etykiety, pozostawiając wyłącznie lokalny response. **100/100** źródeł pojedynczo zmienia podłogę względem OFF, co najmniej **794 piksele** w ustalonej kamerze. **0 pikseli poza przypisanym pomieszczeniem**, również 0 w pasie tolerancji granicy 1,5 px. Próg zmiany to suma różnic RGB >6. To dowód dla tego domu, top/ortho i tych pozycji; nie certyfikuje każdej możliwej geometrii, widoku, otworu ani koloru. Testy logiki dodatkowo sprawdzają pełne ściany z obu stron, otwory, bias podłogi, BVH i wklęsły polygon.

ON/OFF/RGB/RGBW/warm/cool/dim zachowują generację masek. Odwrotna kolejność 100 aktywacji: **0 zmienionych pikseli**; iso→top: **0**; utrata/odtworzenie kontekstu: **1 restore, 0 różnic i 0 błędów**. Nie wybrano żadnych lamp według kamery. Nie dodano jednolitego room tint zastępującego lokalne wkłady.

### Płynność i budżet

Windows Chromium 155 w aplikacji, ANGLE D3D11 / RTX 3070 Ti, DPR 1. Produkcyjny moduł przez natywny panel z lokalnym fixture transportu HA. Pomiary 5 s po przygotowaniu masek, top orthographic, Night, wszystkie lampy ON, etykiety OFF. Viewport 1280×720; canvas 1280×445, Low 960×334. Odrzucono przebieg ograniczony przez Chromium do około 1 FPS w tle i powtórzono go na pierwszym planie.

| Profil | DPR cap | Komórka m | Wierzchołki response | Alokacje silnika MiB | REAL / STRESS / STRESS100 |
|---|---:|---:|---:|---:|---|
| Low | 0,75 | 0,60 | 6435 | 10,4 | około 165 FPS |
| Medium | 1 | 0,35 | 17115 | 10,7 | około 165 FPS |
| High | 1,5 | 0,25 | 40851 | 11,3 | około 165 FPS |
| Ultra | 2 | 0,18 | 66195 | 12,0 | około 165 FPS |

Wspólne **326 draws**, bez wzrostu między 6/16/100 lamp. Medium: **111 022 submitted triangles**, wobec 319 draws / 104 517 w V2-1; dochodzą sześć meshów podłogi i jeden markerów. High/Ultra zwiększają geometrię próbkowania. Oba profile miały faktyczny DPR 1 na tym ekranie, więc nie dowodzą wydajności w pełnej rozdzielczości retina. Brak auto-quality i antyaliasingu.

Porównanie sekwencyjne w tym samym tabie i kamerze z dokładnych plików zachowanego ZIP local.15: Medium REAL **164,89 FPS**, STRESS **164,99 FPS**, p95 **6,10 ms**, 180,2 MiB alokacji silnika. Nowy kierunek nie pogorszył ustalonej płynności w tym teście. Pomiar jest ograniczony odświeżaniem ekranu; nie dowodzi wyższego maksymalnego FPS ani mniejszego zużycia energii. Alokacje silnika nie są całkowitą pamięcią urządzenia/przeglądarki. GPU time pozostaje `null`; nie wykonano nowego testu termicznego ani pięciominutowego soak.

Końcowe dokładne pliki ZIP local.16: Medium STRESS100, Night, etykiety ON, top/ortho, 1280×445, pomiar 10 s: **164,99 FPS**, p95 **6,10 ms**, CPU submit średnio **0,992 ms**. Etykiety są widoczne również w ortho; gęsty STRESS100 ujawnia opisane nakładanie. Import → pierwsze CPU submission: **861 ms**; całe lokalne pobranie/walidacja → submission około **1168 ms**. Bez nowego importu przy zmianie stanu.

Dokładne wyniki, czasy przygotowania i porównanie: [measurements.json](v2-stylized/measurements.json). Agregaty nie zawierają ID projektu/encji ani współrzędnych domu. Surowe pomiary i screeny pozostają w ignorowanym `dist`.

### Git i weryfikacja źródeł

Branch `codex/ha3d-v2-stylized-direction`. Checkpoint implementacji: `263575d7`. Poprawka etykiet dla ortho: `b2e49e69`. Końcowy checkpoint to commit zawierający ten raport i agregaty; jego SHA jest podany w odpowiedzi zadania.

- Bun: **42 pass / 0 fail / 154 assertions** — V2, okluzja, kontrakt POC, project API/session.
- Targeted strict typecheck runtime/UI: PASS. Biome 12 plików: PASS. Whitespace źródeł/staged: PASS.
- Build V1 i osobnego V2: PASS (Node 24.14.1 + Bun 1.3.12). Istniejące warningi directory mismatch i JSX key/spread pozostały.
- V1 JS po normalizacji samej wersji/Build ID jest identyczny z zachowaną local.15; CSS jest identyczny bajtowo. Nowy kod renderowania pozostaje w osobnym V2 bundle.
- Natywny fixture `hass.states`: **6→0→6** aktywnych źródeł, bez nowego importu. Mysz orbit/wheel, presety, perspective/orthographic i etykiety: sprawdzone w Chromium. Pan prawym/Shift oraz gesty wielodotykowe wymagają ręcznego odbioru; kamera zachowuje dotychczasowy kod tych interakcji.
- Resize w Chromium 390×844 i 844×390 zachowuje działający canvas, odpowiednio **390×297** i **844×97**. **PARTIAL:** landscape jest zbyt ciasny dla docelowego klienta; diagnostyczny toolbar/footer trzeba zwinąć przed odbiorem mobilnego produktu. To test rozmiaru okna desktopowego, bez dowodu gestów, Safari lub Companion.
- Globalny diff --check nadal wykazuje znaną końcową spację w wygenerowanym shaderze V1. Buildy nie należą do commitów.
- Beta lock, evaluation license i Pascal/third-party notices zachowane. **Bez push, PR, Actions, HACS Validate ani release.**

Working tree po końcowym checkpointcie zachowuje trzy wygenerowane pliki: `frontend/ha3d-panel.js`, `.css`, `ha3d-v2-preview.js`. Są zgodne z nową paczką; początkowe V2-1 bundle mają zachowaną kopię. Nie usuwano lokalnych zmian użytkownika.

### Paczka i uruchomienie

Manualny ZIP: `dist/ha_3d_dashboard-v0.3.0-beta.28-local.16.zip`, **23 283 506 B**, **398 wpisów**: 20 runtime, 84 ikony, 294 materiały. CRC, wersje, zgodność trzech bundle, ponowne obliczenie Build ID oraz obecność notices: PASS. Model, manifest prywatnego projektu, przypisania encji i testy są poza ZIP. SHA256 wcześniejszych 15 ZIP-ów pozostały identyczne.

Build ID: `f4db5c440aee64d6009d5d1e1c0cbdb552e7c4c181ec1808dd6a8de1f78cc03c`.

ZIP SHA256: `6697361bcc8b2a48d6e5084f744f5f056ae1610f6c12ca85a7717859a756764a`.

1. Rozpakuj ZIP do `/config`, aktualizując `custom_components/ha_3d_dashboard`, następnie zrestartuj HA. Zachowaj działającą local.15 jako rollback.
2. Użyj niezmienionego prywatnego katalogu `dist/ha3d-v2-preview-private/ha3d_v2_preview/<project-id>/` w `/config/ha3d_v2_preview/<project-id>/`. Nie umieszczaj modelu w `www` ani `frontend`. ID i rewizja muszą zgadzać się z wybranym projektem.
3. Otwórz `/ha-3d?ha3d_v2=1`, wybierz V2 Preview, Medium / REAL / HA / Day. Przełącz Night i sprawdź rzeczywiste lampy. Build ID można sprawdzić przez `ha3dRenderingDebug=1` → Frontend build.
4. Lokalny replay dokładnego ZIP: `python -B tools/ha3d-v2-poc/serve.py --port 8781 --frontend dist/ha3d-v2-stylized/package/custom_components/ha_3d_dashboard/frontend`, następnie `http://127.0.0.1:8781/preview.html?native=1&ha3d_v2=1`. Wymaga istniejących prywatnych artefaktów POC. Jest to fixture, nie test autoryzacji działającego HA.
5. Dashboard V1 lub powrót bez flagi uruchamia dotychczasową ścieżkę. Aktualizacja nie migruje zapisanych projektów.

### Najmniejszy następny krok

Obejrzeć Day/Night z pojedynczą lampą na żywym HA i fizycznym iPadzie/iPhonie, zaczynając od Medium/REAL. Potwierdzić preferowany kontrast, skalę widoku, czytelność etykiet i czas pierwszego przygotowania. Następna mała poprawka UI to zwinięcie diagnostyki w landscape. Jeśli mobile ujawni długi stall, podzielić przygotowanie masek na porcje lub worker; dopiero po odbiorze rozważyć lokalny response najbliższej ściany. Nie rozpoczynać teraz GI, pełnego redesignu ani 100 shadow lights.
