# G1-B: profile jakości grafiki

Checkpoint lokalny oparty na local.4 (`35337bba`), branch
`local/graphics-dashboard-g1`. Źródłowa wersja integracji pozostaje
`0.3.0-beta.28`; paczka do ręcznego testu ma wersję `0.3.0-beta.28-local.5`.

## Rendering i profile

Jeden istniejący WebGPURenderer i jeden RenderPipeline. Konfiguracja jest w
`packages/viewer/src/lib/graphics-quality.ts`; host włącza ją przez prop
`Viewer.graphicsQuality`. Dashboard HA używa MEDIUM jako domyślnego profilu.
Preferencja `ha3d-graphics-quality` należy do localStorage urządzenia, z fallbackiem
w pamięci sesji. Nie jest częścią SceneGraph ani konfiguracji projektu HA.

| Ustawienie | LOW | MEDIUM | HIGH | ULTRA |
|---|---:|---:|---:|---:|
| DPR | 0.65–0.85 | 1.25 | 1.5 | 2 |
| GTAO: próbki / skala celu | brak | 12 / 0.5 | 24 / 0.75 | 40 / 1 |
| Promień AO w jednostkach sceny | — | 0.6 | 0.75 | 0.9 |
| Bloom: siła / skala celu | brak | 0.12 / 0.25 | 0.2 / 0.5 | 0.25 / 0.75 |
| Łączna pula lokalnych lights | 4 | 12 | 12 | 12 |
| Limit bezpośrednich lamp HA z okluzją | 2 | 4 | 4 | 4 |
| Mapa cienia lokalnej lampy | 256 | 512 | 1024 | 1024 |
| Mapa cienia kierunkowego | 512 | 1024 | 2048 | 4096 |
| Promień filtra PCF | 1 | 2 | 3 | 4 |
| Maksymalny bok maski sylwetek | 1024 | 1536 | 1536 | 2048 |

DPR MEDIUM/HIGH/ULTRA jest stały, żeby także ekran o DPR 1 uzyskiwał różnicę
rozdzielczości i supersampling. ULTRA jest kosztownym, świadomym wyborem użytkownika.
PBR korzysta z istniejących materiałów MeshStandard/NodeMaterial, roughness,
metalness, tekstur i środowiska PMREM. Nie nadpisuje zapisanych materiałów ani kolorów.
Wyższy DPR poprawia próbkowanie połysku i odbić środowiska.

GTAO z filtrem denoise wzmacnia narożniki, styki powierzchni i kontakt mebli z podłogą.
To aproksymacja contact shadows w przestrzeni ekranu, nie osobny fizyczny pass.
Miękkie cienie bezpośrednich lamp nadal używają strukturalnych casterów G1-A.
Poza limitem lamp pozostaje bezpieczna poświata emissive. Wyłączenie cieni natychmiast
zeruje bezpośrednie światło wymagające okluzji. Cztery obiekty rzucające cienie
pozostają zamontowane; nieaktywne sloty pomijają aktualizację sześciu ścian cubemapy.

Selektywny bloom czyta osobny attachment emissive, nie jasność całej sceny.
HA glow dostarcza kolor i siłę emisji zależne od RGB/CCT/brightness oraz ON/OFF.
Sylwetki amber pozostają oddzielną maską logicznych obiektów, bez wewnętrznych krawędzi
i bez raycastu. Ich warstwa jest kompozytowana po AO i bloom.

Kolejność: scena/depth/MRT → GTAO/denoise → emisja/bloom → dotychczasowe krawędzie
i obrysy → tło → overlay z sylwetkami → tonemapping ACES i konwersja kolorów.
Ekspozycja, Day/Dusk/Night/Auto, hemisphere/ambient i oświetlenie środowiska nadal
pochodzą z istniejącego systemu. Pośrednie światło jest aproksymacją środowiska i fill,
nie symulacją odbić światła. Clamp przed potęgowaniem grade chroni przed NaN.

## Rozwiązania odrzucone i fallback

