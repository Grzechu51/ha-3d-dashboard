# HA3D V2-1 — PlayCanvas Dashboard Preview

Pomiary bazowe: 2026-10-11. Zakończenie raportu: 2026-10-14. Status implementacji: **FIXED**. Odbiór etapu: **PARTIAL / AWAITING REAL DEVICE TEST**. Preview działa lokalnie na niezmienionym GLB rzeczywistego domu. Test połączenia z działającym HA oraz odbiór iPada/iPhone'a pozostają do wykonania. **STOP po V2-1.**

## 1. Runtime i granice

`SceneGraph V1 → istniejący Scene Compiler → GLB + manifest → PlayCanvas WebGL2`.

Runtime w `apps/editor/lib/ha3d/v2` rozdziela walidację/import, światła, wejścia HA, kamerę, diagnostykę i disposal. React obsługuje UI. V2 jest osobnym modułem ładowanym dopiero po wybraniu preview; jego bundle nie zawiera R3F, Three WebGLRenderer ani ItemLightSystem. Własny root React unika mieszania kopii React pomiędzy modułami. Nie zmieniono core/viewer, schematu projektu ani geometrii V1. Geometria jest importowana raz, bez kompilacji podczas klatek i zmian stanów.

V1 pozostaje domyślny. Przyciski V2 Preview pojawiają się w obecnym selektorze projektów wyłącznie z `?ha3d_v2=1`. W podglądzie dostępne są Dashboard V1 i Projects. Nie dodano komend HA, picking ani zapisów testowych lamp. Aktualizacje `hass.states` zmieniają energię i kolor istniejących emiterów.

## 2. Instalacja w Home Assistant

1. Zachowaj kopię obecnego katalogu integracji i ostatni działający ZIP. Lokalna paczka manualna: `dist/ha_3d_dashboard-v0.3.0-beta.28-local.15.zip`. Rozpakuj ją do `/config`, aktualizując `custom_components/ha_3d_dashboard`, a następnie zrestartuj HA. Zapis projektów nie jest częścią ZIP i nie wymaga migracji.
2. Prywatne artefakty są już przygotowane w `dist/ha3d-v2-preview-private/ha3d_v2_preview/<project-id>/`. Skopiuj katalog `ha3d_v2_preview` do `/config`. Wynik: `/config/ha3d_v2_preview/<project-id>/manifest.json` oraz `scene.glb`. **Nie kopiuj ich do `www` ani `frontend`.**
3. Wejdź jako zalogowany użytkownik do `/ha-3d?ha3d_v2=1`, wybierz V2 Preview obok właściwego projektu. Zacznij od Medium, REAL, HA. Wybierz ON, aby diagnostycznie włączyć wszystkie lampy tylko w podglądzie.
4. Po zmianie projektu lub przypisań artefakt musi odpowiadać aktualnej rewizji. Użyj istniejącego desktopowego compiler/harness POC, odtwórz oba pliki i wymień je razem. Przygotowanie już istniejącego eksportu: `python -B tools/ha3d-v2-poc/prepare-preview.py`. Skrypt weryfikuje ID/rewizję/rozmiar/SHA256; nie kompiluje sceny i nie zapisuje projektu HA. Dla kolejnego eksportu wybierz nowy katalog `--output`, jeśli poprzedni zawiera inne dane.
5. Brak plików daje 404 i instrukcję instalacji; niezgodna rewizja/hash daje 409 lub błąd walidacji. Reload preview tworzy nowy canvas/runtime. Nie zmieniaj ręcznie numeru rewizji manifestu, aby ominąć kontrolę.

Endpoint GET `/api/ha_3d_dashboard/v2-preview/<project-id>/<asset>` używa `HomeAssistantView.requires_auth`, zalogowanego `hass_user`, obecnego project store i executor I/O. Udostępnia tylko dwa nazwane pliki dla bieżącej rewizji, odrzuca traversal i symlinki poza katalogiem, sprawdza GLB hash oraz zmianę rewizji podczas odczytu. Odpowiedzi mają `private, no-store` i `nosniff`. Frontend używa istniejącego `hass.fetchWithAuth`, bez stałego tokenu. Granica odczytu odpowiada istniejącemu API projektów: zalogowani użytkownicy mogą czytać współdzielone projekty; nie wprowadzono nowych ACL per projekt. GLB może zawierać wyłącznie osadzone zasoby, bez zewnętrznych URL tekstur.

