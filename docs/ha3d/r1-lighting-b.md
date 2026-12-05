# R1-Lighting B — Solar Time & Indoor Illumination

Lokalny checkpoint, 11 października 2026. Punkt wyjścia: `b2aeb879`
(R1-Lighting A, `local.11`), branch `codex/r1ha3-desktop-controls`.
Paczka: `0.3.0-beta.28-local.12`. Bez publikacji ani operacji GitHub.

## Przyczyna i zmiana

W poprzednim Auto dzienne wnętrza otrzymywały nieokludowane światło z trzech
źródeł: studio ambient `0.15`, hemisphere `0.45` i IBL `0.6`. Cień światła
kierunkowego nie usuwał tego wkładu. Presety zmieniały się przy progach elewacji.
Materiały PBR, geometria i mapowanie koloru nie były przyczyną tego rozświetlenia.

HA używa teraz dwóch stałych świateł kierunkowych: astronomicznego słońca oraz
ograniczonego wkładu nieba. Oba mają pełną okluzję, obejmują warstwę shadow-only
oraz istniejące HA occluders. Ambient, hemisphere i nieokludowany IBL są zerowe.
Tekstura środowiska pozostaje zamontowana; zmieniają się parametry istniejących
świateł i uniformy tła. Ekspozycja wynosi stale `0.9`. Nie zmieniono materiałów
trawy, lamp, liczby ośmiu fizycznych emiterów ani ich przydziału.

Pozycja, natężenie i barwy przechodzą płynnie do nowych wartości. Astronomia
jest próbkowana raz na sekundę i przy zmianie danych; interpolacja działa co
klatkę. Upływ czasu nie zmienia tożsamości źródeł, geometrii ani zależności
budujących pipeline. Dodatkowy wkład nieba oznacza jedną dodatkową mapę cieni
i pass kierunkowego światła; rozmiar mapy nadal zależy od istniejącego profilu
jakości. Nie wykonano miarodajnego benchmarku wydajności na urządzeniu użytkownika.

## Auto / Manual i dane HA

W Dashboard oraz Edit istnieje wspólne sterowanie `Auto | Manual`, pole HH:MM
i suwak minutowy w Manual. Tryb i ręczna godzina są lokalnymi preferencjami
pod kluczem `ha3d-solar-time:v1`; inne preferencje i format projektów pozostają
bez zmian. Poprzednie tryby były stanem React, bez zapisanego klucza preferencji.
Parser nowego klucza obsługuje również stare wartości `day`, `twilight`, `night`
odpowiednio jako Manual 12:00, 18:00, 00:00.

Współrzędne i strefa pochodzą z `hass.config`. Czas serwera jest synchronizowany
subskrypcją `render_template` z `{{ now().timestamp() }}` i przesuwany lokalnym
zegarem pomiędzy zdarzeniami. Subskrypcja jest sprzątana przy zmianie połączenia
i disconnect. Odmowa dostępu do template nie blokuje sceny: używany jest zegar
przeglądarki. Brak lub niepoprawne dane konfiguracji dają Warszawę
52.2297° N / 21.0122° E i `Europe/Warsaw`.

