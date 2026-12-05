# R1 — Real-HA Rendering Defects, local.8

## Checkpoint i status akceptacji

2026-10-09. VR-1B był zakończony: czysty branch
`codex/vr1b-real-ha-polish`, HEAD
`16aa74b9d272a2bba1cdb38a344227f3c3a8c4c3`, istniejący ZIP local.7
i końcowy raport `dist/audit/vr1b-checkpoint-report.md`.
R1 rozpoczęto na nowym branchu `codex/r1-rendering-defects` od tego HEAD.
Main pozostał na `a7e6bf13dccf7153ba93d694981104c240bf9eaa`.

To lokalny checkpoint do ręcznego testu, **nie potwierdzenie naprawienia wszystkich
trzech zgłoszeń w prawdziwym HA**. Nie otrzymano sceny/exportu ani dostępu do
instancji reprodukującej zgłoszenia. Dokument zlecenia dopuszcza przygotowanie
diagnostyki, gdy fixture nie reprodukuje konkretnego błędu. R1.1 i pełny przypadek
R1.2 wymagają dalszego potwierdzenia w HA; R1.3 i okluzja halo przez ukryty strop
są potwierdzone lokalnie. Bez rozpoczęcia R2.

Jeden commit lokalny; jego SHA i dane paczki powstają po commicie w
`dist/audit/r1-checkpoint-report.md` i `dist/audit/r1-package-metadata.json`.
Planowany manual ZIP: `dist/ha_3d_dashboard-v0.3.0-beta.28-local.8.zip`.
Local.1–local.7 pozostają zachowane. Źródłowa wersja: `0.3.0-beta.28`.
Bez push/PR/Actions/merge/release. Beta lock, licencje i notices bez zmian.

## 1. Jasne trójkątne pasma na górnych krawędziach ścian

**Nie odtworzono zgłoszonego artefaktu; root cause nieustalony.**
Sprawdzono ściany fixture w Edit/Dashboard, Day/Night, LOW/HIGH/ULTRA oraz
kadrach domyślnym, bliskim i dalekim. Przejrzano generowanie capów, normalnych,
materiały, caster layers i bias. Diagnostyczne porównania bez directional/cieni
nie pozwoliły przypisać zgłoszenia do konkretnego passu. Regularne jasne punkty
w materiale drywall i drobny aliasing krawędzi nie są dowodem reprodukcji
trójkątnych pasm z HA.

Nie zmieniono geometrii, normalnych, materiałów, AA, AO, bloom ani shadow bias.
Bez reprodukcji nie ma testu regresyjnego dowodzącego naprawy tego zgłoszenia.
Screenshoty: `dist/audit/r1-images/before-edit-day.jpg`,
`before-edit-near-no-shadows.jpg`, `after-edit-high-day.jpg`,
`after-edit-high-night.jpg`, `after-edit-low-day.jpg`.
Nie wszystkie kadry mają identyczny viewport, więc nie są ilościowym A/B.
Procedura izolacji AO/bloom/postFx w prawdziwej scenie jest poniżej.

## 2. Glow / światło przez pełną przegrodę

Dotychczasowy ray glow sprawdzał tylko ściany, bez rekursji, na odcinku równym
promieniowi billboardu. Depth test nie obejmuje ukrytego stropu/dachu, a offset
w stronę kamery nie zastępuje fizycznej okluzji emitera.

Minimalna zmiana w `apps/editor/components/ha3d/ha3d-presentation.tsx` i nowym
`apps/editor/lib/ha3d/glow-occlusion.ts`: pełny ray emiter → kamera przed offsetem,
rekurencyjnie przez fizyczne wall/slab/ceiling/roof/door/window castery.
Uwzględnia ukryty cover i cutaway, pomija ukryte poziomy, housing lampy,
niewidzialne materiały oraz transparent/transmission panes. Prawdziwa dziura
nie daje trafienia. Depth test pozostaje włączony.

