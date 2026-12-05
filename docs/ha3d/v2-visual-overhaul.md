# HA3D V2 — visual overhaul, local.18

2026-10-16. Branch: `codex/ha3d-v2-stylized-direction`. Baza: **b4ce8c57 / local.17**. Lokalny checkpoint to commit zawierający ten raport i pomiary; jego SHA jest w końcowej odpowiedzi zadania.

Status końcowy: **AWAITING REAL HA TEST**. Implementacja i lokalne testy: **FIXED**. Akceptacja wyglądu przez użytkownika oraz żywy HA/iPhone/iPad pozostają do odbioru. To nadal preview.

## Audyt i porównanie

local.17 miał już uproszczone materiały, lecz teren i podłogi wpadały w podobny brąz/szarość. Jednolity ambient i słaby kontrast materiałów spłaszczały bryły; brak rozróżnienia podłóg oraz przyciemnienia ich styku ze ścianą osłabiał czytelność pokojów. Sama sprawna logika światła tego nie zmieniała.

local.18 daje jasny mineralny tynk, ciepły kamienny/beżowy oraz szarozielony finish podłóg, spokojną stolarkę, matowe wyposażenie, delikatne szyby i teren sage z szerokim, łagodnym zróżnicowaniem tonu. Miękka odpowiedź kierunkowa i odcienie zależne od orientacji powierzchni modelują bryły. Są widoczne różnice w palecie, separacji podłoga/ściana oraz głębi przy ścianach, także przy wyłączonych lampach.

![Przed / po — dzień i noc](../../dist/ha3d-v2-visual-overhaul/comparison.png)

Porównanie powstało z rzeczywistych renderów: ten sam niezmieniony GLB, viewport 1440×960, canvas 1440×796, iso/ortho, Medium i ten sam zoom. Day to lampy OFF; Night to test wszystkich sześciu źródeł ON/2700 K. Obrazy są pomniejszone i opisane; bez retuszu ani generowanych wizualizacji. Prywatne rendery pozostają wyłącznie w ignorowanym `dist`.

## Materiały i shading

- Ściany `#f2efe7`: matowe, bez metalness/specular. Łagodna zmiana albedo od 0,8 przy podstawie do 1 na wysokości 0,65 m porządkuje styk z podłogą.
- Podłogi: cztery stonowane finishy, przypisywane w runtime do istniejących slabów na podstawie dopasowania obrysu pokoju w world space. Odległość od rzeczywistych krawędzi polygonu steruje przyciemnieniem do 28%, wygaszanym na 0,45 m. To analityczne modelowanie formy, bez AO pass, mapy cienia ani nowej geometrii.
- Dopasowanie jest prezentacyjnym przybliżeniem AABB (tolerancja 0,65 m i 0,6 m wysokości), nie nową semantyką projektu. Slab bez dopasowania ma finish terenu. Obrys ponad 32 krawędzie zachowuje paletę, ale pomija kontaktowy shader, aby zostawić uniformy dla silnika na minimalnym WebGL2. Nietypowe slaby obejmujące wiele pokojów wymagają osobnej oceny wizualnej.
- Wyposażenie: szerszy zakres jasności i częściowo zachowane barwy authored zamiast podobnych szarości. Tekstury/normal maps pozostają pomijane tak jak w bazie. Stolarka jest spokojnie beżowa, ramy okien przygaszone szarozielone, szyby mają opacity 0,16 bez refrakcyjnej kopii sceny i mocnych refleksów.
- Teren: sage `#adb9a6` z bardzo szerokim gradientem tonu na istniejącym slabie. Geometria działki i drzewa pochodzą z oryginalnego modelu.
- Własne chunki PlayCanvas 2.23: ciągły `smoothstep` dla diffuse i ambient zależny od normalnej. Brak dodatkowych świateł GPU, outline/bloom/SSAO/fullscreen postprocess. ACES i sRGB pozostają. Natywne MSAA do 4× wygładza krawędzie; diagnostyka podaje faktyczne `device.samples`.

## Day / Night i światło lokalne

| Baza | Ambient RGB | Key | Alpha okien |
|---|---|---:|---:|
| Day | 0,53 / 0,56 / 0,60 | 0,75 | 0,12 |
| Night | 0,25 / 0,30 / 0,38 | 0,22 | 0,018 |

Ekspozycja 0,9 → 1,05. Day rozdziela jasne ściany i ciepłe/neutralne podłogi, Night zachowuje ciemniejsze, czytelne bryły oraz chłodniejsze tło. Okna nadal korzystają z tej samej weryfikacji otworu i drogi na zewnątrz. Nie jest to fizyczna symulacja słońca, pogody ani GI.

Zachowano local.17: BVH, siedem próbek komórki, feather granic, cache widoczności, lokalność pokoju i poziomu, deterministyczne pozycje i budżety REAL/16/50/100. Nadal jest sześć zbiorczych response meshów i jeden zbiorczy mesh markerów. **0 lokalnych świateł GPU / 0 shadow maps**; jedno bazowe directional bez cienia. OFF/brightness/RGB/RGBW/CCT aktualizują kolory, bez budowy masek i promieni w pętli klatek.

