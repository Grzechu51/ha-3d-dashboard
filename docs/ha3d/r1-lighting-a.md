# R1-Lighting A — bounded physical emitters

Checkpoint lokalny, 10–11 października 2026. Branch:
`codex/r1ha3-desktop-controls`. Stan początkowy zweryfikowany ponownie przed
commitem: `7f1c667a`, z zachowanymi zmianami tego etapu. Historia R1-TEST:
[r1-test-real-world-fidelity.md](r1-test-real-world-fidelity.md).

Wariant A naprawia potwierdzoną scenę sześciu emiterów. To działający wariant
ograniczony do **ośmiu fizycznych emiterów z okluzją**, przeznaczony do ręcznego
testowania. Nie potwierdzono jeszcze działania w rzeczywistym HA użytkownika.

## Decyzja architektoniczna

| Kierunek | Ocena |
| --- | --- |
| A: większy, ograniczony pool dynamicznych świateł | Wybrany. Istniejący PointLight i geometryczne castery działają w obu backendach. Mniejsze mapy ograniczają pamięć, a pomiary pokazują rzeczywisty wzrost kosztu CPU/GPU. |
| B: direct + tańszy fallback | Odłożony. Nieokludowane dodatkowe światło przeciekałoby przez ściany. Własny model okluzji/materialu wymaga szerszej implementacji i oddzielnej zgodności WebGPU/WebGL2. |
| C: przypisanie do pomieszczeń | Odłożony. Istniejąca topologia granic 2D nie opisuje wszystkich stropów, dachów, otworów i przeszkód. Sam identyfikator pokoju nie zastąpi geometrycznej okluzji. |

