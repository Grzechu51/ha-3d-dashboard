# HA3D — usunięcie Dashboardu V1 i migracja Edit do PlayCanvas

2026-10-18. Użytkownik wybrał **pełne przeniesienie edytora do PlayCanvas**, razem z narzędziami. Wymaganie zastępuje wcześniejszy rollback V1 z [local.24](v2-default-dashboard.md). Zmiana kolorów lub osadzenie samego podglądu GLB nie spełnia tego zakresu.

Aktualny checkpoint: [local.32 — zachowanie kolorów i malowanie mebli](v2-authored-colors.md). Poprzednie etapy dodały [wspólny wygląd Edit i Dashboardu (local.29)](v2-editor-dashboard-parity.md), [automatyczne artefakty współdzielone w HA (local.30)](v2-artifact-cache.md) oraz [wybór piętra (local.31)](v2-floor-isolation.md). Poniżej zachowano wcześniejsze ustalenia i zakres odbioru pełnego edytora.

## Checkpoint local.28

[Edytor z rendererem PlayCanvas](v2-playcanvas-editor.md) podłącza Edit do żywego grafu przez ogólny backend renderowania. W tej ścieżce nie uruchamia się renderer Three; dotychczasowe kontrolery Pascal/R3F i geometria Three są źródłem danych i trafień dla PlayCanvas. W praktycznym teście działają kamera, wybieranie, przesunięcie, budowanie i parametry ściany, undo/redo, zapis i reload. Local.28 usuwa brakujące powierzchnie ścian z próby local.27 oraz zachowuje cutaway i maski widoczności źródeł zbiorczych siatek. Nie wykonano pełnego odbioru każdej rodziny narzędzi i shaderów; szczegóły oraz ograniczenia są w nowym checkpoincie. Poniższe ustalenia local.25 opisują wcześniejszy stan.

## Checkpoint local.25

- Usunięto `NativeDashboard` i jego importy z aplikacji HA. Pozostałe tryby hosta to Dashboard PlayCanvas oraz Edit. Start i otwarcie projektu prowadzą bezwarunkowo do PlayCanvas; nie ma wyboru renderera z localStorage ani URL.
- Usunięto Settings → Legacy V1, ustawianie domyślnego renderera, odwołania do V1 na ekranach błędów oraz zduplikowany przycisk Dashboard V2 w Projects. Nazwa projektu otwiera Dashboard.
- Usunięto dolny lewy pasek Fit / nazwa projektu / liczba lamp / Controls. Fit pozostaje w istniejącym górnym pasku narzędzi.
- Kopie starej instalacji i archiwów są wyłącznie lokalnie w ignorowanym `dist/ha3d-playcanvas-editor/`. Po dodatkowym potwierdzeniu użytkownika usunięto z HA cztery archiwa: `ha3d-backup-local22-20261018.tar.gz`, `ha3d-local.zip`, `ha3d-local23.zip`, `ha3d-local24.zip`.
- 4 testy / 15 asercji / 0 fail; Biome 5 plików, targeted TypeScript runtime/UI, build i source whitespace: PASS. ZIP ma 398 wpisów, komplet ikon, poprawny Build ID i CRC. 24 poprzednie lokalne ZIP-y zachowane bajtowo. Nie ma tekstu Legacy V1 ani klucza wyboru renderera w nowych bundlach.
- Wdrożono pięć zmienionych plików na HA, sprawdzono SHA256 i zrestartowano HA. Rzeczywisty HA potwierdza wersję i Build ID local.25 oraz canvas PlayCanvas również pod `?ha3d_renderer=v1`; 0 przycisków Legacy V1 i 0 dolnych Controls. Projects zachowuje oba projekty w rewizjach 132 i 263. Standardowy `/ha-3d` także uruchamia PlayCanvas.

**Na etapie local.25 Edit nadal korzystał z dotychczasowego silnika edycyjnego Three.js.** Local.25 usuwa stary Dashboard i pasek; nie jest wydaniem gotowego edytora PlayCanvas.

Paczka: `dist/ha_3d_dashboard-v0.3.0-beta.28-local.25.zip`, 23 299 158 B.

- SHA256: `26836cfee930b8b6f7b3993a4c38728e1985e7af9b130fdc607d72083dc9fa28`.
- Build ID: `d729d006985969e18dd8fbfb18d9a2ec5048177cf28de5a5b4adfc09db9a16f5`.

