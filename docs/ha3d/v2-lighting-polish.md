# HA3D V2 — checkpoint dopracowania światła, local.17

2026-10-15. Branch: codex/ha3d-v2-stylized-direction. Baza: local.16 / 0f63a880. Implementacja: 0158599e i poprawka granicy plam 8e9b429b. Końcowy commit dokumentacyjny jest podany w odpowiedzi zadania.

Status: lokalny checkpoint gotowy. Okluzja i deterministyczność badanego domu: PASS. Wygląd i wydajność produktu: PARTIAL. Nowy miarodajny FPS: AWAITING FOREGROUND MEASUREMENT. Żywy HA oraz fizyczne iPhone/iPad: AWAITING REAL DEVICE TEST. To nadal preview, bez deklaracji production ready.

## Co zmieniono

Zachowano matowe materiały, spokojną paletę i oddzielny runtime PlayCanvas/WebGL2. Dopracowano istniejący lokalny floor response, zamiast dodawać mapy cieni lamp. Import GLB, format projektu, przypisania encji i uwierzytelniany transport HA pozostają bazą. V1 jest domyślną ścieżką. V2 nadal nie ma picking, wyboru pokoju ani komend urządzeń; ten etap ich nie implementuje. Funkcje istniejącego V1 pozostają w jego niezmienionym kodzie.

Wspólne próbki powierzchni są teraz liczone raz na źródło, a następnie współdzielone przez sąsiednie trójkąty. Brzeg światła wygasa przy blokowanych komórkach. Dodatkowe wygaszenie według rzeczywistej odległości od obrysu pokoju zmniejsza widoczne ząbki na krawędzi małych plam. Dodano łagodny wkład z prawdziwych okien, poprawiono Day/Night, uniknięto aktualizacji powierzchni po nieistotnych zmianach HA i ponownie użyto buforów kolorów.

Testowe punkty bez wolnej powierzchni są ustawiane raz według stałej siatki 0,6 m, przed wyborem jakości. Przełączenie Low–Ultra ani kolejność aktywacji nie przenosi markerów. Sześć fizycznych lamp zachowuje pozycje z manifestu. Dodano STRESS50 i wspólną regułę budżetów 6/16/50/100; rzeczywiste emitery nie znikają także przy liczbie większej od limitu diagnostycznego.

Etykiety są projektowane po renderze, gdy PlayCanvas odświeży macierze kamery. Naprawiono też przejście single/Source 100 → REAL: UI i runtime ograniczają indeks do istniejącej lampy. Diagnostyka jest domyślnie zwinięta, aby powiększyć canvas.

## Jak działa lekki trik

Jedno bazowe światło kierunkowe bez mapy cienia i ambient modelują bryły. Oprawy mają małe emissive; markery są jednym zbiorczym meshem. Na istniejących podłogach powstaje sześć zbiorczych meshów response, po jednym na wspierane pomieszczenie. Nie dodajemy osobnego draw ani światła GPU dla każdej lampy. Budżet: 0 lokalnych shadow lights i 0 shadow maps.

Przy przygotowaniu używamy BVH 3333 trójkątów strukturalnych i 41 bazowych trójkątów podłogi z niezmienionego GLB. Każda komórka ma siedem próbek: narożniki, środki krawędzi i centroid. Współrzędne są deduplikowane dokładnie, bez zaokrąglania, które mogłoby połączyć przeciwne strony ściany. Choćby jedna blokowana próbka wyklucza komórkę. Wspólne narożniki przy takim wykluczeniu mają zerowy wkład, co usuwa skok między sąsiadującymi trójkątami.

Próbki przy granicy pomieszczenia dostają dodatkowy współczynnik: kwadrat smoothstep od odległości 0–0,8 m od polygonu. Ta sama szerokość w metrach działa w każdym profilu. To tłumi widoczną regularną krawędź zachowawczo odrzuconych komórek; nie przepuszcza promieni przez ścianę. W ciasnym pokoju efekt jest słabszy. Low pozostaje mniej dokładny, a w dużym zbliżeniu geometria próbkowania nadal może być widoczna.

