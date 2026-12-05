# HA3D — edytor z rendererem PlayCanvas, local.28

Nowszy checkpoint: [local.29 — wspólny wygląd Dashboard / Edit](v2-editor-dashboard-parity.md). Poniżej zapisano historyczny stan local.28, w którym materiały i światła edytora nadal różniły się od Dashboardu.

2026-10-18. Przycisk **Edit** otrzymał renderer PlayCanvas. Nie jest to podgląd GLB: canvas obserwuje żywy graf, więc przesunięcia, zmiany parametrów i przebudowa geometrii trafiają do niego w kolejnych klatkach. Nie wymaga gotowego manifestu ani konwersji przy każdej edycji.

## Implementacja

- `ViewerRenderBackend` jest ogólnym punktem wstrzyknięcia renderera w `packages/viewer`. `Editor` przekazuje go również do swojego trybu Preview. Host HA wybiera PlayCanvas; inicjalizacja Three WebGPU/WebGL oraz postprocessing Three są w tej ścieżce pomijane. Błąd renderera trafia do obsługi błędu edytora, zamiast pozostawiać pustą scenę.
- Istniejące narzędzia Pascal, systemy geometrii, rejestr obiektów, picking, `useLiveTransforms`, historia i sesja zapisu pozostają wspólne. **Three/R3F nadal reprezentuje graf, matematykę i kontrolery narzędzi; piksele rysuje PlayCanvas.** Nie przepisano wszystkich kontrolerów na API wejścia PlayCanvas ani wszystkich shaderów TSL. Nie zamontowano dodatkowego, ukrytego renderera Three w Edit.
- Adapter przenosi pozycje świata, instancje, morph/skinning, interleaved/normalized buffers, sloty materiałowe i zakresy indeksów, tekstury, stan widoczności i warstwy nakładek. Zmiany atrybutów, również zastąpienie bufora o tej samej długości, unieważniają dane GPU. Wspólne bufory mają osobne zakresy rysowania dla materiałów.
- Local.28 poprawia zakresy geometrii CSG bez indeksów: własny bufor indeksów zachowuje początek każdej grupy materiałowej w WebGL multi-draw. Usuwa to brakujące powierzchnie ścian zaobserwowane w local.27. Źródłowa geometria pozostaje bez zmian.
- Zbiorcze siatki Three są pomijane; PlayCanvas rysuje ich zachowane źródła. Efektywna maska źródła pomija tylko powody ukrycia związane z batchingiem, zachowując isolation/solo i maski cieni. Odpowiednik shadera cutaway odtwarza kropki, alpha 0.24 i zanik do wysokości 2.5 m.
- Uchwyty i podglądy narzędzi korzystają z tego samego grafu; siatka ma odpowiednik shadera PlayCanvas, a linie `Line2` są rysowane przez `WideLineRenderer`. Zaznaczenie i hover używają własnych materiałów, bez modyfikowania materiału źródłowego.
- Światła edytora są odczytywane z istniejącego grafu. Adapter uwzględnia różnicę normalizacji Lambert, spadek energii oraz maski obiektów rzucających cienie. Osobne listy shadow casters nie dodają lamp ani widocznych duplikatów geometrii. Dashboardowy system światła pozostaje bez zmian.
- Dodano ścieżkę zrzutów do render targetu PlayCanvas, z kadrowaniem i odwróceniem wierszy readbacku. Nie renderuje ona przez postprocessing Three. Pełny odbiór eksportu zrzutów i wszystkich efektów TSL pozostaje do wykonania.
- Panele Build, Items, Scene, HA, menu i ustawienia, ochrona zapisu, konflikty rewizji i format projektu nie zostały zastąpione nowymi implementacjami. Jedna zmiana w `ItemLightSystem` jest wyłącznie adnotacją typu dla możliwego braku rodzica.

## Weryfikacja lokalna

