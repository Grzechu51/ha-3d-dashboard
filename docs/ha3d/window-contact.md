# Asset Library 2C — okno rozwierne i kontaktron

Wersja `0.3.0-beta.28-local.53` na gałęzi `codex/ha3d-covers-2b`,
baza `47bbf6d5`. Właściciel odebrał 2B i zatwierdził pierwszy fragment 2C.

W edytorze zaznacz pojedyncze okno typu **Casement**, otwórz panel **Home
Assistant** i wybierz kontaktron `binary_sensor` klasy `window` lub `opening`.
Geometria i kierunek otwarcia wynikają z istniejącego modelu i ustawienia zawiasu.
Stan `on` pokazuje otwarte skrzydło, a `off` zamknięte. Kontaktron przekazuje stan
binarny, a otwarta poza modelu korzysta z istniejącego klipu 90°. Przy utracie
odczytu ruch zatrzymuje się w bieżącej pozycji. Bez wcześniejszego poprawnego
odczytu używana jest poza zapisana w scenie. Sterowanie stanem jest po stronie HA.

Kompilator w wersji 6 zapisuje pozę początkową w manifeście i wykorzystuje
istniejący klip GLB. Cache poprzedniego kompilatora jest przebudowywany przy
otwarciu. Stan kontaktronu nie zapisuje zmian do sceny.

## Odbiór na HA

W osobnym projekcie **HA3D TEST - Kontaktron okna 2C** przypisano
`binary_sensor.ha3d_test_window_contact` przez UI i zapisano rewizję 2.
Okno z prawym zawiasem reagowało w Edit i Dashboardzie. Po odłączeniu odczytu
i wyłączeniu pomocnika otwarcia skrzydło w Dashboardzie zachowało pozycję.
Po przywróceniu dostępności i pełnym odświeżeniu było zamknięte. Ponowne
włączenie pomocnika otworzyło skrzydło na żywo. W konsoli karty odbioru 0 błędów.

28 testów, 136 asercji, 0 niepowodzeń. Zakresowy TypeScript i Biome przeszły.
Cztery bundle, walidacja ZIP, sprawdzenie konfiguracji HA i restart Core przeszły.
Po restarcie zweryfikowano 442 pliki instalacji i zgodność ośmiu wcześniejszych
projektów z kopią sprzed wdrożenia. Główna konfiguracja HA pozostała identyczna.
SHA256 paczki `849ca7f1d250e61a47c43573b3fc3d8251c1f61419b6a30b901014796ce8dfd7`.

Kopia bieżącego magazynu sprzed wdrożenia i poprzednie pliki runtime są w
`dist/ha3d-contacts/local53/ha-before/`. Polecenie
`python dist/ha3d-contacts/local53/deploy.py rollback` przywraca pliki runtime
local.52. Potem należy zrestartować HA Core. Projekt testowy i pomocniki pozostają
dostępne, a okno w local.52 wyświetla się z poprzednim zachowaniem.

## Local.54 — kąt otwarcia modelu

W **Edit → Home Assistant → Bindings** suwak **Model opening angle** określa
kąt skrzydła dla stanu `Open`. Zakres wynosi 0–90°, a nowe przypisania zaczynają
od 30°. Wcześniejsze przypisania bez ustawienia zachowują 90° do pierwszej
zmiany. Suwak daje podgląd na żywo, gdy kontaktron zgłasza otwarcie.
Pozycja rzeczywistego okna wynika z jego ruchu, a sam kontaktron zgłasza dwa stany.

Na HA po walidacji konfiguracji i restarcie zmieniono ustawienie wyłącznie w
projekcie **HA3D TEST - Kontaktron okna 2C**. Zweryfikowano suwak w wąskim widoku
Edit i powrót skrzydła do 30° po odświeżeniu Dashboardu oraz ponownym otwarciu
kontaktronu testowego. Przeszło 38 testów Bun, 16 testów Python, zakresowy
TypeScript, Biome i budowa paczki `0.3.0-beta.28-local.54`.
Sprawdzono 442 pliki instalacji, osiem wcześniejszych projektów i rewizję 4
projektu testowego. W projekcie testowym zmieniło się jedynie ustawienie kąta
oraz metadane zapisu.
SHA256 paczki `ccca65bb354093d2b44a02f35a434f3248d917e6b0b6fb004b87718dbb677b61`.

Kopia sprzed wdrożenia jest w `dist/ha3d-contacts/local54/ha-before/`.
`python dist/ha3d-contacts/local54/deploy.py rollback` przywraca pliki runtime
local.53. Po przywróceniu należy zrestartować HA Core.
