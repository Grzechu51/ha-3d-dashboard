# R1-HA — lokalny checkpoint renderingu

Prace rozpoczęte 2026-10-09, dokończenie 2026-10-10. Branch:
`codex/r1ha-realworld-followup`. Baza R1:
`3b6e1047ab3d104325c0cbf23b6e3ee385bb72af`; wcześniejszy VR-1B:
`16aa74b9d272a2bba1cdb38a344227f3c3a8c4c3`. Start był czysty, poprzednie
checkpointy zakończone. Zweryfikowano checkout, log, diff oraz raport R1;
nie powtarzano discovery ani pełnego suite.

Dokładny commit tego checkpointu, SHA256 i wynik weryfikacji ZIP znajdują się
w lokalnym [raporcie końcowym](../../dist/audit/r1ha-checkpoint-report.md)
i [metadanych paczki](../../dist/audit/r1ha-package-metadata.json), zapisanych
po commicie. Artefakty `dist/` pozostają poza commitem.

## BUG A — partial; potwierdzony błąd puli naprawiony

Każdy model HA rejestrował osobny emiter, pod kluczem
`ha3d:<nodeId>:<entityId>`. Ranking kamery wybierał modele, bez uwzględnienia,
że kilka z nich reprezentuje tę samą encję. Cztery modele CCT zajmowały
wszystkie cztery sloty z okluzją w HIGH; aktywne RGB nie otrzymywało slotu.
Po CCT OFF slot dla RGB pojawiał się od razu. W LOW wystarczały dwa takie
modele. To odtworzona przyczyna w fixture, a nie założenie o limicie.

Nie wykryto kolizji kluczy, nadpisywania kolorów między encjami ani zależności
od identyfikacji CCT/RGB. Jeden model CCT + jeden RGB działał już przed poprawką.
Wszystkie źródła miały poprawne stany i intensywności w rejestrze, również gdy
RGB nie dostawało aktywnego PointLight. Błąd znajdował się w przydziale puli.

Poprawka dodaje opcjonalne, ogólne `allocationGroup` do kontraktu viewer.
Warstwa HA używa jako grupy ID encji. Pula najpierw wybiera najlepiej oceniany
emiter każdej grupy, potem pozostałe emitery. Histereza nie zatrzymuje redundantnego
emitera kosztem nowej grupy. Klucze, liczba lamp i budżety cieni pozostają bez zmian:
LOW 2 sloty z okluzją, pozostałe profile 4. Źródła bez grup zachowują dotychczasowy
ranking. Viewer nie importuje HA ani editor; nie zmieniono schematów projektu.

Zachowano niezależny kolor/jasność, aktualizację HA od pierwszego callbacku,
shadow caster layer 64, okluzję glow, istniejące biasy, resize shadow maps oraz
fizyczne cienie ukrytych stropów. Więcej odrębnych encji niż dostępnych slotów
nadal podlega rankingowi kamery. Wielomodelowa encja może oddać część slotów
innej encji — to zamierzony koszt sprawiedliwego przydziału, bez zwiększania
kosztu GPU.

