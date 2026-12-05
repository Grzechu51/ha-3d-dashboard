# Wymiary modeli — local.46, 2026-10-25

Właściciel poprosił o strzałki zmiany wymiarów dla całej biblioteki, podobne do
uchwytu obrotu, oraz o dopasowanie osłon do okna bez pogrubiania prowadnic.

## Obsługa

Wybrany model katalogowy ma w 3D strzałki szerokości, wysokości i głębokości.
Obejmuje to modele stojące, ścienne, sufitowe i mocowane od spodu. Przeciągnięcie
zmienia wymiar w metrach, z istniejącym przyciąganiem, odczytem wartości,
anulowaniem i pojedynczym krokiem Undo. Wysokość jest liczona od podstawy;
szerokość pozostaje symetryczna względem środka. Głębokość modelu ściennego
zmienia się od jego płaszczyzny montażu.

Plan 2D ma analogiczne strzałki szerokości i głębokości, z tym samym przeliczeniem
skali, podglądem i zapisem. Wysokość jest prostopadła do planu, więc nie ma tam
strzałki wysokości; pozostaje dostępna przez właściwości modelu. Nie dodano
osobnego narzędzia ani flag interakcji. Uchwyty korzystają z istniejących
`linear-resize` / `FloorplanAffordance`, `useLiveNodeOverrides` i historii sceny.
Współdzielone przeliczenie kursora planu odnajduje SVG także wewnątrz Shadow DOM
HA; wcześniej selektor dokumentu pomijał osadzony edytor. Przeciągnięcie wymiaru
2D deklaruje ten sam zakres `handle-drag` co uchwyt 3D.

Zwykłe GLB zmieniają skalę wybranej osi. Cztery osłony HA3D dodatkowo dopasowują
części przy zmianie **szerokości**: prowadnice przesuwają się do nowych krawędzi
i zachowują 50 mm szerokości, a pancerz/lamele/tkanina i dolna belka wypełniają
nowy prześwit z zachowaniem autorskich luzów. Przy wymiarze mniejszym niż 110 mm
profile muszą zmniejszyć się wspólnie, żeby nie przecinały się wzajemnie.
Reguła dotyczy zmiany szerokości; wysokość i głębokość nadal zmieniają skalę osi.
Nie wywnioskowano semantyki części dowolnych, nieopisanych GLB.

## Dane i renderowanie

Wymiary nadal są zapisywane w `ItemNode.scale`, bez migracji scen ani zmiany
źródłowego assetu. HA3D dopasowuje części niezależnie od obecności bindingu HA,
również przy późnym załadowaniu GLB i podczas roboczego podglądu przeciągania.
Ruch pozycji/tilt ma oddzielną własność osi Y i nie cofa dopasowania szerokości.

Kompilator stosuje tę samą regułę przed eksportem, więc Dashboard odtwarza
geometrię dopasowaną w Edit. Compiler version 5 odrzuca starsze artefakty,
zachowując projekty i przypisania. Nie zmieniano geometrii źródłowych GLB.
Uchwyty należą do `packages/nodes/src/item`; reguły osłon wyłącznie do
`apps/editor`. Core i viewer nie otrzymują wiedzy o modelach HA3D.

## Weryfikacja lokalna

50 testów / 15 629 asercji / 0 fail: pięć sposobów montażu modelu, skale osi,
zachowanie pozycji/rotacji/assetu, zgodność 2D/3D, podgląd bez zapisu i Undo,
cztery rzeczywiste GLB w pięciu szerokościach i trzech pozycjach HA, stały
przekrój prowadnic i luzy, kompilacja bez bindingu, powtarzalność, izolacja
instancji oraz późne ładowanie i robocza zmiana rozmiaru bez HA. Dodatkowo
przeliczenie planu w zwykłym dokumencie i zagnieżdżonym Shadow DOM, odłączenie
poprzedniego planu oraz własność interakcji zmiany wymiaru.

Szerszy TypeScript porównano z HEAD na tych samych punktach wejścia: 16 błędów
zastanych i 16 bieżących, **0 nowych**. Diagnostyki dotyczą wcześniejszych typów
kompilatora, cabinet i współdzielonych affordances. Porównanie jest zapisane
w ignorowanym katalogu dowodów. Biome i cztery bundle: PASS.

## Odbiór na HA

Po kopii plików, kontroli konfiguracji i restarcie Core panel potwierdził
`0.3.0-beta.28-local.46`. Wszystkie 438 plików zgodne z paczką, w tym 84 ikony
sprawdzone przez HTTP (SMB ukrywa katalog). Oba istniejące pakiety pomocników
pozostały bajtowo niezmienione; nie dodawano kolejnych encji.

Osobny projekt **HA3D TEST - Wymiary modeli**, rev 16, zawiera cztery osłony,
okna i lampę. Przeciągnięcie uchwytu 3D zmieniło szerokość rolety z 1.2 do
1.74686 m oraz wysokość lampy z 1.5 do 1.64883 m. Undo/Redo: po jednym kroku.
Strzałki 2D zmieniły lampę niezależnie do 1.08547 m szerokości i 0.87485 m
głębokości; Undo/Redo głębokości pozostawiło szerokość bez zmian.

Roletę przypisano do `cover.ha3d_test_shutter_blind`, a żaluzję o szerokości
1.8 m do `cover.ha3d_test_facade_blind`. Rzeczywiste usługi HA dotyczyły wyłącznie
tych atrap: roleta 0/50/100%, żaluzja 50% i tilt 0/100%. Prowadnice pozostają
przy krawędziach; ruch części nie cofa zmienionych wymiarów. Dashboard skompilował
rewizję 16 bez błędów HA3D, także po pełnym reloadzie. Kliknięcie powiększonej
rolety otwiera natywne sterowanie HA; ustawienie 100% odtwarza ruch w Dashboardzie.
Sprawdzono również Dashboard dwóch istniejących projektów.
Pozostałe cztery projekty bajtowo niezmienione
względem świeżego backupu local.46 (rewizje 257/278/3/10). Edycje właściciela
sprzed tego backupu zachowano. Prywatne sceny i dowody pozostają w `dist/`.

## Paczka i cofnięcie

Paczka: `dist/ha_3d_dashboard-v0.3.0-beta.28-local.46.zip`, 26 273 127 B.
SHA256: `b77441ea8dd65e56457a56bf391844d2dfc83c6f61667bb68bea0f5482882c20`.
Build ID: `1c6cf2f94948e5a2e071d73dd581ec1f50420d1fa2b1491c3942ab5f552bdf07`.
Backup wszystkich 438 plików local.44, prywatna kopia projektów i oba pakiety
pomocników: `dist/ha3d-resize/local45/`; kopia pośredniej local.45 i bieżący odbiór:
`dist/ha3d-resize/local46/`. Bezpośredni rollback:
`python dist/ha3d-resize/local46/rollback-to44.py`, potem restart Core.
Przywraca runtime local.44; zachowuje bieżące sceny, skale i encje. Starszy runtime
ponownie skaluje prowadnice razem z modelem i nie ma nowych uchwytów.

Bez push, PR, Actions ani release. Beta lock i licencje pozostają zachowane.
