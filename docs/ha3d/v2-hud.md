# HA3D V2-2B — wspólny HUD i czas słoneczny

Aktualizacja 2026-10-18: użytkownik potwierdził test HUD-u local.21 w rzeczywistym HA i zaakceptował ogólny wygląd. Dalszy, ograniczony checkpoint [local.22](v2-highlights-menu.md) przywraca Highlights i porządkuje menu. Przełączenie domyślnego `/ha-3d` pozostaje odłożone na osobny etap na wyraźne polecenie użytkownika. Poniżej zachowano raport historyczny local.21.

2026-10-17. Implementacja lokalna i paczka **PASS**. Odbiór nowego HUD-u w rzeczywistym HA **OPEN**. Szacunkowo **90%** całego etapu wraz z przełączeniem domyślnego Dashboardu; implementacja i testy lokalne ukończone.

## Zakres

Wydzielono istniejącą belkę V1 do `Ha3dDashboardToolbar` i ramę bocznego panelu do `Ha3dDashboardMenuFrame`. V1 zachowuje adapter do swoich store'ów, V2 korzysta ze wspólnego React/CSS i adaptera PlayCanvas. Moduł V2 nie zawiera renderera Three.js. Grafitowy HUD, zwijane menu, zaokrąglona scena i kompaktowy dolny dock odpowiadają układowi V1; akcent V2 dopasowano do Soft Premium.

- Belka: All, Fit, Iso/Top/Front/Right, Perspective/Orthographic, Labels, Quality, Auto/Manual HH:MM, Projects i Edit. Rozwijanie narzędzi zachowuje wzorzec V1. Cała belka przewija się poziomo przez pionowe kółko myszy, strzałki lub natywny gest poziomy (`touch-action: pan-x`).
- Menu V2: Scene, Menu, Settings, Home Assistant. Build/Items otwierają istniejący Edit, z zachowaniem kontroli administratora. Menu wykorzystuje istniejący `Ha3dLovelaceCard`; encje mogą otwierać natywne more-info. Projects i powrót Edit → V2 pozostają dostępne.
- Labels, Highlights, Quality i czas wykorzystują istniejące preferencje. Highlights oraz izolacja pojedynczego piętra są w V2 jawnie wyłączone z opisem przyczyny. Zapisane Highlights pozostają zachowane dla V1. Nie dodano pozornie działających kontrolek.
- Auto i HH:MM wykorzystują istniejące obliczenia słoneczne V1: lokalizację/strefę HA, bieżącą datę oraz zegar HA, gdy jest dostępny. Brakujące dane lokalizacji mają jawny fallback Warszawa / Europe-Warsaw, zegar — przeglądarka. UI nie wymaga dodatkowych pól lokalizacji i daty.
- Słońce, ambient, kolor tła i istniejący window response przechodzą płynnie między kalibrowanymi wartościami dnia i nocy. Ekspozycja 1.05, materiały Soft Premium i algorytm okluzji zachowane. Zmiana czasu nie przebudowuje cache geometrii i nie wysyła komend encji.

Nie zmieniono wersji PlayCanvas, Scene Compilera, formatu projektu ani GLB/manifestu sceny. Prywatne artefakty rev132 pozostały identyczne bajtowo. Bez migracji, animacji rolet i drzwi oraz kolejnych etapów edytora.

## Domyślny Dashboard i rollback

Użytkownik potwierdził działanie **local.20 / V2-2A** w rzeczywistym HA. Po otrzymaniu gotowej paczki local.21 odpowiedział: **„local.21 jeszcze nieprzetestowane”**. Brak dostępnej zalogowanej karty HA do wykonania tego odbioru przez agenta.

Dlatego globalny wybór na czystym urządzeniu nadal wynosi **V1**, zgodnie z warunkiem przełączenia dopiero po sprawdzeniu nowego HUD-u, kamery, projektu i urządzeń w rzeczywistym HA. Cel V2 jako głównego Dashboardu pozostaje otwarty; nie uznano go za wykonany na podstawie samej fixture.

Przygotowano i sprawdzono ścieżkę przełączenia:

1. Projects → **Dashboard V2** jest dostępne bez specjalnego parametru.
2. Po odbiorze w HA: Menu → Settings → Default dashboard → **Use V2 by default on this device**. Zapis preferencji sprawia, że standardowe `/ha-3d` otwiera ostatni istniejący projekt w V2, bez flagi renderera. Nowe urządzenie lub brak ostatniego projektu pokazuje Projects.
3. **Legacy V1** przełącza ten sam projekt do V1 i zapisuje wybór V1. Reinstalacja nie jest wymagana.
4. `?ha3d_renderer=v1` wymusza V1, również przy zapisanym V2 i obecnym `ha3d_v2=1`. `?ha3d_renderer=v2` wymusza V2. Stara flaga diagnostyczna `?ha3d_v2=1` pozostaje dostępna.

Po potwierdzeniu local.21 w rzeczywistym HA następną zmianą jest globalny domyślny renderer V2 w `dashboard-renderer.ts`, z zachowaniem jawnego wyboru V1. Nie wymaga to zmiany formatu danych ani reinstalacji przez użytkowników wracających do Legacy V1.

## Aktualizacja sceny po Edit

V2 nadal wymaga zgodnych artefaktów z istniejącego desktop Scene Compilera. Brak plików (404), nieaktualna rewizja (409) lub odrzucony manifest pokazują ekran **V2 scene needs updating**, zamiast pustego Dashboardu. Dostępne są Legacy V1, Projects, Edit, Export current project i Reload V2.