**Reprodukcja rzeczywistym rendererem:** dwie przestrzenie, cztery lampy ON przy
suficie, ukryty strop, HIGH, Day, wyłączone Highlights/Labels. BEFORE: cztery
widoczne halo; AFTER: zero, przy zachowaniu czterech direct slots o intensywności
8. Para screenshotów ma ten sam kadr i rozmiar 1101×884:

![BEFORE — halo przez fizycznie obecny ukryty strop](../../dist/audit/r1-images/before-hidden-ceiling-on.jpg)

![AFTER — strop blokuje halo](../../dist/audit/r1-images/after-hidden-ceiling-on.jpg)

Receipts: `r1-before-hidden-ceiling.json`, `r1-after-hidden-ceiling.json` w
`dist/audit/`. Początkowe receipts mają różną rozdzielczość renderowania, dlatego
nie służą do porównania FPS/memory; screenshoty później wykonano przy wspólnym
viewporcie. Logika okluzji na screenshotach jest identyczna z końcowym kodem.

Pełna ściana w kontrolowanym kadrze dwóch pokoi blokowała światło już w bazie
VR-1B (`before-blocked-up.jpg`). Nie odtworzono doświetlania obiektów przez pełną
ścianę z prawdziwego HA. Nie deklarujemy naprawy direct light/bloom w tym
przypadku. Testy prawdziwych mesh/ray obejmują pełną ścianę przed offsetem,
warstwę batched, cutaway, otwór, transparent pane, ukryty cover/poziom i housing.
Nie zmieniono VR-1B casterów, naturalnych cieni ani emissive/IBL.

## 3. Glow wcześniej niż direct light

Potwierdzone przyczyny lokalne: pula odświeżała priorytety co 0.2 s, sloty
przechodziły fade/lerp, a RGB zmieniało klucz rejestracji i ponownie przydzielało
źródło. Baseline potrafił całkowicie pominąć impuls ON trwający 180 ms.
Osobno znaleziono możliwość nadpisania nowszego stanu przez starsze `get_states`.
Nie przypisujemy lokalnych opóźnień transportowi WebSocket w prawdziwym HA.

`packages/viewer/src/systems/item-light/item-light-system.tsx` natychmiast
reaguje na eligibility/rejestracje/suppression/profile i stosuje dokładną
intensywność źródeł wymagających okluzji. OFF usuwa ich slot bez fade.
Źródła natywne zachowują wygaszanie i dotychczasowy timer ruchu kamery.
Binding HA ma stały klucz oraz żywy odczyt koloru. Adapter odrzuca starsze
odpowiedzi inventory i odpowiedzi po zmianie referencji hass/disconnect.
Żaden profil nie wysyła komend HA.

DEV-only `scripts/ha3d/graphics-benchmark.ts` zapisuje moment podania stanu
fixture, pierwszy post-render sample przydziału/parametrów/shadow i zmianę
piksela widocznej ściany `[1, 2.2, 0.11]`. Nazwa zmiennej `readFloorPixel` jest
historyczna; nie mierzy zasłoniętej podłogi. `offPixel` pobierany poza callbackiem
może być wyczyszczony; do porównań użyto kolejnych odczytów wewnątrz klatek.
Fixture nie mierzy czasu od kliknięcia HA do odebrania WebSocket ani zimnej
kompilacji GPU. Timestamps faz przydziału i parametrów są wspólnym pierwszym
samplem, nie osobnymi profilerami każdej instrukcji.

Końcowe macierze: 56 przejść każda, LOW/MEDIUM/HIGH/ULTRA, jedna/wiele lamp,
ON/RGB/CCT/brightness/OFF oraz impulsy ON 180 ms. Aktywny profil każdego sample
zgadza się z profilem przejścia; pomiary wykonano sekwencyjnie, bez wpływu
storage synchronizowanego przez drugą kartę.

