# HA3D — wybór piętra w Dashboardzie V2, local.31

2026-10-19. Kontynuacja [local.30 — cache scen w HA](v2-artifact-cache.md). Dotychczasowy selektor piętra był wyłączony; Dashboard zawsze pokazywał wszystkie poziomy.

## Zmiana

- `View tools → All / nazwa piętra` rzeczywiście przełącza widoczność. Wykorzystywane są istniejące ID i rodzice obiektów w manifeście; nie zmieniono kompilatora, GLB, formatu projektu ani plików już zapisanych w HA.
- Widoczność należy do runtime Dashboardu. Nie zmienia pozycji i właściwości obiektów, przypisań HA ani rewizji. Obiekty terenu i otoczenia bez właściciela Level pozostają widoczne. Zachowane są autorskie flagi ukrycia; powrót do All nie odblokowuje wcześniej wyłączonych komponentów.
- Zmiana piętra kadruje jego pomieszczenia, z geometrią jako zastępczym źródłem granic, jeśli nie ma pomieszczeń. Fit, Top, Iso, Front, Right, zoom oraz obie projekcje korzystają z tego kadru. All przywraca dotychczasowy kadr całej sceny.
- Etykiety, picking, kontury, punkty lamp i powierzchnie odpowiedzi świetlnej uwzględniają widoczne piętro. Przełączenie zamyka zaznaczenie i anuluje trwający gest. Menu rzeczywistych urządzeń HA pozostaje pełne.
- Ukryte piętro nie zasłania etykiet. Fizyczna okluzja lamp i światła dziennego nadal korzysta z całego budynku; izolacja widoku nie otwiera fizycznie stropów. Zmiana jakości zachowuje widoczność odpowiedzi wybranego piętra.
- Nie dodano lamp ani map cieni. Stany encji i liczba aktywnych źródeł HA są niezależne od izolacji; osobny licznik diagnostyczny podaje widoczne źródła.
- Usunięty lub nieznany poziom po ponownym wczytaniu przywraca All. Wybór pozostaje przy przeładowaniu sceny w panelu, a pełny reload strony zaczyna od All. Nie dodano nowej preferencji projektu.

## Weryfikacja

- 28 testów / 151 asercji / 0 fail: izolacja płaskiego i zagnieżdżonego grafu, rodzice i cykle, zachowanie pierwotnego ukrycia, transformowane granice pomieszczeń, kontury, okluzja etykiet kontra pełna okluzja fizyczna oraz dotychczasowe stany i interakcje HA.
- TypeScript runtime V2 i adaptera edytora: PASS. Biome ośmiu plików, whitespace źródeł i build trzech bundli: PASS. Znane ostrzeżenia Bun/JSX pozostają. Nie powtarzano szerokiego typechecku hosta z błędami niezmienionych modułów Pascal opisanymi w local.30.
- Lokalna kopia projektu otrzymała drugie piętro wyłącznie w ignorowanym pliku fixture. Parter i piętro: 82/162 obiektów semantycznych, 6/12 widocznych źródeł i 6/12 powierzchni odpowiedzi. Po All wraca 162 obiektów, 12 źródeł i 12 powierzchni. Brak błędów i zapisów projektu.
- Widoczne etykiety górnego poziomu mają wyłącznie jego ID. Picking przez canvas trafił w `item_ups2ih77a7zvk5t7_testupper`; jedna komenda dotyczyła wyłącznie symulowanego transportu HA. Wspólna encja zmieniła stan na obu piętrach, a przełączanie widoczności zachowało ten stan. Zmiana piętra zamknęła panel urządzenia i usunęła zaznaczenie.
- High, Top i ortografia zachowały 6 widocznych powierzchni. Zmiana piętra nie przebudowuje kosztownego cache odpowiedzi; generacja zmieniła się dopiero po zmianie jakości. Zrzuty i audyty: ignorowany `dist/ha3d-levels/local31/`.

## Rzeczywisty HA

- Wdrożono siedem plików runtime, porównano ich SHA256 i zrestartowano HA. Standardowy `/ha-3d` potwierdza local.31 i Build ID podany poniżej.
- `View tools → Level 0` działa i pokazuje aktywny przycisk; DOM potwierdza ID wybranego poziomu, rev132 oraz `Scene source: installed`. Obraz, etykiety i kontury są obecne. Ponieważ projekt HA ma jeden poziom, właściwą izolację dwóch pięter sprawdzono na lokalnej kopii opisanej wyżej.
- Przywrócono All i pozostawiono Auto. Nie wysyłano usług do rzeczywistych urządzeń ani nie zapisywano projektów HA. SHA256 magazynu przed i po próbach pozostaje ; rewizje 132 i 263 pozostają zachowane.
- Oryginalny screenshot HA: `dist/ha3d-levels/local31/ha-level0.jpg`. Wielopiętrowa kopia lokalna: `local-lower-floor.jpg`, `local-upper-top.jpg`; wynik pickingu i powrotu do All: `local-upper-picking.json`, `local-all-final.json`.

## Paczka

`dist/ha_3d_dashboard-v0.3.0-beta.28-local.31.zip`, 26 184 452 B, 400 wpisów.

- SHA256: `5ba5842c12b34ce1e422cdf7cf5efb3a65d7e3be0aac50e79b28eee525568a3d`.
- Build ID: `ce9c8457612c421a98542a945416723826a792177b48a75dc94ca3d96ab48920`.
- CRC, tożsamość bundli, 84 ikony, brak prywatnych scen w ZIP-ie, licencje/beta lock oraz zachowanie 30 poprzednich ZIP-ów i artefaktów rev132: PASS.
- Przed instalacją zachowano lokalną kopię siedmiu plików runtime local.30 i magazynu projektów w `dist/ha3d-levels/local31/ha-installed-local30/`. Powrót do local.30 wymaga wyłącznie przywrócenia runtime i restartu HA; nie przywracać starego magazynu projektów.

Bez push, PR, Actions, publikacji i migracji danych. Nie jest to odbiór wszystkich narzędzi edytora ani wszystkich scen wielopiętrowych.
