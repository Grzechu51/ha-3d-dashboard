# R1-TEST — Real-World Test Fidelity

2026-10-10. Diagnostyka lokalna na `codex/r1ha3-desktop-controls`, baza
`4e32da58247f08e366786a0ea6d64b9a2a322b6c`. Start: HEAD/branch/status/diff/untracked
sprawdzone, working tree czysty. Zachowano istniejące poprawki produktu.

## Przyczyna odtworzona w fixture

Pula nie gwarantuje udziału wszystkich emiterów ani wszystkich aktywnych encji.
`ItemLightSystem` sortuje źródła według kamery, preferuje już przydzielone
źródła z `allocationGroup`, wybiera jeden emiter każdej grupy przed kolejnymi
emiterami tej grupy i obcina listę do `occludedLights`. LOW ma 2 takie sloty,
MEDIUM/HIGH/ULTRA 4. Pozostałe sloty `localLights` nie mogą zastąpić slotów
z okluzją dla źródeł HA. Są to ustalone budżety produktu, a nie zmierzona
twarda granica możliwości konkretnego GPU.

R1-HA2 utrwala wybrane emitery, więc później włączona piąta grupa może
pozostawać bez światła. Zegar ponownej oceny 0,2 s tego nie naprawia:
preferencja utrzymania powtarza się w każdym wyborze. Test CPU potwierdza
pomijanie przez 10 s przy identycznych końcowych wejściach. Jedna encja CCT
przypisana do modeli w dwóch pokojach nadal reprezentuje jedną grupę,
nie dwa oświetlone pomieszczenia. Obecność jednego jej PointLight nie dowodzi
udziału drugiego modelu.

To potwierdzona przyczyna zależności od historii i pomijania aktywnych źródeł
w odtworzonych scenach. Brak eksportu rzeczywistego domu oraz sekwencji obu
klientów nie pozwala przypisać temu mechanizmowi całego zgłoszenia Windows/iPhone.

## Co dotychczasowe testy rzeczywiście sprawdzały

| Fixture/test | Odwzorowanie i mocki | Kryterium i luka |
| --- | --- | --- |
| `graphics-benchmark.ts` R1-HA | Slaby/ściany oraz Block zamiast GLB, mock WS/service/cards/hass, wymuszona kamera w Probe | RGB/CCT mają przynajmniej jeden aktywny emiter, kolor/jasność/budżet; pojedynczy piksel nie dowodzi udziału wszystkich modeli |
| R1-HA mixed-lights test | HA adapter/presentation i prawdziwa logika puli, React Three test renderer, Group zamiast modeli | `owned.length > 0`; brak rasteryzacji GPU |
| R1-HA2 | 8 encji ON, zmiany kamery/projekcji, ściany syntetyczne | 2/4 stabilne sloty, poprawne cienie/stan; zapisane piksele nie były warunkiem poprawności pokrycia |
| R1-HA3 production | JS/CSS ZIP, 5 Block i 2 encje, ściany przybliżone | Tożsamość buildu i przydziałów; wykryta zależność historii, bez asercji udziału powierzchni |
| `ha3dRenderingDebug` | Odczyt istniejącego renderera, stanów, bindings, sources, lights i ścian | Nie mierzy powierzchni; `eligible` samo nie dowodzi widoczności modelu, przydziału ani światła w pokoju |

W syntetycznych scenach brakuje prawdziwych GLB, materiałów, stropów, otworów,
transportu HA/reconnect i czasów ładowania modeli. Mock nie odtwarza pełnego
Home Assistant. Nowy tryb produkcyjny rzuca błąd dla nieobsługiwanych WS/service;
nie udaje sukcesu pustą odpowiedzią. Stan ON i glow/etykieta nie są dowodem
oświetlenia powierzchni.

## Reprodukcja BEFORE na local.10

Rozszerzono istniejący builder benchmarku o `--production-zip` i `--replay`.
Nie przebudowuje frontendu w tym trybie. Wszystkie 380 plików frontendowych
porównano byte-for-byte z zachowanym oficjalnie przygotowanym ZIP. Oryginalny
ZIP SHA256: `63db2ec11730f2523a0cb24f9e4063c7d7b260c44ffc02c7ff2d34ebc62fe1de`.
JS SHA256: `7ca527e75336f2b1ae77ea4a936b29089ee9a6454dbb354247848c40b6313e41`.
CSS SHA256: `88a203979e2d42b8eeef47f43f04753b1411514d840c21210b2fe37aea4af0a3`.
Wykonany build ID: `b07fd45f3e07e82232c8fac02c96fd7427fddd11a0945e078d66dc43fe5782e0`.