Maski lamp są ograniczone do pokoju i poziomu. Kolor, brightness i stan sumują się w ustalonej kolejności, z ograniczoną amplitudą alpha 0,32 Day / 0,50 Night. Wkład maleje z odległością i kątem, z zasięgiem do 4 m. RGB/RGBW/CCT zachowują istniejącą normalizację. To wizualizacja stanu, bez fotometrycznej kalibracji.

Maski powstają przy imporcie, zmianie jakości, geometrii lub pozycji lampy. Brakujące źródła są przygotowywane przyrostowo i zachowane w cache. Zwykłe HA ON/OFF/brightness/color zmieniają kolory meshów; nie budują masek i nie śledzą promieni w pętli klatek. Nieistotne atrybuty HA nie odświeżają nawet kolorów. Bufory punktów oraz energy/RGB/colors są używane ponownie.

## Dzień, noc i okna

Day: ambient 0,40/0,42/0,43, key 0,60. Night: ambient 0,26/0,29/0,33, key 0,18. Noc pozostaje wyraźnie ciemniejsza, ale bryły są widoczne przy wyłączonych lampach. Utrzymano ekspozycję 0,9 i matowe materiały; nie dodano bloom ani neonowych poświat.

Dla okna wybieramy punkt na największym przezroczystym trójkącie szyby. Weryfikujemy przejście przez otwór ±0,35 m i drogę ku zewnętrzu, zachowując ściany, sufity i dachy jako blokery. W tym domu 7/7 okien przechodzi ten test. Wkład ma do 4 m zasięgu i maksymalną alpha 0,16 Day / 0,025 Night, składaną w tym samym buforze co lampy. Jedno z sześciu pomieszczeń ma dokładnie zerowy wkład okien. Nie jest to GI, symulacja słońca ani pogody; pojedynczy punkt na szybę jest przybliżeniem.

## Wyniki 6 / 16 / 50 / 100

Dokładne pliki końcowego ZIP, natywny panel i fixture transportu HA na rzeczywistym, niezmienionym GLB. Windows Chromium 155, ANGLE D3D11 / RTX 3070 Ti. Viewport 1280×720, canvas 1280×445, top/ortho, Night, wszystkie źródła ON, labels OFF, DPR urządzenia 1. Low ma bufor 960×334; High/Ultra nie osiągają tu pełnego DPR retina.

Przeglądarka pozostawała ograniczona do około 4 FPS w tle. Obserwowany FPS jest zachowany w JSON, a acceptedFps pozostaje null. Ten przebieg nie ocenia płynności renderera i nie jest porównaniem FPS z local.16. Poprzedni pomiar około 165 FPS dotyczył innego checkpointu; nie przenosimy go na local.17.

Medium:

| Aktywne lampy | FPS local.17 | Przygotowanie narastająco | Aktualizacja z cache: mean / p95 / max | Alokacje silnika | Brak wspieranej powierzchni |
|---:|---|---:|---:|---:|---:|
| 6 | wymaga pierwszego planu | 0.503 s | 0.95 / 1.20 / 1.20 ms | 10.67 MiB | 0 |
| 16 | wymaga pierwszego planu | 0.600 s | 1.02 / 1.30 / 1.30 ms | 10.67 MiB | 0 |
| 50 | wymaga pierwszego planu | 0.866 s | 1.28 / 1.80 / 1.90 ms | 10.67 MiB | 0 |
| 100 | wymaga pierwszego planu | 1.260 s | 1.93 / 4.20 / 4.20 ms | 10.67 MiB | 0 |

Wszystkie profile używają tej samej logiki; różnią się DPR i gęstością powierzchni:

| Profil | Komórka m | Wierzchołki | Przygotowanie 6 / 16 / 50 / 100, s | Cache przy 100: mean / max ms | Alokacje MiB |
|---|---:|---:|---|---:|---:|
| Low | 0.6 | 6435 | 0.750 / 0.786 / 0.883 / 1.038 | 0.84 / 1.20 | 10.39 |
| Medium | 0.35 | 17115 | 0.503 / 0.600 / 0.866 / 1.260 | 1.93 / 4.20 | 10.67 |
| High | 0.25 | 40851 | 0.724 / 0.967 / 1.670 / 2.644 | 3.62 / 5.80 | 11.31 |
| Ultra | 0.18 | 66195 | 1.301 / 1.678 / 2.787 / 4.439 | 69.85 / 252.20 | 11.98 |