| Pomiar | Pierwszy callback z nowymi parametrami | Pierwszy widoczny pixel, przykłady ON według profilu |
| --- | --- | --- |
| WebGPU Night | 4.3–23.4 ms | 27.4 / 41.3 / 40.4 / 27.8 ms |
| WebGPU Day | 2.4–25.3 ms | 39.1 / 40.5 / 33.4 / 41.1 ms |
| WebGL2 Night | 1.7–27.1 ms | 38.6 / 40.5 / 32.1 / 38.1 ms |

Direct parametry reagują w pierwszym callbacku, widoczny efekt w kolejnej
klatce GPU. Wszystkie próbki OFF mają zero aktywnych slots już w pierwszym
callbacku; obraz może zawierać poprzednią klatkę. Nie twierdzimy, że końcowy
wariant zmienia pixel w pierwszej klatce. Baseline Night: pierwsze direct
parametry przy ON około 19–198 ms, cztery krótkie impulsy pominięte.
Zestawienie baseline ma pierwszeństwo przed eksperymentalnymi wynikami.

Próba przyspieszenia callbacku przed postprocess wywołała błędy WebGPU
`PointShadowDepthTexture destroyed` przy zmianach profilu. Kontrolowane próby
synchronizacji resize nie dały stabilnego wyniku; wycofano je. Końcowy kod
zachowuje kolejność VR-1B (priority 6), zwykły efekt resize i dotychczasowe
czyszczenie needsUpdate. Brak nowych błędów po końcowym buildzie, w obu
macierzach WebGPU, WebGL2 oraz 24 zmianach jakości. Stare błędy zachowano jako
ślady eksperymentu, bez zaliczania ich do końcowego PASS.

Końcowe dane: `dist/audit/r1-after-night-final.json`,
`r1-after-day-final.json`, `r1-webgl-final.json`,
`r1-console-webgpu-final.json`, `r1-console-webgl-final.json`.
Baseline: `r1-before-night.json`, `r1-before-wall-pixels.json`.
Pliki `r1-after-night.json`, `r1-after-day.json`, `r1-after-wall-pixels.json`
są wcześniejszymi eksperymentami i **nie są dowodem końcowej latencji**.

Budżety bez zmian: LOW 4 slots ogółem / 2 occluded direct / point map 256;
MEDIUM 12 / 4 / 512; HIGH i ULTRA 12 / 4 / 1024. ON poza direct budget ma
natychmiastowy depth-tested, fizycznie occluded glow (LOW minimum 12 CSS px),
a w świadomie włączonych Highlights/Labels można rozpoznawać urządzenie za
przegrodą. Halo świetlne przez pełny cover jest ukryte. Nie dodano niecieniowanych
świateł jako fallbacku. Słońce/księżyc i definicje profili bez zmian.

## Testy i rzeczywiste pomiary wydajności

- Targeted: 17 PASS / 0 FAIL / 205 assertions, cztery pliki: presentation,
  glow-occlusion, hass-adapter, item-light-system. Log: `r1-targeted-final.log`.
- Regresje A1–A3 i powiązane: 192 PASS / 0 FAIL / 8086 assertions / 37 plików.
  Autosave/flush/conflicts/project lifecycle/teardown, camera/menu/native HA
  adapter, occluders, quality/resources i light state. Lista:
  `r1-regression-files.txt`; log: `r1-regressions-final.log`.
- `bun run check`: exit 0, 2730 plików, 9 istniejących infos, bez fixes.
- `bun run check-types`: 11/11 tasks PASS. `bun run build`: 8/8 tasks PASS.
  Logi: `r1-check-final.log`, `r1-types-final.log`, `r1-build-final.log`.
- Pełnego repo suite nie uruchamiano ponownie; historycznych 47 faili z A1
  nie rozwiązywano. Ostrzeżenia testowego React act nie oznaczały faili.