Kontrola HTTP ujawniła błąd pierwszego przygotowania nowego fixture: frontend
żąda materiałów pod absolutnym `/ha3d_static/material/`, mimo ustawionego
`asset_url`. Samo wypakowanie do `frontend/` dawało 404 i zmieniało wygląd
powierzchni. Builder udostępnia teraz `icons/material` pod `/ha3d_static/`,
kopiując wyłącznie niezmienione pliki z tego samego ZIP. Sprawdzono zgodność
bajtów, HTTP 200 dla Roughness/AmbientOcclusion woodplank_48 oraz brak 404
w logu poprawionych przebiegów. To błąd danych/delivery fixture, odrębny od puli.
Powtórzono wszystkie cztery pary, kontrolę RGBW OFF/only oraz Top/Fit.
Pomiary poniżej pochodzą z plików z `-delivery-`; wcześniejsze obrazy bez
tego członu pozostają śladem diagnostycznym, nie podstawą wniosków wizualnych.

Domyślna scena: dwa sąsiadujące pokoje z przegrodą, 6 odrębnych modeli,
5 encji. RGBW = model 0, CCT = modele 1 i 2 w odrębnych pokojach,
`extra_a/b/c` = modele 3/4/5. RGBW ma intensywność 8, pozostałe źródła 6,4.
Sun poniżej horyzontu, Night, Perspective, MEDIUM, shadows ON.

1. Otworzyć projekt, Prepare OFF z kamerą Top.
2. Forward: RGBW → CCT → extra_a → extra_b → extra_c, po 400 ms.
3. Ustawić Iso, poczekać na ustalenie kamery, zapisać JSON oraz screenshot.
4. Reset OFF i reverse: extra_c → extra_b → extra_a → CCT → RGBW.
5. Ta sama końcowa scena, atrybuty, kamera, profil i backend; porównać powierzchnie.

Forward wybiera modele **0/2/3/4**, pomija **1/5**. Reverse wybiera **2/3/4/5**,
pomija **0/1**. Wszystkie encje są ON w obu przypadkach. Model 1 CCT jest
pominięty mimo obecności tej encji w drugim pokoju. RGBW w reverse jest
całkowicie zagłodzony. Różnica końcowych macierzy kamery wynosi dokładnie 0.

| Produkcyjna para forward/reverse | Zmiana największego kanału próbki ściany `wall_0` (0–255) | Wynik |
| --- | ---: | --- |
| 1920×1080 WebGL2 | 105,40 | REPRODUCED_LIMITATION |
| 1920×1080 WebGPU | 114,24 | REPRODUCED_LIMITATION |
| 390×844 WebGL2 | 102,92 | REPRODUCED_LIMITATION |
| 390×844 WebGPU | 108,72 | REPRODUCED_LIMITATION |

Na desktop WebGL2 ściana: `[139.88,138.48,147.68]` → `[75.88,55.88,42.28]`;
podłoga: `[79.48,45.84,31.96]` → `[42.88,14.36,5.08]`.
Produkcyjny LOW/WebGL2/390×844 w forward wybiera tylko modele **0/2**,
pomija **1/3/4/5**: drugi model CCT oraz wszystkie trzy dodatkowe encje,
mimo sześciu eligible źródeł. Odczyt pokazuje dokładnie 2 sloty z okluzją,
nie próbę wykorzystania nieocienionych slotów puli.
Ten odczyt LOW wykonano przed korektą ścieżek materiałów; służy wyłącznie
do potwierdzenia limitu przydziału, nie do wniosków o powierzchniach.
Wyłączenie pominiętego RGBW w reverse nie zmienia żadnego kanału obu próbek
(delta 0). Samo RGBW ON dostaje slot, a ściana ma `[109.44,120.44,138.44]`.
Stan i mapowanie encji są poprawne; brak jej bezpośredniego udziału wynika z puli.