Wyjście z trybu testowego: Dashboard V1 lub ponowne wejście do `/ha-3d` bez flagi. Rollback całej instalacji: przywróć zachowany katalog/ZIP i zrestartuj HA. Prywatny katalog artefaktów jest oddzielny od integracji i projektu.

## 3. Rzeczywisty dom

Wykorzystano bazowe `dist/ha3d-v2-poc/scene.glb` i manifest POC-3, bez ponownej kompilacji, przebudowy materiałów lub podmiany domu. GLB: **21 509 468 B**, 81 tożsamości obiektów, 312 instancji mesh, 54 materiały i 21 obrazów. Zachowano 17 ścian, 7 okien, 24 elementy wyposażenia i 6 fizycznych emiterów. Browser sprawdza SHA256, nazwy semantyczne GLB, wszystkie wymagane węzły, wybrany projekt/rewizję i istniejące przypisania HA.

Sufity i dachy są ukrywane przed kamerą przez osobną warstwę casterów. Ich cienie pozostają aktywne. Włączenie Ceilings przenosi je do warstwy widocznej, bez podwajania geometrii. Clear glass nie jest traktowane jak nieprzezroczysty caster; ramy zachowują cienie. Trzy istniejące ostrzeżenia o brakujących celach przypisań są prezentowane użytkownikowi. Nie naprawiano ani nie usuwano przypisań.

## 4. REAL/STRESS i cache

REAL używa 6 emiterów z manifestu. STRESS dodaje 10 źródeł oznaczonych `testOnly`, w tych samych pozycjach pokojów co POC. Źródła nie są zapisywane do HA. Wszystkie 16 ma `castShadows=true`; żaden profil nie wyłącza części cieni.

