# Zachowania urządzeń, nawigacja i import GLB

Odbiór 2026-11-24 na Home Assistant, wersja `0.3.0-beta.28-local.87`.
Branch `codex/ha3d-covers-2b`, baza `47bbf6d5`. Źródła w drzewie roboczym.

## Edit i Dashboard

- Dashboard ma stale widoczne przejścia **Projects**, **Edit**, **Devices**
  i **View**. **View** obejmuje kamerę, kondygnację, etykiety, jakość,
  czas sceny i diagnostykę. **Devices** otwiera sterowanie i odczyty HA.
- W Edit nawigacja projektu i sterowanie widokiem są obok siebie na szerokim
  panelu. Na wąskim panelu są w dwóch rzędach. Tryby **2D**, **3D** i **Split**
  są dostępne bez przewijania paska. Katalog to **Library**, a jego pierwsza
  pozycja **Import GLB** otwiera dotychczasowy importer.
- Karta przypisań pokazuje stan przed opcjami gestów. Dashboard otwiera
  sterowanie osłoną lub klimatyzacją po domyślnym stuknięciu i nadal udostępnia
  kartę natywną HA. Własne ustawienia gestów mają pierwszeństwo. Akcje włączenia
  i wyłączenia wymagają potwierdzonego `on` lub `off`.

## Odbiór na HA

W oddzielnym projekcie **HA3D TEST - Device states and navigation**, rewizja 14,
sprawdzono:

- Roletę bez raportowanego procentu, otwarcie i zamknięcie oraz dostępność
  Stop. Żaluzja z samym tiltem przyjęła 99% i wróciła do 100%.
- Bramę testową 0% → 100% → 0%. W otwartej karcie utrata dostępności pokazała
  `unavailable` bez suwaka i przycisków ruchu. Po przywróceniu dostępności
  wróciły odczyt i sterowanie.
- Czujnik deszczu Dry → Wet → Dry, klimatyzator Idle → Cooling → Unavailable
  i zniknięcie jego nastawy oraz wyboru trybu. Wentylator stracił kontrolki
  w Edit przy niedostępności, a po odzyskaniu dostępności uruchomił się
  na 30% i wrócił do Stopped.
- Stan i strumień zraszacza w Dashboardzie. Po próbach helper zraszania wrócił
  do Off. Próby wykonano na izolowanych encjach.
- Wąski panel 412 × 844 px. Dashboard pomieścił przyciski bez poziomego
  przewijania. Otwarty panel urządzeń zajął 412 × 336 px, a obszar sceny
  412 × 459 px. Sprawdzono przełączenia 2D, Split i 3D oraz opcje widoku
  w Edit. Pomiar na fizycznych urządzeniach mobilnych jest osobnym krokiem.

## Własny GLB

W Edit zaimportowano model, ustawiono X na −1,60 m, skalę 2 i powiązano
testowy `input_boolean`. Kompilacja local.86 zapisała węzeł bez siatek,
ponieważ renderer rozwiązywał `asset://` jak adres katalogu. Local.87 czeka na
odczyt lokalnego pliku przed zakończeniem ładowania. Kompilator 18 odbudowuje
starsze artefakty i zwraca komunikat, jeśli brakuje lokalnego pliku potrzebnego
do kompilacji. Plik źródłowy do dalszej edycji jest w pamięci przeglądarki,
w której wykonano import.

Wygenerowany przez HA artefakt rewizji 14 zawiera sześć siatek tego modelu.
Po pełnym odświeżeniu Dashboard wyświetlił etykietę modelu, a przypisana
encja potwierdziła przełączenie Off → On → Off z interfejsu Dashboardu.
Serwer zachował położenie, skalę i wszystkie osiem przypisań testu.

## Wdrożenie i cofnięcie

382 testy Bun z HA3D i loadera modeli przeszły (34 398 asercji). Przeszły
Biome dla zmienionych plików, cztery kompilacje frontendu i `git diff --check`
dla źródeł. Szersza kontrola TypeScript nadal zgłasza wcześniejsze błędy.
Rozszerzony zestaw miał 436 zaliczonych i 149 tych samych niezaliczonych
przypadków z pierwotnym i zaktualizowanym rendererem. Raport zawiera m.in.
błąd atrapy DOM `getRootNode` w testach planu.

Konfiguracja HA przeszła walidację przed restartem Core. Po restarcie
potwierdzono HTTP 200 workera i zgodność 497 plików instalacji. Wszystkie
trzy projekty z kopii sprzed local.87 są identyczne, w tym dwa projekty obecne
przed local.86. Kopia jest w `dist/ha3d-devices/local87/ha-before/`.

ZIP `dist/ha_3d_dashboard-v0.3.0-beta.28-local.87.zip` ma SHA256
`90e09c6a1875dedba3404eadae19e16f14feb1552cfd8687d5f55d53d568f4a4`.
Build ID `2edce13aedfef8058ab2187e3d253061aa9b5b956745461da33ef568d1a26374`.
Cofnięcie runtime do local.86: `python -B dist/ha3d-devices/local87/deploy.py rollback`,
potem restart HA Core. Skrypt przywraca pliki integracji i zachowuje magazyn projektów.
