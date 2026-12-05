# HA3D V2 — premium art direction, local.19

2026-10-16. Baza: **b4d05072 / local.18**. Branch: `codex/ha3d-v2-stylized-direction`. Lokalny checkpoint to commit zawierający ten raport i sanityzowane pomiary; jego SHA jest w końcowej odpowiedzi.

Status: **AWAITING REAL HA TEST**. Lokalna implementacja i testy: **FIXED**. Akceptacja art direction przez użytkownika i żywy HA/iOS pozostają otwarte. To nadal preview.

## Wynik i wybór wariantu

Rekomenduję **B — Soft Premium**, ustawiony domyślnie. Cieplejsza ograniczona paleta, miękkie światło modelujące, kontaktowe przyciemnienie i uproszczone drewno składają się na spójniejszy, lekko ilustracyjny wygląd. W tym domu B lepiej pasuje do celu smart-home premium niż bardziej chłodny i techniczny A. To ocena lokalnych renderów, nie deklaracja gotowości produktu.

**A — Clean Architectural:** chłodniejsze ściany i stolarka, neutralne drewno, słabsze AO/krawędzie, bardziej architektoniczny odbiór. **B — Soft Premium:** cieplejsze mineralne ściany, jasny dąb, bardziej miękka rampa diffuse i silniejsze, lecz ograniczone przyciemnienie kontaktowe. Oba warianty są dostępne przez `Style` w V2 Preview. Zmiana jest lokalnym stanem prezentacji i nie zapisuje projektu ani danych HA.

![local.18 → Soft Premium](../../dist/ha3d-v2-premium/comparison.png)

![Wariant A / B](../../dist/ha3d-v2-premium/variants.png)

Rzeczywiste zrzuty: identyczny niezmieniony GLB, 1440×1080, canvas 1440×796, Medium, iso/ortho i ten sam zoom. Dzień ma lampy OFF, noc — test sześciu lamp ON/2700 K. Montaże tylko pomniejszają i podpisują obrazy. [Zbliżenie tych samych pikseli domu](../../dist/ha3d-v2-premium/details.png). Prywatne obrazy i model pozostają wyłącznie w ignorowanym `dist`; nie trafiły do commitu ani ZIP-a.

## Co blokowało styl w local.18

Zmiana palety nie dawała wystarczającej głębi. Wyposażenie, podłogi i ściany były słabo osadzone względem siebie; styki mebli nie miały miękkiej separacji, podłogi pozostawały prawie jednolite, a noc miała silny niebieski zafarb. Kolejny sam tweak kolorów pozostawiłby ten problem.

## Rzeczywiste zmiany renderingu

- Nowy `presentation.ts`: jeden pass prezentacji po scenie. Odtwarza pozycję i normalną z istniejącej mapy głębi, wybierając mniej nieciągły sąsiedni depth dla normalnej. Działa z perspective i orthographic.
- **16 deterministycznych próbek AO** w spirali, promień 0,28 m (A) / 0,36 m (B), ograniczony do 2–24 pikseli bufora. Łagodna krzywa wykładnicza ogranicza przyciemnienie do 15% / 24%. Brak losowego szumu, temporal history, osobnego normal pass i dodatkowych świateł. AO przywiązuje wyposażenie do podłóg i rozdziela narożniki; nie jest cieniem rzucanym przez lampę.
- Subtelna separacja krawędzi z tych samych sąsiednich depth: maksymalnie 1,5% / 2,5% przyciemnienia koloru powierzchni. Brak czarnych komiksowych outline'ów. Postprocess używa koloru tylko bieżącego piksela; nie rozmywa koloru lamp na sąsiednie pomieszczenia.
- A zachowuje gładką diffuse response; B ma miękką, dwustopniową rampę z dodatnim fill. Obie są ciągłe (`smoothstep`), bez twardego cel-shadingu. Ambient ma spokojniejsze, cieplejsze modelowanie orientacji powierzchni. ACES, ekspozycja 1,05 i MSAA do 4× pozostają.
- Początkowy zbyt mocny kontakt i techniczne krawędzie zostały odrzucone po obejrzeniu renderów. Końcowy wariant ma delikatniejsze, gładkie przyciemnienie i stabilniejszą rekonstrukcję normalnej.

## Materiały i światło

Matowe, niepołyskujące materiały zachowują własne warianty V2. A ma chłodniejszą paletę, B — mineralne ivory, jasny dąb i przygaszone sage. Zakres barw wyposażenia jest spójniej ograniczony. Szyby zachowują opacity 0,16, brak refrakcji i brak agresywnych refleksów z local.18. Teren ma spokojny gradient i miękką separację styku budynku/ogrodzenia dzięki warstwie depth.

