# R1-Lighting B2 + UX — Real-HA Stabilization

Lokalny etap z 11 października 2026. Branch `codex/r1ha3-desktop-controls`.
Punkt wyjścia: `0eda29d91afe48c64a4957544d2f80fd44cc435b`, paczka `local.12`.
Pracował jeden agent. Bez push, PR, merge, Actions i publikacji.
Końcowy hash pojedynczego commitu jest w odpowiedzi końcowej oraz w
`F:/Codex/HA3D/dist/audit/r1-lighting-b2/checkpoint.json`.

## Status A–F

| Problem | Status | Przyczyna, zmiana i zakres potwierdzenia |
| --- | --- | --- |
| A — czarne wnętrza w dzień | **fixed** w lokalnej scenie regresyjnej | Przy zerowym ambient/hemi/IBL i braku odbić powierzchnie poza bezpośrednim światłem były czarne. Dodano ograniczony wkład zależny od albedo, wykrytych pomieszczeń i ich okien. Pokój zamknięty jest ciemniejszy niż pokój z oknem. |
| B — niewidoczna noc | **fixed** w lokalnej scenie regresyjnej | Dotychczasowe nocne niebo i brak wkładu pośredniego dawały niemal czerń. Nocny sky podniesiono z 0.24 do 0.95, zachowując dzienne 0.485, cienie i stałą ekspozycję 0.9. Dodano mniejszy nocny wkład materiałów. |
| C — ukośne pasy / jasne trójkąty | **unresolved** | Trzy kontrolowane warunki na obu backendach nie odtworzyły zgłoszonego artefaktu. Brak ustalonej przyczyny; bias, normalBias, filtr i rozmiary map cieni pozostają bez zmian. Dodano opt-in sterowanie cieniami słońca/nieba oraz wyłączeniem map materiałów do diagnostyki konkretnej sceny. |
| D — RGB ON, czarna podłoga drugiego projektu | **partial** | Przyczyna w drugim rzeczywistym projekcie pozostaje nieustalona: nie dostarczono jego eksportu ani odczytów runtime. Istniejąca scena produkcyjna potwierdza oświetlenie podłogi przez RGB na WebGPU i WebGL2. Dodano asercję wpływu na screenshot i diagnostykę pierwszego castera pod emiterem. Resolver, przydział i limit ośmiu źródeł zachowano. |
| E — brak ikon w HA / iOS | **unresolved** | Lokalnie wszystkie widoczne istotne ikony Build/toolbarów mają HTTP 200 i poprawne dekodowanie. Nie odtworzono broken-image; nie potwierdzono błędu ścieżki w kodzie. Dodano opt-in sprawdzanie HTTP, MIME, sygnatury obrazu i dekodowania w realnym panelu. Mapowanie i pliki ikon pozostają bez konwersji i CDN. |
| F — Highlights / Labels | **fixed** | Wartości były inicjalizowane przez `useState(true)` przy każdym remount. Oba dashboardy korzystają teraz ze wspólnego minimalnego magazynu localStorage `ha3d-dashboard-display:v1`, z niezależnymi flagami, obsługą storage event i fallbackiem w pamięci. Brak zapisu do projektu lub encji HA. |

## Ograniczony wkład materiałów

Użyto istniejącego `detectSpacesForLevel` i granic pomieszczeń. Okno jest
przypisywane do odcinka granicy, nie całej długiej ściany: wspólna ściana dwóch
pokoi nie rozjaśnia automatycznie obu. W shaderze maska wielokąta działa w
układzie danego poziomu; materiały współdzielone wybierają poziom dla każdego
draw. Przezroczyste materiały są pomijane. Oryginalne materiały, tekstury i
wcześniejszy emissive są zachowane; przy unmount przywracany jest oryginalny graf.

Wkład mnoży finalny kolor diffuse: dzień `0.07 + 0.12 * access`, noc
`0.045 + 0.015 * access`, gdzie `access = 1/(1 + distance²/16)` do najbliższego
okna tego pokoju. Poza wykrytymi pomieszczeniami wynosi zero. Nie jest to
symulacja transportu światła ani wielokrotnych odbić. Pełne ściany i niewidoczne
stropy nadal blokują światło bezpośrednie.

Pierwsze próby z dodatkową teksturą zostały odrzucone: na podłodze shader
przekraczał limit `MAX_TEXTURE_IMAGE_UNITS(16)`, mimo poprawnego stanu emitera.
Końcowa maska jest obliczana bez dodatkowej tekstury i bez zmniejszania puli
świateł. Ten błąd próbnej implementacji nie dowodzi przyczyny D w realnym HA.