Przygotowanie to elapsed czas synchronicznego wywołania JS: obejmuje budowę geometrii/okien/sześciu masek, przyrostowe dodanie kolejnych źródeł i przekazanie buforów. Może obejmować oczekiwanie API GPU. To nie profiler czasu CPU wątku. Pełne pola qualityPrepareMs/modePrepareMs i wewnętrzne response.prepareMs są w agregacie. Wysokie profile nadal mogą zatrzymać UI podczas pierwszego przygotowania. Nie wprowadzono workera ani dzielenia pracy na klatki.

Cache zmierzono jako 20 kolejnych synchronicznych OFF/ON bez odstępu. Medium jest tanie w tym teście, natomiast High/Ultra ujawniają duże piki przy zalewaniu sterownika aktualizacjami buforów w tle. Nie jest to czas ustalonej klatki ani dowód płynności tych profili. Wymagają pomiaru z aktualizacjami rozłożonymi w czasie na pierwszym planie i na urządzeniu docelowym.

Każdy wariant: 326 draws, bez wzrostu pomiędzy 6 i 100 lampami. Alokacje są estymacją PlayCanvas, nie całkowitym VRAM/RAM przeglądarki. GPU time, peak RAM, temperatura i długi soak nie zostały zmierzone.

## Stabilność i brak przecieków

Test surface-only wyłącza markery, emissive opraw i etykiety. Każde ze 100 źródeł pojedynczo zmienia obraz względem OFF: **100/100**, minimum **691 pikseli**. **0 pikseli poza przypisanym pokojem**, także **0** w tolerancji granicy 1,5 px. Próg to suma różnic RGB >6. To dowód dla badanego domu, pozycji i top/ortho, nie dla dowolnej geometrii.

Odwrotna aktywacja 100 źródeł: 0 różnic pikseli. Iso→top: 0. Utrata/odtworzenie WebGL: jeden restore, 0 różnic i 0 błędów. ON/OFF/RGB/RGBW/warm/cool/dim zachowują generację masek. W 16 wariantach jakości/liczby źródeł: 0 przesuniętych markerów, 0 przeniesionych rzeczywistych lamp, 0 źródeł bez powierzchni. Nieistotny atrybut HA: 0 dodatkowych aktualizacji. Source 100 → REAL/single: indeks 5, jedna aktywna lampa.

Testy logiki obejmują pełną ścianę z obu stron, otwory, zamknięte wnętrze bez drogi na zewnątrz, endpoint bias podłogi, wklęsły polygon, zgodne narożniki trójkątów, odwróconą kolejność próbkowania i wygaszenie według odległości od obrysu.

## Interakcja i obrazy

W Chromium sprawdzono perspective/ortho, top/iso/Fit i wheel zoom. Etykiety top→iso→top wracają dokładnie do tych samych transformacji: 6→3→6 widocznych, z okluzją. Native fixture HA: 6→0→6 aktywnych źródeł. Resize: portrait 390×844 daje canvas 390×539 zamiast wcześniejszych 390×297; landscape 844×390 daje 844×180 zamiast 844×97. Landscape nadal jest ciasny. To rozmiary desktopowego Chromium; pan/gesty multitouch, Safari i Companion wymagają ręcznego odbioru. Przy oddaleniu etykiety nadal mogą się nakładać.

Rzeczywiste zrzuty pozostają lokalnie w ignorowanym dist, razem z surowymi pomiarami. Nie umieszczono prywatnego domu ani jego współrzędnych/encji w repozytorium lub ZIP. Nakładki fixture widoczne na zrzutach nie należą do produktu.

