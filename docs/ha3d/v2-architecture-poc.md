# HA3D V2 — Architecture POC, etap 1

Data: 2026-10-11. Decyzja: **PlayCanvas Engine jako docelowy renderer Dashboard V2, z WebGL2 jako bazą, wspólnym scene compilerem i dynamicznymi lampami HA.** Edytor oraz format projektów pozostają w Pascal/HA3D. Pełna migracja nie została rozpoczęta.

Powodem wyboru jest natywna obsługa wielu lamp z atlasem cieni, potwierdzona na rzeczywistym domu. Nowy, niezależny renderer Three.js działa poprawnie do ośmiu lamp z cieniami w sprawdzonym wariancie; przy 12–16 przekracza sprzętowy limit samplerów i traci materiały. Usunięcie tego ograniczenia w bazowym WebGL2 oznaczałoby budowę własnego atlasu, zmianę pipeline'u materiałów albo inną reprezentację okluzji. To istotny koszt utrzymania wobec priorytetu ograniczania własnych obejść.

**To wybór architektury, nie potwierdzenie gotowości produkcyjnej grafiki.** Pozostają kalibracja fotometrii, jakość cieni, odbicia, pośrednie oświetlenie, animowana okluzja i testy rzeczywistych urządzeń iOS. Jaśniejszy obraz PlayCanvas nie jest dowodem lepszego PBR. Nie wykonano streamingu, połączenia z prywatnym HA, migracji zapisów, publikacji ani zmiany wersji integracji.

## 1. Obecne HA3D: co działa i co kosztuje

Źródłem odniesienia jest lokalny HEAD `890a48b6`, po sprawdzeniu czystego working tree. Analiza dotyczyła SceneGraph, eksportu GLB, systemów lamp/środowiska, materiałów, Dashboard/Editor i zapisu HA. Wykorzystano [R1-TEST](r1-test-real-world-fidelity.md), [Lighting A](r1-lighting-a.md), [B](r1-lighting-b.md), [B2](r1-lighting-b2.md) i [B3](r1-lighting-b3-quality.md). Nie powtarzano pełnego audytu repozytorium.

Mocne strony V1 to jeden edytowalny SceneGraph, dojrzała geometria ścian i otworów CSG, katalog materiałów/modeli, sloty, animacje drzwi/okien, oddzielne przypisania HA oraz istniejący portable exporter. Nie trzeba odtwarzać domu ani przepisywać edytora, aby zmienić renderer Dashboard.

Główne koszty i ograniczenia:

- Każda point light z pełnym cieniem wymaga sześciu widoków geometrii. Koszt rośnie w CPU przy selekcji i wysyłaniu draw calls oraz w GPU przy rasteryzacji map.
- Portable WebGL2 w V1 świadomie ogranicza lampy z okluzją do ośmiu. Dodatkowych źródeł nie dopala bez cieni, aby nie wprowadzać przecieków przez ściany. Wielkość puli obiektów światła i liczba lamp rzeczywiście uczestniczących w oświetleniu to różne wartości.
- Naturalna czytelność wnętrz obejmuje przybliżenia shaderowe związane z pokojami i otworami; nie jest rozwiązaniem GI. Dalsze rozbudowywanie tych masek zwiększa liczbę zależności między geometrią, światłami i materiałami.
- Profile jakości V1 mają różnice materiałów i map cieni, a postprocessing zależy od backendu. Nie należy porównywać ich nazw bez sprawdzenia faktycznych ustawień.
- Pętla Dashboard V1 ma limit 50 FPS. Starsze benchmarki używały scen regresyjnych, a nie pełnego domu dostarczonego tutaj. Nie podajemy procentowego przyspieszenia V2 względem tych raportów.

Frontend HA na bazowym HEAD ma JS 9 881 944 B i CSS 260 972 B. POC kompilatora ma około 7,67 MB, a porównania około 2,76 MB; ten drugi zawiera **oba silniki**. Są to niezoptymalizowane narzędzia testowe, nie miarodajny rozmiar przyszłego Dashboard V2.

## 2. Zachować, adaptować, zastąpić

| Element | Decyzja | Uzasadnienie |
|---|---|---|
| `packages/core`: SceneGraph, schematy, walidatory, topologia, ID | Zachować | Jedno źródło edytowalnych danych; bez zależności od silnika |
| Zapis projektów HA, konfiguracja, przypisania i WebSocket API | Zachować | Renderer nie powinien zmieniać kontraktu integracji |
| React UI, edytor 2D/3D, narzędzia, panele, katalog | Zachować początkowo | Nadal mogą korzystać z obecnego Viewer/R3F |
| Lokalizacja/czas i obliczenia słońca | Wykorzystać przez adapter | Wyniki są danymi środowiska, nie shaderami V1 |
| Geometria CSG, instancje, deformacje, sloty i exporter | Wykorzystać w compilerze | Gotowy GLB zamiast powtórnego generowania domu na tablecie |
| PBR, skala UV, tekstury, szkło | Adaptować i zweryfikować | glTF przenosi dane, ale implementacje BRDF i transmisji różnią się |
| Picking, ID → akcja HA, cutaway, animacje | Adapter runtime | Semantyka pozostaje wspólna; operacje silnika są lokalne |
| `ItemLightSystem`, pule i selekcja lamp Dashboard | Zastąpić natywnymi klastrami i atlasem | Bez kopiowania ograniczeń i shaderów V1 |
| Shaderowe „indoor readability”, maski pokojów jako zamiennik GI | Usunąć z nowego runtime | Zastąpić poprawną okluzją, przygotowanym światłem pośrednim i odbiciami |
| Specjalne połączenia shadow-only z materiałami i pętla Dashboard/R3F | Przebudować w V2 | Jawne warstwy widoczności/casterów, cache i własny cykl życia canvas |