Podłogi otrzymały **proceduralny, antyaliasowany finish**: deski 0,24×1,65 m z bardzo delikatnym rysunkiem i przesuniętymi łączeniami albo subtelne podziały kamienia 0,65 m. Nie używamy fotograficznych tekstur. W tym proof-of-direction dwa największe obrysy pomieszczeń dostają drewno, pozostałe finish mineralny. To jawna polityka art direction, nie rozpoznawanie funkcji pokojów lub materiału authored. Pozostaje wcześniejsze przybliżone dopasowanie slabu do pokoju (AABB 0,65 m / wysokość 0,6 m); obrysy ponad 32 krawędzie zachowują paletę bez proceduralnego shadera. Inne projekty mogą wymagać korekty tej polityki.

Day ambient: 0,49 / 0,53 / 0,58, key 0,80. Night: 0,28 / 0,31 / 0,35, key 0,24. Noc jest mniej niebieska, pozostaje ciemniejsza i czytelna przy wyłączonych lampach. Emissive opraw ma limit 0,42 zamiast 0,25, co lepiej odróżnia ON/OFF. Brak bloom i neonowych halo. Wygląd okien i subtelny window response pozostają bazą local.18.

**Lighting trick zachowany:** room/level masks, BVH, siedem próbek komórki, feather, bounded alpha, cache, adapter RGB/RGBW/CCT/brightness i deterministyczne pozycje nie są przebudowane. Nadal jest **0 lokalnych świateł GPU, 0 map cieni lamp**, jedno bazowe directional bez cienia oraz zbiorcze meshe plam/markerów. `surface-response.ts`, `occlusion.ts` i `response-sampling.ts` nie zmieniły się w tym etapie. Przełączanie stylu aktualizuje paletę/uniformy, nie maski światła ani geometrię.

## Wydajność

Sekwencyjne pomiary Chrome headless, ANGLE D3D11 / RTX 3070 Ti, bez background throttling. Viewport 1280×720, canvas 1280×445, DPR 1, Medium, top/ortho, Night, wszystkie lampy ON, labels OFF. 5 s pomiaru na przypadek; 20 aktualizacji OFF/ON w odstępach 80 ms i rozgrzewka przed pomiarem. Brak innych testów GPU w czasie pomiaru.

| Lampy | local.18 FPS | A FPS | B FPS | B aktualizacja mean / p95 ms | B draws |
|---:|---:|---:|---:|---:|---:|
| 6 | 165.0 | 165.0 | 165.0 | 1.26 / 1.50 | 327 |
| 16 | 165.0 | 165.0 | 165.0 | 1.24 / 1.70 | 327 |
| 50 | 165.0 | 165.0 | 165.0 | 1.70 / 2.80 | 327 |
| 100 | 165.0 | 165.0 | 165.0 | 1.74 / 2.50 | 327 |

W tym pomiarze FPS został utrzymany. Jest ograniczony odświeżaniem, więc nie dowodzi identycznego zapasu GPU ani płynności mobile. Warstwa prezentacji dodaje jeden draw call: **326 → 327**, niezależnie od 6–100 lamp; nie dodaje kolejnego renderowania geometrii na lampę. Native depth copy i pass mają koszt pamięci/bandwidth.

Estymacja alokacji silnika Medium: **10.67 → 15.02 MiB**, czyli +4.35 MiB. Nie obejmuje pełnego VRAM, wszystkich renderbufferów MSAA, peak RAM ani pamięci przeglądarki. GPU time i thermal soak nie zostały zmierzone. W macierzy jakości High/Ultra DPR pozostawał 1 na desktopie; nie udaje to ekranu Retina. Synchroniczne przygotowanie cache i koszt wysokich profili pozostają ograniczeniem bazy.

Pojedynczy pomiar A wykonany bezpośrednio po 100 synchronicznych readbackach zawierał zablokowaną pierwszą klatkę i został odrzucony jako porównanie FPS. Tabela korzysta z oddzielnego przebiegu A tym samym protokołem co B. Surowy wynik pozostaje lokalnie dla audytu.

## Sprawdzenia

