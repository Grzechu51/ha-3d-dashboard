# R1-Lighting B3 — meble, zmierzch i profile jakości

Lokalna kontynuacja B2 z 11 października 2026. Punkt wyjścia:
`d1a1f48a3005801e7c951fcc7fe113cbfafe2986`, ZIP `local.13`.
Branch `codex/r1ha3-desktop-controls`, jeden agent. Bez push, PR, merge,
Actions i publikacji. Najnowsze zgłoszenie rozszerzyło zakres o profile jakości;
wcześniejszy zakaz ich przebudowy w raporcie B2 nie opisuje zakresu tego etapu.
Hash końcowego commitu zapisano w lokalnym checkpoint i odpowiedzi końcowej.

## Zmiany i zakres potwierdzenia

| Zgłoszenie | Wynik |
| --- | --- |
| Czarne meble poza bezpośrednim światłem | Poprawione dla zwykłych materiałów GLTF Standard/Physical oraz materiałów Node. B2 obejmowało tylko Node, więc importowane modele pozostawały bez ograniczonego wkładu pośredniego. Potwierdzono na rzeczywistym imporcie GLTF w lokalnej scenie regresyjnej. |
| Czarna zacieniona elewacja | Powierzchnie poziomu poza wykrytym pokojem dostają teraz mały wkład zależny od albedo: dzień 0.12, noc 0.04. Wkład wewnątrz wykrytych pokojów nadal zależy od ich własnych okien. Nie dodano globalnego ambient/hemi/IBL. |
| Niebieska poświata w dzień | Nocny sky miał stałą dzienną moc 0.485. Teraz płynnie maleje od 0.65 do zera przy wysokości słońca od −9° do +6°. To przybliżone nocne niebo, nie astronomiczny model orbity Księżyca. |
| Zmiana pory dnia | Zachowano interpolację kierunku, koloru, tła i mocy. Po zbliżeniu do celu moc osiąga dokładne zero, zamiast pozostawać przy minimalnej dodatniej wartości. Manual 00:00 → 12:00 → Auto działa bez reloadu i bez zmiany źródła lampy. |
| Paski / trójkąty na Low i Medium | W odróżnieniu od B2 odtworzono jasne, powtarzalne ząbki poniżej górnej krawędzi ściany po zbliżeniu kamery. Próbki finalnego ZIP nie pokazują tego wzoru na obu backendach. Nie jest to potwierdzenie wszystkich artefaktów w rzeczywistych projektach użytkownika. |
| Profile jakości | Low używa prostszego materiału Lambert, zachowuje kolor i podstawowe tekstury, usuwa normal/bump/AO/light/environment maps oraz AO/bloom. High i Ultra mają jednakowe ustawienia materiałów, DPR, AO i bloom; Ultra zwiększa budżety lamp i szczegółów cieni. |

## Materiały i ich własność

Oryginalne materiały importowanych modeli są zachowane. Kopie Node należą do
podglądu; cleanup przywraca materiał aktualnego właściciela i usuwa tylko własne
kopie. Współdzielone materiały i tablice slotów zachowują współdzielenie, a szkło
jest pomijane. Mapy pozostają pożyczone, bez ich modyfikacji lub dispose.

Wkład czytelności uwzględnia także bazowy kolor materiału metalicznego, którego
diffuse zanika przy wysokim metalness. Jest to ograniczone przybliżenie odbić,
nie symulacja GI. Nie dodaje samplera do już ciasnego budżetu WebGL2.

Podczas testów wykryto brak doładowanych tekstur Low: materiał kopiował się
przed zakończeniem ładowania presetów. Teraz kopia odświeża się po zmianie
wersji źródła. Powstaje nowa własna kopia, ponieważ ponowne NodeMaterial.copy
do istniejącej instancji wywoływałoby Texture.copy na pożyczonej teksturze.
Test potwierdza późną zmianę mapy, zachowanie oryginału i brak jego dispose.

## Kontrolowane próby cieni

Scena: trzy pokoje, okno, ukryte stropy, podłoga PBR, dwa importowane obiekty
GLTF, lampa HA. BEFORE to dokładny frontend `local.13`, AFTER to frontend
wyjęty z końcowego `local.14`. Dla zbliżenia: viewport 1280×900, Iso,
lato/południe, identyczny ruch zoom −520, Highlights/Labels OFF.

Wyłączenie cieni słońca usuwało odtworzony wzór. Wyłączenie cieni sky lub map
materiałów go nie usuwało. Zerowy bias/normalBias pozostawiał artefakty i dodawał
acne; zerowy radius dawał schodki. Nie przyjęto tych zmian parametrów jako poprawki.

Końcowa zmiana zachowuje minimum 2048 dla map słońca również na Low/Medium
(wcześniej 512/1024). Niewidoczny cień stropu zamyka budynek na fizycznej
wysokości, bez 1 cm obniżenia stosowanego do rysowania jego widocznego spodu.
Otwory i geometria stropu pozostają zachowane. Bias i normalBias słońca nie zmieniono.
Mapy mogą nadal wymagać oceny na dużym budynku — tu nie testowano jego eksportu.