Dane użytkownika wykorzystane w fixture: CCT brightness 34, 2000 K,
`rgb_color=[255,137,14]`; aktywne ARGB brightness 255,
`color_mode=rgb`, `rgb_color=[188,204,232]`. Wariant RGBW jest syntetyczny i
zawiera także pochodne `rgb_color`, które HA udostępnia dla takich trybów
([kontrakt encji light](https://developers.home-assistant.io/docs/core/entity/light/)).
Nie zmieniano mapowania kanału białego bez potwierdzonego problemu.
Pierwszy wklejony stan WLED miał null w atrybutach; nie podano jego głównego
stanu. Brakuje również profilu, liczby aktywnych encji i rzeczywistej liczby
przypisań modeli. Nie potwierdzono, że projekt użytkownika ma ten sam układ
co odtworzony fixture. Dlatego całe zgłoszenie A ma status **partial**, mimo
naprawienia konkretnego błędu puli.

## BUG B — unresolved — requires real-HA diagnostics

Badano pionową powierzchnię bezpośrednio pod górną krawędzią, nie sam cap ani
schodkowanie obrysu. Fixture zawiera jedną ścianę 12 m, wysokość autorską 2,7 m,
slab oraz rzeczywisty renderer dashboardu. Zapisane obrazy obejmują WebGPU
Day/HIGH, LOW z przeciwnego kąta, bliskie ujęcie, Night/ULTRA z daleka oraz
WebGL2 Day/HIGH, Night/LOW i Edit. Sprawdzono też jednolity biały materiał i
wariant z ukrytym stropem i grubość 0,5 m. Nie odtworzono powtarzających się diagonalnych
jasnych/ciemnych trójkątów na pionowej powierzchni.

Bufory głównego render mesha: 36 wierzchołków, 12 trójkątów, w tym 8 pionowych;
0 zdegenerowanych, 0 powielonych trójkątów, 0 odwróconych normalnych,
dot normalnej powierzchni i wierzchołka = 1, 0 wartości NaN/Infinity w atrybutach.
UV są projekcją w przestrzeni świata: zakres U −12…12 i V −1,75…1 obejmuje
obie strony oraz cap. W rejestrze jest jeden widoczny mesh ściany; collision
mesh i placeholder curtain-wall-shadow są niewidoczne. Ich obecność nie jest
powielonym renderowaniem pionowej powierzchni.

Nie otrzymano geometrii rzeczywistej ściany, jej materiałów ani kompletnego
ustawienia kamery/backendu w projekcie HA. Nie można ustalić przyczyny przez
porównanie z tym projektem. Pozostają możliwe zależności specyficzne dla jego
geometrii, materiałów lub cieni; fixture nie jest dowodem poprawności każdej
istniejącej ściany. Nie wprowadzono spekulatywnej poprawki geometrii,
normalnych, UV, ekspozycji, materiałów ani globalnego wyłączenia cieni.

## Walidacja i dowody

- Przed przerwaniem: targeted **37 PASS / 0 FAIL / 2415 assertions**, 7 plików.
  RGB/RGBW × 1/4 modele CCT × LOW/MEDIUM/HIGH/ULTRA, scenariusze A–G.
- Powiązane regresje R1 oraz A1–A3: **209 PASS / 0 FAIL / 10292 assertions**,
  39 plików. Wyniki zachowano; nie uruchamiano ponownie pełnego suite.
- Po ograniczeniu eksportu diagnostycznego: tylko diagnostyka i presentation,
  **2 PASS / 0 FAIL / 24 assertions**; test sprawdza opt-in, bufory, brak
  adresu tekstury/tokena z userData, serializację i cleanup po unmount.
- Końcowy `check` exit 0 (9 istniejących infos), `check-types` 11/11,
  `build` 8/8. Końcowy `git diff --check` bez błędów.

Renderer A: 5 macierzy AFTER, po 68 przejść; łącznie 340 przejść i 6379
zarejestrowanych klatek. WebGPU: RGB 1/4 CCT, RGBW 1 CCT; WebGL2: RGB 4 CCT,
RGBW 1 CCT. Każda macierz obejmuje cztery profile, obie kolejności ON,
niezależne OFF, zmianę RGB, zmianę temperatury/jasności CCT oraz szybkie
przełączenia. Brak błędnego przydziału, koloru, intensywności czy przekroczenia
budżetu w zarejestrowanych callbackach AFTER. BEFORE wielomodelowy miał
442 błędne callbacki z 1282. Pierwszy callback AFTER: 2,8–25,6 ms od
symulowanej aktualizacji hass; nie jest to pomiar transportu HA ani urządzenia
użytkownika. Kolory/jasność sprawdzano od pierwszego callbacku; powierzchnię
po rzeczywistym renderowaniu, a nie wyłącznie w rendererze testowym.

Przykład HIGH na tym samym punkcie pionowej ściany: BEFORE oba ON
`[59,25,15]`, RGB aktywnych 0; AFTER oba ON `[158,162,175]`, RGB aktywnych 1.
CCT OFF pozostawia RGB aktywne, bez resetu koloru. Początkowe macierze miały
różne rozmiary viewportu, więc wartości pikseli są dowodem udziału światła,
a nie ścisłym pomiarem różnicy fotometrycznej. Końcowe obrazy BEFORE/AFTER
zapisano przy jednakowym rozmiarze viewportu i kamerze.

Dowody lokalne w `dist/audit/`: `r1ha-matrix-summary.json`,
`r1ha-wall-geometry-summary.json`, `r1ha-*-matrix.json`,
`r1ha-wall-*.json`, `r1ha-images/`, logi targeted/regression/check/types/build.
Wczesne nieudane uruchomienia podczas implementacji pozostają w audit:
naprawiono mieszanie kontekstów src/dist w teście i brak window w diagnostyce.
Regresje uruchamiają dokładne ścieżki z `./`, aby nie zbierać kopii testów
z ignorowanego katalogu backupów. Zielone wyniki powyżej pochodzą z poprawnych
końcowych uruchomień, nie z tych prób.

## Zmienione pliki

| Plik | Zmiana |
| --- | --- |
| `packages/viewer/src/store/use-item-light-pool.ts` | opcjonalna grupa przydziału |
| `packages/viewer/src/systems/item-light/item-light-system.tsx` | różne grupy przed dodatkowymi emiterami i korekta histerezy |
| `apps/editor/components/ha3d/ha3d-presentation.tsx` | grupa encji HA i opt-in diagnostyka |
| `apps/editor/components/ha3d/ha3d-mixed-lights.test.tsx` | wspólne testy A–G, profili i RGB/RGBW |
| `apps/editor/components/ha3d/ha3d-rendering-diagnostics.tsx` | odczyt stanu rendererów i wybranych buforów |
| `apps/editor/components/ha3d/ha3d-rendering-diagnostics.test.tsx` | lifecycle, opt-in i ograniczenie eksportu |
| `scripts/ha3d/graphics-benchmark.ts` | rozszerzenie istniejącego fixture, poza frontendem HA |
| `PROJECT_STATUS.md` | wymagania przyszłego Lighting, wyłącznie dokumentacja |
| `docs/ha3d/r1ha-realworld-followup.md` | ten raport |

## Diagnostyka w rzeczywistym HA

1. Zainstaluj ręczny ZIP `local.9`, uruchom ponownie HA i odśwież frontend
   tak, aby pobrał świeży moduł.
2. Dopisz do adresu panelu `?ha3dRenderingDebug=1`, albo
   `&ha3dRenderingDebug=1`, jeżeli adres ma już query. Odśwież i otwórz projekt.
3. W konsoli przeglądarki wykonaj poniższe polecenie. W Chrome/Edge `copy`
   jest funkcją konsoli. W innych przeglądarkach wynik można skopiować ręcznie.

```js
copy(JSON.stringify(window.ha3dRenderingDebug(), null, 2))
```

Wynik obejmuje backend, profil, kamerę, ID/stany powiązanych lamp, pięć
atrybutów koloru/jasności, źródła puli, światła, summary ścian i biasy cieni.
Zapisz osobne wyniki dla oba ON oraz CCT OFF. Nie zbiera tokenów, obiektu hass,
adresu HA, nazw użytkowników, pełnej konfiguracji, nazw/URL tekstur ani userData.
ID encji i geometria sceny są potrzebne do diagnostyki, więc wynik przekazuj
w tym prywatnym czacie, razem ze screenshotem problemu.

Dla B wybierz ID ściany z listy `walls` w pierwszym wyniku, a następnie:

```js
copy(JSON.stringify(window.ha3dRenderingDebug('wall_...'), null, 2))
```

Ten wariant dołącza numeryczne bufory position/normal/UV/index tylko wskazanej
ściany. Dołącz screenshot z widocznym pasem i podaj Dashboard/Edit oraz Day/Night.
Bez parametru diagnostyka jest wyłączona: nie zbiera danych, nie loguje klatek,
nie ma timera ani eksportu w tle. Wywołanie nie wykonuje usług HA i nie zapisuje
projektu. Zamknięcie projektu usuwa funkcję; usunięcie parametru i odświeżenie
wyłącza ją całkowicie.

## Ręczny smoke test i stop

- CCT ON → RGB(W) ON oraz odwrotnie, w faktycznym projekcie; oba wpływają na ściany.
- Każde OFF niezależnie, zmiana RGB oraz temperatury/jasności CCT, szybkie ON/OFF.
- LOW/MEDIUM/HIGH/ULTRA; glow i oświetlenie za ścianą/stropem, bez przebicia.
- Problemowa ściana z bliska i po obrocie, Day/Night, Dashboard/Edit; jeśli pasy
  pozostaną, prześlij dwa powyższe snapshoty i screenshot.
- Zapis/odświeżenie projektu, zmiana jakości oraz brak błędów GPU w konsoli.

Paczka jest lokalnym checkpointem do testowania. Pełna akceptacja A/B wymaga
testu użytkownika w rzeczywistym HA. Bez push, PR, merge, GitHub Actions i release.
STOP po R1-HA; nie wdrażano R1-Lighting, R2 ani R3.