Przy tej samej kolejności forward Top vs Right w tej dwupokojowej scenie
daje ten sam wybór. Nie każda zmiana kamery początkowej musi zmienić przydział.
Osobna regresja CPU West/East przy tych samych końcowych kamerach/stanie
wykazuje różne zbiory dla budżetów 2 i 4. Istniejący projekt fixture R1-HA3
zaimportowano ponownie do nowych kontrolek i odtworzono identyczne nagrane
events po Top oraz Fit. Top wybiera 0/1/2/4 i pomija CCT 3, Fit wybiera
0/1/2/3 i pomija CCT 4. Końcowe stany i macierze są dokładnie identyczne.
Screenshoty pokazują przesunięcie jasnego obszaru na tej samej ścianie.
Dowody i odtwarzalny pomiar dwóch zweryfikowanych ROI ściany:
`dist/audit/r1-test-camera/{top-delivery-recorded,fit-delivery-recorded}.{json,jpg}`
oraz `camera-delivery-summary.json` i `summarize-delivery.py`. Zmiany kanałów
ROI zachód/wschód wynoszą 101,20 i 97,00. Odtwarzanie events sprawdzono w rendererze.

## Wiarygodność pomiaru i ograniczenia

W tej przeglądarce `drawImage(canvas)` po kompozycji odczytuje wyczyszczony
bufor z alpha 0. Nowy fixture zapisuje `mean: null`, a nie fałszywe czarne
powierzchnie. Pomiary powyżej pochodzą z rzeczywistych JPEG z compositora
przeglądarki, z patchy 5×5 na ścianie/podłodze. Projekcja wykorzystuje zmierzone
FOV/zoom/aspect i końcową macierz, a odczyt uwzględnia rect canvasu oraz DPR.

ROIs sprawdzono wizualnie. Punkt w viewporcie może być zasłonięty przez ścianę,
etykietę albo panel. Odrzucono przesłonięte punkty 3/4/5; mobile porównania
używają `floor_0,wall_0`, bez próbki pod etykietą drugiego pokoju. JPEG nie jest
pomiarem fotometrycznym; duże zmiany kanałów dowodzą udziału światła, nie luksów.
Analyzer wymaga jawnego wyboru zweryfikowanych powierzchni i przerywa porównanie
identycznych wejść, jeśli stany, kamera, profil, backend lub rozmiary różnią się.
Sama liczba świateł nigdy nie nadaje statusu PASS.
Przy niejednoznacznym dopasowaniu źródła do światła (np. jednakowe pozycje,
kolory i intensywności) wynik jest INCONCLUSIVE. Zgodny przydział wszystkich
źródeł także wymaga sprawdzenia powierzchni; nie nadaje automatycznego PASS.

WebGPU i WebGL2 mają różne pipeline i piksele przy zgodnych źródłach; jest to
odrębny efekt od zagłodzenia. Testy mobile to Chromium na Windows, **nie Safari**.
Nie badano prywatnej instancji HA ani rzeczywistego projektu użytkownika.

## Import danych konkretnego domu

Przygotować lokalny JSON z `project` (dokument HA3D: scene + ha_config), `states`
(tylko powiązane encje light i sun), `probes` (id + pozycja świata), `quality`,
`cameraMode`, opcjonalnym `viewerPreferences`, `initialPreset`, `finalPreset`
oraz `events`. Przykładowy event:
`{"id":"light.cct","state":"on","attributes":{"brightness":204,"color_mode":"color_temp","color_temp_kelvin":3690},"delayMs":400}`.
Event `{"preset":"Top","delayMs":100}` zmienia kamerę przez istniejące UI.

Nie trzeba tokena, poświadczeń, kompletnego hass ani konfiguracji HA. Brak
powiązanego modelu lub nagranego stanu zatrzymuje import. Sprawdzono poprawny
import z events i odrzucenie danych bez `light.cct`. Import nie oznacza
automatycznie realnego domu — pochodzenie danych pozostaje jawne.

Do dokładnego odtworzenia zgłoszenia brakuje eksportu sceny i bindings, wybranych
stanów/atrybutów, kolejności/czasów zmian obu klientów, ich backendu/jakości,
preferencji, początkowego i końcowego ujęcia oraz assetów problemowych GLB,
jeśli nie są dostępne publicznie. Obsługiwane są obecne presety kamery;
dowolna zapisana macierz/target nie jest jeszcze automatycznie odtwarzana.
Potrzebny będzie matching pose w istniejącym benchmarku lub zapis ruchów UI.
Import sam nie dostarcza brakujących assetów i nie odtwarza transportu HA.

```powershell
python scripts/ha3d/build-graphics-benchmark.py --production-zip dist/ha_3d_dashboard-v0.3.0-beta.28-local.10.zip
# Dla danych domu dopisać: --replay sciezka/do/replay.json
python -m http.server 8772 --bind 127.0.0.1 --directory dist/audit
```

