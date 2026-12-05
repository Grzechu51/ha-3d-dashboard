# Asset Library 2E — wentylator podłogowy

Wersja `0.3.0-beta.28-local.71` z 2026-11-22. Źródła są w drzewie roboczym
gałęzi `codex/ha3d-covers-2b`, baza `47bbf6d5`.

**Floor Fan** w **Items → Appliance** montuje się na podłożu. Korpus i osłona
mają osobne sloty materiałowe. W **Edit → Home Assistant** przypisuje się
encję `fan`. Model pokazuje **Running**, **Stopped** albo **Unavailable**.
Przy potwierdzonym `on` łopatki obracają się proporcjonalnie do zgłaszanego
`percentage`. Przy braku poprawnego procentu model obraca się ze stałą
prędkością wizualizacji, a etykieta pokazuje sam stan. Przy `off`, `unknown`
lub `unavailable` łopatki stoją. Zasilaniem można sterować w Edit i Dashboardzie.
Prędkość ustawia się w natywnej karcie **More info**, jeśli encja ją obsługuje.

Wentylator współdzieli obsługę kontrolki i wirnika z pompą. Wersja 15
kompilatora automatycznie odtwarza starsze artefakty sceny.

## Odbiór na Home Assistant

W projekcie **HA3D TEST - Wentylator 2E** (`0a78f26978a5adbf`, rewizja 4)
dodano wentylator na planie 2D i przypisano `fan.ha3d_test_floor_fan`.
W Edit 3D włączono go z przypisania i potwierdzono **Running · 30%**.
Na Dashboardzie wyłączono go etykietą, uruchomiono ponownie, a potem
ustawiono **100%** suwakiem HA w **More info**. Stan i przypisanie przetrwały
pełne odświeżenie. Po odłączeniu dostępności model pokazał **Unavailable**.
Po przywróceniu dostępności i wyłączeniu z Dashboardu testowa encja pozostała
dostępna i wyłączona. Odbiór obejmował testową encję szablonową HA.

Przeszły 93 testy Bun i 498 asercji, 17 testów Python, zakresowy TypeScript,
Biome, cztery pakiety frontendowe, ZIP i walidacja konfiguracji HA. Core
wstał po restarcie. W zapisanym artefakcie sceny potwierdzono oddzielny wirnik
i kontrolkę. Instalacja ma 482 pliki zgodne z paczką, a sześć wcześniejszych
projektów pokrywa się z kopią sprzed wdrożenia.

## Paczka i cofnięcie wdrożenia

Paczka `dist/ha_3d_dashboard-v0.3.0-beta.28-local.71.zip` ma SHA256
`4ec92c099b57e537802bdb10469c22ed7dbde1de09719a470810ad9f286e2b9e`.
Build ID `d65150456dc8eb6cd1092b5873713c5641449875d4fd2f6499a62e2ccf69ccd2`.
Kopia projektów, konfiguracji i sześciu plików integracji jest w
`dist/ha3d-devices/local71/ha-before/`. Pakiet pomocników HA to
`ha3d_floor_fan_test.yaml`.

`python dist/ha3d-devices/local71/deploy.py rollback` przywraca pliki local.70.
Następnie trzeba ponownie uruchomić HA Core. Symulacja na kopii danych
potwierdziła, że local.70 ukrywa projekt z przypisaniem `fan` na liście,
zachowując go w magazynie do ponownego odczytu przez local.71 lub nowszą wersję.
