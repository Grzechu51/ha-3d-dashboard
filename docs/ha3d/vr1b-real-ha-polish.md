# VR-1B — Real HA Feedback Polish, local.7

## Zakres i checkpoint

2026-10-09. Praca bezpośrednio w `F:/Codex/HA3D`, od czystego lokalnego
checkpointu `3b5112b89b7645a7586cc05df24c870e2092156c` (VR-1/local.6).
Branch: `codex/vr1b-real-ha-polish`. Jeden końcowy commit lokalny; jego SHA,
rozmiar ZIP-a i SHA256 znajdują się w końcowym
`dist/audit/vr1b-checkpoint-report.md` oraz `dist/audit/vr1b-package-metadata.json`.
Te lokalne artefakty powstają po commicie, aby nie wpisywać do niego własnego SHA.

Manual ZIP: `F:/Codex/HA3D/dist/ha_3d_dashboard-v0.3.0-beta.28-local.7.zip`.
Źródłowa wersja pozostaje `0.3.0-beta.28`; local.6 jest zachowany.
Bez push, PR, Actions, merge, publikacji i zmian na main. Zachowano beta lock,
licencję ewaluacyjną oraz notices Pascal/third-party. STOP przed VR-2/VR-3/G2/G3.

## VR-1B.1 — światło i kamera

### Przyczyny i zmiany

| Problem | Potwierdzone źródło / diagnoza | Zmiana |
| --- | --- | --- |
| Słońce przez pełne przegrody, Day zbyt jasny | Auto dodawało drugi directional do tematycznego key 4 i fill 0.6 bez cienia. Key miał shadow intensity 0.75; przy słabym świetle jeszcze mniej. Strop nie miał castShadow. | HA podaje kierunek do istniejącego `Lights`, zastępując kierunki tematu jednym źródłem. Cień blokuje całą bezpośrednią składową; bez manipulowania zapisanymi kolorami ani ekspozycją. Strop jest casterem. |
| Okno i rama | Ściana ma rzeczywisty geometryczny otwór. Elementy okna nie uczestniczyły spójnie w local caster layer; pełne potraktowanie szkła jako castera blokowałoby otwór. | Opaque widoczne ramy/drzwi/przesłony rzucają cień. Transparent/transmission panes i niewidzialne hitboxy są pomijane. Flagi castShadow są przywracane po demontażu. |
| Cutaway otwiera wnętrze na słońce | Ukrycie root dachu/stropu usuwało jego caster. | Proxy shadow-only pożycza rzeczywistą geometrię i world matrix dachu/stropu. Działa tylko przy ukrytym root i widocznych przodkach, aktualizuje geometrię, zachowuje otwory. Ukrycie całego poziomu wyłącza proxy. Nie trafia do scene graph/storage. |
| MEDIUM / HIGH przebicia przy połączeniach | Brakujące castery oraz zbyt duży normalBias odsuwają cień od cienkich ścian. Nie potwierdzono z-fighting ani fizycznej szczeliny w testowej geometrii. | Dla świateł HA requiresOcclusion: normalBias 0.015 → 0.002, bias −0.0001 → −0.00002. Solar normalBias 0.015, bias −0.0001. Zachowano pełne ściany i intensywność lamp. Nie naprawia to rzeczywistej dziury w modelu. |
| LOW lampy poza budżetem mało czytelne | LOW ma dwa shadow slots HA; mały world-space glow z daleka stawał się subpikselowy. | Każda lampa ON zachowuje subtelny depth-tested glow, w LOW minimum 12 CSS px, obliczone z projekcji i odległości. Bez dodatkowego point light bez okluzji. |
| Zmiana profilu i mapy directional | Zmiana mapSize musi synchronizować istniejący render target przed kodowaniem ShadowNode. | Target directional jest jawnie skalowany w efekcie, analogicznie do poprawki punktowych map VR-1. |
| Menu przesuwa kamerę | Efekt framing miał width/height w zależnościach i ponownie wykonywał ostatni request przy resize. | Raz zastosowany request nie jest ponawiany przez resize/selection. Nowy jawny Fit/Iso/Top/Front/Right nadal działa. |
| Zbyt luźny Fit | Usable NDC 0.84 dawało 8% marginesu z każdej strony. | 0.92 daje 4%; nadal analityczne dopasowanie wszystkich narożników AABB do FOV, aspect, depth i ortho frustum. |

