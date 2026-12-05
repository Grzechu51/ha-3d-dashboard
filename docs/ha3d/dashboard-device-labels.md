# Etap 3 — czytelne stany urządzeń w Dashboardzie

Wersja `0.3.0-beta.28-local.74` z 2026-11-23. Źródła są w drzewie roboczym
gałęzi `codex/ha3d-covers-2b`, baza `47bbf6d5`.

Podczas odbioru local.73 długa nazwa bramy wypychała stan i procent poza
widoczną część etykiety. Etykieta ogranicza teraz najpierw nazwę, a pełna
nazwa, stan i identyfikator encji są w podpowiedzi. Nazwa dostępna dla
czytników ekranu nadal zawiera cały stan.

Wspólny formatter wymaga potwierdzonego `on` albo `off` przed pokazaniem
stanów takich jak **Dry**, **Closed** lub **Clear**. Nierozpoznany odczyt
pokazuje `unknown`. W karcie zastępczej HA3D encje `climate` w stanach
`unknown` i `unavailable` nie pokazują ostatniej nastawy ani kontrolek.

## Odbiór na Home Assistant

W projekcie **HA3D TEST - Brama i ogrod 2E** (`3a675f4acf766808`, rewizja 8)
potwierdzono widoczne `open · 50%` i `unavailable` w Dashboardzie o szerokości
1280 px. Pomiar elementów potwierdził skrócenie nazwy i pełną szerokość stanu.
Czujnik deszczu reagował na zmianę Dry → Wet. Po odświeżeniu zapisane
przypisania ponownie pokazały bieżące odczyty. Sprawdzono wejście do Edit
i powrót do Dashboardu. Po odbiorze przywrócono stan początkowy testowych
encji. Symulowane błędne stany czujników i dawne nastawy klimatyzacji przy
utracie danych pokrywają testy formatowania.

Przeszły 52 testy Bun i 1932 asercje, zakresowy TypeScript, Biome, cztery
pakiety frontendowe i walidacja konfiguracji HA. Po restarcie zweryfikowano
497 plików instalacji i zgodność wszystkich dziewięciu projektów z kopią.

## Paczka i cofnięcie wdrożenia

Paczka `dist/ha_3d_dashboard-v0.3.0-beta.28-local.74.zip` ma SHA256
`34f8292fe6a72b9defc08ab598a92f74fd8cbdfcd9299aa2efabf02a21422a34`.
Build ID `c718343ff18cb61b49e3d7c20d8aee8d5adc2c945c42ae885aab403826466c6d`.
Świeża kopia konfiguracji, projektów i pięciu zmienionych plików integracji
jest w `dist/ha3d-devices/local74/ha-before/`.

`python dist/ha3d-devices/local74/deploy.py rollback` przywraca pliki local.73.
Następnie trzeba ponownie uruchomić HA Core. Cofnięcie zachowuje projekty i
encje.