- Pełna lokalna kopia projektu: canvas `playcanvas-editor`, około 400 elementów siatki, kamera Fit/Top/Iso, perspektywa i ortografia, wybór łóżka, przesunięcie i zatwierdzenie, zapis oraz ponowne otwarcie po reloadzie.
- Rysowanie ściany: 18 → 19 ścian, zwykły zapis rev135; undo → 18 / rev136; redo → 19 / rev137. Zmiany te dotyczą wyłącznie kopii pod `127.0.0.1`. Oryginalny projekt HA nie był edytowany podczas tych prób.
- Local.28: widoczne pełne powierzchnie, wycięcia okien i tekstury; picking ściany, zmiana z wysokości poziomu na 3.20 m, zapis rev139 oraz undo do 2.45 m / rev140 na lokalnej kopii. Audyt fixture: brak błędów i wywołań usług HA.
- Zmienione mechanizmy geometrii i materiałów: 7 testów / 21 asercji / 0 fail. Szerszy, celowany zestaw: 43 testy PASS; 19 istniejących testów historii nie przeszło w tym środowisku Windows/Bun z powodu rozwiązywania aliasów workspace (`ENOENT @pascal-app/core`, jeden timeout). Nie zmieniano testów historii w celu ukrycia tych błędów. Undo/redo sprawdzono dodatkowo przez rzeczywisty interfejs lokalnej kopii.
- Dodatkowa weryfikacja local.28: geometria, materiały i kompozycja powodów widoczności — 20 testów / 69 asercji / 0 fail; targeted TypeScript: PASS.
- Targeted TypeScript adaptera i zależności: PASS. Biome 14 zmienionych plików, build oraz source whitespace: PASS. Nie wykonano pełnego odbioru każdej rodziny narzędzi, wszystkich shaderów i fizycznego iOS; nie jest to deklaracja pełnej zgodności wizualnej ze wszystkimi efektami Three.

## Paczka i instalacja

`dist/ha_3d_dashboard-v0.3.0-beta.28-local.28.zip`, 26 169 409 B, 400 wpisów.

- SHA256: `8320a287933cb6a7548a4069f27e02466e45c020f6fa0acbf325de01fab1c69d`.
- Build ID: `bec1ce832ad88c80246e0bd87ef036c42c09966b9dc82fb2c3d19784102dcfe5`.
- CRC, tożsamość bundli, ikony, prywatne dane poza ZIP-em, licencje i zachowanie 27 poprzednich ZIP-ów: PASS. Prywatne pliki rev132 pozostały bez zmian.
- Siedem plików instalacji HA skopiowano i sprawdzono SHA256. Kopie poprzednich instalacji i pliku projektów znajdują się wyłącznie lokalnie w `dist/ha3d-playcanvas-editor/local27/ha-installed-local26/` i `dist/ha3d-playcanvas-editor/local28/ha-installed-local27/`. Nie zapisano pliku projektów podczas wdrażania.

## Odbiór w rzeczywistym HA

- Standardowy `/ha-3d` po restarcie uruchamia Dashboard PlayCanvas, a **Edit** montuje jeden canvas `PlayCanvas 2.23.2` / `playcanvas-editor`, bez iframe ani ukrytego canvasu Three. DOM potwierdza wersję local.28 i powyższy Build ID.
- Otworzono oba istniejące projekty przez Projects → Dashboard → Edit. Sprawdzono Fit, Top, Iso, zoom oraz wybór ściany z panelem `Wall 15`. Wszystkie 23 ikony obecne w sprawdzanym widoku były załadowane. Ściany mają pełne powierzchnie i otwory.
- Rewizje nadal wynoszą 132 i 263. SHA256 magazynu projektów przed i po próbach: . Mutacje i zapis testowano na lokalnej kopii, bez zmieniania oryginalnych projektów HA.
- Zrzut oryginalnych pikseli przeglądarki: `dist/ha3d-playcanvas-editor/local28/ha-playcanvas-editor.jpg` (Auto, noc). Odbiór nie obejmuje wszystkich rodzin narzędzi ani wszystkich efektów TSL.

Bez push, PR, Actions i publikacji. Beta lock i licencje zachowane. Dashboard V1 i przełącznik Legacy V1 nie wracają do HA.