Auto: north = −Z, east = +X; azymut i wysokość z `sun.sun`, światło 1.8 powyżej
6°, płynne wygaszenie do horyzontu. Day/fallback: 1.8, ciepła biel. Dusk: 0.35,
ciepły niski kierunek. Night: 0.025, chłodne światło z naturalną okluzją.
To delikatna prezentacja nocna, bez obliczania astronomicznej pozycji księżyca.
Ambient/hemi/IBL mogą nadal rozjaśniać pokój; nie są bezpośrednim promieniem.
Żaden profil nie wyłącza globalnie cieni słonecznych/księżycowych.

Zmiany produkcyjne: `apps/editor/components/ha3d/ha3d-sun-environment.tsx`,
`ha3d-local-light-occluders.tsx`, `ha3d-presentation.tsx`,
`ha3d-dashboard-camera.tsx`; `apps/editor/lib/ha3d/dashboard-camera.ts`;
`packages/viewer/src/components/viewer/lights.tsx`, nowy `scene-key-light.tsx`
i export w `packages/viewer/src/index.ts`;
`packages/viewer/src/systems/item-light/item-light-system.tsx`;
`packages/nodes/src/ceiling/renderer.tsx`. Core i HA storage/services bez zmian.
`SceneKeyLight` jest per-scene wejściem do istniejącego światła, bez drugiego
renderera ani globalnego poola HA.

### Dowody lokalne

Galeria: [BEFORE / AFTER](../../dist/visual-audit/vr1b/index.html),
[pełne pomiary](../../dist/visual-audit/vr1b/comparison.json).
Surowe screenshoty/receipts: `dist/audit/vr1b-images/`.
Sześć par ma identyczną macierz kamery i zero save calls:
solar-window, solar-none, solar-hole, highlight-low, highlight-ultra, many-low.
Solar: Auto, azymut 90°, elevation 30°, wszystkie lampy OFF.

![BEFORE po lewej, AFTER po prawej](../../dist/visual-audit/vr1b/before-after-solar.jpg)

Kontrola AFTER, pełna ściana po lewej i rzeczywiste okno po prawej, oba stropy
ukryte w prezentacji. Zachowany cień domu i zewnętrznego castera na gruncie.
Okno oświetla lokalny obszar podłogi i mebla, otaczający pokój pozostaje w cieniu.
Średnia jasność tego samego ROI podłogi (100×35 px, x565/y380): 79.23 → 94.01
w skali 0–255. JPEG i ambient ograniczają dokładność tego pomiaru.

![Ściana vs okno, ukryty strop](../../dist/visual-audit/vr1b/wall-window-proof.jpg)