Three.js 0.186.0 obsługuje sześć widoków cienia PointLight oraz
`autoUpdate`/`needsUpdate`. Użyto istniejącego skipowania pustych slotów;
nie dodano cache wymagającego nowej obsługi unieważniania przy zmianie geometrii.
Źródła: [PointLightShadow](https://threejs.org/docs/pages/PointLightShadow.html),
[LightShadow](https://threejs.org/docs/pages/LightShadow.html).

## Zmiany produktu i pliki

- `packages/viewer/src/systems/item-light/item-light-system.tsx`: osiem slotów
  cieni, kanoniczna kolejność kluczy fizycznych emiterów i natychmiastowy przydział.
  Kamera, wcześniejsze ON i `allocationGroup` nie wybierają już zwycięzców
  oświetlenia HA. Pozostawiono dotychczasowy mechanizm zwykłych źródeł bez
  wymagania okluzji. Przekroczenie budżetu zgłasza konkretne pominięte klucze.
- `packages/viewer/src/lib/graphics-quality.ts`: budżety i rozdzielczości poniżej.
- `apps/editor/components/ha3d/ha3d-presentation.tsx`: czytelność glow LOW
  zależy od rozdzielczości profilu, zamiast od starego budżetu czterech świateł.
- `apps/editor/components/ha3d/ha3d-rendering-diagnostics.tsx`: dokładny
  `sourceKey` przy PointLight, bez zgadywania po kolorze lub pozycji.
- Testy `item-light-system.test.ts`, `graphics-quality.test.ts`,
  `ha3d-mixed-lights.test.tsx` oraz `scripts/ha3d/graphics-fidelity.test.ts`:
  wymagają wszystkich fizycznych emiterów; jedna encja CCT ma kilka modeli.
- Istniejące narzędzia R1-TEST: `build-graphics-benchmark.py` pozwala rozdzielić
  katalogi dowodów; `graphics-production-fixture.html` dodaje pojedyncze OFF/ON,
  brightness, kolor, temperaturę i odczyt panelu wydajności;
  `analyze-graphics-fidelity.py` sprawdza pełny przydział i równoważność próbek.
- `custom_components/ha_3d_dashboard/{manifest.json,const.py}` i śledzony frontend
  JS/CSS: ręczna paczka `0.3.0-beta.28-local.11` z aktualnego źródła.

| Profil | Fizyczne emitery z okluzją | Cały pool | Mapa lokalnego cienia |
| --- | ---: | ---: | ---: |
| LOW | 8 | 8 | 256 px |
| MEDIUM | 8 | 12 | 256 px |
| HIGH | 8 | 12 | 512 px |
| ULTRA | 8 | 12 | 512 px |

LOW zachowuje niższy DPR, brak AO/bloom i mniejszy cień słońca. HIGH/ULTRA
zachowują dokładniejsze efekty i własne rozdzielczości cieni naturalnego światła.
Przy pełnych ośmiu slotach budżet texeli lokalnych cieni LOW jest cztery razy
większy niż dawne dwa sloty 256 px. Dla pozostałych profili jest o połowę
mniejszy niż stare cztery mapy 512/1024 px. To nie oznacza mniejszego kosztu
całego renderowania: liczba aktualizowanych widoków i draw calls rośnie.

Zachowano warstwy casterów, bias, zakres światła, ukryte shadow-only castery,
geometrię otworów i okluzję glow. Nie dodano ambientowego obejścia, GI ani zmian
schematu projektów lub przypisań HA. Włączenie/wyłączenie i kolor aktywnego
źródła nadal są stosowane w jednej klatce w testach źródłowych.

## BEFORE / AFTER i dowody obrazu

Użyto istniejącej syntetycznej sceny R1-TEST: dwa pokoje rozdzielone pełną
ścianą, pięć encji, sześć fizycznych emiterów. CCT steruje modelami 1 i 2
po przeciwnych stronach przegrody. Materiały produkcyjne były rzeczywiście
dostarczone przez `/ha3d_static/material/`.

BEFORE local.10: MEDIUM forward przydzielał modele 0/2/3/4, reverse 2/3/4/5.
Próbka ściany 0 różniła się o 105,4 poziomu RGB w desktop WebGL2 i 114,24
w WebGPU, mimo identycznych końcowych stanów i kamery. Pominięty RGBW nie
wpływał na powierzchnie. Zachowano wcześniejsze dowody R1-TEST.

AFTER: sześć źródeł ma przydział, brak pominięć, identyczne stany i końcowa
kamera Iso. Forward rozpoczynał się z Top, reverse z wcześniej osiągniętej Iso.
Testy źródłowe sprawdzają również dwie przeciwne kamery początkowe oraz brak
zmiany zestawu podczas obrotu, zoomu i zmiany projekcji.

| Profil | WebGL2 forward/reverse | WebGPU forward/reverse |
| --- | --- | --- |
| LOW, końcowe 256 px | 6/6; ΔRGB 0 | 6/6; ΔRGB 0 |
| MEDIUM | 6/6; ΔRGB 0 | 6/6; ΔRGB 0 |
| HIGH | 6/6; ΔRGB 0 | 6/6; ΔRGB 0 |
| ULTRA | 6/6; ΔRGB 0 | 6/6; ΔRGB 0 |

Wartości dotyczą widocznych próbek `wall_0,wall_1,wall_2` w obrębie każdego
backendu, z tolerancją trzech poziomów RGB. Nie porównywano równości pikseli
pomiędzy backendami. ROI sprawdzono na screenshotach kompozytora; sam readback
canvas i liczba slotów nie były kryterium PASS.

Macierz MEDIUM/HIGH/ULTRA została wykonana na kandydacie
`0fc545587fbaa0d57b4ac97e530b7bd6dd7569203064f81127083b0aeee12b11`.
Po jedynej późniejszej zmianie produktu, LOW 128 → 256 px, powtórzono LOW w obu
backendach oraz końcowy MEDIUM WebGL2. Ich wykonany build ID to
`35c49a05df25496f2d193b81cff6caa38cc74233358b2ad5194ff5251ba9c3be`.
Nie powtarzano niezmienionych profili ani zielonych benchmarków.

Widoczny udział poszczególnych modeli, mierzony względem wszystkich OFF na
podłodze, przy wyłączonych Highlights/Labels:

| Model / encja | WebGPU MEDIUM ΔRGB | Końcowy WebGL2 LOW ΔRGB |
| --- | ---: | ---: |
| 0 / RGBW | 55,32 | 65,08 |
| 1 / CCT | 120,88 | 108,64 |
| 2 / ta sama CCT | 127,92 | 121,44 |
| 3 / extra_a | 66,40 | 70,00 |
| 4 / extra_b | 79,76 | 77,44 |
| 5 / extra_c | 70,88 | 72,20 |

Pojedyncze źródła nie rozjaśniały trzech próbek podłogi za pełną przegrodą:
ΔRGB 0 w MEDIUM WebGPU i końcowym LOW WebGL2. Dodatkowy pomiar końcowego LOW
WebGPU dla extra_a: własna podłoga 60,72, wszystkie trzy próbki za ścianą 0.

Nieudany wariant LOW 128 px miał przeciek 7,2 w jednej próbce; został odrzucony.
Pierwsza kontrolka CCT pozostawiała stare `rgb_color`, więc zmiana samych
kelwinów dawała ΔRGB 0. To niespójne wejście fixture nie zostało uznane za PASS.
Po usunięciu starego RGB kontrolka testuje 6500 K: oba emitery zmieniają kolor
z `#ffc697` na `#fffefa`, a podłogi zmieniają się o 53,72 i 60,04 poziomu RGB.
Resolver produktu zachowano. W rzeczywistym HA należy sprawdzić aktualizacje
atrybutów danej integracji światła.

RGBW brightness 255 → 64 zmienia własną próbkę o 38,92; zmiana na niebieski
o kolejne 16,44. Sąsiedni pokój pozostaje bez zmian. OFF po tych aktualizacjach
wraca do bazowych próbek wszystkich OFF: ΔRGB 0. Niezależność jednoczesnych
CCT/RGB/RGBW i kilku modeli jest dodatkowo wymagana przez testy komponentów.

## Koszt renderowania

MEDIUM, ten sam fixture, viewport 1920×1080, końcowa Iso, dziesięć próbek
panelu `?perf` co 500 ms po ustaleniu sceny. BEFORE to produkcyjne bajty local.10;
AFTER to kandydat przed korektą wyłącznie LOW. Profil MEDIUM pozostał bez zmian.

| Backend | CPU klatki ms | GPU ms | Draw calls | Estymowana pamięć renderera MB | FPS |
| --- | ---: | ---: | ---: | ---: | ---: |
| WebGL2 BEFORE | 4,4 | 5,4 | 366 | 104 | 50 |
| WebGL2 AFTER | 5,4 | 7,1 | 522 | 92 | 50 |
| WebGPU BEFORE | 7,1 | 2,3 | 390 | 251 | 50 |
| WebGPU AFTER | 9,25 | 2,8 | 546 | 239 | 50 |

WebGL2: CPU +23%, GPU +31%, draw calls +43%. WebGPU: CPU +30%, GPU +22%,
draw calls +40%. Zysk wizualny to oświetlenie wszystkich sześciu modeli zamiast
czterech, ze stabilnym wynikiem. Każdy aktywny PointLight wymaga sześciu widoków
cienia: dla tej sceny 24 → 36. Budżet maksymalny to 48 widoków dla ośmiu źródeł.

Limiter 50 FPS maskuje część utraty zapasu wydajności; stałe FPS nie dowodzi
braku regresji kosztu. Pamięć to estymacja zasobów renderera, nie odczyt całego
VRAM. Czasy są wskazaniami panelu w jednym środowisku przeglądarki Codexa, nie
benchmarkiem urządzeń użytkownika. Przełączenia profili wywoływały kompilacje
shaderów, w tym pauzy około 2,9–3,1 s w WebGL2; nie włączono ich do median.

Końcowy LOW, bez nakładek: WebGL2 CPU 4,95 ms, GPU 5,0 ms, 514 draw calls,
53 MB; WebGPU CPU 7,5 ms, GPU 0,6 ms, 524 draw calls, 91 MB. Oba 50 FPS.
Nie zebrano baseline LOW w tym etapie, więc te liczby nie dowodzą poprawy LOW.
ULTRA w badanym środowisku osiągało około 818 MB estymowanych zasobów i czas
GPU około 17,6 ms w obserwacji panelu; nie jest profilem zalecanym automatycznie
dla telefonu. Nie przeprowadzono testu fizycznego iPhone/Safari ani realnego HA.

## Walidacja i ograniczenia

- Gate renderowania/regresji: 59 PASS, 0 FAIL, 11 plików.
- Po korekcie LOW: 34 PASS, 0 FAIL, 3445 asercji, sześć zmienionych/powiązanych
  plików. Początkowa sztuczna mapa w teście resize została dopasowana do realnego
  MEDIUM 256 px; wcześniejszy wynik 33/1 zachowano w audycie.
- Dodatkowe istniejące testy resolvera HA, glow, okluzji glow i sesji projektu:
  18 PASS, 0 FAIL, 80 asercji. Łącznie sprawdzono 77 różnych testów.
- `packages/viewer` typecheck/build i końcowy frontend build: PASS. Zachowano
  ostrzeżenia Bun o wewnętrznym directory mismatch oraz istniejącym spread/key
  JSX. Artefakty potwierdzono przez build ID i porównanie bajtów.
- Biome zmienionych plików, składnia fixture i Python: PASS.
- Końcowa konsola WebGL2: brak błędów. Nie znaleziono nowych błędów backendu
  w wykonanych kontrolach. Materiały i światło naturalne mają zielone regresje;
  dachy/stropy/otwory sprawdzają istniejące testy casterów, bez nowego szerokiego
  audytu obrazowego tych scen.
- `git diff --check` źródła i dokumentacji: czysty. Pełne polecenie wskazuje
  pojedynczy trailing whitespace w wygenerowanym JS, w odziedziczonym stringu
  shaderowym Three.js. HEAD i nowy bundle mają te same 42 końcówki z whitespace;
  nie modyfikowano ręcznie stringów wygenerowanych zależności.

**Powyżej ośmiu emiterów nadal nie ma pełnego oświetlenia.** Pierwsze osiem
kluczy w porządku kanonicznym otrzymuje cienie; pozostałe są pomijane, zgłaszane
w konsoli i dostępne do wykazania w diagnostyce przez `sources` oraz `sourceKey`
aktywnych świateł. To jawny, deterministyczny limit, a nie fallback zapewniający
wpływ wszystkim lampom. Widoczność diagnozy wymaga konsoli/trybu debug, nie
dodano nowego ostrzeżenia w dashboardzie. Nie stosowano nieokludowanego obejścia.
Mniejsze mapy mogą pogorszyć szczegóły cienia innych scen; rzeczywisty projekt
użytkownika pozostaje bramką akceptacji.

Dowody lokalne, pominięte przez Git:
`dist/audit/r1-lighting-a-before/`, `r1-lighting-a-after/`,
`r1-lighting-a-final/`. Końcowy katalog zawiera JSON/JPG, testy LOW, weryfikację
paczki i końcowy MEDIUM WebGL2. Poprzednie dowody nie zostały nadpisane.

## Paczka i checkpoint

Paczka ręczna:
`dist/ha_3d_dashboard-v0.3.0-beta.28-local.11.zip`

SHA256:
`33ad89560580ab02149dfe17b7d72375aa77f5b4cddd4903b6e7904448b2da76`

Manifest i `const.py` zgodne; 396 wpisów ZIP; CRC PASS. Wszystkie 380 plików
frontendu są identyczne z końcowym fixture. 84 ikony i 294 materiały są
identyczne z local.10. Zachowano starszy ZIP o SHA256
`63db2ec11730f2523a0cb24f9e4063c7d7b260c44ffc02c7ff2d34ebc62fe1de`.
Licencja ewaluacyjna, third-party notices i `BETA_RELEASE_LOCK` pozostają intact.

Zmiany produktu, testów, skryptów i niniejszy raport tworzą jeden lokalny commit
na `codex/r1ha3-desktop-controls`; jego hash podaje odpowiedź końcowa i lokalny
`dist/audit/r1-lighting-a-final/checkpoint.json`. ZIP, logi, screenshoty i runnery
nie są commitowane. CI nie uruchamiano. Bez push, PR, merge, Actions i release.

## Ręczny test HA

1. Zainstaluj local.11 i odśwież frontend. Potwierdź wersję wykonaną local.11
   oraz końcowy build ID powyżej; sprawdź konsolę pod kątem błędów.
2. Przy nocnym oświetleniu włącz co najmniej sześć modeli w kilku pokojach
   forward/reverse, zaczynając z różnych kamer. Ustaw tę samą kamerę końcową;
   każda lampa ma oświetlać podłogę/ścianę, również dwa modele jednej CCT.
3. Osobno wyłączaj RGBW/CCT, zmieniaj brightness, RGB i kelwiny. Pozostałe
   encje mają zachować stan/kolor; sprawdź szybkie ON/OFF oraz ponowne otwarcie
   zapisanego projektu.
4. Sprawdź LOW i MEDIUM na desktop/telefonie: pełne ściany, stropy, ukryte dachy,
   drzwi i otwory mają poprawnie blokować/przepuszczać światło i glow. Sprawdź
   obrót kamery, wydajność, materiały oraz słońce/księżyc w dotychczasowym trybie.
5. Przy więcej niż ośmiu emiterach oczekuj opisanego limitu i zanotuj pominięte
   klucze. Tego przypadku nie traktuj jako pełnego PASS.

STOP po R1-Lighting A. Następne etapy czekają na wynik testów użytkownika.