Próbną optymalizację zatrzymywania aktualizacji mapy przy zerowej mocy słońca
odrzucono: finalny test WebGPU wykrył użycie zwolnionego ShadowDepthTexture.
Bez tej optymalizacji przejścia czasu, powtarzane zmiany profili i kontrolki
diagnostyczne nie zgłaszają tego błędu. Odrzucone ZIP i logi zachowano w audit.

## Końcowe profile

| Profil | Materiały | DPR | AO samples / scale | Bloom / scale | Lampy HA z cieniami | Mapa lampy | Mapa słońca |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Low | Lambert, podstawowe tekstury | 0.65–0.85 | OFF | OFF | 6 | 256 | 2048 |
| Medium | PBR | 1.25 | 12 / 0.5 | 0.12 / 0.25 | 6 | 256 | 2048 |
| High | PBR | 1.5 | 24 / 0.75 | 0.2 / 0.5 | 6 | 512 | 2048 |
| Ultra | PBR | 1.5 | 24 / 0.75 | 0.2 / 0.5 | 8 | 512 | 4096 |

Postprocessing nadal działa tylko na backendzie WebGPU. Ultra ma też większą
rozdzielczość silhouette (2048 vs 1536) oraz radius cieni 4 vs 3. Low ma mniejszą
pulę wszystkich lokalnych świateł (8 vs 12); limit lamp HA wymagających
occlusion to osobny budżet z tabeli. Nie zwiększono przenośnego maksimum ponad
osiem: PBR i cienie muszą zmieścić się w budżecie 16 samplerów WebGL2.
Źródła ponad limit są jawnie pomijane, nie przełączane na światło bez cieni.

Low oszczędza na shaderach, rozdzielczości i aktywnych mapach lamp, ale mapa
słońca ma zachować poprawny obraz. Brak benchmarku dużego projektu na docelowym
sprzęcie; nie deklarujemy konkretnej poprawy FPS ani szybkości Low względem Ultra.

## Walidacja i dowody

- 43 testy, 0 FAIL, 3518 assertions: materiały i pożyczone mapy, późne tekstury,
  profile, kanoniczne przydziały lamp, światło/CCT/RGB, czas, stropy i diagnostyka.
- Check PASS (9 istniejących informacji Biome), types 11/11, build 8/8;
  osobny HA frontend build PASS. Source diff whitespace PASS.
- Rendering finalnego ZIP: WebGPU i WebGL2, Low/Medium/High/Ultra, dzień/noc,
  światło RGB na widocznej podłodze, zbliżenia i kontrolki cieni. Przejścia
  Low → Ultra → Medium → High → Low → High oraz Manual → Auto bez błędów GPU.
- ZIP: CRC PASS, 396 wpisów, zgodność bajtowa z frontendem testowym i źródłami.
  84 ikony, 294 materiały, licencja i notices identyczne z `local.13`.
  Starszy ZIP nie zmienił SHA256, BETA_RELEASE_LOCK zachowany.

Scena pomiarowa zawiera zwykły import GLTF, ale nie rzeczywiste modele mebli
użytkownika. Przy Top/Medium/1280×720, identycznych stanach i kamerze, kolor
górnej powierzchni modelu w zamkniętym pokoju WebGL2 zmienił się z 0,0,0 na
30,16,4; modelu w pokoju z oknem z 0,0,0 na 65,39,14. Plama słońca nadal
pozostaje wyraźna. Projekcję sprawdzono na screenshotach kompozytora; pusty
odczyt canvas nie był uznawany za dowód czerni lub PASS.

Końcowe obrazy i JSON: `F:/Codex/HA3D/dist/audit/r1-lighting-b3/delivery/`.
Fixture wyjęta z ZIP: `F:/Codex/HA3D/dist/audit/r1-lighting-b3-delivery/`.
Pozostałe logi, pomiary BEFORE, próby i checkpoint:
`F:/Codex/HA3D/dist/audit/r1-lighting-b3/`. Dist i runnery nie wchodzą do commitu.
Istniejące problemy ikon/iOS i drugiego projektu z raportu B2 nadal wymagają
testów na rzeczywistym HA; ten etap nie potwierdza ich rozwiązania.

## Paczka i sprawdzenie odświeżenia

ZIP: `F:/Codex/HA3D/dist/ha_3d_dashboard-v0.3.0-beta.28-local.14.zip`.

SHA256: `5de17d63de763e22b6be14795676f2194e4a7c1559a5dc5eab5b61605e84c699`.

buildId: `790cddc94f6a1db1ac60b4be6b2e2f9d2a3efbaf95117b84d201bf1be89b36e5`.

Po instalacji i restarcie HA otworzyć panel z `?ha3dRenderingDebug=1`, rozwinąć
**Frontend build** i sprawdzić configured/executed `.14` oraz buildId `790cddc9…`.
Obie wersje i hash muszą się zgadzać; samo odświeżenie widoku nie dowodzi
wykonania nowego JS. Jeśli executed jest starsze, wykonać pełne przeładowanie
panelu/przeglądarki. Porównać w swoich projektach zacienione meble/elewacje,
przejście noc–dzień i to samo zbliżenie ścian na Low/Medium/High/Ultra.