Zmiana prezentacji plam to emissive 0,9 → 1 oraz mniejsze wybielanie kolorów (0,12 + 0,88 × kolor zamiast 0,3 + 0,7 × kolor). Bounded alpha 0,32 Day / 0,50 Night pozostaje. Markery są nieco spokojniejsze; oprawy zachowują dotychczasowy emissive. Etykiety mają subtelniejszą, zaokrągloną obudowę. Projekcja, okluzja i zachowanie interakcji pozostają w dotychczasowym kodzie.

Ponownie odczytano [moduł światła NeonPlan3D](https://github.com/Mastershort/neonplan3d/blob/main/frontend/src/viewer/lighting.ts). Inspiracją pozostają lokalne kolory powierzchni i blokery zamiast wielu shadow lights. Kod/styl neonowy oraz transfer przez drzwi nie zostały przeniesione do HA3D.

## Pomiary lokalne

Windows, Chrome headless, ANGLE D3D11 / RTX 3070 Ti. Oddzielne sekwencyjne przebiegi przed/po, wyłączone throttling/backgrounding; 1280×720, canvas 1280×445, DPR 1, top/ortho, Night, Medium, wszystkie źródła ON, labels OFF. Każdy wariant ma 5 s pomiaru i 20 aktualizacji OFF/ON w odstępach 80 ms. Renderu nie mierzono równolegle z innymi testami GPU.

| Lampy | FPS local.17 | FPS local.18 | Aktualizacja local.18 mean / p95 / max, ms | Draws |
|---:|---:|---:|---:|---:|
| 6 | 144.0 | 144.0 | 1.16 / 1.70 / 1.70 | 326 |
| 16 | 144.0 | 144.0 | 1.50 / 2.10 / 2.20 | 326 |
| 50 | 144.0 | 144.0 | 1.84 / 3.10 / 3.10 | 326 |
| 100 | 144.0 | 144.0 | 2.38 / 4.30 / 4.30 | 326 |

MSAA w local.18 ma 4 próbki. Liczba draws nie rośnie z liczbą lamp. Wynik jest ograniczony rytmem klatek przeglądarki; nie dowodzi równego zapasu GPU ani wydajności mobilnej. We wcześniejszej rundzie oba warianty osiągały około 165 FPS; końcowy przebieg miał inny pułap odświeżania, więc ponownie zmierzono także bazę. Nie interpretujemy zmiany tego pułapu jako zmiany mocy renderera. Oddzielna funkcjonalna macierz 4 jakości × 4 liczby lamp osiągała około 144 FPS. Nie łączymy jej z dedykowanym porównaniem FPS.

Alokacje silnika Medium to około 10.67 MiB. Ten licznik nie mierzy całkowitego VRAM/RAM ani dodatkowych renderbufferów MSAA. Nie zmierzono GPU time, peak RAM, temperatury ani długiego soak. MSAA ma dodatkowy koszt pamięci/bandwidth; odbiór na słabszym urządzeniu nadal jest konieczny.

Synchroniczne przygotowanie cache pozostaje ograniczeniem: dokładne czasy wszystkich profili i burst 20 aktualizacji bez przerw są w [pomiarach](v2-visual-overhaul/measurements.json). Duży profil/100 może zatrzymać UI podczas przygotowania; nie wprowadzono workerów ani dzielenia pracy na klatki.

## Weryfikacja

- 51 testów, 0 fail, 754 assertions: V2, occlusion, response sampling, kontrakt POC i project API/session. Nowe przypadki: transformowane obrysy, odróżnienie dużego terenu od podłogi, zachowanie materiałów authored/glass/fixture oraz budżet uniformów złożonego obrysu.
- Surface-only: **100/100** źródeł zmienia obraz, minimum **713 pikseli**. **0** zmian poza pokojem i **0** w tolerancji granicy 1,5 px, próg suma RGB >6. Sprawdzenie dotyczy tego domu i pozycji, nie dowolnej geometrii.
- Kolejność aktywacji, iso→top i context recovery: 0 zmienionych pikseli ponad próg. Wszystkie profile/liczby źródeł: 0 przesuniętych lamp. RGB/RGBW/CCT/dim zachowują generację masek; nieistotny atrybut HA nie wywołuje aktualizacji.
- MSAA wymagało poprawki `pixels()`: po renderze odczytywany jest resolved canvas framebuffer z przywróceniem poprzedniego READ_FRAMEBUFFER. Początkowy zerowy readback został odrzucony i nie jest dowodem testów. Końcowy pełny przebieg korzysta z poprawionego ZIP-a.
- Native panel z fixture transportu HA: ten sam Build ID co ZIP, stany **6→0→6**. Mouse orbit/zoom/right-drag pan: PASS. Perspective/ortho: PASS. Etykiety top→iso→top: **6→3→6**, identyczne po powrocie. Projects zamyka runtime; ponowne otwarcie daje jeden canvas, bez błędów.
- Desktopowe rozmiary mobile: portrait 390×844 → canvas 390×539; landscape 844×390 → 844×180. Landscape nadal jest ciasny. To emulacja viewportu, nie Safari/Companion/multitouch na fizycznym urządzeniu.
- Biome 5 plików: PASS. Targeted TypeScript runtime/UI: PASS, z bezpośrednim importem źródła kontraktu ViewerPresentationConfiguration w konfiguracji kontrolnej. Sprawdzenie przez pełny barrel viewer nadal zgłasza istniejący TS2322 w `packages/viewer/src/systems/item-light/item-light-system.tsx:62`; plik nie był zmieniany. Nie deklarujemy pełnego workspace typecheck PASS.
- Build V1+V2: PASS; istniejące ostrzeżenia Bun directory mismatch/JSX key-spread pozostają. Whitespace źródeł i staged: PASS. Wygenerowany V1 ma znany whitespace wewnątrz zależności i pozostaje poza commitem źródeł.

## Paczka i checkpoint

ZIP: [ha_3d_dashboard-v0.3.0-beta.28-local.18.zip](../../dist/ha_3d_dashboard-v0.3.0-beta.28-local.18.zip), **23,286,630 B**, 398 wpisów. CRC, zgodność bundle z katalogiem frontend oraz ponowne obliczenie Build ID: PASS. V1 jest identyczny z bazą po normalizacji wyłącznie wersji/Build ID; CSS jest identyczny bajtowo. Zachowano SHA256 poprzednich 17 ZIP-ów, beta lock, evaluation license i third-party notices. Prywatny model, encje i ID projektu nie trafiły do paczki ani nowych plików commitu.

Build ID: `e34800163532ebf364a5f8ab4d8bf3ff52c2c794c25a361f6878534ac2ab3083`

ZIP SHA256: `5f155d740016a53069d8837a820dfa839bc0c379c60ef41f647d3bf6be948da9`

Commit zawiera implementację, testy, wersję local.18 i ten raport z sanityzowanymi pomiarami. Trzy wygenerowane bundle pozostają lokalnie poza commitem, zgodnie z dotychczasowym checkpointem. Ich bazowe kopie są w `dist/ha3d-v2-visual-overhaul/baseline-local.17/frontend`; końcowe odpowiadają ZIP-owi. Bez push, PR, merge, release, GitHub Actions i HACS Validate.

## Odbiór

Manualny ZIP rozpakuj do `/config`, aktualizując `custom_components/ha_3d_dashboard`, i zrestartuj HA. Zachowaj local.17 jako rollback. Dotychczasowe prywatne `manifest.json`/`scene.glb` pozostają w `/config/ha3d_v2_preview/<project-id>/`; muszą nadal odpowiadać projektowi i rewizji. Nie publikuj ich w `www`.

Otwórz `/ha-3d?ha3d_v2=1` → V2 Preview → Medium / REAL / HA. Porównaj Day i Night, orbit/zoom/pan, etykiety i urządzenie docelowe. V1 pozostaje domyślny bez flagi. V2 nadal nie ma picking ani komend urządzeń — były to ograniczenia bazy, nie utrata funkcji tego etapu. Nie dodano formatu projektu ani nowego silnika.

Lokalny replay dokładnego ZIP-a:

```powershell
python -B tools/ha3d-v2-poc/serve.py --port 8786 --frontend dist/ha3d-v2-visual-overhaul/package/custom_components/ha_3d_dashboard/frontend
```

[Podgląd natywnego panelu](http://127.0.0.1:8786/preview.html?native=1&ha3d_v2=1). Wymaga istniejących prywatnych artefaktów POC. Fixture nie potwierdza middleware autoryzacji żywego HA.

Obrazy: [Day](../../dist/ha3d-v2-visual-overhaul/after-day.png), [Night OFF](../../dist/ha3d-v2-visual-overhaul/after-night-off.png), [Night ON](../../dist/ha3d-v2-visual-overhaul/after-night-on.png), [native panel](../../dist/ha3d-v2-visual-overhaul/native-day.png), [portrait](../../dist/ha3d-v2-visual-overhaul/portrait.png), [landscape](../../dist/ha3d-v2-visual-overhaul/landscape.png). Surowe pomiary i lokalne skrypty reprodukcji pozostają w tym samym ignorowanym katalogu.

Pozostałe granice: response tylko podłóg, brak cieni mebli i transferu światła przez drzwi, statyczna geometria/okna/drzwi, możliwe nakładanie etykiet, przybliżone dopasowanie finishów oraz przygotowanie synchroniczne. Ocena jakości stylistycznej na innych projektach i test real HA/iOS pozostają otwarte.

**STOP po checkpointcie i raporcie.**