Eksport odczytuje aktualny dokument przez istniejące `ha_3d_dashboard/project/get`, bez zapisu i bez podmieniania rewizji. Użytkownik kompiluje ten dokument istniejącym narzędziem, kopiuje **oba** pliki `scene.glb` i `manifest.json` do `/config/ha3d_v2_preview/<project-id>/`, następnie wybiera Reload V2. Instrukcja jest również dostępna w Settings → Update V2 scene. Podczas aktualizacji V1 renderuje zapisany projekt bez tych plików.

## Weryfikacja

- **112 testów PASS / 8639 asercji / 0 fail**, 16 plików: V2, solar, routing, preferencje, kamera/menu, adapter HA, project API/session i istniejący compiler POC. Bez ponownego benchmarku 100 lamp.
- Targeted TypeScript runtime/UI: PASS. Biome 15 zmienionych TS/TSX: PASS. Build obu modułów i CSS: PASS. Znane ostrzeżenia Bun directory mismatch / upstream JSX key-spread pozostają.
- Lokalna fixture w Chromium na Windows, z rzeczywistym prywatnym GLB rev132: start 82 obiektów, 6 fizycznych źródeł; Front/Right/Top/Iso, obie projekcje, orbit/zoom, otwieranie i zamykanie menu, resize, Projects → V2, V2 → Edit → V2: PASS. Brak poleceń zapisu projektu przy samym otwarciu Edit i powrocie.
- Labels OFF przetrwały zmianę kamery i Projects → V2. Quality Low i ręczne 12:00 przetrwały przeładowanie strony; Quality Medium i Highlights zachowały się po rollbacku do V1.
- Ręczne południe / zmierzch / noc: daylight około 1 / 0.147 / 0; 0 komend HA. Ta sama generacja cache i liczba promieni; 0 lokalnych shadow lights. Testy jednostkowe obejmują poranek, różne sezony, zegar HA i jawny fallback.
- Kliknięcie markera lampy: pojedyncza komenda, stan z aktualizacji HA; More info wywołuje istniejący callback. Zewnętrzne aktualizacje OFF/ON odświeżają markery i światło bez dodatkowej komendy, przeładowania GLB i przebudowy cache. Testy local.20 pozostają ważne dla niezmienionej logiki interakcji.
- Viewporty 390×844 i 844×390: PASS. Pionowe kółko myszy na belce 390 px przesunęło ją od 0 do 1322 px (pełen zakres), udostępniając Projects/Edit; strzałka powrotu również działa. Bottom dock pozostaje kompaktowy. Natywny poziomy gest jest przewidziany przez CSS; fizyczne Safari/iOS/Companion nadal wymagają odbioru.
- Wybór V2 na urządzeniu → przeładowanie bez `ha3d_v2`/`ha3d_renderer`: PASS. Legacy V1 z Dashboardu i z błędu 409 ładuje ten sam pełny projekt. `ha3d_renderer=v1` przy obecnej fladze V2 również ładuje V1; PASS w UI i testach routingu.
- 404/409: czytelny ekran odzyskiwania; Export/Reload generują wyłącznie odczyty projektu, bez komend encji i zapisów. Błędy konsoli aplikacji: 0.

Fixture nie zawiera natywnego frontendu Lovelace HA. Menu kart w V1 i V2 pokazuje w niej timeout `partial-panel-resolver`; to ogranicza dowód lokalny. Rzeczywiste karty, capabilities more-info, fizyczne urządzenia i nowy HUD wymagają odbioru w HA. Nie deklarowano testów fizycznego iPhone'a/iPada.

## Paczka i checkpoint

Manual ZIP: `dist/ha_3d_dashboard-v0.3.0-beta.28-local.21.zip`, **23 304 243 B / 398 wpisów**.

- Build ID: `290abe5e89cf4db974bde2711895f1c336a757d1432bd21da57e8d5e86fd49cf`
- SHA256: `4cc91b9bc941aae177f94d5b88c5e4d8f4757b5c5e613df4c7fc1ec48ece9d03`

CRC, zgodność trzech bundli, przeliczenie Build ID, izolacja V2 od Three, brak prywatnego GLB/ID w paczce, zachowanie 20 starszych ZIP-ów oraz zgodność artefaktów rev132: PASS. Licencja beta, third-party notices i BETA_RELEASE_LOCK zachowane. Wersja jest lokalną beta, bez publikacji.

Prywatne screenshoty porównawcze i metryki są w ignorowanym `dist/ha3d-v2-hud/`: `v1-desktop.jpg`, `v2-desktop.jpg`, `v2-portrait.jpg`, `v2-landscape.jpg`, `v2-stale-recovery.jpg`, `camera-ui-checks.json`, `package-metadata.json`. Screenshot V1 pokazuje opisane ograniczenie lokalnej fixture Lovelace. Nie dodano prywatnych obrazów/artefaktów do publikowanych źródeł.

Branch `codex/ha3d-v2-stylized-direction`, HEAD `107d41db`. Zastane zmiany V2-2A i diagnostyki zachowane. Working tree, bez stagingu/commitu. Source whitespace PASS; globalny `diff --check` nadal wskazuje zastaną końcową spację w wygenerowanym shaderze Three.js/V1. Bez push, PR, merge, CI, Actions i release.

Odbiór: zaktualizować integrację local.21 i zrestartować HA, zachowując rev132, jeśli projekt nie był edytowany. Otworzyć Projects → Dashboard V2, sprawdzić loading, kamerę, HUD, menu/karty, lampę ON/OFF i more-info oraz Legacy V1. Sprawdzić Auto/HH:MM, przewijanie na Windows i fizycznych urządzeniach mobilnych. Potwierdzenie tego testu odblokowuje globalne przełączenie na V2. **STOP po V2-2B.**
