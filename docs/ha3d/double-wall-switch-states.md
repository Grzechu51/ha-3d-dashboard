# Etap 3 — stany podwójnego łącznika

Wersja `0.3.0-beta.28-local.77` z 2026-11-24. Źródła są w drzewie roboczym
gałęzi `codex/ha3d-covers-2b`, baza `47bbf6d5`. Bez publikacji i CI.

Etykieta **Double Wall Switch** w Dashboardzie i sekcja **Selected object**
w panelu **Edit → Home Assistant** pokazują po jednym wierszu dla lewego i prawego
klawisza. `On` i `Off` wynikają z potwierdzonego stanu encji. Pozostałe wartości
to `Unavailable`, `Unknown`, `Entity missing` oraz `No active binding`.
Polecenia przełączenia wymagają potwierdzonego `on` lub `off` wybranego klawisza.
Zmiana korzysta z istniejących przypisań i artefaktów sceny.

## Odbiór na Home Assistant

Projekt **HA3D TEST - Stany podwojnego lacznika 3** (`269d6cd7d0378cc0`, rewizja 3)
powstał z kopii sceny testowej z local.65. W Edit potwierdzono dwa nieprzypisane
klawisze, zapis dwóch powiązań i odczyt On/Off po włączeniu lewego pomocnika.
W Dashboardzie etykieta pokazała obie wartości przed otwarciem sterowania.
Włączono prawy klawisz, wyłączono lewy i po pełnym odświeżeniu uzyskano Off/On.
Próba niedostępności lewego pomocnika dała Unavailable/On w obu widokach i ukryła
sterowanie lewym klawiszem w Edit. Sprawdzono także Unknown/On w Edit.
Na koniec oba pomocniki przywrócono do Off i potwierdzono to w Dashboardzie.
Odbiór obejmował pomocniki `input_boolean` w przeglądarce Codex.

Przeszło 58 testów Bun i 342 asercje, zakresowy TypeScript, Biome, cztery pakiety
frontendowe i ZIP. Walidacja konfiguracji i restart HA Core przeszły. Po odbiorze
zweryfikowano 497 plików instalacji, zgodność czterech wcześniejszych projektów
i konfiguracji ze świeżą kopią oraz oba zapisane przypisania w projekcie testowym.

## Paczka i cofnięcie wdrożenia

Paczka `dist/ha_3d_dashboard-v0.3.0-beta.28-local.77.zip` ma SHA256
`f4b6246ead0c8e4da4bb4b1c46f549d3c71560ec853f4484586ddcf9b0c4cca3`.
Build ID `5eaae34bb48da367cd732fae45cf82681a23ea82624aed99a8c3865fa5da7309`.
Świeża kopia konfiguracji, projektów i pięciu zmienionych plików jest w
`dist/ha3d-devices/local77/ha-before/`. Pliki rollbacku sprawdzono względem paczki
local.76.

`python dist/ha3d-devices/local77/deploy.py rollback` przywraca pliki local.76.
Następnie trzeba ponownie uruchomić HA Core. Projekty pozostają w magazynie HA.
