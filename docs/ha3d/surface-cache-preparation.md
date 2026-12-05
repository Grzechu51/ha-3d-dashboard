# Etap 5 — przygotowanie cache oświetlenia

Wersja `0.3.0-beta.28-local.82` z 2026-11-24. Źródła są w drzewie roboczym
gałęzi `codex/ha3d-covers-2b`, baza `47bbf6d5`. Bez publikacji i CI.

Próbki tej samej powierzchni współdzielą siatkę sąsiedztwa używaną przy
wyznaczaniu miękkich krawędzi cienia. Worker pomija wygładzanie dla źródeł,
które nie mają żadnej widocznej komórki, i liczy pełną odległość tylko dla
najbliższego punktu krawędzi. Test promienia kończy sprawdzanie węzła drzewa
okluzji po pierwszej osi wykluczającej przecięcie. W Dashboardzie **Diagnostics**
pokazuje osobno czas obliczeń workera i instalacji buforów na głównym wątku.

## Pomiar i porównanie wyników

Porównano local.81 i local.82 na tej samej scenie syntetycznej obejmującej
16 pokojów, 64 ściany i 64 lampy na dwóch kondygnacjach. Po porównaniu wyników
i czterech rozgrzewkach na wersję wykonano po 15 prób w naprzemiennej kolejności.
Mediana przygotowania cache w Bun spadła z **432,4 ms do 327,2 ms** (**24%**).

Porównanie obejmowało pełną zawartość cache poza czasem przygotowania.
Geometria, wagi, liczniki widoczności i dane przekazywane z workera były
identyczne. Oba przebiegi wykonały 368 408 testów promieni i przygotowały
2 506 752 bajty buforów. Dodatkowa scena z obróconymi ścianami, narożnym LED
i światłem okiennym również zwróciła identyczne dane.

## Odbiór na Home Assistant

Użyto projektu **HA3D TEST - Aktualizacje swiatla** (`15ecf3bb0d711a63`,
rewizja 3) oraz istniejących izolowanych encji. Pierwsze otwarcie Dashboardu
na Windows zgłosiło **41,1 ms worker / 1,5 ms install**. Przełączenie profilu
Medium → Low → Medium przebudowało cache dwa razy, z odczytami 19,8 / 2,1 ms
i 23,7 / 1,3 ms. To odczyty z mniejszej sceny na local.82. Porównanie wersji
przeprowadzono osobno w Bun.

Po przebudowie lampa B włączyła doświetlenie dwóch ścian bez zwiększania
generacji cache. Rysowania zmieniły się **26 → 28 → 26** w cyklu Off → On → Off.
Sprawdzono wejście do Edit 3D i powrót do Dashboardu. Obie lampy pozostały
wyłączone. Diagnostyka wskazała gotowy cache i 0 ostrzeżeń kompilatora.
Odbiór na fizycznym telefonie lub tablecie pozostaje otwarty.

Przeszło 111 testów Bun i 4347 asercji, zakresowy TypeScript, Biome oraz
budowa czterech paczek frontendowych i ZIP. Walidacja konfiguracji HA
zakończyła się sukcesem. Po restarcie Core potwierdzono **497 plików instalacji**,
zgodność wszystkich **9 projektów** ze świeżą kopią i odpowiedź HTTP 200 workera.
Zweryfikowano także główną konfigurację i oba istniejące pakiety testowe.

## Paczka i cofnięcie wdrożenia

Paczka `dist/ha_3d_dashboard-v0.3.0-beta.28-local.82.zip` ma SHA256
`842be0bf04f3bea1cb1ed75ad575ed1d844fc5618617df59f725639d3267d5a8`.
Build ID `80c5b569b3d723766a8ded9c9c90800abd5f425e5144cd608513ba1d94dc7a56`.
Świeża kopia projektów, konfiguracji i sześciu zmienionych plików jest w
`dist/ha3d-devices/local82/ha-before/`. Sześć plików cofnięcia porównano
z ZIP local.81.

`python dist/ha3d-devices/local82/deploy.py rollback` przywraca pliki local.81.
Po cofnięciu potrzebny jest restart HA Core. Aktualne projekty pozostają w HA.
