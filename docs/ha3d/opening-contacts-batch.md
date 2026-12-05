# Asset Library 2C — okna uchylne oraz drzwi chowane i na szynie

Wersja `0.3.0-beta.28-local.57` na gałęzi `codex/ha3d-covers-2b`.
W **Edit → Home Assistant** zaznacz model i przypisz kontaktron. Dla okna
**Awning** z górnym albo dolnym zawiasem wybierz `binary_sensor` klasy
`window` lub `opening`. Suwak **Model opening angle** ma zakres 0–60°.
Nowe przypisanie zaczyna od 30°. Dla drzwi typu **Pocket** lub **Barn**
wybierz `binary_sensor` klasy `door`. Skrzydło przesuwa się w kierunku
ustawionym w modelu. Gdy odczyt staje się niedostępny, model zachowuje
bieżącą pozycję.

W projekcie **HA3D TEST - Okna i drzwi 2C** w rewizji 8 zapisano cztery przypisania przez
UI i ustawiono okna na 27° i 30°. W Edit i Dashboardzie sprawdzono otwarcie
czterech modeli. W Dashboardzie sprawdzono też zatrzymanie przy niedostępności
obu testowych kontaktronów, zamknięcie i ponowne otwarcie po odświeżeniu.
Przeszły 43 testy, zakresowy TypeScript, Biome i budowa ZIP. Kompilator 9
odtwarza cache sceny. Home Assistant przeszedł walidację konfiguracji przed
restartem Core.
Zweryfikowano 442 pliki instalacji i zgodność 11 wcześniejszych projektów
z kopią sprzed wdrożenia.

SHA256 paczki `5f1a525a60b1ba1cd0be1ed82f44b6b3e69c38dc50d9c8c8585ca4c2b3ca4f7d`.
Kopia przed wdrożeniem jest w `dist/ha3d-contacts/local57/ha-before/`.
`python dist/ha3d-contacts/local57/deploy.py rollback` przywraca pliki
local.56. Po cofnięciu uruchom ponownie HA Core.