- [Day, lampy OFF](../../dist/ha3d-v2-lighting-polish/day.jpg)
- [Night, lampy OFF, ten sam kadr](../../dist/ha3d-v2-lighting-polish/night.jpg)
- [Night, cztery lampy w czterech pokojach](../../dist/ha3d-v2-lighting-polish/several-rooms.jpg)
- [Jedna plama, bez markerów i emissive](../../dist/ha3d-v2-lighting-polish/no-leak.jpg)
- [Przed wygaszeniem krawędzi](../../dist/ha3d-v2-lighting-polish/no-leak-before-feather.jpg)
- [Portrait](../../dist/ha3d-v2-lighting-polish/portrait.jpg), [landscape](../../dist/ha3d-v2-lighting-polish/landscape.jpg)
- [Sanityzowane pomiary](v2-lighting-polish/measurements.json)

## Weryfikacja i paczka

48 testów PASS, 0 fail, 736 assertions: V2, okluzja, kontrakt POC, project API/session. Targeted strict typecheck runtime/UI: PASS. Biome 14 plików: PASS. Whitespace źródeł i staged: PASS. Build V1 + osobnego V2: PASS; pozostają istniejące ostrzeżenia Bun directory mismatch i JSX key/spread.

V1 JS jest identyczny z local.16 po normalizacji wyłącznie wersji/Build ID, a CSS jest identyczny bajtowo. Nie zmieniono packages/core, packages/viewer, formatu projektu, compiler geometrii ani backendu HA poza numerem local.17. Beta lock, evaluation license i Pascal/third-party notices zachowane. Bez push, PR, GitHub Actions, HACS Validate ani release.

ZIP: [ha_3d_dashboard-v0.3.0-beta.28-local.17.zip](../../dist/ha_3d_dashboard-v0.3.0-beta.28-local.17.zip), **23,285,413 B**, 398 wpisów: 20 runtime, 84 ikony, 294 materiały. CRC, zgodność trzech bundle, ponowne obliczenie Build ID i brak prywatnych ID/modelu: PASS. SHA256 poprzednich 16 ZIP-ów pozostały identyczne. Wcześniejsze lokalne kandydaty tego etapu również zachowano w dist.

Build ID: 04fccbce448721df42e22ddbfa58065018c9dec01543cd91ec3850ecf49ac869

ZIP SHA256: 8c97d0627eb92381f787df9b8a10ce598c6d7445559f0f83c7b6e03b2f4cdd68

Working tree po checkpointcie zachowuje trzy wygenerowane frontend bundle, zgodne z ZIP. Nie należą do commitu. Oryginalne local.16 bundle mają kopię w dist/ha3d-v2-lighting-polish/baseline-local.16/frontend. Nie resetowano zmian użytkownika.

## Uruchomienie i granice checkpointu

Manualny ZIP rozpakuj do /config, aktualizując custom_components/ha_3d_dashboard, i zrestartuj HA. Zachowaj local.16 jako rollback. Prywatny, dotychczasowy katalog ha3d_v2_preview/<project-id> pozostaje w /config/ha3d_v2_preview/<project-id>; nie przenoś go do www/frontend. ID, rewizja i hash muszą odpowiadać wybranemu projektowi.

Otwórz /ha-3d?ha3d_v2=1 → V2 Preview → Medium / REAL / HA / Day, potem Night. V1 nadal działa bez flagi. Lokalny replay dokładnego ZIP:

    python -B tools/ha3d-v2-poc/serve.py --port 8782 --frontend dist/ha3d-v2-lighting-polish/package/custom_components/ha_3d_dashboard/frontend

[Podgląd lokalny](http://127.0.0.1:8782/preview.html?native=1&ha3d_v2=1) wymaga istniejących prywatnych artefaktów POC. Fixture nie weryfikuje autoryzacji działającego HA.

Pozostałe ograniczenia: floor response bez osobnych plam na ścianach i bez cieni mebli; konserwatywny brak transferu między pokojami przez przejścia; statyczne drzwi/okna; widoczne próbkowanie w dużym zbliżeniu, szczególnie Low; brak antyaliasingu; nakładanie etykiet; synchroniczne przygotowanie i piki High/Ultra; niezmierzony nowy FPS na pierwszym planie oraz brak prawdziwego HA/iOS. Te punkty wykluczają production ready. Następny odbiór powinien zacząć się od Medium/REAL na żywym HA i fizycznym urządzeniu.

STOP po checkpointcie i raporcie. Nie rozpoczęto następnego etapu.
