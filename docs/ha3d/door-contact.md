# Asset Library 2C — drzwi rozwierne z kontaktronem

Wersja `0.3.0-beta.28-local.55` na gałęzi `codex/ha3d-covers-2b`.
W **Edit → Home Assistant** zaznacz pojedyncze drzwi typu **Hinged** i przypisz
`binary_sensor` klasy `door`. Stan otwarty rozchyla model o 30° według ustawień
zawiasu i kierunku w scenie. Stan zamknięty domyka skrzydło. Przy utracie odczytu
skrzydło zachowuje bieżącą pozycję. Przed pierwszym poprawnym odczytem wyświetla
pozę zapisaną w scenie.

Dashboard używa istniejącego klipu GLB. Korekta próbkowania klipu wyrównuje
kąt skrzydła między Edit i Dashboardem. Kompilator w wersji 7 odtwarza cache
przy otwarciu projektu.

W projekcie **HA3D TEST - Kontaktron drzwi 2C**, rev 2, sprawdzono prawe drzwi
otwierane na zewnątrz. Przypisanie wykonano w UI. Zweryfikowano otwarcie w
Edit i Dashboardzie, utrzymanie pozycji przy utracie odczytu, zamknięcie po
odzyskaniu dostępności i otwarcie po pełnym odświeżeniu. Konsola karty odbioru
nie zgłosiła błędów. Przeszło 41 testów, zakresowy TypeScript, Biome i budowa ZIP.
Konfiguracja HA przeszła walidację przed restartem Core.
Po restarcie zweryfikowano 442 pliki instalacji i zgodność dziewięciu
wcześniejszych projektów z kopią sprzed wdrożenia.

SHA256 paczki `7c41d7cec55acedc094206504faeb8869e645fbc1e3fc2a0f64f8a476a2c7075`.
Kopia sprzed wdrożenia jest w `dist/ha3d-contacts/local55/ha-before/`.
`python dist/ha3d-contacts/local55/deploy.py rollback` przywraca runtime local.54.
Po cofnięciu uruchom ponownie HA Core. Projekt i pomocniki testowe są zapisywane
oddzielnie od plików runtime.

## Local.56 — drzwi przesuwne

W **Edit → Home Assistant** zaznacz drzwi typu **Sliding** i przypisz
`binary_sensor` klasy `door`. Stan `Open` przesuwa ruchome skrzydło
do końca toru modelu zgodnie z ustawionym kierunkiem. Stan `Closed`
zamyka drzwi. Utrata odczytu zatrzymuje skrzydło w bieżącej pozycji.

W projekcie **HA3D TEST - Drzwi przesuwne 2C**, rev 2, sprawdzono model
przesuwany w prawo. Przypisanie wykonano przez UI i sprawdzono otwarcie w
Edit i Dashboardzie, utratę odczytu, ponowne odświeżenie oraz zamknięcie i
otwarcie w Dashboardzie. Konsola karty odbioru nie zgłosiła błędów.

Przeszły 42 testy, zakresowy TypeScript, Biome i budowa ZIP. Kompilator 8
odtwarza cache sceny przy otwarciu. Home Assistant przeszedł walidację
konfiguracji przed restartem Core.
Po restarcie zweryfikowano 442 pliki instalacji i zgodność dziesięciu
wcześniejszych projektów z kopią sprzed wdrożenia.

SHA256 paczki `bccce5e95861c37f0f1aabe24beb47557da3791035631fa55dc40cd5f7bbf17a`.
Kopia przed wdrożeniem jest w `dist/ha3d-contacts/local56/ha-before/`.
`python dist/ha3d-contacts/local56/deploy.py rollback` przywraca runtime local.55.
Po cofnięciu uruchom ponownie HA Core.