- FXAA dało czarną scenę w próbie tego złożonego pipeline'u, mimo działających overlay.
  Nie zostało włączone do końcowych profili.
- MSAA na głównym MRT nie współpracowało z GTAO r186: WGSL odrzuca
  `textureGather(texture_depth_multisampled_2d, ...)`. Główny pass profili ma samples=0;
  antyaliasing MEDIUM/HIGH/ULTRA zapewnia supersampling DPR.
- [TRAA](https://threejs.org/docs/pages/TRAANode.html) wymaga historii/motion vectors i jitteru; nie wprowadzono go do maski sylwetek,
  przełączania kamery i warstw overlay w tym checkpoincie.
- [SSR](https://threejs.org/docs/pages/SSRNode.html) istnieje w dodatkach TSL Three, ale wymaga dodatkowej rekonstrukcji materiałów,
  denoise/historii oraz obsługi przezroczystości. Odbicia z ekranu gubią obiekty poza
  kadrem. Nie włączono niezweryfikowanego SSR ani nie nazwano istniejącego IBL jako SSR.
- N8AO i rozwiązania WebGL nie zostały dodane; nie ma nowych dependencies ani path tracingu.
- SSGI z rzeczywistym GI bounce nie zostało włączone: dotychczasowy giIntensity=0
  pozostaje dla hostów bez profili. Dashboard używa GTAO zgodnego również z kamerą ortho.

Wykrywanie efektów sprawdza zainicjalizowany backend, a nie sam `navigator.gpu`.
WebGL2 używa bezpośredniego PBR bez GTAO/bloom, zachowując glow, cienie i sylwetki.
Istniejący ekran unsupported GPU pozostaje fallbackiem przy braku obu backendów.

## Bezpieczeństwo przełączania i UI

Zmiana profilu aktualizuje DPR, parametry cieni i pipeline bez remount Canvas,
przeładowania projektu, resetu kamery, Menu, encji czy zapisu projektu.
Disposal zwalnia AO/noise, jawny RTT dla denoise, bloom, passy i prywatne obrysy.
Puste tekstury obrysów są zwalniane również wtedy, gdy były tylko próbkowane przed
pierwszym bind render targetu. Obrysy zwalniają własne referencje bez czyszczenia
tablic zaznaczenia/hover należących do hosta.

Zachowany układ local.4: wspólna belka i lewy panel, Menu i suwaki po lewej,
Projects/Edit po prawej. Cztery przyciski jakości są w istniejącym rozwijanym
pasku narzędzi, z ograniczonym poziomym przewijaniem. Native/custom Lovelace i
hass-more-info korzystają z dotychczasowego hosta HA.

W standalone paczce adres zasobów PBR jest kompilowany z `window.location.origin`,
żeby przepisane `/ha3d_static/material/` były pobierane z HA. Autorskie absolutne
adresy zewnętrzne pozostają absolutne.

## Odtworzenie benchmarku

`python scripts/ha3d/build-graphics-benchmark.py`, następnie serwer HTTP lokalnie
z `dist/audit/g1b-preview`. Otworzyć `?scenario=A`, `B`, `C` lub `D`, wybrać projekt
i nacisnąć **Benchmark profiles**. Każdy profil ma 2.5 s rozgrzewki i 5 s pomiaru.
**Benchmark switching** wykonuje 24 zmiany, a następnie wraca do MEDIUM i porównuje
dwie próby po 5 s. Przyciski fixture są blokowane na czas pomiaru.

Fixture używa prawdziwego native Dashboardu i renderera, syntetycznego grafu oraz
mock HA. A: dwa pokoje, cztery lampy; B: 12 pokoi i 24 lampy; C: B + płaski teren,
32 drzewa jako proste bryły i 40 elementów ogrodzenia; D: B, 24 lampy ON,
sun.sun poniżej horyzontu, Auto/Night i Highlights. Nie reprezentuje kosztu
szczegółowych modeli drzew z katalogu ani dużych GLB.

FPS jest liczony z rzeczywistego `performance.now()` między ukończonymi klatkami,
nie ze stałego kroku zegara sceny. Renderer ma istniejący limit 50 FPS. Draw calls
i liczba render calls pochodzą z Three info z resetem raz na pełną klatkę.
Render calls obejmują cienie i maski, nie tylko postprocessing. Liczba shadow maps
oznacza zaalokowane mapy, także stabilnie zachowane mapy nieaktywnych slotów.
`info.memory.total` jest estymacją Three, nie pomiarem fizycznej pamięci VRAM.

## Test w rzeczywistym Home Assistant

- Zainstalować local.5 ręcznie, zrestartować HA i odświeżyć frontend/cache.
- Sprawdzić domyślny MEDIUM oraz osobne preferencje telefonu i komputera.
- Przełączyć profile 20–30 razy przy otwartym Menu, wybranym obiekcie i zmienionej kamerze.
  Kamera, zaznaczenie, karty, encje i revision projektu powinny pozostać bez zmian.
- Sprawdzić Fit/Iso/Top/Front/Right, All i każdą kondygnację, także kamerę ortho.
- Sprawdzić Day/Dusk/Night/Auto; lampy ON/OFF, minimum/maksimum brightness, RGB i CCT.
- Porównać dwa pokoje za pełną ścianą: brak bezpośredniego światła przez ścianę,
  także LOW i wyłączone cienie; poza budżetem pozostaje glow.
- W Night sprawdzić amber silhouettes przez ściany, brak wireframe, brak bloom na konturach,
  klikanie obiektów, native/custom cards i hass-more-info.
- Sprawdzić belkę local.4, Menu i suwaki po lewej, Projects/Edit po prawej,
  przewijanie narzędzi na telefonie oraz obrót urządzenia.
- W Edit zmienić scenę, sprawdzić save/autosave, przejścia Dashboard/Projects/Edit
  oraz ochronę niezapisanych danych przy błędzie sieci.
- Sprawdzić konsolę pod kątem błędów GPU, ładowanie materiałów z lokalnego HA,
  płynność i temperaturę przy HIGH/ULTRA. W razie kosztu użyć MEDIUM/LOW.


## Wyniki środowiska testowego — 2026-10-09

Windows 10, Chrome 155, WebGPU, NVIDIA Ampere (model GPU nieujawniony).
Viewport 853×884, canvas 853×828, istniejący limiter 50 FPS. Pełne dane:
[g1b-2026-10-09.json](benchmarks/g1b-2026-10-09.json).

| Scena | Profil | FPS | ms/klatkę | Draw calls | Lights | Mapy | Rozdzielczość | Render calls | Est. MiB |
|---|---|---:|---:|---:|---:|---:|---|---:|---:|
| A | LOW | 50.00 | 20.00 | 296 | 2 | 6 | 725×703 | 18 | 79.1 |
| A | MEDIUM | 50.00 | 20.00 | 310 | 2 | 6 | 1066×1035 | 32 | 146.0 |
| A | HIGH | 50.02 | 19.99 | 310 | 2 | 6 | 1279×1242 | 32 | 267.5 |
| A | ULTRA | 49.77 | 20.09 | 310 | 2 | 6 | 1706×1656 | 32 | 565.5 |
| B | LOW | 49.94 | 20.03 | 688 | 2 | 6 | 725×703 | 18 | 82.2 |
| B | MEDIUM | 49.97 | 20.01 | 1198 | 4 | 6 | 1066×1035 | 44 | 158.6 |
| B | HIGH | 50.05 | 19.98 | 1198 | 4 | 6 | 1279×1242 | 44 | 316.1 |
| B | ULTRA | 49.93 | 20.03 | 1198 | 4 | 6 | 1706×1656 | 44 | 614.0 |
| C | LOW | 50.03 | 19.99 | 883 | 2 | 6 | 725×703 | 18 | 154.5 |
| C | MEDIUM | 50.02 | 19.99 | 1393 | 4 | 6 | 1066×1035 | 44 | 230.9 |
| C | HIGH | 50.04 | 19.98 | 1393 | 4 | 6 | 1279×1242 | 44 | 388.4 |
| C | ULTRA | 49.99 | 20.00 | 1393 | 4 | 6 | 1706×1656 | 44 | 686.4 |
| D | LOW | 50.02 | 19.99 | 626 | 2 | 5 | 725×703 | 17 | 152.3 |
| D | MEDIUM | 49.99 | 20.00 | 1160 | 4 | 5 | 1066×1035 | 43 | 222.7 |
| D | HIGH | 50.06 | 19.98 | 1160 | 4 | 5 | 1279×1242 | 43 | 356.2 |
| D | ULTRA | 49.97 | 20.01 | 1160 | 4 | 5 | 1706×1656 | 43 | 558.1 |

LOW: scena, zones, overlays i obrysy; pozostałe profile dodatkowo GTAO, denoise
i emissive bloom. Puste obrysy pomijają swoje renderowanie. Każda mapa point light
ma sześć ścian; cztery mapy są utrzymywane stabilnie także dla nieaktywnych slotów.
W dzień są dwie mapy kierunkowe, w scenie D jedna. Pamięć jest tylko estymacją.
Limiter ukrywa zapas GPU: bliskie 50 FPS nie oznacza równych kosztów profili.

W każdej scenie wszystkie profile zachowały macierz kamery, zaznaczenie, liczby
węzłów i zero zapisów projektu. Próba 24 zmian z zimnego MEDIUM: 49.97→49.86 FPS,
56→56 tekstur; wzrost estymacji 139470952→153076908 B obejmuje rozgrzewkę i mapy.
Po rozgrzaniu wszystkich profili kolejna próba 24 zmian: 49.42→49.18 FPS,
56→56 tekstur, 153151817→153523993 B (+0.355 MiB). Naprawiono wykryty wyciek
dwóch tekstur pustych obrysów na przebudowę pipeline'u. Niewielki pozostały wzrost
estymacji nie ma potwierdzonej przyczyny; 48 zmian nie dowodzi braku dowolnych
długookresowych wycieków ani stałego zużycia fizycznej VRAM.

## Weryfikacja checkpointu

- Targeted regresje: **181 pass, 0 fail, 7655 assertions, 33 pliki**.
  Obejmują kamerę/presety/framing kondygnacji i portrait, światła RGB/CCT/brightness,
  okluzję, silhouette mask, environment, native/custom Lovelace i adapter more-info,
  zapis/autosave oraz ochrony A1–A3; profile i ownership/disposal zasobów GPU.
- `bun run check`: PASS (9 istniejących informacji diagnostycznych).
- `bun run check-types`: PASS, 11 zadań. `bun run build`: PASS, 8 zadań.
- Pełnego suite nie powtarzano; zakres sprawdzono przez targeted regresje.
- Browser QA WebGPU: profile, Day/Dusk/Night/Auto, Fit/Iso/Top/Front/Right,
  przełączenie perspective/ortho, otwarte Menu i stan lampy zachowane po zmianie
  jakości. Układ local.4 zachowany; Projects/Edit po prawej. Viewport 390×844:
  panel mieści się w ekranie, wybór jakości dostępny w przewijanym pasku.
- Browser QA wymuszonego WebGL2: wszystkie cztery profile działają w direct PBR,
  49.96–50.03 FPS w scenie A, bez błędów GPU; kamera, zaznaczenie i zero zapisów
  zachowane. GTAO/bloom nie są wykonywane. Dane są w sekcji `webglFallback` JSON.
- Menu działa z mockiem wrappera `hui-card`; nie jest to uruchomienie pełnego
  frontend HA ani konkretnej zewnętrznej custom card. Native/custom config oraz
  more-info potwierdzają testy adapterów; pełny lifecycle wymaga rzeczywistego HA.
- Nie testowano fizycznego telefonu, katalogowych ciężkich drzew/GLB ani pełnego
  scenariusza użytkownika z rzeczywistymi urządzeniami. ULTRA może być kosztowne
  pamięciowo i termicznie; brak automatycznego benchmarku/zmiany profilu urządzenia.