Usunięcie powyższych mechanizmów dotyczy przyszłego Dashboard V2. Działający Viewer/edytor V1 pozostaje dostępny jako rollback.

## 3. Rzeczywista scena i wspólny eksport

Użyto lokalnego `ha3d-real-project.json`: zapis HA `schema_version=1`, revision 131, 81 węzłów. Projekt zawiera jeden poziom, 17 ścian, 6 sufitów, 6 slabów, 6 drzwi, 7 okien, 24 itemy, 2 półki, 4 ogrodzenia i 6 stref, poza węzłami site/building/level. Modeli ani materiałów domu nie zastąpiono uproszczonymi obiektami.

Eksport ma osiem przypisań lamp, lecz tylko **sześć istniejących fizycznych emiterów**. Dwa przypisania lamp i jedno przypisanie sterowania oknem wskazują nieistniejące węzły. Adapter zachowuje je jako ostrzeżenia; nie zmienia danych i nie dorabia obiektów. Sekwencje 8/12/16 używają dodatkowych, jawnie oznaczonych źródeł `stress` we wnętrzach tego samego domu. Nie są to dodatkowe lampy użytkownika ani nowe modele. To ograniczenie dowodu dla układu 16 rzeczywistych opraw.

Wspólny tor:

```text
zapis HA3D V1 → walidacja i klon danych
  → istniejący portable exporter Pascal
  → korekty na własnym klonie eksportu
  → GLB + manifest semantyki
  → ten sam artefakt w PlayCanvas i Three.js
```

Manifest zawiera 81 ID, typy i rodziców, world TRS i macierze, powiązania HA, metadane klipów, authored visibility, strukturę, poziomy, poligony stref oraz pozycje/parametry emiterów. Offsety opraw są transformowane z katalogu do świata. Jedna encja może sterować kilkoma fizycznymi modelami; nie scalono ich w pojedynczą lampę. Jednostka to metr, układ prawoskrętny Y-up, rotacja quaternion XYZW. Światło 50 cd/range 8 m jest wspólnym wejściem testowym, nie pomiarem rzeczywistej mocy opraw.

Wykorzystano `preparePortableSceneFromViewer`, `serializePreparedSceneToGlb` i istniejące narzędzia tekstur. Compiler wymaga obecnie desktopowego Viewer do przygotowania geometrii; nie jest jeszcze headless usługą. Runtime porównania nie importuje Viewer ani `ItemLightSystem`; z V1 wykorzystuje wyłącznie czyste parsowanie koloru HA.

Przed finalnym pomiarem wykryto i wykluczono **30 niewidocznych proxy edytora**: 13 `cutout` drzwi/okien i 17 `collision-mesh` ścian. Eksport z `onlyVisible=false` przenosił te bryły i zatykał otwory. Filtr działa tylko na kopii POC i na rozpoznanych proxy; zachowuje semantyczne węzły oraz właściwe sufity/ściany. Nie poprawiano przy okazji exportera V1. Po tej korekcie powtórzono oba benchmarki, obrazy i bake; wcześniejszych liczb nie mieszano z finalnymi.

Ponadto wygenerowano brakujące normalne trzech zasobów i skopiowano primary UV na nierozwiązany kanał AO jednego modelu, z ostrzeżeniem. To wspólna korekta obu silników, a nie poprawne autorskie AO UV. Wymagane kanały tekstur bez UV powodują błąd. Zweryfikowano skończone atrybuty, indeksy, tekstury, grupy materiałowe i obecność wszystkich ID. Kamera PlayCanvas ma włączone natywne `renderSceneColorMap`, wymagane dla poprawnej dynamicznej refrakcji. Przezroczyste szkło zachowuje transmission; obie konfiguracje wykluczają szyby z nieprzezroczystych casterów, pozostawiając ramy.

Finalny wspólny GLB: **312 mesh instances / 117,945 trójkątów instancjonowanego modelu**, 54 materiały, 21 osadzonych tekstur i 13 klipów animacji; 21,509,468 B. Część materiałów zachowuje autorskie `KHR_materials_unlit`; nie wszystkie powierzchnie są lit PBR. Liczba trójkątów sumowana po węzłach GLB jest zgodna z przygotowanym modelem. SHA-256 źródła: `79bb6e951a8312001f872d2ed5744bda8e63db2eec5a29738a571cce72ce6a09`. SHA-256 GLB: `d725a47e4811e8a7bfb1d066cd2dc34527487c3ad4b78154b326522ba385cf3b`. Obie strony sprawdzają ten sam hash przed renderingiem.