Wkład wymaga zamkniętych, wykrywalnych obrysów ścian. Nie modeluje rolet,
skylightów ani dostępu słońca przez kolejne pokoje. Koszt grafu rośnie z liczbą
granic pomieszczeń; nie wykonano benchmarku dużego projektu użytkownika.
Upływ czasu zmienia uniform, nie tworzy materiałów ani map.

## Rzeczywiście wyrenderowane powierzchnie

BEFORE to produkcyjny JS/CSS z ZIP `local.12`. AFTER to dokładne bajty jedynego
końcowego ZIP `local.13`, ponownie wyodrębnione po pakowaniu. Konfiguracja i
wykonana wersja AFTER wskazują `.13`, a buildId jest zgodny z archiwum.
Stałe: replay, kamera Top, viewport 1280×720, Medium, Highlights/Labels OFF.
Sprawdzono screenshoty kompozytora i widoczność prób 5×5. `mean=null` z canvas
nie był dowodem czerni ani wynikiem PASS. Tabela podaje RGB WebGL2, nie fotometrię.

| Próbka | local.12 | local.13 |
| --- | --- | --- |
| Południe — pokój zamknięty | 0,0,0 | 11.76,4.92,1.96 |
| Południe — pokój z oknem, poza plamą słońca | 0,0,0 | 35.96,20.32,10.52 |
| Południe — plama słońca | 142.04,103.52,70 | 156.44,116.12,80.56 |
| Południe — teren | 74.44,97.92,36.12 | 74.44,97.92,36.12 |
| Noc — pokój zamknięty | 0,0,0 | 6,2.12,0.68 |
| Noc — pokój z oknem, poza plamą nieba | 0,0,0 | 11.72,4.76,1.92 |
| Noc — teren | 0.6,2.92,1 | 8.72,21.96,12.04 |
| Noc — podłoga przy lampie CCT | 78.92,34.12,14.24 | 85.76,39.44,18.32 |

WebGPU: zamknięta podłoga w dzień `10.32,3.72,1.04`, pokój z oknem poza plamą
`33.88,17.44,7.44`; nocny teren `5.64,19.16,8.88`. Dzienny teren identyczny z
BEFORE. Zachowano plamę słońca, ciepły CCT i ciemniejszy sąsiedni pokój.
Fixture nie zawiera drzew; ich nocna czytelność wymaga potwierdzenia w realnej scenie.

Regresja RGB używa istniejących kontrolek OFF/Selected blue produkcyjnej fixture:
`brightness=204`, `rgb_color=[20,80,255]`, emiter `[10,2.35,2]`, jedna zgodna
binding/sourceKey/PointLight, brak pominięcia. Ray w dół trafia w `slab_solar`
na `[10,0.0495,2]`. Jest wskazówką geometrii, nie samodzielnym dowodem renderingu.
Próbka podłogi OFF → ON: WebGL2 `8.2,3.12,1` → `8.8,8.28,39.08`;
WebGPU `6.88,2.16,0.24` → `6.6,6.24,38.88`.

Nowa opcja istniejącego analizatora `--expect-source-influence ENTITY` sprawdza
OFF/ON, pozostałe stany, kamerę, backend, jakość, bufor, pełny przydział wybranej
encji oraz co najmniej 10 jednostek wzrostu na każdej wskazanej próbce obrazu.
Kontrola negatywna odrzuciła próbne dane ON z czarną podłogą.

```powershell
python scripts/ha3d/analyze-graphics-fidelity.py dist/audit/r1-lighting-b2/production/after-webgl-rgb-off.json dist/audit/r1-lighting-b2/production/after-webgl-rgb-on.json --probes lamp --expect-source-influence light.solar_reference
```

## C — trzy kontrolowane próby

Na WebGPU i WebGL2: (1) lato południe / Top / Medium, (2) lato 08:00 / Iso /
Medium, (3) noc / Iso / Low. Każdy warunek ma baseline, sun shadows OFF,
sky shadows OFF i flat materials (map/normalMap OFF). Łącznie 24 screenshoty,
ze snapshotami potwierdzającymi faktyczne flagi, profile i mapy. Nie wykazano
zgłoszonych szerokich powtarzalnych ukośnych pasów ani jasnych trójkątów przy
górnej krawędzi ścian. Zwykłe krawędzie, plamy i cienie nie zostały uznane za błąd.
Dowody: `F:/Codex/HA3D/dist/audit/r1-lighting-b2/shadows/`.

Do real-HA, po dodaniu `?ha3dRenderingDebug=1`, istnieją funkcje:
`window.ha3dRenderingDebug()` oraz
`window.ha3dRenderingControl('sun-shadows' | 'sky-shadows' | 'flat-materials', boolean)`.
`false` dla cieni wyłącza je; `true` dla flat usuwa mapy.
Zmiany służą porównaniu diagnostycznemu, nie są preferencjami produktu;
unmount sprząta kontrolki i przywraca mapy/flagę cieni.