| Akceptacja | Wynik lokalny | Dowód / granice |
| --- | --- | --- |
| Dom i otoczenie rzucają kierunkowe cienie | PASS, fixture | solar-window/none/hole + hidden-none-top; teren i zewnętrzny block caster. |
| Pełna ściana nie przepuszcza promienia | PASS, fixture | hidden-none-top, porównanie z window; odbicia/ambient pozostają. |
| Okno przepuszcza przez rzeczywisty otwór | PASS, fixture | Wycięcie w wall, szkło/ramy; jasna plama i oświetlony mebel. Subtelny cień cienkiej ramy ogranicza rozdzielczość map. |
| Ukryty strop nadal blokuje światło z góry | PASS, fixture + unit | hiddenCover, real geometry; unit dla transform/warstw/poziomu/cleanup. |
| Zmiana azymutu | PASS, statyczne kontrole | 90° → 270° obraca cień na działce i usuwa wschodnią plamę okna; solar-west. Nie jest to pomiar temporal flicker. |
| Auto/Day/Dusk/Night | PASS, fixture + unit | `vr1b-environment-modes.json`: jedno directional 1.8 / 0.35 / 0.025; screeny. |
| LOW/MEDIUM/HIGH/ULTRA okluzja solar | PASS, fixture | solar-low/medium/high i hidden-window-top. LOW upraszcza krawędzie cieni, nie usuwa blokujących przegród. |
| Wszystkie lampy ON czytelne w LOW | PASS, fixture | `after-many-24-low.json`: 24 glows, 2 point lights, 49.998 FPS. |
| Menu, Dashboard/Editor, projekcje | PASS, lokalne UI | Szeroki 1024×768: obie projekcje, All/Level. Wąski 640×900: Dashboard obie projekcje, Editor perspective. Unit cross-matrix pokrywa oba typy, 3 aspekty/FOV, 5 presetów i 3 bounds. |
| Rzeczywista scena HA / realne dachy skośne | NOT RUN | Brak podłączonej sesji/aktualnego projektu użytkownika. Nie oznaczono real HA PASS. |

Menu BEFORE: po Fit pozycja zmieniała się o ok. 1.85 m. AFTER: macierz jest
identyczna przy viewport buffer 1280→860, Editor ortho 680→968 i perspective
668→968. Wąski Editor: 640×251→640×775→640×251, bez zmiany macierzy.
Receipts: `vr1b-before-menu.json`, `vr1b-after-menu.json`,
`vr1b-after-menu-ortho-level.json`, `vr1b-editor-menu.json`,
`vr1b-editor-perspective.json`, `vr1b-editor-narrow-verified.json`,
`vr1b-dashboard-narrow*.json`, `vr1b-camera-logs.json` w `dist/audit/`.
Przejście breakpointu desktop→mobile remountuje istniejący layout; test Menu
wykonano po ustabilizowaniu nowego layoutu. Nie deklaruje to zachowania pozy
przy samym przekroczeniu breakpointu. Początkowa mobilna próba była nieważna:
HUD fixture przykrywał Menu i kliknięcie wybierało Fixture orthographic.
Powtórka przez aktywację właściwego przycisku Enter dała stabilny wynik.

## VR-1B.2 — obrysy, assets, trawa i UI

| Problem | Diagnoza | Zmiana / wynik |
| --- | --- | --- |
| Schodkowy amber | Nearest ID mask jest potrzebna dla logical object, ale binary coverage nadal aliasuje przy wyświetleniu. Bezpośrednie linear filtrowanie IDs zlewałoby obiekty. | Oddzielny bounded RGBA coverage target i liniowa filtracja obliczonego koloru/alpha z tent o szerokości 1 CSS px. Opaque offscreen material przechowuje niepomnożone RGBA; finalny overlay miesza je raz. Zachowane logical silhouette, amber, widoczność przez ściany. |
| Terrain/MEP/Roof | 404/CORS nie odtworzono. Pliki są już w local.6 i źródłach; nie dodano ich duplikatów. | W UI obrazki complete=true: Roof500², MEP1024², Terrain500². Packager teraz sprawdza static build-palette references i pakuje wszystkie ikony dynamicznie. ZIP kontroluje rzeczywiste pliki/ścieżki/bajty. Przyczyna błędu na instalacji użytkownika pozostaje niepotwierdzona. |
| Teren jednolity | Default lot używał samego koloru Lambert. | Oryginalna lekka lokalna tekstura grass 128², 11 976 B, repeat co2 m w world XZ, SRGB/anisotropy4, real lighting/shadows. Fallback koloru po błędzie i Materials OFF. Bez geometrii źdźbeł. |
| Projection w Dashboard | Brak wyboru w rozwijanych narzędziach. | Perspective/Orthographic w View tools korzystają z istniejącego `useViewer.cameraMode`. Ustawienie edytora korzysta z tego samego stanu. |
| Shadows/Materials Editor | Editor nie ma provider Low–Ultra. Shadows jest jawnym włącznikiem casterów, Materials niezależnym podglądem tekstur/clay. | Zachowane jako odrębne funkcje; nie są duplikatem profili. Akceptacja fizyki wykonana przy Shadows ON. |

