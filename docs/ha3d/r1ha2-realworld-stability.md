# R1-HA2 — desktop build, camera lighting, iOS icons

2026-10-10. Branch `codex/r1ha2-realworld-stability`, baza R1-HA
`2575d2302741d3701567aab1ee6b846cb45269f6`. Start: czysty checkout, sprawdzone
status/branch/HEAD/log/diff/check/untracked oraz raporty R1 i R1-HA.
Poprzednie checkpointy zakończone. Bez resetu i zmian main.

Dokładny commit, rozmiar/SHA256 ZIP i build ID są zapisywane po commicie w
`dist/audit/r1ha2-checkpoint-report.md` i `dist/audit/r1ha2-package-metadata.json`.
Planowany, wcześniej wolny manual ZIP: `dist/ha_3d_dashboard-v0.3.0-beta.28-local.10.zip`.
Artefakty audit/build/ZIP pozostają poza commitem.

## A — partial: identyfikacja działa; przyczyna różnicy desktop/HA nieustalona

Backend już rejestruje JS pod `/ha3d_static_build/<VERSION>/ha3d-panel.js`.
Panel wybiera CSS z tego samego versioned asset_url. Setup entry usuwa poprzednią
rejestrację panelu i rejestruje ją ponownie. Runtime ZIP ma jeden entry JS i CSS;
HA3D nie rejestruje własnego service workera. Nie otrzymano odpowiedzi HTTP,
nagłówków, wersji HA/przeglądarki ani danych aktualnie wykonywanego desktop JS.
Service worker hosta HA, proxy i rzeczywiste ETag/Cache-Control pozostają do
sprawdzenia w tej instancji. HTTP 200 nie dowodzi wersji treści.