## E / F i czas

W finalnej fixture desktop: 23 widoczne obrazy / 22 różne URL; szerokość 390:
21 / 20. Wszystkie załadowane, rozmiary dodatnie, HTTP 200, payload obrazu
rozpoznany, bez page errors. Lokalny Python HTTP server zwraca dla WebP
`application/octet-stream`; Chromium je dekoduje. Nie jest to potwierdzenie
nagłówków rzeczywistego HA. Nazwy użytych ikon odpowiadają dokładnie plikom ZIP.

Test UI sprawdził niezależne pary OFF/ON i ON/OFF, Dashboard → Projects →
Dashboard, Dashboard → Edit → Dashboard i reload na obu szerokościach.
Prawidłowe wartości odczytano również z localStorage. Szerokość 390 oznacza
mobilny układ Chromium na Windows, nie test Safari/iOS.

Manual 00:00 zgasił słońce bez reloadu, HH:MM 18:45 był zgodny z odczytem
suwaka, powrót Auto przywrócił dzienne słońce. Źródło lampy pozostało identyczne.
Regresje RGB/RGBW + CCT oraz czasu/DST przechodzą.

Diagnostyka ikon w realnym HA: po opt-in rozwinąć **Frontend build**, otworzyć
Edit z Build i nacisnąć **Check icon delivery**. Wynik rozdziela status HTTP,
Content-Type, liczbę bajtów, sygnaturę i faktyczne dekodowanie. Query stringi
nie są publikowane w wyniku. Test obejmuje również HTML przy HTTP 200 i 403/404.

## Walidacja, paczka i dowody

- Targeted tests i powiązane regresje: **32 PASS, 0 FAIL, 2324 assertions**, 8 plików.
- Dodatkowy test wyrenderowanej podłogi RGB: PASS na **WebGPU i WebGL2**;
  kontrola negatywna: oczekiwane odrzucenie czarnej podłogi.
- Finalny rendering obu backendów: bez błędów shaderów / page errors.
- `bun run check`: PASS, 9 istniejących informacji Biome; types **11/11 PASS**;
  pełny wymagany build **8/8 PASS**, osobny HA frontend build PASS.
- `git diff --check` źródeł: PASS. Pełny diff zgłasza whitespace w wygenerowanym
  JS; HEAD i aktualny bundle mają po 42 takie linie. Nie poprawiano shaderów ręcznie.
- ZIP: **CRC PASS**, 396 plików, manifest/const/frontend `.13`, zgodność bajtowa
  źródeł, fixture i archiwum. 84 ikony, 294 materiały oraz obie licencje/notices
  identyczne z `.12`. Starszy ZIP ma niezmieniony SHA256; `BETA_RELEASE_LOCK` zachowany.
- ZIP: `F:/Codex/HA3D/dist/ha_3d_dashboard-v0.3.0-beta.28-local.13.zip`.
- SHA256: `735ce7bdff7dab6b34c647138091a92e1405976e5db9e913f9e2a09c3f2bd401`.
- buildId: `f789b4b40c7dda34faa6720b2f882cd0ec72111e2c26240cee65f6571549914b`.

Końcowe obrazy, pomiary i UI JSON: `F:/Codex/HA3D/dist/audit/r1-lighting-b2/production/`.
Logi check/types/build/tests/package, weryfikacja ZIP i odrzucone próby:
`F:/Codex/HA3D/dist/audit/r1-lighting-b2/`. Te pliki, dist i tymczasowe runnery
nie są częścią commitu.

## Krótka checklista real-HA

1. Wgrać `.13`, zrestartować HA i sprawdzić configured/executed `.13` oraz buildId.
2. W obu projektach porównać dzień/noc: pokój z oknem, bez okna, teren, drzewa, bryła,
   ciepły CCT oraz RGB/RGBW. Szczególnie potwierdzić podłogę drugiego projektu.
3. Gdy podłoga pozostaje czarna: zebrać snapshot stanów/atrybutów, binding,
   world position, aktywne sourceKey, omissions, caster pod emiterem i błędy konsoli.
   Pominięte źródło pozostaje ograniczeniem ośmiu slotów, nie wynikiem PASS.
4. Na miejscu występowania pasów zrobić porównanie cieni słońca/nieba ON/OFF,
   flat oraz Low/Medium. Przyczyna C nadal nieustalona.
5. Windows i realny iPhone: otworzyć Build i toolbary, zebrać Check icon delivery
   przy broken-image. Potwierdzić HTTP/MIME i decode; iOS wymaga osobnego testu.
6. Sprawdzić niezależne Highlights/Labels po Projects, Edit i odświeżeniu.

STOP po R1-Lighting B2 + UX. Nie rozpoczęto R2/R3 ani przebudowy limitów lamp.