Pliki: `apps/editor/lib/ha3d/highlight-contour.ts`,
`apps/editor/components/ha3d/ha3d-silhouette-highlights.tsx`,
`ha3d-dashboard-navigation.tsx`; `packages/nodes/src/site/renderer.tsx`;
`apps/editor/public/material/ground/ha3d-grass.png`;
`scripts/ha3d/generate-grass-texture.py`, `scripts/build-ha-package.py`.
Tekstura jest własnym, deterministycznym assetem HA pod licencją ewaluacyjną;
brak zewnętrznego CDN w instalacji HA (lokalny asset resolver).

Obrysy: identyczne kadry multipart LOW/ULTRA, cienkie elementy, near/far,
widoczność przez ścianę i stykanie/overlap obiektów w scenie. Native Orbit Right
w Editor, bez fixture camera lock: klatki motion-start/mid/end i
`vr1b-highlight-motion.json`, zero zapisów. Koszt: +1 fullscreen pass,
bounded color target; brak geometrii per-frame. Nie wdrożono temporal AA,
więc dalekie subpikselowe krawędzie mogą nadal shimmerować. Nie deklaruję
automatycznie mierzonego braku flicker ani pełnej estetycznej akceptacji.
Dodane fixture i metryki w `scripts/ha3d/graphics-benchmark.ts` pozostają lokalnym
narzędziem testowym; nie trafiają do produkcyjnego bundle.

## Profilowanie i różnica HIGH–ULTRA

WebGPU, Chromium155, NVIDIA Ampere; A, Night, jedna lampa ON multipart,
ta sama kamera i viewport1024×768. 2.5s warmup +5s sample/profile.
Źródła: `dist/audit/vr1b-before-profiles.json`, `vr1b-after-profiles.json`.

| Profil | FPS BEFORE → AFTER | Draw calls | Passes | Three estimated bytes BEFORE → AFTER |
| --- | --- | --- | --- | --- |
| LOW | 49.999 → 50.012 | 171 → 172 | 11 → 12 | 159 674 112 → 162 735 596 |
| MEDIUM | 50.004 → 37.711 | 185 → 186 | 25 → 26 | 238 270 633 → 243 006 954 |
| HIGH | 49.988 → 50.017 | 185 → 186 | 25 → 26 | 383 610 279 → 390 351 256 |
| ULTRA | 49.991 → 50.012 | 185 → 186 | 25 → 26 | 609 109 207 → 620 953 464 |

MEDIUM miał jednorazowo 245 klatek, średnio26.517ms, podczas pomiaru przy
przejściu jakości. Przyczyny nie przypisano bez dowodu. Oddzielny stały MEDIUM
dał49.946FPS; przed/po24 zmianach profili49.997/49.995FPS. Oba5s pomiary
switching:55 textures i26 passes, estymacja243 054 103→243 430 788B
(+376 685B); to ograniczony smoke, nie długotrwały leak benchmark.
Nie ukryto pierwszego spadku. Limiter~50FPS uniemożliwia wyliczenie czasu GPU;
Three estimate nie jest pomiarem fizycznej VRAM.

HIGH vs ULTRA mają ten sam budżet HA4/total12 i point map1024. ULTRA zwiększa
sun map2048→4096, DPR1.5→2, AO24→40 samples i scale0.75→1,
bloom scale0.5→0.75 oraz mask max1536→2048. Koszt szacowanej pamięci jest
wyraźnie większy, choć w małej nocnej scenie różnica wizualna jest subtelna.
Nie dodano sztucznego podbicia światła ani kontrastu. HIGH pozostaje rozsądnym
wyborem dla tej próbki; ULTRA zachowano do delikatniejszych detali.

## Testy końcowe