- **52 testy PASS**, 0 fail, 762 assertions: V2, okluzja, sampling, materiały, kontrakt POC, project API/session. Nowy test potwierdza powrót palety przy A↔B bez zmiany emisji opraw, szyb i manifestu.
- **A: 100/100** wkładów, minimum 692 piksele; **B: 100/100**, minimum 711 pikseli. **0 zmian poza pokojem oraz 0 w tolerancji granicy 1,5 px**, próg suma RGB >6. To wynik badanego domu, top/ortho i pozycji źródeł.
- B: aktywacja w odwrotnej kolejności, iso→top i context recovery mają 0 różnic ponad próg. Wszystkie 16 wariantów jakości/liczby źródeł: 0 przeniesionych lamp i brak źródeł bez wspieranej powierzchni. Nieistotny atrybut HA nie odświeża kolorów; RGB/RGBW/CCT/dim zachowują generację masek.
- Natywny panel z fixture HA: stany **6→0→6**, orbit/zoom/right-drag pan i projekcje PASS, etykiety **6→3→6** z identycznym powrotem. Style wybierane z UI: A i B; powrót B daje 0 różnic ponad próg. Sama warstwa AO/krawędzi zmienia 56,495 pikseli w kontrolnym kadrze przy wyłączonych lampach, więc poprawa nie jest tylko zmianą palety. Nie zmienia generacji masek ani pozycji źródeł.
- Projects zamyka runtime i zasoby postprocessu; ponowne otwarcie daje jeden canvas bez błędów. Resize: portrait 390×844 → canvas 390×493; landscape 844×390 → 844×180. Portrait oddaje 46 px nowemu wyborowi stylu; landscape pozostaje ciasny. To desktopowa emulacja, nie Safari, Companion ani fizyczne gesty.
- Biome 6 plików PASS, targeted TypeScript runtime/UI PASS (bezpośredni kontrakt viewer w konfiguracji kontroli), source/staged whitespace PASS. Pełny barrel viewer nadal ma znany, niezmieniony TS2322 w `packages/viewer/src/systems/item-light/item-light-system.tsx:62`; nie deklarujemy pełnego workspace typecheck PASS.
- Build PASS; istniejące ostrzeżenia Bun directory mismatch/JSX pozostają. Weryfikacja ZIP, CRC, bundle i Build ID PASS. V1 różni się wyłącznie wersją/Build ID; CSS jest identyczny bajtowo z local.18. Zachowano poprzednich 18 ZIP-ów i ich SHA256.

## Checkpoint i odbiór

ZIP: [ha_3d_dashboard-v0.3.0-beta.28-local.19.zip](../../dist/ha_3d_dashboard-v0.3.0-beta.28-local.19.zip), **23,288,883 B**, 398 wpisów.

Build ID: `6aa224ce105c48bfd69543c0b09f84626c7020018d3e78301195da4674a2dd11`

ZIP SHA256: `88192c0a9f4ff4134d80432a326c04ba865a803d881454da58c90e287bd27a76`

Zachowano beta lock, evaluation license i third-party notices. Bez push, PR, merge, GitHub Actions, HACS Validate i release. Commit zawiera źródła, testy, local.19 i raport z [pomiarami](v2-premium/measurements.json). Trzy wygenerowane bundle pozostają lokalnie poza commitem, zgodne z ZIP-em; ich bazowe kopie są w `dist/ha3d-v2-premium/baseline-local.18/frontend`.

Manualny ZIP rozpakuj do `/config`, aktualizując integrację, i zrestartuj HA. Zachowaj local.18 jako rollback. Prywatne artefakty V2 nadal muszą odpowiadać rewizji projektu w `/config/ha3d_v2_preview/<project-id>/`. Otwórz `/ha-3d?ha3d_v2=1` → V2 Preview → **Soft Premium / Medium / REAL / HA**. Porównaj Day/Night i przełącz A/B. V1 pozostaje domyślną ścieżką. Nie zmieniono formatu projektów ani silnika. V2 nadal nie ma picking/komend urządzeń — to ograniczenie bazy.

Lokalny replay dokładnej paczki: `python -B tools/ha3d-v2-poc/serve.py --port 8789 --frontend dist/ha3d-v2-premium/package/custom_components/ha_3d_dashboard/frontend`, następnie [native preview](http://127.0.0.1:8789/preview.html?native=1&ha3d_v2=1). Wymaga istniejących prywatnych artefaktów POC; fixture nie weryfikuje middleware autoryzacji żywego HA.

Ograniczenia: AO jest zależnym od kamery przybliżeniem z widocznej głębi; nie zna ukrytej geometrii i może wykazywać halo przy przesłanianiu/dużym zbliżeniu. Nie zastępuje okluzji lamp, GI ani cieni mebli. Dynamiczne drzwi/okna, transfer między pokojami, nakładanie etykiet i przygotowanie synchroniczne pozostają granicami bazy. Rzeczywisty HA/iOS i ocena stylu przez użytkownika wymagają odbioru.

Rendery: [A day](../../dist/ha3d-v2-premium/a-day.png), [B day](../../dist/ha3d-v2-premium/b-day.png), [B noc OFF](../../dist/ha3d-v2-premium/b-night-off.png), [B noc ON](../../dist/ha3d-v2-premium/b-night-on.png), [warstwa prezentacji wyłączona](../../dist/ha3d-v2-premium/b-day-effects-off.png), [native](../../dist/ha3d-v2-premium/native-day.png). Skrypty reprodukcji i surowe pomiary pozostają w tym samym ignorowanym katalogu.

**STOP po checkpointcie.**