Prywatny JSON, GLB, manifest z encjami i surowe klatki pozostają w lokalnym, ignorowanym `dist/ha3d-v2-poc`. Do dokumentacji włączono świadomie obrazy i agregaty pomiarów bez identyfikatorów encji/węzłów. Nie wykonano push.

## 4. PlayCanvas vs nowy Three.js

| Obszar | PlayCanvas 2.23.2 | Three.js 0.186.1 |
|---|---|---|
| Prototyp | Osobny canvas, natywny Engine | Osobny `WebGLRenderer`, bez Dashboard/R3F V1 |
| GLB/PBR | Natywny container/import materiałów | Natywny GLTFLoader/import materiałów |
| Wiele lamp WebGL2 | Natywne klastry i atlas cieni | Forward renderer z indywidualnymi shadow mapami |
| 12–16 lamp z cieniem w tym domu | Pełny obraz, bez błędów shaderów | Błąd samplerów, część PBR znika |
| Cache cieni statycznej geometrii | Natywne aktualizowanie na żądanie | Natywne `autoUpdate/needsUpdate`; nie usuwa limitu samplerów |
| Lightmaps | Natywny runtime baker i odbiór lightmaps | Odbiór lightmaps przez materiały; brak offline bake w tym POC |
| React | Canvas Engine obok istniejącego React UI | Możliwe dalsze R3F, ale bez starego systemu lamp |
| WebGPU | Dodatkowa opcja, nie uruchomiona tutaj | Dodatkowa opcja, nie uruchomiona tutaj |