Bez zmian formatu projektu, danych i przypisań HA, prywatnych artefaktów rev132, Scene Compilera i oświetlenia. Bez push, PR, Actions i publikacji. Beta lock i licencje zachowane.

## Ustalenia dotyczące pełnego Edit

Checkpoint [local.26 — automatyczna konwersja](v2-auto-conversion.md) rozwiązuje brak scen V2 dla innych projektów oraz przygotowanie nowej rewizji po edycji. Wykorzystuje istniejący eksporter w izolowanym procesie przeglądarki; nie przenosi narzędzi Edit do PlayCanvas i nie zmienia poniższego zakresu migracji.

Obecny `createPreviewRuntime` importuje gotowy GLB i manifest. Nie obserwuje grafu edycyjnego i nie generuje nowych ścian ani geometrii po mutacji. Picking ogranicza aktywację do obiektów z przypisaniami HA. Podłączenie tego canvasu do starego panelu Build nie uruchomi narzędzi edycji.

`packages/editor/src/components/tools/tool-manager.tsx` montuje narzędzia R3F i wkłady `def.tool` / `def.affordanceTools`. Stan interakcji pochodzi z `useInteractionScope`; podglądy transformacji z `useLiveTransforms`, a zatwierdzone zmiany i historia z `useScene`. Te kontrakty trzeba zachować.

Geometria nie ma jeszcze jednego niezależnego od renderera źródła dla wszystkich rodzajów. Np. slab ma `def.geometry`, natomiast wall nadal ma własny renderer/system i zależy od danych połączeń, otworów i mitr poziomu. Desktopowy compiler także montuje Three Viewer. Nie można używać jego obecnego procesu jako edycji PlayCanvas w czasie rzeczywistym.

Inwentaryzacja statyczna bez plików testowych: narzędzia edytora — 58 plików, 11 z importem R3F, 31 z importem Three; wkłady node — 824 pliki, 34 z R3F, 251 z Three. Floorplan edytora ma 29 plików bez tych bezpośrednich importów. To liczby plików i importów, nie liczby funkcji do przeniesienia. Pełne ścieżki zapisano w ignorowanym `dist/ha3d-playcanvas-editor/migration-inventory.json`.

## Kolejność implementacji i odbioru

1. **Żywy graf w PlayCanvas:** projekt z HA → lokalny graf i istniejąca sesja → renderery PC. Dodać przebudowę geometrii po create/update/delete, hierarchię Site/Building/Level, połączenia ścian i otwory, tekstury/sloty, modele katalogowe i custom GLB. Nowe i puste projekty muszą działać bez wcześniej wygenerowanego manifestu. Core pozostaje bez zależności od silnika.
2. **Podstawy edycji:** picking dowolnych edytowalnych obiektów, zaznaczanie pojedyncze/grupowe/prostokątne, kamera, aktywny poziom, move/rotate/resize, podgląd bez zapisu, snap, commit/cancel, undo/redo. Współdzielić reguły i historię; sterowanie pointerem i nakładki przenieść do PC. Nie montować ukrytego Three Viewera.
3. **Pełne Build i Items:** wall/fence, slab/ceiling z otworami i krawędziami, door/window z hostingiem, column/block/shelf, roof/stair/elevator, spawn, kitchen/MEP, painting/materials, terrain/site/zone oraz katalog i custom objects. Zachować edycję parametrów, wymiarowanie, uchwyty, relacje, kaskady i zgodność 2D/3D. Brak dowolnego z istniejących narzędzi pozostawia migrację nieukończoną.
4. **Istniejący interfejs i zapis:** wykorzystać układ `EditorLayoutV2` z canvasem PC, panele, strukturę HA, przypisania i menu Lovelace. Zachować ochronę przed pustym nadpisaniem, serializację zapisów, optimistic concurrency, flush przed wyjściem, konflikt/retry i teardown. Nie zmieniać formatu dokumentu dla wygody renderera.
5. **Odbiór kompletności:** tworzenie nowego projektu, każda rodzina narzędzi, przenoszenie/anulowanie i undo/redo, zapis/refresh, konflikt dwóch klientów, Projects ↔ Dashboard ↔ Edit, przypisania i karty HA, brak Three canvasu w Edit. Dopiero ten odbiór pozwala zastąpić dotychczasowy silnik Edit w instalacji użytkownika.