Performance A/B: WebGPU NVIDIA Ampere, 24 lampy, Night, 1101×884, identyczna
macierz kamery dalekiej, jedna aktywna scena, bez pixel readback, limiter 50 FPS.
Memory to estymata Three, **nie pomiar fizycznego VRAM**.

| Profil | FPS BEFORE → AFTER | Estymata bytes BEFORE → AFTER | Textures | Render passes |
| --- | --- | --- | --- | --- |
| LOW | 49.984 → 50.022 | 169731373 → 169738175 | 65 → 65 | 18 → 18 |
| MEDIUM | 50.004 → 49.976 | 265199370 → 265199322 | 82 → 82 | 44 → 44 |
| HIGH | 49.991 → 50.002 | 420866499 → 420866451 | 82 → 82 | 44 → 44 |
| ULTRA | 50.003 → 49.962 | 681439019 → 681438971 | 82 → 82 | 44 → 44 |

Brak mierzalnego pogorszenia pod limiterem; nie jest to pomiar maksymalnego
throughput GPU. Po 24 zmianach profilu MEDIUM: 50.016 → 49.968 FPS,
82 → 82 textures, 44 → 44 passes, estymata +405085 bytes. Nie dowodzi to braku
wycieków w wielogodzinnej sesji. Wszystkie performance receipts: zero saves.
Dane: `r1-performance-before.json`, `r1-performance-after-final.json`,
`r1-switching-final.json` w `dist/audit/`.

Bez zmian snapping/hitboxes/geometry/grass/Build/layout/pamiętania Highlights
i Labels/popupów/scene storage. Testy lifecycle, selection i kamera pozostają
zielone. Viewer nie importuje HA ani editor tools; okluzja HA pozostaje w app.
Skrypt benchmarku nie jest importowany do produkcyjnego bundle; sprawdza to
walidacja ZIP-a.

## Krótki test w prawdziwym HA

1. Zainstaluj local.8, przeładuj frontend i upewnij się, że używana jest nowa
   paczka. Zachowaj scenę reprodukującą problem oraz poprzedni ZIP do porównania.
2. Dwa zamknięte pokoje, tylko jedna lampa ON: pełna ściana ma zatrzymać halo
   i lokalne doświetlanie. Porównaj otwarte drzwi/okno, zamkniętą przesłonę,
   cutaway oraz ukryty strop/dach. Oddziel kontur Highlights od halo.
3. Night i Day, LOW/MEDIUM/HIGH/ULTRA: pojedyncza i wiele lamp przy limicie,
   ON/OFF, brightness, RGB, CCT i szybkie impulsy. OFF bez pozostałego światła;
   po zmianie profilu brak automatycznych service calls.
4. W Edit i Dashboard wykonaj powolny orbit blisko i daleko. Zapisz identyczne
   kadry jasnych trójkątnych pasm, profil, temat, geometrię i backend.
   Diagnostycznie, pojedynczo, dodaj parametr `disable=ao`, `disable=bloom`,
   `disable=shadows` albo `disable=postFx` do URL i przeładuj. Gdy URL ma już
   query, użyj `&disable=...`. Usuń parametr po każdym porównaniu. Nie stosuj
   wyłączonych passów jako rozwiązania ani końcowego ustawienia.
5. Do opóźnienia zapisz krótki film oraz console/Performance i moment odbioru
   stanu HA. Porównaj z tym samym kadrem/pikslem BEFORE; dane fixture nie
   rozstrzygają czasu transportu ani kompilacji GPU na urządzeniu HA.
6. Sprawdź natywny popup, zapis projektu, przejście Projects/Edit i ponowne
   otwarcie; brak utraty zmian i niezamierzonych komend HA.

STOP przed R2. Akceptacja wszystkich trzech zgłoszeń w prawdziwym HA pozostaje
niepotwierdzona; ten checkpoint dostarcza zweryfikowane lokalne poprawki i ZIP
do ręcznego sprawdzenia.