Obie statyczne ścieżki mają cache_headers=True. Aktualny
[handler HA](https://github.com/home-assistant/core/blob/dev/homeassistant/components/http/static.py)
dodaje publiczny cache do zasobów; wersjonowana ścieżka JS/CSS jest istniejącym
mechanizmem invalidation. Aktualizacja plików wymaga restartu HA i pełnego
przeładowania klienta. Otwarta karta zachowuje już wykonany moduł i klasę custom
element; zmiana konfiguracji panelu nie zastępuje tej klasy w bieżącym dokumencie.
To ograniczenie odczytu wersji, nie potwierdzona przyczyna zgłoszenia użytkownika.
Nie zmieniono loadera ani cache bez dowodu, nie usuwano danych użytkownika.

Hash JS wyjętego z local.9 potwierdzono:
`d8d154b80a6e37fd610ce2c1afac2b1f001e1a8f17946d62f5fcfe0bf463bc60`.
Porównywać należy treść konkretnego bundle, a nie TypeScript ani sam status HTTP.
Transformacje/compression wymagają porównania tej samej reprezentacji treści.
Źródłowy, wcześniej commitowany frontend nie jest lokalnym buildem local.9;
świeży frontend jest budowany do ZIP i potem źródłowe pliki przywracane.

Dodano identyfikator osadzony w wykonywanej klasie panelu: wersję z manifestu
i SHA256 JS przed wstawieniem metadanych + CSS, z uwzględnieniem process prelude.
To **build ID**, odrębny od SHA256 końcowego JS i ZIP. Bez czasu buildu i bez
zależności od HEAD, dzięki czemu odcisk jest powtarzalny. Dataset panelu i
`window.ha3dFrontendBuild` opisują wykonywany frontend. Gdy custom element już
istnieje, ponownie pobrany moduł nie nadpisuje jego identyfikatora.

Po `ha3dRenderingDebug=1` dostępne jest rozwijane **Frontend build**, również
dotykiem: executed.version, executed.buildId oraz configuredVersion z HA.
Bez parametru element nie powstaje. Istniejąca diagnostyka renderingu dodaje te
same metadane oraz stan dekodowania ikon. Nie ma nowego timera ani eksportu w tle.

Smoke rzeczywistego produkcyjnego JS: 1280×720 i 390×844, opt-in niewidoczny
bez parametru; rozwijany odczyt działa w layoucie telefonu. Syntetyczna nowsza
configuredVersion nie zmieniła executed.version/buildId. Otwarto istniejący
pusty projekt, następnie Edit i Build; renderowanie i odczyt pozostały aktywne.
To Chromium na Windows, nie akceptacja iOS. Przy takim samym buildzie porównać
należy ID/revision projektu, profil grafiki zapisany osobno w każdym kliencie,
Dashboard/Edit, kamerę, temat i layout responsive. Różny wygląd nie przesądza cache.

## B — partial: potwierdzona utrata slotów naprawiona; budżet nadal ogranicza pokoje

Score: kierunek kamery 0.7, odległość/200 0.3 i priorytet poziomu. Reassignment
co 0.2 s lub po ruchu/zmianie źródeł; histereza 0.15. allocationGroup rozdziela
encje, ale wcześniej nie utrzymywał aktywnych grup ani ich reprezentantów przy
większej liczbie ON niż slotów. Ruch kamery mógł przekroczyć histerezę i zastąpić
źródła. To potwierdzono bez zmiany stanów, cullingu lub koloru lamp.

Minimalna poprawka preferuje nadal eligible, już przydzielone emitery grupowane
przed nowymi kandydatami. Osobne grupy zachowują pierwszeństwo przed dodatkowymi
modelami tej samej encji. OFF, suppression, usunięcie/ukrycie źródła, solo poziomu
lub zmiana budżetu nadal pozwalają zwolnić/uzupełnić slot. Natywne niegrupowane
światła zachowują ranking/histerezę. Kolor i intensywność są nadal aktualizowane
od pierwszej klatki HA. Brak zmian geometrii/casterów/biasów/glow i liczby cieni.

Nowe testy: 6 grup ON, LOW/MEDIUM/HIGH/ULTRA, duże zmiany kierunku, orbit,
odległość/top, zmiana stanu projekcji oraz niezależne OFF. BEFORE: wszystkie
cztery przypadki tracą przydział (np. LOW x=[0,4] -> [16,20]); AFTER: stabilne,
OFF natychmiast zwalnia slot, pozostałe przypisania pozostają aktywne.
Rzeczywistą zmianę projekcji dodatkowo sprawdzono w rendererze przeglądarki.

Istniejący fixture rozszerzono o cztery pokoje, 8 encji ON i makro kamer.
WebGPU BEFORE/AFTER: po **48 ustawień / 146 callbacków**, wszystkie cztery
profile, perspective/orthographic, west/inside/east/far/top/west, 1280×720.
Oczekiwanie na minimum trzy callbacki właściwego profilu usuwa próbki starej
jakości. Stan wszystkich 8 encji pozostaje ON; rzeczywiste render callbacki
mają budżety 2/4, castShadow i caster mask 64. BEFORE: LOW/MEDIUM po dwa zestawy
przypisań i jedno przełączenie; HIGH/ULTRA w tym fixture nie przełączały.
AFTER: jeden zestaw i zero przełączeń w każdym profilu. W LOW, w identycznym
dalekim kadrze, punkt ściany [1,2.2,4.11]: RGB [9,10,15] -> [101,63,34].
To dowód zachowania wpływu emitera na tę powierzchnię, nie globalny pomiar jakości.
WebGL2 AFTER: **24 ustawienia / 73 callbacki**, LOW/HIGH (oba budżety), obie
projekcje i wszystkie kadry; brak przełączeń, błędnych budżetów i błędów GPU.

Snapshot wywołany między klatkami może zobaczyć caster mask 80 po React ref,
przed jej przywróceniem przez system. Dlatego budżet/castery oceniano w zapisanych
callbackach renderera (64), nie na podstawie takiego przejściowego snapshotu.
Pierwsze próby miały niewyrównany viewport, stare profile i przerwany ostatni
sample; pozostają jako trial, nie dowód końcowy. Timeouty kontrolek rozwiązano
autostartem tylko w fixture. Nie uruchamiano długiego benchmarku FPS.

**Ograniczenie:** 8 niezależnych ON nie zmieści się w 2/4 światłach z cieniami.
Stabilny przydział usuwa gaszenie przy kamerze, lecz pokoje bez slotu nadal nie
otrzymują własnego direct light. Pierwszy wybór zależy od kadru otwarcia;
zmiana budżetu/stanu może zmienić zestaw. Nie dodano niecieniowanego fallbacku,
który przenikałby przez ściany. Pełne oświetlenie większej liczby pomieszczeń
wymaga osobnego, ograniczonego etapu z fallbackiem respektującym pokoje/okluzję
i weryfikacją kosztu GPU. Nie implementowano tego systemu w R1-HA2.
Potwierdzenie zachowania w rzeczywistym projekcie iPhona pozostaje po stronie HA.

## C — unresolved: brak reprodukcji iOS i potwierdzonej przyczyny

84 pliki w folderze icons local.9: 82 prawidłowo dekodowane WebP, 1 poprawny SVG
z xmlns i 1 README. Wszystkie są byte-for-byte zgodne z public assets; 59 statycznych
odwołań źródeł UI/nodes ma pliki na dysku. Toolbar i Build używają img lub lokalnego
shim next/image, bez optymalizatora Next. Lucide korzysta z inline SVG. Część
Iconify korzysta z nazw ikon i może wymagać istniejącego dostępu do API Iconify;
nie dodano zależności CDN ani font icons. Nie znaleziono reguły mobile zastępującej
obrazy znakiem zapytania.

Produkcyjny JS, Chromium 390×844: 20 obrazów toolbara, wszystkie complete=true
i naturalWidth/Height>0, bez broken images. Sprawdzono również desktop; to nie
dowodzi poprawności Safari/HA Companion ani wszystkich ikon katalogu/sceny.
W tej sesji brak dostępnego Safari/iOS oraz zainstalowanego runtime WebKit.
Nie konwertowano ikon i nie zmieniano CSS/loadera bez reprodukcji.

Rozszerzona istniejąca diagnostyka pokazuje dla img z icons: path, complete,
width/height; bez hosta/query. Test potwierdza brak tokena z URL i poprawny cleanup.
Do izolacji na iOS potrzebne są: wersja systemu/aplikacji, failing path, status,
Content-Type odpowiedzi i wynik dekodowania. complete=true/width=0 oznacza
nieudane załadowanie/dekodowanie, nie rozstrzyga samo przyczyny. Ikony SVG/Iconify
wymagają także odczytu odpowiednich błędów konsoli/network.

## Walidacja i dalszy test HA

- Targeted: **31 PASS / 0 FAIL / 3389 assertions**, 6 plików: kamera/pula,
  RGB/RGBW+CCT, diagnostyka, presentation, glow i adapter źródeł.
- Powiązane: **58 PASS / 0 FAIL / 7515 assertions**, 12 plików: kamera,
  grafika/resources, light state/glow, host, occluders, project session/lifecycle.
  Razem 89 zielonych testów. Pełnego suite i starych macierzy R1-HA nie powtarzano.
- Końcowe check exit 0 (9 wcześniejszych infos), typecheck **11/11**, build **8/8**.
  Ostatnia poprawka check dotyczyła tylko formatowania parametru fixture.
- Konsola końcowych render testów: zero errors; wcześniejsze ostrzeżenia Clock,
  oczekiwany fallback WebGL2 i placeholder BVH pozostają opisane w logach.
- Dowody: `dist/audit/r1ha2-camera-summary.json`, `r1ha2-camera-*-settled.json`,
  `r1ha2-assets.json`, `r1ha2-icons-mobile-chromium.json`, `r1ha2-images/`, logi.

Po instalacji local.10 zrestartuj HA i w pełni przeładuj desktop/Companion.
Dodaj `?ha3dRenderingDebug=1` (lub & przy istniejącym query), rozwiń **Frontend build**
na obu urządzeniach. executed.version ma być local.10, buildId taki sam i zgodny
z końcowym raportem, configuredVersion również local.10. Usuń parametr po teście.
Jeśli pole/brak ID odpowiada starszemu JS, zapisz konkretny URL modułu i odpowiedź
Network; nie kasuj projektów/storage. Gdy ID zgodne, porównaj ten sam projekt,
revision, profil, tryb i kamerę przed oceną A.

Sprawdź RGB(W)+CCT, OFF niezależnie, orbit/zoom/projekcję we wszystkich profilach,
okluzję przez ściany/strop oraz ikony w Edit/Build na iOS. Z opt-in można wykonać
`window.ha3dRenderingDebug()` przed/po ruchu lub błędzie ikon. Wynik zawiera ID
encji/geometrię do diagnostyki; nie eksportuje hass, użytkownika ani tokenów.

Nie naprawiono i nie wdrożono R1-Lighting (ciemne zamknięte wnętrza; czas/data/
lokalizacja/timezone HA z defaultami, Auto/ręczna godzina i płynne przejścia),
R2 (overlap/tekstury/snapping/bounds grubości), R3 (persistence Highlights/Labels
i przewijanie toolbara) ani diagonalnych trójkątów ścian. Pozostają unresolved.
Bez push/PR/merge/GitHub Actions/release; CI nieuruchamiane. STOP po R1-HA2.