Native clustered lighting: siatka 12×3×12, limit 32 źródeł na klaster, atlas 4×4 slotów. Nieruchome mapy używają `SHADOWUPDATE_THISFRAME`, następnie silnik przechodzi do `NONE`. ON/OFF, RGB, RGBW, CCT i brightness zmieniają tylko energię/kolor. Emitery pozostają w atlasie przy zerowej energii, co stabilizuje sloty. Zmiana jakości, odtworzenie kontekstu i Refresh shadows unieważniają mapy. `moveSource` odświeża dane źródło, a `invalidateGeometry` daje jawną możliwość aktualizacji po zmianie casterów. Pełne animacje drzwi/okien i ich automatyczna invalidacja pozostają poza V2-1. [Native LightComponent](https://api.playcanvas.com/engine/classes/LightComponent.html), [clustered lighting](https://developer.playcanvas.com/user-manual/graphics/lighting/clustered-lighting/).

Test produkcyjnego modułu na rzeczywistym GLB: **16/16** pojedynczych źródeł zmienia powierzchnie względem OFF; najmniejszy wkład 1579 pikseli. Nie zaimplementowano glow jako substytutu oświetlenia. Odwrotna kolejność aktywacji: 0 zmienionych pikseli. Powrót iso → top: 0. Utrata/odtworzenie WebGL: 1 restore, 0 zmienionych pikseli, 0 błędów. ON/OFF/RGB/RGBW/2700 K/6500 K/dim: 319 draw calls w każdej ustalonej klatce, bez dodatkowych shadow passes. To dowód ograniczonego zestawu stanów, nie pełny audyt wszystkich ścian, stanów okien i kolorymetrii.

## 5. Profile i wyniki Windows

Windows Chromium 155 w przeglądarce aplikacji, ANGLE D3D11, **NVIDIA RTX 3070 Ti**, max texture size 16384, device DPR 1. Autoryzowany transport HA zastąpiono lokalnym fixture wyłącznie dla testu; importowano dokładny moduł produkcyjny. Oddzielnie sprawdzono natywny panel z plików ZIP. Nie wykonano benchmarków Three.js.

Pomiary 5 s po ustaleniu cache, top, 1280×445 px (Low 960×334), wszystkie lampy ON:

| Profil | DPR cap | Atlas / omni face | PCF | REAL FPS / mean / p95 ms | STRESS FPS / mean / p95 ms | Alokacje silnika MiB |
|---|---:|---:|---:|---|---|---:|
| Low | 0,75 | 1536 / 128 | 1 | 164,8 / 6,07 / 6,10 | 165,0 / 6,06 / 6,20 | 152,0 |
| Medium | 1 | 3072 / 256 | 3 | 164,8 / 6,07 / 6,10 | 165,0 / 6,06 / 6,10 | 180,2 |
| High | 1,5 | 4608 / 384 | 3 | 164,8 / 6,07 / 6,10 | 165,0 / 6,06 / 6,10 | 225,2 |
| Ultra | 2 | 6144 / 512 | 5 | 165,0 / 6,06 / 6,10 | 165,0 / 6,06 / 6,10 | 288,2 |

W każdej kombinacji: **319 draws / 104 517 submitted triangles**. Liczniki obejmują faktyczne draw submissions i powtarzane passy; nie są liczbą unikalnych trójkątów GLB. High/Ultra miały rzeczywisty DPR 1 na tym ekranie, więc nie dowodzą wydajności w pełnej rozdzielczości retina. Atlas jest ograniczany rzeczywistym max texture size urządzenia. Antialiasing wyłączony we wszystkich profilach. Nie ma auto-quality.

Import GLB → pierwsze CPU submission w finalnym teście: **428,3 ms**; cały lokalny fetch/walidacja → pierwsze submission: **754 ms**. W natywnym panelu fixture: około **892 ms**. To pomiary lokalnego transportu, bez gwarancji zimnego cache lub transferu do HA przez Wi-Fi.

Pięciominutowy Medium STRESS: **49 498 klatek, 164,99 FPS, mean 6,061 ms, p95 6,10 ms**, 319 draws / 104 517 trójkątów, CPU submit średnio 0,874 ms, bez błędów i utraty kontekstu podczas pomiaru. Brak pogorszenia względem krótkiego testu w tym desktopowym obciążeniu; nie jest to test throttlingu iPada. GPU time jest niedostępny (`null`). Alokacje są estymacją silnika, nie VRAM urządzenia; brak pomiaru wykorzystania pamięci całego procesu.

Pięciominutowy Medium REAL, 2026-10-14, dokładne pliki z ZIP przez natywny panel fixture: **49 479 klatek, 164,93 FPS, mean 6,063 ms, p95 6,10 ms**, 319 draws / 104 517 trójkątów, CPU submit średnio 0,854 ms. Import → CPU submission 656,5 ms, całe lokalne pobranie/walidacja 989,7 ms. Rozdzielczość pomiaru 1280×445, alokacje silnika 180,2 MiB. Bez błędów i utraty kontekstu. Poprzedni pomiar REAL z przerwanej sesji nie zachował raportu; nie włączono go do dowodów.

Zagregowane, pozbawione ID projektu/encji i współrzędnych domu wyniki: [measurements.json](v2-preview/measurements.json). Surowe pliki, prywatne artefakty i screeny pozostają w ignorowanym `dist`.

## 6. Kamera, urządzenia i odbiór

Zaimplementowano pointer capture, orbit, pan, wheel/pinch zoom, Fit po granicach domu, iso, top, perspective/orthographic, ResizeObserver i orientationchange. Zdarzenia kamery nie uruchamiają usług HA. Po ukryciu strony renderowanie jest pomijane, pomiar przerywany i po powrocie resetowany jest frame interval. Abort/disposal usuwa RAF, listenery, obserwator, scenę, container asset, urządzenie GPU i Blob URL. Browser recovery odświeża cienie.

| Środowisko | Status | Granica dowodu |
|---|---|---|
| Windows / Chromium w aplikacji | FIXED, z ograniczeniami wizualnymi | Rzeczywisty GLB, pomiary/cache/context recovery; transport fixture |
| Windows / Chrome w prawdziwym HA | AWAITING REAL DEVICE TEST | Gotowa paczka, brak podłączonego HA |
| iPad / Safari i HA Companion | AWAITING REAL DEVICE TEST | Brak fizycznego urządzenia; cel ≥30 FPS nieweryfikowany |
| iPhone / Safari i HA Companion | AWAITING REAL DEVICE TEST | Brak fizycznego urządzenia |

Checklista dla każdego urządzenia (Safari i Companion zanotować osobno):

- [ ] Zapisać model, OS, przeglądarkę/app, wersję ZIP i Build ID. Uruchomić V1 bez flagi; obejrzeć dotychczasowy projekt i przypisania.
- [ ] Otworzyć Preview dla tego samego projektu; bez logowania GET artefaktu musi zwrócić 401. Zalogowany użytkownik widzi projekt, materiały, okna, wyposażenie i compiler warnings. Sprawdzić również brak/stary artefakt i Reload po instalacji poprawnego.
- [ ] REAL: ON/OFF i wszystkie 6 źródeł pojedynczo. STRESS: wszystkie 16 ON i pojedynczo; obejrzeć oświetlone powierzchnie oraz ciemniejszego sąsiada za ścianą. Sprawdzić prześwit szyb/otworów, sufit jako caster i brak zaniku po zmianie kolejności aktywacji.
- [ ] RGB/RGBW, warm/cool i dim, następnie HA: zmienić rzeczywistą lampę poza Preview i sprawdzić odświeżenie stanu. Preview nie może wysyłać service calls ani zapisywać projektu.
- [ ] Orbit myszą/jednym palcem, pan prawym/Shift/dwoma palcami, wheel/pinch; Fit, iso, top i oba rzuty. Powtórzyć po portrait/landscape, resize i zoom. Brak przypadkowych akcji HA lub przewijania strony zamiast kamery.
- [ ] Medium REAL i STRESS: Measure 5 lub 10 minutes, przy aplikacji na pierwszym planie, w tej samej kamerze i rozdzielczości. Wyeksportować oba JSON. Windows cel 60 FPS; iPad minimum stabilne 30 FPS. Jeśli potrzeba Low, zachować wszystkie cienie i zapisać faktyczny atlas/resolution.
- [ ] Porównać początek i koniec rozgrzanego obciążenia, sprawdzić spadki, artefakty i restart procesu. Oddzielnie: tło 30–60 s → powrót, portrait/landscape, Test context recovery, Projects → ponowne Preview, Dashboard V1. Przerwany pomiar uruchomić od nowa.
- [ ] Po wyjściu V1 i zapisane projekty/przypisania pozostają działające. Oznaczyć każde urządzenie FIXED/PARTIAL/UNRESOLVED; nie zastępować rzeczywistego iOS testem rozmiaru viewportu Chromium.

## 7. Materiały i ograniczenia

**PARTIAL:** geometria, tekstury i tożsamości są zachowane oraz zgodne z hashem artefaktu POC. Nie wykonano pełnego audytu wszystkich powierzchni z bliska. Przy 16 lampach z POC 50 cd występują silne przepalenia. Bez IBL/reflection probes metale i nieoświetlone fragmenty są ciemne. Aliasing/bias niskiej rozdzielczości cieni, transmisja szkła i pełna kolorymetria wymagają odbioru. 50 cd to wspólne założenie POC, nie zmierzona fotometria opraw. Nie dodano zależnych od domu korekt materiałów ani masek zaciemniających.

Wersja preview przedstawia nocne oświetlenie lokalne, bez słońca, ambient/GI, lightmaps, reflection probes i finalnego środowiska. Drzwi/okna mają stan geometrii zapisany w eksporcie. Nie ma animacji, picking, sterowania urządzeniami, pełnego menu Dashboard V1 ani headless compiler. Zmiana geometrii/rewizji wymaga odtworzenia eksportu. Nie blokuje to przyszłej animacji API; wymaga jawnej invalidacji casterów w kolejnym etapie.

## 8. Git, testy i paczka

Branch: `codex/ha3d-v2-1-preview`. Końcowy POC-3: `e7339c17`. Checkpoint A: `906fd56d`; B: `73484cb5`; checkpoint C to commit zawierający ten raport, checklistę, helper instalacji i wersję paczki. Końcowy SHA i working tree są podane w odpowiedzi zadania.

- Targeted Bun: **36 pass, 0 fail, 128 assertions** — V2, istniejący POC, project API i project session.
- Backend Python: **28 pass**, w tym auth, rewizja, hash, brak/traversal/rozmiar i zmiana rewizji podczas I/O. Używają kontrolowanych stubs HA/aiohttp; nie są testem działającego serwera HA.
- Ścisły targeted typecheck runtime/UI i Biome 9 plików: PASS. Build głównego panelu oraz odrębnego V2: PASS. Lokalnie Node 24 uruchamia build script, Bun 1.3.12 bundle; istniejące warningi directory mismatch i JSX key/spread nie są błędem V2.
- Kontrola zmian źródłowych i staged whitespace: PASS. Globalny `git diff --check` sygnalizuje końcową spację w wygenerowanym shaderze Three.js w lokalnym V1 JS; ten build pozostaje poza commitami.
- Browser suite: 8 profili/trybów, 16 wkładów, kolory/cache, kolejność/kamera/context recovery, 0 błędów. Natywne wejście do Preview i powrót do projektów: PASS na fixture. Aktualizacja `hass.states` ON/OFF zmienia liczbę aktywnych lamp 6→0→6, zachowując czas importu i runtime.
- Mysz orbit/wheel, Fit, top, iso, perspective/orthographic oraz viewport 390×844 i 844×390: PASS w Chromium. To test wejścia i responsywności desktopowej, nie gestów prawdziwego iOS. Pan prawym/Shift i gesty wielodotykowe wymagają jeszcze odbioru interakcji. Domyślny V1 bez flagi otwiera istniejący czterowęzłowy replay z wcześniej używanego harnessu; nie jest to ponowny odbiór całego rzeczywistego domu w HA.
- Niezgodny artefakt jest odrzucany przed utworzeniem runtime; Dashboard V1 z tego ekranu otwiera istniejący replay. Powrót po błędzie również zachowuje ścieżkę V1. Harness obsługuje `/ha3d_static/material/` i `/ha3d_static/icons/`, odczytując assety z rozpakowanego ZIP-a; początkowe błędy tekstur były brakującymi trasami testowego serwera, nie brakującymi plikami paczki.
- **CI nie uruchomiono. Bez push, PR, merge, Actions, HACS Validate i release.** Beta lock, evaluation license i upstream notices zachowane; dodano notices zależności PlayCanvas/@noble/hashes.

Paczka manualna **0.3.0-beta.28-local.15**: **23 277 788 B**, 398 wpisów (20 plików runtime, 84 ikony, 294 assety materiałów). CRC PASS; zgodność JS/CSS/V2 z plikami ZIP i hash Build ID obejmujący trzy bundle PASS. V1 JS 9 883 410 B, CSS 261 229 B, V2 JS 2 343 809 B. W ZIP nie ma modelu domu, danych projektu, przypisań encji ani testów. SHA256 wcześniejszych 14 ZIP-ów pozostały identyczne.

Build ID: `efe14faaf14164b5dc5eaa899d29b33f27f80a6bd8a80fca9aece5874777dc6b`.

ZIP SHA256: `fe6e03ef61c9146099e4072869b37459721cf8c94e2ae96ddb23966f82b8deac`.

Buildy/ZIP/private artifacts nie są commitowane. W working tree pozostają trzy wygenerowane pliki frontend: `ha3d-panel.js`, `ha3d-panel.css`, `ha3d-v2-preview.js`. Zweryfikowano ich zgodność z ZIP-em; zachowano je lokalnie zgodnie z poleceniem nieusuwania niezacommitowanych zmian. Źródła, raport i helper instalacji należą do checkpointów. Gotowy ZIP i jego rozpakowana kopia testowa pozostają w ignorowanym `dist`. Build ID można sprawdzić w panelu dodając `ha3dRenderingDebug=1` i rozwijając Frontend build.

## 9. Najmniejszy następny krok

Najpierw zakończyć powyższy odbiór na rzeczywistym HA/iPadzie/iPhonie. Dopiero po zgodzie na V2-2: jedna istniejąca akcja lampy przez semantyczny ID oraz jeden poruszany caster (np. drzwi) z selektywną invalidacją, targeted regresją i zachowaną okluzją. Kalibrację ekspozycji/fotometrii i pozostałą jakość materiałów zapisać jako oddzielny, ograniczony zakres; nie rozpoczynać teraz GI ani migracji całego Dashboardu.