PlayCanvas ma natywny system clustered lighting z atlasem dla lokalnych cieni. Ograniczenia komórek, atlasu i liczby lamp nadal wymagają budżetu; „clustered” nie oznacza darmowego renderowania dowolnej liczby cieni. W POC skonfigurowano 12×3×12 komórek, do 32 lamp oraz stały podział atlasu. [Dokumentacja PlayCanvas](https://developer.playcanvas.com/user-manual/graphics/lighting/clustered-lighting/), [LightingParams](https://api.playcanvas.com/engine/classes/LightingParams.html).

Aktualny moduł Three.js `ClusteredLighting` używa ścieżki WebGPU/compute/storage. W sprawdzonej implementacji r186 klastry obejmują point lights bez cieni; lampy z cieniami pozostają w zwykłej liście materiałów. Nie jest to gotowe rozwiązanie atlasu 16 occluded point lights dla `WebGLRenderer`. Samo przejście na nazwę „Forward+” nie usuwa sprawdzonego problemu. [Kod modułu](https://raw.githubusercontent.com/mrdoob/three.js/r186/examples/jsm/lighting/ClusteredLighting.js), [kod węzła świateł](https://raw.githubusercontent.com/mrdoob/three.js/r186/examples/jsm/tsl/lighting/ClusteredLightsNode.js).

Oba silniki mają licencję MIT. Licencja beta HA-specific layer oraz wszystkie noty Pascal/third-party pozostają bez zmian; cały fork nie staje się przez to MIT. [PlayCanvas LICENSE](https://raw.githubusercontent.com/playcanvas/engine/main/LICENSE), [Three.js LICENSE](https://raw.githubusercontent.com/mrdoob/three.js/r186/LICENSE). Nie ma potrzeby korzystania z chmurowego edytora PlayCanvas ani przenoszenia tam domu. Integracja React może być lokalna; [oficjalna dokumentacja React](https://developer.playcanvas.com/user-manual/react/).

Nie budowano prototypu Babylon.js. W przeanalizowanym zakresie nie znaleziono dowodu uzasadniającego rozszerzenie etapu o trzeci silnik.

## 5. Warunki i wyniki benchmarków

Windows 10, przeglądarka Codex IAB/Chromium 155, ANGLE/D3D11, NVIDIA RTX 3070 Ti, limit fragment shader texture units 16. W obu: WebGL2, 1280×720, DPR 1, AA wyłączone, identyczna kamera 45° i GLB, ACES/exposure 1, zerowy ambient/GI, sześć prawdziwych i do dziesięciu testowych emiterów. Lokalny cień ma 256 px na twarz; sun 2048 px. Atlas PlayCanvas 3072²/4×4 daje tę samą docelową rozdzielczość twarzy omni. Natywne filtry, bias i algorytmy nie są identyczne.

Każdy przypadek: 0,5 s stabilizacji, 2,5 s pomiaru; dodatkowe powtórzenie 16 lamp. Jedna aktywna karta, bez limitu 50 FPS. Około 165 FPS jest sufitem odświeżania tego stanowiska, nie nieograniczoną wydajnością silnika. Krótkie pomiary pokazują koszt i awarie, nie stabilność wielogodzinną czy throttling termiczny.

CPU to średni czas update + wysyłania renderingu na głównym wątku, nie procent wykorzystania procesora. GPU pochodzi z faktycznych, dostępnych, non-disjoint wyników `EXT_disjoint_timer_query_webgl2`. Draw calls i trójkąty liczy wspólna instrumentacja GL, także we wszystkich shadow passach; obejmuje indexed/nonindexed oraz instanced calls. To koszt wysyłanej geometrii, nie liczba unikalnych trójkątów domu. Korektę licznika `drawArrays` uwzględniono w finalnym przebiegu.

| Silnik / aktywne i occluded źródła | Mean ms | p95 ms | FPS | CPU ms | GPU ms | Draw calls | Trójkąty/pass sum | Obraz |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| PC / 1 | 6.06 | 6.20 | 164.99 | 1.89 | 0.43 | 1115 | 323944 | poprawny |
| PC / 4 | 6.14 | 6.20 | 162.99 | 3.10 | 1.23 | 2210 | 719030 | poprawny |
| PC / 6 | 6.57 | 12.10 | 152.21 | 4.20 | 5.60 | 2960 | 894773 | poprawny |
| PC / 8 | 7.18 | 12.20 | 139.30 | 5.11 | 6.58 | 3686 | 1135127 | poprawny |
| PC / 12 | 13.80 | 24.10 | 72.49 | 13.36 | 12.23 | 5274 | 1463565 | poprawny |
| PC / 16 | 14.52 | 18.30 | 68.88 | 14.05 | 13.16 | 6846 | 1916014 | poprawny |
| PC / 16 powtórzenie | 13.53 | 18.30 | 73.91 | 13.03 | 12.39 | 6846 | 1916014 | poprawny |
| Three / 1 | 8.96 | 12.20 | 111.61 | 8.74 | 7.51 | 1609 | 600012 | poprawny |
| Three / 4 | 13.36 | 18.20 | 74.85 | 13.19 | 12.10 | 3096 | 1456509 | poprawny |
| Three / 6 | 16.43 | 18.30 | 60.87 | 16.21 | 15.41 | 4156 | 1924935 | poprawny |
| Three / 8 | 20.49 | 24.30 | 48.81 | 20.30 | 19.41 | 5185 | 2458582 | poprawny |
| Three / 12 | 28.31 | 30.40 | 35.33 | 28.12 | 26.82 | 7348 | 3391805 | **nieważny** |
| Three / 16 | 33.13 | 36.50 | 30.18 | 32.90 | 30.89 | 9521 | 4435003 | **nieważny** |
| Three / 16 powtórzenie | 31.62 | 36.40 | 31.62 | 31.41 | 29.75 | 9521 | 4435003 | **nieważny** |

Wartości nieważne nie uczestniczą w rankingu wydajności. Przy 12–16 lampach Three.js zgłasza `FRAGMENT shader texture image units count exceeds MAX_TEXTURE_IMAGE_UNITS(16)`; widoczny jest ubytek podłóg i modeli PBR. Wysoki FPS pustszego obrazu, także po cache cieni, nie jest sukcesem.

| Silnik / 16 aktywnych źródeł | Shadow policy | Mean / p95 ms | FPS | CPU / GPU ms | Draw calls | Trójkąty/pass sum | Ocena |
|---|---|---:|---:|---:|---:|---:|---|
| playcanvas | 4 | 6.06 / 6.20 | 164.99 | 2.88 / 0.98 | 2210 | 719030 | przecieki — diagnostyka |
| playcanvas | 0 | 6.06 / 6.10 | 164.99 | 1.20 / 0.59 | 650 | 228644 | przecieki — diagnostyka |
| playcanvas | cached | 6.06 / 6.10 | 164.99 | 0.98 / 0.76 | 322 | 110841 | cache statycznej sceny |
| three | 4 | 13.35 / 18.20 | 74.89 | 13.16 / 12.42 | 3096 | 1456509 | przecieki — diagnostyka |
| three | 0 | 6.11 / 6.20 | 163.80 | 5.55 / 1.91 | 954 | 352543 | przecieki — diagnostyka |
| three | cached | 6.06 / 6.10 | 164.99 | 3.40 / 0.25 | 639 | 234764 | **nieważny obraz** |

Ograniczenie liczby dynamicznych shadow passów jest skuteczne, ale w wariantach 4/0 pozostałe lampy świecą przez ściany. To diagnostyka kosztu, nie dopuszczalny profil produkcyjny. Zamiast wyłączania okluzji należy przechowywać poprawne cienie nieruchomych emiterów i aktualizować dotknięte mapy po ruchu geometrii/źródła. Produkcyjny adapter musi uwzględnić drzwi, okna, przesunięcie modeli, przebudowę ścian oraz odzyskanie kontekstu. POC potwierdza statyczny cache, nie pełną animowaną invalidację.

Przy 16 lampach PlayCanvas średnio osiąga 68,88–73,91 FPS, lecz p95 18,3 ms przekracza budżet 16,67 ms. Nie zaliczamy więc celu stabilnych 60 FPS dla wszystkich cieni odświeżanych co klatkę. Cache redukuje CPU z około 13–14 ms do 0,98 ms i GPU z około 12–13 ms do 0,76 ms, przy zachowaniu poprawnego statycznego obrazu. To uzasadnia cache i selektywne aktualizowanie map zamiast rezygnacji z okluzji.

| Pomiar | PlayCanvas | Three.js |
|---|---:|---:|
| Parse → first CPU submission, ms | 430.90 | 515.20 |
| Navigation → first CPU submission, ms | 681.10 | 850.20 |
| Same-asset scene swap, ms | 311.00 | 686.40 |
| ON/OFF → drugi RAF, ms (kolejno OFF/ON/OFF/ON) | 10.90, 12.50, 11.50, 13.20 | 14.50, 33.00, 15.50, 27.50 |
| Sześć źródeł z cache, FPS | 164.99 | 125.04 |

PlayCanvas raportuje około 198.0 MiB alokacji silnika. Three.js przy jednym źródle raportuje 31 tekstur i 323 geometrii; bytes/VRAM są niedostępne. Liczniki zasobów nie są pomiarem wykorzystania pamięci urządzenia ani porównywalnym bilansem obu silników.

Czas pierwszego renderu oznacza parsing + przygotowanie + pierwsze CPU submission, po pobraniu GLB. Czas od nawigacji obejmuje również wspólny bundle dwóch silników i lokalny transport. Scene swap to ponowny parse **tego samego** artefaktu, z wymianą i disposal; nie test innego projektu ani zimnego cache sieciowego. ON/OFF mierzy wejście do drugiego RAF, nie prezentację na wyświetlaczu i nie opóźnienie HA WebSocket.

## 6. Lampy, okluzja i stabilność

| Próba | PlayCanvas | Three.js |
|---|---|---|
| Pojedynczy widoczny wkład | 16/16 źródeł | 16/16 źródeł pojedynczo |
| Najmniejszy wkład, changed pixels | 12502 | 12476 |
| Odwrotna kolejność 12 aktywacji | 0 changed pixels | 0, ale obraz nieważny — nie zaliczono |
| Powrót kamery perspective → top przy 12 | 0 changed pixels | 0, ale obraz nieważny — nie zaliczono |
| RGB/RGBW/2700 K/6500 K/dim na 6 źródłach | różne sumy RGB, obraz poprawny | różne sumy RGB, obraz poprawny |
| Błędy w całej sekwencji | 0 | 25; shader samplers przy 12/16 |

Zmiany RGB/RGBW/CCT/brightness wykonują aktualizacje światła bez przebudowy GLB. RGBW dodaje liniową energię kanału białego i normalizuje kolor; jest to wspólne przybliżenie urządzenia, nie spektrometryczna kalibracja oprawy. Zmiana sum pikseli potwierdza reakcję, a nie poprawność kolorymetryczną. Mapowanie wielu fizycznych modeli do jednej encji i niezmienność importu sprawdzają targeted tests. Nie podłączano rzeczywistego HA, więc nie deklarujemy testu end-to-end jego API.

Geometry audit: **6/6** promieni nad rzeczywistymi emiterami trafia w sufity; **8/8** próbek dużych powierzchni szyb ma prześwit przy promieniu ±0,3 m; **12/15** odcinków między emiterami przecina strukturalne przeszkody. Trzy pozostałe odcinki nie są automatycznie błędem — mogą łączyć emitery we wspólnym wnętrzu. Ten audyt jest testem geometrii, nie shaderów GPU ani wszystkich otworów.

Ukrycie sufitu/roof dotyczy warstwy widocznej przez kamerę. Geometria pozostaje w warstwach shadow cameras obu silników. Obrazy jednej lampy pokazują oświetlenie jej wnętrza przy ciemniejszych sąsiadach; wariant bez cieni pokazuje przeciek. Nie stosowano masek sztucznie przyciemniających sąsiednie pokoje. Prześwity sprawdzano w geometrii przy wykluczeniu transmisyjnych szyb; native GPU shadows wykluczają clear glass jako opaque caster.

Nie twierdzimy, że ograniczony zestaw promieni i screenów dowodzi braku wszystkich przecieków, prawidłowej transmisji barwionego szkła lub wszystkich stanów drzwi. W POC nie wykonano kontrolowanego ruchu opraw ani odtworzenia pełnych animacji otwarcia. To konkretne kryteria walidacji migracji, a nie powód do kontynuowania wielomiesięcznego porównywania silników.

## 7. Porównanie obrazu

Poniższe obrazy używają tej samej finalnej geometrii, wejść światła, ekspozycji i kamery. Dzień/zmierzch pokazują perspektywę, noc widok z góry. „Top” jest kamerą perspektywiczną patrzącą pionowo, nie innym rzutem ortograficznym.

**Obserwacje wizualne:** oba silniki zachowują tekstury i materiały domu w poprawnych wariantach. Three.js daje w tej konfiguracji więcej szczegółów drewna i mniej przepaleń; PlayCanvas mocniej rozjaśnia otoczenie lamp. Przyjęcie równej ekspozycji i 50 cd nie daje równego rozkładu radiancji: natywne falloff/normalizacje BRDF i ACES różnią się. Nie podbijano ekspozycji jednego silnika dla korzystniejszego screena i nie przenoszono shaderów V1. Przed docelowym profilem trzeba skalibrować oba pojęcia natężenia na powierzchni referencyjnej; wybór silnika opiera się na architekturze i poprawności wielu cieni, nie na jasności.

Bez IBL/reflection probes metale i nieoświetlone elementy są zbyt ciemne, a bez pośredniego światła wnętrza dzienne nie mają docelowej naturalności. Nocne słońce/kolor nieba jest tylko wspólnym niskim światłem kierunkowym, bez astronomii i fizycznego nieba. Cienie 256 px mają aliasing/bias i miejscami ukośne wzory; nie zaliczamy wymagania „brak ukośnych pasów” jako produkcyjnie spełnionego. Nie zaobserwowano masowej utraty primary UV po przygotowaniu UV2, ale nie wykonano pełnego audytu wszystkich powierzchni z bliska. PBR, transmisja i jakość cieni pozostają kryteriami odbioru następnego etapu.

## 8. Scene compiler, bake i GI

Wykonano rzeczywiste przygotowanie UV2 przez glTF-Transform 4.5.1/watlas 1.0.1. Kontrola porównuje trójkąty z zachowaniem winding, pozycje, normalne i istniejące primary UV; kompaktowanie nieużywanych wierzchołków nie jest utratą geometrii. Nie stosowano zmniejszenia liczby trójkątów. [API unwrap](https://gltf-transform.dev/modules/functions/functions/unwrap).

UV2: 7 → 334 triangle primitives z UV2; 117,457 → 117,457 unikalnych trójkątów zasobów; hash kontrolowanej geometrii identyczny. Przygotowanie trwało **14.60 s**, wynik ma 25,555,952 B i hash `fec36e680295800e3f18d9782a52ce3a74b4e170b6a31945a9daf835a7ba2912`. Liczba unikalnych trójkątów jest mniejsza od sumy instancji, ponieważ GLB współdzieli zasoby.

Native bake: **312 komponentów**, **692.0 ms** czasu CPU obejmującego konfigurację, synchroniczną funkcję i submission; brak GPU completion fence, więc nie deklarujemy pełnego czasu zakończenia bake na GPU. Before/after: **164.99 → 164.99 FPS**, CPU 1.31 → 1.54 ms, GPU 0.50 → 0.53 ms. Zmiana 641,437 pikseli / mean absolute RGB 11.22. **Nie wykazano wzrostu FPS**: oba warianty już osiągały limit odświeżania dzięki cache. Alokacji before/after nie interpretujemy jako izolowanego kosztu lightmaps, ponieważ wyłączono także dynamiczne słońce i jego zasoby.

Natywny bake PlayCanvas przygotowuje direct lighting oraz ambient occlusion, **nie global illumination**. Tutaj wypieczono dzień: słońce + 8 próbek ambient AO, max 128 px/mapę, multiplier 8; wszystkie lampy HA wykluczono z bake i pozostawiono dynamiczne. Po bake wyłączono dynamiczne słońce, aby nie dublować jego wkładu. Obraz OFF zachowuje bazę dzienną, usuwając wkład lamp. Mapy są zależne od środowiska; reload jest konieczny przed inną porą lub scene swap w tym małym prototypie. [PlayCanvas runtime lightmaps](https://developer.playcanvas.com/user-manual/graphics/lighting/runtime-lightmaps/).

Próba potwierdza import przygotowanych UV2, współpracę map z dynamicznymi lampami i koszt renderingu. Nie dowodzi jakości Cycles ani przyspieszenia na iPadzie. Zerowe liczniki poszczególnych passów w produkcyjnej kompilacji statystyk baker'a nie są pomiarem zerowego kosztu; raport wykorzystuje elapsed wall time i liczbę map. Odbioru tych samych map przez Three.js nie zaimplementowano, więc nie porównujemy bake FPS między silnikami.

**Proponowany wariant A:** przygotowanie poza tabletem statycznej geometrii, AO, pośredniego światła naturalnego i reflection probes; RGB/CCT/ON/OFF pozostają dynamiczne. Dla zmiennego słońca oddzielić stabilne AO/indirect od dynamicznego direct sun albo przechowywać ograniczony zestaw stanów środowiska. Cache kluczować hashem grafu, zasobów, wersji compiler/bake i parametrów środowiska. Zmiana ściany, otworu, materiału lub transformacji casterów unieważnia wynik; sam kolor/ON/OFF lampy nie przebudowuje domu.

Blender Cycles jest kandydatem do rzeczywistego offline GI bake; Blender nie jest zainstalowany i nie wykonano tu takiego bake. Trzeba zachować liniową przestrzeń wyników, osobną bazę indirect, skalę świata i odpowiednie UV2. [Dokumentacja Cycles baking](https://docs.blender.org/manual/id/4.4/render/cycles/baking.html). Runtime bake desktopowy powyżej jest próbą możliwości, nie wdrożeniem usługi serwerowej.

**Wariant B — osobne maski/wkłady emiterów:** rozważyć dopiero dla wybranych nieruchomych źródeł. Maska widoczności może wspierać okluzję; mapa RGB wkładu zależy również od geometrii, materiałów i koloru. Zestaw osobnych map dla 16 lamp zwiększa pamięć/transport i wymaga dodatkowego składania materiałów, wracając do własnych shaderów. Nie rekomendujemy go jako podstawy etapu 2 i nie implementowano go w POC.

KTX2/Basis nadaje się do ograniczania transportu i pamięci odpowiednich tekstur glTF, lecz wybór kompresji map liniowych/HDR wymaga osobnego pomiaru jakości. W POC nie wykonano kompresji KTX2 ani generowania reflection probes, zatem brak liczbowej obietnicy oszczędności. [KHRTextureBasisu](https://gltf-transform.dev/modules/extensions/classes/KHRTextureBasisu). Lightmaps per object także wpływają na batching i liczbę zasobów; niskie koszty tutaj nie gwarantują ich dowolnego skalowania.

## 9. iOS/Safari i ryzyka

WebGL2 jest wspólną bazą i pozwala uniknąć uzależnienia ukończenia V2 od WebGPU. Wsparcie silnika/przeglądarki nie potwierdza FPS, budżetu pamięci ani poprawności odzyskania kontekstu dla konkretnego iPhone'a/iPada. [PlayCanvas supported browsers](https://developer.playcanvas.com/user-manual/engine/supported-browsers/).

Safari 26 wprowadza WebGPU, ale nie traktujemy tego jako gwarancji wszystkich starszych urządzeń/systemów ani rozwiązania okluzji Three.js. [WebKit — Safari 26](https://webkit.org/blog/16993/news-from-wwdc25-web-technology-coming-this-fall-in-safari-26-beta/). Konkretny [raport WebKit 301627](https://bugs.webkit.org/show_bug.cgi?format=multiple&id=301627) jest sygnałem ryzyka danej ścieżki, nie dowodem, że cały WebGPU/iOS jest nieprzydatny.

**Nie było dostępnego rzeczywistego iPada/iPhone'a do pomiaru. Cel 30 FPS na iPadzie nie jest zweryfikowany.** Następny etap zaczyna się od krótkiej bramki na docelowym iPadzie i iPhonie: ten sam artefakt, 6 i 16 źródeł, cached shadows, RGBW/CCT, ruch kamery, resize/rotate, background/foreground i context loss. Zmierzyć 5–10 minut obciążenia, pamięć, cold load i termiczne pogorszenie. Jeżeli profil z pełną okluzją nie osiąga 30 FPS, dostosować rozdzielczość/atlas/tekstury i zakres map, zachowując wkład wszystkich lamp. Nie wracać automatycznie do unshadowed leakage.

Największe ryzyka: pamięć tekstur/atlasu i lightmaps; rozdzielczość/bias cieni przy skalowaniu; invalidacja drzwi/okien; różnice shaderów/transmisji; kontekst WebGL i disposal; koszt przebudowy klastrów CPU; brak IBL/GI oraz nieskalibrowana fotometria. Te ryzyka wymagają odbioru, ale nie podważają zmierzonej przewagi natywnego atlasu nad sprawdzoną ścieżką samplerów Three.js.

## 10. Rekomendowana architektura V2

```mermaid
flowchart LR
  E[Edytor React / Pascal V1] --> G[SceneGraph i schemat V1]
  G --> C[Scene compiler i cache]
  C --> A[GLB + manifest + mapy i probes]
  A --> R[Dashboard PlayCanvas WebGL2]
  H[Istniejący adapter HA / WebSocket] --> S[Stan encji i akcje]
  S --> R
  R --> S
  B[Offline baker na PC / serwerze] --> A
```

Kontrakt artefaktu powinien być czystą strukturą danych, poza zależnościami Three.js/PlayCanvas i bez editor vocabulary w core. Compiler wykorzystuje adapter istniejącej geometrii, a kod silnika znajduje się w odrębnym runtime. GLB jest odtwarzalnym wynikiem SceneGraph, nie drugim edytowalnym modelem budynku. Dashboard nigdy nie ręcznie synchronizuje dwóch domów.

Runtime obejmuje natywny import GLB, materiały, klastry/atlas, kamery i wybór profilu jakości. Adapter HA mapuje entity state na wszystkie emitery powiązane przez manifest oraz picking ID na istniejące akcje. Warstwy widoczności i casterów są jawne. Przeniesienie sufitu do cutaway nie usuwa jego okluzji. Cache cieni ma jawne zależności od geometrii i animacji. Statyczne mapy/probes są niezależne od ON/OFF i kolorów urządzeń.

Edytor może pozostać przy Viewer/R3F podczas pierwszego wdrożenia Dashboard V2. To ogranicza ryzyko interakcji 2D/3D i zachowuje istniejące projekty. Przyszłe przenoszenie preview nie jest warunkiem wyboru silnika. Nie wprowadzać do `packages/core` obiektów PlayCanvas, shaderów, widoków czy `useEditor`; nie rozszerzać Viewer o zależności od narzędzi edytora.

WebGPU pozostaje opcją optymalizacyjną po bazowym odbiorze WebGL2. Nie uzależniać danych użytkownika ani architektury HA od backendu. Three.js pozostaje dobrym wyborem dla skromniejszego budżetu lamp albo gdy zespół świadomie akceptuje własny atlas/nowy pipeline; w zadanych priorytetach zwiększałoby to dług technologiczny bez potwierdzonej przewagi obrazu.

## 11. Plan migracji projektów i rollback

Nie migrować zapisów V1 ani przypisań. Każdy istniejący projekt ładuje się tym samym walidatorem, a artefakt jest generowany dodatkowo. Ostrzeżenia o nieistniejących węzłach nie powodują automatycznych zmian. Zachować kontrolę właściciela nad ewentualnym naprawianiem przypisań.

1. **Kontrakt i compiler/cache:** wersjonowany manifest, ID/clips, jawne materiały i shadow roles, usuwanie proxy, kompletna walidacja GLB, cache/hash; zachować możliwość przygotowania z desktopowego Viewer.
2. **Dashboard PlayCanvas za feature flag:** istniejący HA adapter, wiele modeli jednej encji, picking/akcje, kamera/cutaway, disposal i rollback do V1. Zaliczyć bramkę rzeczywistych urządzeń iOS przed rozszerzeniem UI.
3. **Docelowa jakość:** kalibracja fotometrii i CCT/RGBW, naturalne światło, stabilne shadow cache dla animacji, UV2/indirect AO, probes; porównanie referencyjnych powierzchni oraz okien/otworów we wszystkich stanach.
4. **Budżety i odporność:** iPad ≥30 FPS, Windows stabilne 60 FPS w przyjętym profilu; 16 źródeł bez zaniku, ograniczone dynamiczne aktualizacje cieni z zachowaną okluzją; pamięć, resize, context recovery, cold load i testy długotrwałe.
5. **Odbiór beta:** zestaw rzeczywistych projektów i edytorowych regresji, instrukcja przełączania V1/V2, stopniowe udostępnianie. Zasady beta lock i licencji pozostają obowiązujące. Publikacja jest oddzielnym, późniejszym zadaniem.

Każdy krok kończy się działającym checkpointem i zachowuje uruchamialny V1. Sam artefakt cache można odtworzyć, więc jego unieważnienie nie niszczy projektu. Dalsze prace wymagają zatwierdzenia użytkownika; POC kończy się tutaj.

## 12. Orientacyjny nakład i granice decyzji

Szacunek inżynierski dla jednego programisty: **8–12 tygodni**, przy zachowaniu obecnego edytora i ograniczonym zestawie profili oświetlenia. Nie jest to pomiar ani gwarancja harmonogramu. Kontrakt/compiler 1–2 tyg., Dashboard/HA adapter 2–3, grafika/bake/animowana okluzja 2–4, urządzenia i odporność 1–2, odbiór beta około 1; część prac nakłada się.

Automatyczny headless compiler, pełna usługa Cycles, rozbudowane GI zmienne w czasie lub przeniesienie całego edytora do PlayCanvas zwiększą zakres. Ryzyko importu materiałów/pluginów i dostępność docelowych urządzeń mogą wydłużyć odbiór. Nie proponujemy miesięcy dalszych prototypów silników: atlas/cluster i limit samplerów dają wystarczający dowód do wyboru. Pozostałe próby są wąskimi bramkami implementacji, z konkretnym kryterium sukcesu lub powrotu do V1.

## 13. Checkpointy, testy i źródła wyników

Branch: `codex/ha3d-v2-renderer-poc`. Baza: `890a48b6`. POC-1: `fbeacbbf` — izolowany compiler i kontrakt wspólnej sceny. POC-2: `3c19dd8d` — finalny wspólny eksport, porównanie lamp/cieni, pomiary, obrazy i native bake. Raport i rekomendacja stanowią POC-3; jego SHA wskazuje HEAD brancha po końcowym commicie.

Targeted tests: `bun test tools/ha3d-v2-poc/poc.test.ts` — **10 pass, 0 fail, 31 assertions**. Build obu stron POC przeszedł. Bun 1.3.12 wypisuje nieblokujący komunikat directory mismatch i istniejące ostrzeżenie JSX key/spread w źródle edytora; nie zmieniano V1 w celu ich ukrycia. Zweryfikowano offline UV2, audit okluzji, oba browser suites, supplemental checks, native bake i porównywalne obrazy.

Zagregowane dane: [measurements.json](v2-poc/measurements.json). Instrukcja odtworzenia: [README POC](../../tools/ha3d-v2-poc/README.md). Zrzuty domu, surowe dane i prywatne artefakty pozostają w lokalnych plikach weryfikacji.

Zmiany ograniczają się do `tools/ha3d-v2-poc` i dokumentacji. Finalny checkpoint ma czysty working tree. Nie zmieniono schematu projektu, API HA, Dashboard V1, produkcyjnego frontendu, paczek ZIP, wersji integracji ani beta license/lock. Nie uruchomiono pełnych testów repozytorium ani GitHub Actions; nie otwarto PR, nie wykonano push/merge i nie opublikowano wydania. **STOP po POC-3.**
