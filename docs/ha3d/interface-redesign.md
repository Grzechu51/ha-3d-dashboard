# Przebudowa interfejsu HA3D

Odbiór 2026-11-25 na Home Assistant, wersja `0.3.0-beta.28-local.89`.
Branch `codex/ha3d-covers-2b`, baza `47bbf6d5`, zmiany w drzewie roboczym.

## Nawigacja

- **Projects** otwiera się na liście. **New project** rozwija formularz,
  **Import** otwiera wybór pliku Pascal JSON, a zmiana nazwy i usuwanie są
  w menu danego projektu.
- W **Dashboard** panele **Devices** i **View** zajmują miejsce obok sceny
  na szerokim ekranie i pod sceną na wąskim. **Devices** grupuje powiązane
  encje, wyszukuje po nazwie i identyfikatorze oraz pokazuje bieżący stan.
  Obsługiwane urządzenia mają przełącznik, a odczyty i szczegółowe sterowanie
  otwierają odpowiedni panel. Konfiguracja **Custom cards** dalej wyświetla
  natywne karty Home Assistant.
- **View** grupuje kondygnacje, kamerę, wygląd i czas. Jakość renderowania,
  projekcja, diagnostyka i eksport są w **Advanced**. Poniżej 560 px szerokości
  obszaru sceny znaczniki zajmują mniej miejsca. Zaznaczony obiekt pokazuje
  pełną etykietę. Znacznik ma dostępną nazwę i działa z klawiatury.
- W **Edit** główne zakładki to **Scene**, **Build** i **Library**. **More**
  zawiera konfigurację Dashboardu, ustawienia projektu i dodatkowe panele.
  Podgląd listy **Linked devices** w Edit pokazuje bieżące stany, a
  sterowanie tą listą jest w Dashboardzie.
  **Build** pokazuje nazwy narzędzi. Kliknięcie zakładki otwiera paletę,
  a kliknięcie narzędzia je aktywuje. Na telefonie zakładki edytora mają
  obszar dotyku o wysokości 44 px.

## Odbiór

Testy wykonano w przeglądarce Codexa na projekcie
**HA3D TEST - Device states and navigation**, rewizja 14.

- Wywołanie i anulowanie formularzy nowego projektu, zmiany nazwy oraz
  potwierdzenia usuwania. Sprawdzono dostępność importu.
- Domyślnie zwinięte **Advanced**, dostęp do **Diagnostics** i zamknięcie
  panelu **View** klawiszem Escape.
- Filtrowanie **Devices** i przełączenie testowej lampy Off → On → Off
  z widoczną aktualizacją stanu. Znacznik testowej bramy otworzył kartę
  z przyciskami i suwakiem. W czasie tego odbioru brama pozostała zamknięta.
- Otwieranie **Build**, **Library → Import GLB**, **More → Dashboard controls**
  i **Project settings** oraz przejścia 2D → Split → 3D → Dashboard.
  Po pełnym odświeżeniu Dashboard otworzył tę samą rewizję. W logu testowej
  karty brak błędów z prefiksem `[ha3d]`.
- Porównanie z local.87 i oględziny local.89 na pulpicie oraz przy 320 × 740
  i 412 × 844 px. Dashboard przy 320 px mieści scenę i panel bez poziomego
  przewijania. Przyciski głównej nawigacji Edit przy 412 px mają wysokość
  44 px. Odbiór dotyku oraz pomiary wydajności na fizycznym telefonie lub
  tablecie pozostają w etapie 5.

Zrzuty porównawcze są w `dist/ha3d-devices/local87/` i
`dist/ha3d-devices/local89/`.

## Wdrożenie

382 testy Bun przeszły (34 398 asercji), podobnie jak Biome dla 16 plików,
cztery kompilacje, kontrola ZIP i `git diff --check`. Pełna kontrola
TypeScript nadal zgłasza wcześniejsze błędy spoza zmienionych plików.
Konfiguracja HA przeszła kontrolę przed restartem Core. Po restarcie worker
odpowiedział HTTP 200. Weryfikacja potwierdziła 497 plików integracji i
zgodność wszystkich trzech projektów ze świeżą kopią.

Paczka `dist/ha_3d_dashboard-v0.3.0-beta.28-local.89.zip` ma SHA256
`2601694280245f559fb4012a4932798dc186a9305505a531e6e802f9ce02cadf`.
Kopia sprzed wdrożenia jest w `dist/ha3d-devices/local89/ha-before/`.
Pliki integracji można przywrócić do local.88 poleceniem
`python -B dist/ha3d-devices/local89/deploy.py rollback` i restartem HA Core.
Skrypt zachowuje bieżący magazyn projektów.
