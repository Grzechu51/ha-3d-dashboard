# HA3D — domyślny V2 i ikony edytora, local.24

Checkpoint 2026-10-18. Wdrożono `0.3.0-beta.28-local.24` w rzeczywistym HA użytkownika. Późniejsza prośba użytkownika o domyślny V2 zastępuje wcześniejsze wstrzymanie opisane w [local.22](v2-highlights-menu.md). Local.23 pozostaje zachowanym etapem pośrednim; finalna paczka to local.24.

## Zmiany

- Standardowy `/ha-3d` uruchamia V2 bez flag URL i otwiera ostatni istniejący projekt, a przy braku zapamiętanego wyboru pierwszy projekt. Pusta lista pozostaje w Projects.
- Zachowano Projects, Edit, menu urządzeń i istniejące preferencje. Powrót z Edit prowadzi do renderera, z którego otwarto edytor. Zapisany świadomy wybór Legacy V1 nadal obowiązuje.
- Rollback: **Menu → Settings → Legacy V1** albo `/ha-3d?ha3d_renderer=v1`. Wybór w Settings przeżywa odświeżenie. Powrót: Projects → Dashboard V2 → Settings → Default dashboard → Use V2 by default on this device.
- W instalacji HA brakowało plików `frontend/icons`; poprawny URL Wall zwracał 404. Uzupełniono cały katalog z paczki: 82 WebP, 1 SVG i README. Udział sieciowy nie udostępniał tego katalogu, dlatego pełną paczkę rozpakowano z istniejącego terminala HA.
- Po uzupełnieniu plików przeglądarka nadal pokazywała uszkodzone obrazy pod starymi adresami. Build używa teraz istniejącej trasy `/ha3d_static_build/<version>/icons/`, aby aktualizacja pobierała zasoby pod nowymi adresami. W local.24 obrazy dekodują się poprawnie.

Nie zmieniono formatu projektu, przypisań, Scene Compilera, GLB ani systemu światła. Moduł PlayCanvas V2 i CSS są bajtowo identyczne z local.22; zachowano HUD, Highlights, zaokrąglony widok i Soft Premium.

## Scena V2

Wgrano istniejące prywatne `scene.glb` i `manifest.json` dla rewizji 132. Sumy SHA256 odpowiadają wcześniej przygotowanym artefaktom. V2 ładuje teraz projekt zamiast komunikatu o brakującej instalacji.

Aktualizacja po edycji nadal korzysta z **Settings → Update V2 scene**: eksport bieżącego projektu, desktopowy Scene Compiler, skopiowanie obu plików do `/config/ha3d_v2_preview/<project-id>/`, Reload V2. Przy braku lub niezgodności artefaktów pozostaje czytelny ekran z Legacy V1, Projects, Edit i eksportem. Automatyzacja artefaktów pozostaje kolejnym etapem.

## Weryfikacja

- 6 testów / 23 asercje / 0 fail: domyślny renderer, priorytet URL, rollback, wybór projektu i diagnostyka ikon. Biome 4 plików oraz source whitespace: PASS. Build main/V2/CSS: PASS; znane ostrzeżenia upstream Bun/JSX pozostają.
- Rzeczywisty HA: `/ha-3d` bez parametrów, poprawna wersja i Build ID w DOM, scena V2, HUD, Top/Iso, Projects, Edit i zachowane karty CCT/Parapet/Łóżko/Monitor/Adaptive: PASS. Sterowanie urządzeniami opiera się na wcześniejszym odbiorze użytkownika; w tym etapie sprawdzono karty i widoczne stany HA.
- Wszystkie 84 pliki katalogu ikon: HTTP 200 i SHA256 zgodne ze źródłami. Obrazy mają właściwy Content-Type. W otwartym edytorze 24 obrazy: poprawne wymiary, 0 błędów dekodowania; wizualnie sprawdzono paletę i dolny pasek.
- Legacy V1 załadował projekt i pozostał wybrany po odświeżeniu. Następnie przywrócono preferencję V2 i sprawdzono ponowny start bez flag. Lista zachowuje oba projekty z rewizjami 132 i 263.
- CRC ZIP, Build ID, zgodność bundli, obecność wszystkich ikon, izolacja V2 od Three i brak prywatnych artefaktów/identyfikatorów w paczce: PASS. 23 wcześniejsze lokalne ZIP-y zachowane bajtowo.

Przed wdrożeniem wykonano kopię integracji na HA: `/config/ha3d-backup-local22-20261018.tar.gz`; kopia pięciu zmienianych plików pozostaje również w ignorowanym `dist/ha3d-v2-default/ha-backup-local22/`. Nie wykonywano migracji danych. Prywatne dowody, wyniki i screenshoty pozostają w ignorowanym `dist/ha3d-v2-default/`.

## Paczka

- `dist/ha_3d_dashboard-v0.3.0-beta.28-local.24.zip` — **23 307 082 B / 398 wpisów**.
- Build ID: `7bd904cfd017d923cefd7b2a93d81759735cf8ac2aa75b89d988d7d504a7be39`.
- SHA256: `d23b896066ffe05d19bb0f55d84c08769f38db0732b3685c6f98036eda0f88bb`.

Beta lock, licencja ewaluacyjna i third-party notices pozostają. Zmiany w working tree, bez stagingu, commitu, push, PR, Actions i publikacji. STOP po tym checkpointcie.
