# HA3D — malowanie w PlayCanvas, local.32

2026-10-20. Kontynuacja [local.31](v2-floor-isolation.md).

## Poprawka

- Soft Premium nadpisywał materiały stałą paletą: okna wracały do zieleni, drzwi do brązu, a meble otrzymywały przygaszony odcień. Wspólna prezentacja Edit i Dashboardu zachowuje teraz źródłowy kolor drzwi, okien i modeli oraz jawnie przypisane materiały pozostałych obiektów. Przełączanie stylu i przebudowa prezentacji nie przywracają palety.
- Adapter edytora uwzględnia również zmianę koloru istniejącego materiału przy wykrywaniu aktualizacji sceny. Nie zmieniono światła, ekspozycji, geometrii, GLB ani formatu projektu.
- Zwykłe modele katalogowe bez żadnych autorskich slotów otrzymują cel malowania `Body`. Wybór zapisuje się w istniejącym `node.slots.body`; Erase przywraca oryginalny materiał. Szkło pozostaje osobne. Modele z nazwanymi slotami zachowują dotychczasowe części i stałe detale. Nie trzeba przerabiać plików kanapy ani stolika.
- To korekta koloru bazowego w istniejącym Soft Premium. Nie dodaje obsługi wszystkich map tekstur PBR ani niezależnych części w modelach, których autor ich nie oznaczył.

## Użycie

`Edit → Build → Painting` (ikona wiadra), wybrać kolor z `Colors` albo materiał sceny i jego `Paint with`, następnie kliknąć powierzchnię modelu. Dla zwykłej kanapy lub stolika podpowiedź pokazuje `Paint: Body`. Dla okien i drzwi wskazać ramę lub panel. `Select` kończy malowanie; poczekać na `Saved` przed wyjściem do Dashboardu. Własny kolor można utworzyć przez `Add material`.

## Weryfikacja

- 14 testów / 64 asercje / 0 fail: pierwszeństwo autorskich kolorów, oba style, ściany i podłogi, konwersja materiałów edytora, zgodność prezentacji oraz reguły slotów mebli i szkła.
- Biome 10 zmienionych plików, zakresowy TypeScript runtime/adaptera/renderera item i build trzech bundli: PASS. Znane ostrzeżenia Bun/JSX pozostają; nie powtarzano szerokich testów niezwiązanych ze zmianą.
- Na prywatnej lokalnej kopii projektu sprawdzono czerwone ramy, niebieskie panele drzwi oraz rzeczywiste kliknięcia pędzlem: czerwona kanapa i niebieski stolik. Po zapisie, przejściu do Dashboardu, automatycznej kompilacji i pełnym reloadzie kolory oraz przypisania `body` pozostają. Brak błędów i wywołań usług urządzeń HA. Liczba obiektów, ścian, mebli i hash pozycji nie zmieniły się. W próbie cofnięto przypadkowe pomalowanie podłogi.
- Dowody i audyty: ignorowany `dist/ha3d-colors/local32/`, m.in. `local-painted-dashboard.jpg`, `local-paint-audit.json`, `local-reload-audit.json`.

## Paczka i instalacja

`dist/ha_3d_dashboard-v0.3.0-beta.28-local.32.zip`: 26 185 023 B, 400 wpisów.

- SHA256: `145ce3a020d05d6d6390fea249b90e76be93eed05d941ba58f94413b56eac347`.
- Build ID: `3033309b60e4ec66ebe827659ab98d955afddc9b3e8918de1584f4a93d15e00c`.
- CRC, tożsamość bundli, 84 ikony, licencje/beta lock, brak prywatnych scen w paczce oraz zachowanie 31 wcześniejszych ZIP-ów i artefaktów rev132: PASS.
- Siedem plików runtime skopiowano do HA z porównaniem bajtów. Lokalna kopia poprzedniego runtime i bieżącego magazynu projektów: `dist/ha3d-colors/local32/ha-installed-local31/`. Magazyn zachowano bez zmian, SHA256 przed instalacją: . Rollback polega na przywróceniu runtime i restarcie HA; nie przywracać starego magazynu projektów.
- Po restarcie rzeczywisty `/ha-3d` potwierdza local.32, powyższy Build ID, rev154 i `Scene source: installed`. Edit ładuje canvas PlayCanvas i paletę Painting; zapisane białe drzwi oraz białe/czarne ramy są widoczne. Odbiór w HA nie malował oryginalnego projektu; kliknięcia pędzlem wykonano na lokalnej kopii. Przywrócono Auto, Select i Dashboard; hash magazynu po odbiorze jest identyczny. Zrzuty: `ha-painting.jpg`, `ha-final-dashboard.jpg`; odczyt DOM: `ha-final-audit.json`.

Bez push, PR, Actions, publikacji i migracji danych.