Manual zmienia tylko godzinę na bieżącej dacie w strefie HA. Uwzględnia DST:
nieistniejąca godzina przesuwa się przez lukę, powtórzona wybiera pierwsze
wystąpienie. Pozycja słońca zależy od daty, współrzędnych, równania czasu
i deklinacji, z istniejącym `site.northRotation`; geometrii nie obracano.
Obliczenia korzystają z przybliżenia [NOAA](https://gml.noaa.gov/grad/solcalc/solareqns.PDF).
Źródła interfejsów: [konfiguracja HA](https://developers.home-assistant.io/docs/dev_101_config/)
i [subskrypcja template HA frontend](https://github.com/home-assistant/frontend/blob/dev/src/data/ws-templates.ts).

## Sprawdzenie obrazu produkcyjnego

Mała scena zawiera trzy pokoje: zamknięty, z południowym oknem oraz z aktywną
lampą CCT. Trzy niewidoczne stropy pozostają casterami. Pełne ściany i teren
używają istniejących rendererów i materiałów. BEFORE i AFTER uruchomiono z
bajtów ZIP, z identycznym replayem, kamerą Top, viewportem 1280×720 i profilem
Medium. Diagnostyka potwierdziła rzeczywiste WebGL2 oraz WebGPU, wersję i buildId.

Oceniono screenshoty kompozytora; `surfaces.mean=null` nie było traktowane jako
czarna powierzchnia ani PASS. Tabela podaje średnie RGB próbki 5×5 screenshotu
WebGL2, nie jednostki fotometryczne. Kamera i położenie prób są identyczne.

| Scenariusz | Zamknięty pokój | Przy oknie | Teren |
| --- | --- | --- | --- |
| BEFORE lato południe | 93,65,53 | 158,122,93 | 65,88,30 |
| AFTER zima 08:00 | 0,0,0 | 10,7,8 | 4,9,3 |
| AFTER lato 08:00 | 0,0,0 | 18,14,12 | 52,71,23 |
| AFTER lato południe | 0,0,0 | 141,104,70 | 76,97,35 |
| AFTER zachód | 0,0,0 | 7,6,6 | 2,6,2 |
| BEFORE noc | 3,1,2 | 3,2,0 | 0,0,1 |
| AFTER noc | 0,0,0 | 3,3,3 | 1,3,2 |

WebGPU potwierdza ten sam kierunek zmiany: zamknięty pokój z około `(92,64,47)`
w południe do `(0,0,0)`, teren nocą z `(0,0,1)` do `(0,2,1)`. Pokój z lampą
zachowuje stałą ciepłą próbkę w pięciu scenariuszach AFTER; system A pozostał
bez zmian. Widoczna plama słońca i kontrast cieni przy oknie zmieniają się
z porą roku i godziną. Próba LOW/WebGPU również zachowała ciemny zamknięty pokój;
zrzut tuż po zmianie profilu nie służy do porównania jasności plamy słońca.

Potwierdzono Manual 18:45 bez reloadu, zmianę suwakiem, powrót do aktualnego
Auto oraz zachowanie 18:45 po ponownym otwarciu. W przeglądarce nie wystąpiły
błędy renderingu; pozostały istniejące ostrzeżenia deprecacji Three.js.

Końcowe dowody znajdują się w `dist/audit/r1-lighting-b-final/`:
`after-web{gl,gpu}-matched-{winter8,summer8,noon,sunset,night}.{json,png}`,
`before-web{gl,gpu}-{noon,night}.{json,png}`, `manual1845-webgl.json`,
`manual-to-auto-webgl.json`, `manual-controls.png` oraz
`compositor-measurements.json`. Wcześniejsze próbne pliki bez `matched` nie są
podstawą końcowego porównania AFTER.

## Walidacja i paczka

- Targeted tests i powiązane regresje: **29 PASS, 0 FAIL, 148 assertions**, 6 plików.
- `bun run check`: PASS; 9 istniejących informacji Biome.
- `bun run check-types`: **11/11 PASS**.
- `bun run build`: **8/8 PASS**.
- `git diff --check` źródeł: PASS. Pełny diff wskazuje whitespace w generowanym
  JS; HEAD i aktualny bundle zawierają po 42 takie linie w kodzie shaderów.
  Generowanego artefaktu nie poprawiano ręcznie.
- ZIP: **CRC PASS**, 396 plików, zgodność bajtowa ze źródłami; manifest,
  const.py i frontend wskazują `0.3.0-beta.28-local.12`.
- 84 ikony, 294 materiały i oba pliki licencji/notices identyczne z `local.11`.
- `BETA_RELEASE_LOCK` zachowany; starsza paczka i projekty zachowane.
- buildId: `ef9421eecf78869dd5bbd46e18a9ee84518aa32b556f836deacbba21a689219b`.
- ZIP SHA256: `88ab5d76be860b6ba3e0dad503b728b782230890fa47f82e25a8963dc341b332`.

Logi: `dist/audit/r1-lighting-b-{tests,check,types,build,package}.log`.
Weryfikacja archiwum: `dist/audit/r1-lighting-b-final/package-verification.json`.

## Ograniczenia i odbiór w HA

Model nie zawiera GI ani odbić wielokrotnych. Niebo jest jednym kierunkowym,
okludowanym przybliżeniem; nie integruje całej półsfery. Dlatego części pokoju
poza plamą światła mogą pozostać bardzo ciemne. Chłodny wkład nocny jest
artystycznym modelem nieba, bez obliczania fazy i orbity Księżyca. Nie uwzględnia
pogody, atmosferycznej refrakcji ani fotometrycznej transmisji szyb. Dokładność
cieni zależy od profilu jakości i rozmiaru budynku. RGB obu backendów może się
różnić; brak identyczności pikseli nie oznacza błędu okluzji.

To zweryfikowany lokalnie checkpoint produkcyjnego ZIP z symulowanym hostem HA.
Odbiór na rzeczywistym HA użytkownika pozostaje do wykonania: po instalacji
sprawdzić wersję `local.12`, Auto oraz Manual rano/południe/noc w swoim projekcie,
szczególnie zamknięty pokój i ukryty dach/strop. Po tym etapie STOP.