| Check | Wynik | Log |
| --- | --- | --- |
| targeted G1-A/G1-B/VR-1/A1–A3 + nowe testy | PASS:186, FAIL:0, 7975assertions,35files | `dist/audit/vr1b-regressions.log` |
| `bun run check` | PASS,2728files,0errors,9infos | `dist/audit/vr1b-check.log` |
| `bun run check-types` | PASS,11/11tasks | `dist/audit/vr1b-types.log` |
| `bun run build` | PASS,8/8tasks | `dist/audit/vr1b-build.log` |
| WebGPU quality switching | PASS,24zmiany; bez błędów walidacji GPU w zebranej konsoli | `dist/audit/vr1b-switching.json`, `vr1b-console-final.json` |
| Real HA | NOT RUN | Wymaga faktycznej instalacji i sceny użytkownika. |

Nowe/rozszerzone testy: `ha3d-dashboard-camera.test.tsx`,
`ha3d-local-light-occluders.test.tsx`, `ha3d-sun-environment.test.ts`,
`dashboard-camera.test.ts`, `highlight-contour.test.ts`,
`packages/viewer/src/components/viewer/scene-key-light.test.tsx`.
Sprawdzają m.in. ownership/cleanup, transparent panes vs frames, późno dodane
children, proxy geometrii, zmianę jawnego request i projekcję narożników.
Nie uruchamiano ponownie całego suite;47 historycznych błędów pełnego suite
było porównanych z czystym baseline przy A1–A3, patrz poprzednie raporty.
Nie nazywam całego suite zielonym. Konsola zawiera istniejące deprecations
Three.Clock/transformedNormalView i warning BVH przy inicjalizacji placeholder
geometry. Mock nie dostarcza `hui-card-element-editor`, więc edytor kart HA
pokazuje timeout. Testy preservation/Lovelace/hass-more-info pozostają PASS;
nie oznacza to wykonania realnego dialogu HA w tym audycie.

## Ograniczenia i kontrola w prawdziwym HA

Fixture solar ma dwa pokoje, real window/wall opening, płaskie stropy i
block caster na zewnątrz. Nie zastępuje testu realnego dachu skośnego, GLB
drzew/ogrodzeń ani wielopoziomowego projektu. Proxy korzysta z real geometry,
więc nie załata rzeczywistych dziur. Szkło transparent/transmission przepuszcza
światło w uproszczeniu całkowicie: brak refrakcji, absorpcji i kolorowego
częściowego cienia. Solar north mapping przyjmuje −Z; projekt z inną orientacją
wymaga sprawdzenia zgodności w real HA. LOW shadow512 ma ograniczoną precyzję.

1. Wgrać local.7, wymusić reload frontend i sprawdzić Roof/MEP/Terrain oraz trawę.
2. Auto z aktualnym sun.sun: kierunek cienia domu na działce, pełna ściana vs
   rzeczywiste okno/otwarte drzwi; zamknięta opaque przesłona powinna blokować.
3. Ukryć realny dach/strop; powtórzyć All/Level i sprawdzić otwory/skylights.
4. LOW→MEDIUM→HIGH→ULTRA: lampy ON/OFF,brightness20/50/100,RGB/CCT,
   cień przegrody i połączenia ścian. Day/Dusk/Night bez prześwietlenia.
5. Dashboard i Editor: obie projekcje,5presetów,Menu open/close na dużym
   i małym ekranie; Menu nie rusza kamery, nowy Fit dopasowuje aktualny viewport.
6. Multipart/cienkie oprawy z bliska/daleka, orbit i overlap; ocenić shimmer.
7. Natywne karty Lovelace,hass-more-info oraz save/reload/teardown bez utraty
   bindings i konfiguracji. Są to testy do wykonania, nie deklaracje PASS.

Pakowanie uruchamia świeży frontend po commicie; weryfikacja CRC, unikalnych
ścieżek manual layout, manifest/const local.7, wszystkich bajtów runtime,
ikon/materiałów i notices. Rzeczywiste liczby oraz hash w metadata końcowym.
Nie przechowujemy w commicie tymczasowej wersji local.7 ani generated frontend.