Otworzyć `/r1-test-production/?ha3dRenderingDebug=1&ha3dCameraDebug=1&backend=webgl&initial=Top`.
Bez `backend=webgl` renderer próbuje WebGPU; potwierdzić rzeczywisty backend
w capture. Zapisać JSON i screenshot z tej samej ustalonej kamery.

```powershell
python scripts/ha3d/analyze-graphics-fidelity.py before.json after.json --probes floor_0,wall_0 --identical-inputs --output summary.json
```

Pillow jest potrzebne do analizy screenshotów; dostępne w bundlowanym Pythonie
Codex. Pliki JPG muszą mieć te same nazwy bazowe co odpowiednie JSON.

## Najmniejsza poprawka produktu do rozważenia, bez implementacji

Usunięcie bezwarunkowej przewagi zachowanych źródeł i wybór kanonicznego,
niezależnego od historii zbioru wśród aktywnych grup usunęłyby część
niedeterministyczności. Stały wybór emitera grupy również uniezależniłby go
od kamery początkowej. Taka lokalna zmiana nie zwiększa kosztu GPU, ale nadal
pomija źródła i wymaga jawnej polityki, które pokoje/lampy wolno pominąć.
Ranking wyłącznie bieżącą kamerą przywróciłby zanikanie podczas orbitowania.

Pełny udział wszystkich modeli przy 2/4 slotach wymaga dodatkowego modelu
oświetlenia, np. akumulacji wkładu pozostałych źródeł na powierzchniach z
okluzją. Koszt zależy od geometrii, liczby źródeł i aktualizacji HA; potrzebne
są osobne pomiary i decyzja o przybliżeniu. Naiwny dodatkowy shadowed PointLight
kosztuje sześć widoków mapy cieni plus shading. Nie podniesiono budżetu i nie
wdrożono fallbacku bez cieni, który przebijałby ściany.

## Odpowiedzi na kryteria akceptacji

1. Tak, rozszerzony istniejący fixture odtwarza brak udziału aktywnego RGBW
   oraz pominięcie jednego z modeli aktywnego CCT. Poprzednie kryteria tego
   nie rozstrzygały.
2. Tak, regresja kamery i produkcyjne dane R1-HA3 wykazują różne przydziały
   po różnych ujęciach początkowych, przy tej samej kamerze końcowej. W nowej
   scenie Top vs Right jest przypadkiem kontrolnym bez zmiany przydziału.
3. MEDIUM forward pomija 1/5, reverse 0/1; LOW forward pomija 1/3/4/5.
   Listy zawierają klucze modeli i encji, a nie wyłącznie liczbę PointLight.
4. Tak, screenshoty i zmiana powierzchni odpowiadają pominięciu RGBW;
   RGBW OFF w zagłodzonym stanie daje delta 0, izolowane RGBW oświetla scenę.
5. Tak, wyniki są oznaczane REPRODUCED_LIMITATION, known limitation albo
   INCONCLUSIVE. Brak zmian slotów nie jest wizualną akceptacją produktu.
6. Potrzebne dane konkretnego domu wymieniono w sekcji importu; nie jest
   potrzebny token ani pełna konfiguracja HA. Bez nich nie potwierdzono
   całej przyczyny rozbieżności na rzeczywistych urządzeniach.

## Walidacja, Git, CI i STOP

2 nowe regresje klasyfikują przypadki jako **known limitation**, nie akceptację
oświetlenia. Z powiązanymi istniejącymi testami: **28 PASS / 0 FAIL / 3369
assertions**, 3 pliki. Format/check nowych TS, składnia Python oraz modułu HTML:
PASS. Produkcyjne pary screenshot/JSON i podsumowania znajdują się w ignorowanym
`dist/audit/r1-test-production/*-delivery-*`, z kontrolą dostarczania w
`delivery-verification.json`. Git diff ograniczony do fixture, dwóch testów,
analyzera oraz tego raportu. Runtime produktu, źródłowy frontend i wersja bez zmian.

CI nie uruchamiano; zdalnego statusu poprzednich runów nie odświeżano. Lokalny
checkpoint diagnostyczny. Bez push, PR, merge, Actions, release i nowego ZIP.
**STOP: odtworzono przyczynę i widoczne konsekwencje; poprawka renderingu wymaga
osobnego etapu.**
