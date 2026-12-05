# Asset Library 2E — zraszacz wynurzalny obrotowy

Wersja `0.3.0-beta.28-local.67`, gałąź `codex/ha3d-covers-2b`, baza `47bbf6d5`.
Zmiany local.53–67 są w drzewie roboczym. Wdrożenie dotyczy lokalnego HA.

**Pop-Up Rotary Sprinkler** w **Items → Outdoor** używa standardowego montażu
na podłożu i ma dwa sloty Painting **Body** i **Panel**. W **Edit → Home Assistant**
można przypisać `switch` lub `input_boolean`. To samo przypisanie może sterować
kilkoma modelami. Gdy HA potwierdza stan `on`, głowica wysuwa się o 5 cm i
animuje trzy stylizowane strumienie w 3D. Przy pozostałych stanach głowica
wraca do pozycji spoczynkowej. Strumienie korzystają z jednej siatki o 192
trójkątach na model. Zasięg i kształt służą do wizualizacji stanu strefy.

## Odbiór na Home Assistant

Projekt **HA3D TEST - Nawadnianie 2E**, ID `059efdafc24ea7cd`, rewizja 8.
Jeden zraszacz wstawiono w 3D, drugi na planie 2D. Oba przypisano do
`input_boolean.ha3d_test_irrigation_zone`. Jeden model otrzymał biały materiał
w slocie Panel. W Edit i Dashboardzie sprawdzono wspólną pracę, obrót
strumieni w 3D, zapis i odświeżenie. Wyłączenie jednym przyciskiem
w Dashboardzie chowa oba strumienie. Po próbach pomocnik wrócił do `off`.
Odbiór odbył się w przeglądarce Codex na pomocniku HA. Próba ręcznego
ustawienia `unavailable` w narzędziach HA nie zmieniła raportowanego stanu.
Sprzęt nawadniania pozostaje bez odbioru.

- 76 testów Bun i 384 asercje oraz 20 zakresowych testów Python przeszły.
  Zakresowy TypeScript, Biome, cztery pakiety frontendowe i kontrola ZIP
  przeszły. Szerszy TypeScript zgłosił błędy w istniejącym kodzie kompilatora
  i w `packages/nodes`.
- Kontrola konfiguracji i restart HA Core przeszły. Wszystkie 473 pliki
  instalacji odpowiadają paczce. Porównano wszystkie 21 wcześniejszych projektów
  ze świeżą kopią sprzed instalacji i potwierdzono zgodność.
- Praca i odbiór wykonane lokalnie. GitHub Actions i publikacja nie były częścią
  tego checkpointu.

## Paczka i cofnięcie wdrożenia

Paczka `dist/ha_3d_dashboard-v0.3.0-beta.28-local.67.zip` ma SHA256
`01942b1a2e1c4ea84568a4c5f8ec681f89615de5e7cc9f29aa4a6ed8eb330a70`.
Build ID `4402b0d0d61a791d085b5dd9e5b17e3d0bad87f4d9bc02516e9a0d393ba38170`.

Kopia projektów, konfiguracji i sześciu zaktualizowanych plików jest w
`dist/ha3d-devices/local67/ha-before/`. Instalacja dodała GLB, miniaturę,
metrykę pochodzenia i pakiet `ha3d_irrigation_2e_test.yaml`.
Polecenie `python dist/ha3d-devices/local67/deploy.py rollback` przywraca
pliki local.66. Następnie trzeba ponownie uruchomić HA Core. Cofnięcie zachowuje
magazyn projektów, pliki modelu i pomocnik. Zraszacz w zapisanym projekcie
pozostaje wówczas modelem statycznym.

## Local.68 — sektor zraszania i animacja wody

Wersja `0.3.0-beta.28-local.68` z 2026-11-22. Zmiany są w drzewie roboczym
gałęzi `codex/ha3d-covers-2b`, baza `47bbf6d5`.

Po zaznaczeniu zraszacza **Edit → Home Assistant → Sprinkler spray** pozwala
ustawić **Spray sector** oraz **Sweep speed**. Wartość 0° utrzymuje kierunek,
1–359° przemiata ustawiony sektor w obie strony, a 360° daje pełny obrót.
Obrót całego modelu ustawia środek sektora. Prędkość można ustawić w zakresie
5–120°/s. W starszych projektach domyślnie działa 360° przy 42°/s.
Ustawienia zapisują się per model, także gdy dwa zraszacze mają wspólną encję.

Głowica płynnie się wysuwa i chowa. Dwa strumienie rozdzielają się na krople
lecące po łuku w kierunku z chwili wypływu. Woda znika po utracie potwierdzenia
stanu `on`. Edit i Dashboard używają tej samej geometrii o 312 trójkątach na
zraszacz, aktualizowanej maksymalnie 24 razy na sekundę.

Na HA w projekcie **HA3D TEST - Sektor zraszaczy 2E**, ID `8af1f750aae044e6`,
rewizja 6, sprawdzono model o sektorze 120° przy 60°/s oraz drugi o stałym
kierunku 0°. Oba reagowały na wspólny pomocnik w Edit i Dashboardzie.
Potwierdzono zapis ustawień, działanie po odświeżeniu i zanik wody po
wyłączeniu. Pomocnik został w stanie `off`.

63 testy Bun i 356 asercji, zakresowy TypeScript, Biome, cztery pakiety
frontendowe i ZIP przeszły. Walidacja konfiguracji i restart HA Core przeszły.
473 pliki instalacji odpowiadają paczce. Trzy projekty ze świeżej kopii sprzed
wdrożenia są zgodne po odbiorze. W tej kopii było już o 19 starszych projektów
testowych mniej niż przy odbiorze local.67. Obydwa wcześniejsze projekty
użytkownika i projekt testowy nawadniania local.67 były obecne w kopii.

Paczka `dist/ha_3d_dashboard-v0.3.0-beta.28-local.68.zip` ma SHA256
`65b69fbb71a47044663a69e9b445b473168adfcca131377cdb8048155729814b`.
Build ID `6c01ca994a274edd138d0ff3460372c932f0b595e913a156157b1a3b307375c8`.
Kopia jest w `dist/ha3d-devices/local68/ha-before/`.
`python dist/ha3d-devices/local68/deploy.py rollback` przywraca pięć plików
local.67. Po poleceniu trzeba ponownie uruchomić HA Core. Cofnięcie zachowuje
zapisane ustawienia w projektach. Local.67 wyświetla swój pierwotny pełny
obrót i prostsze strumienie. Odbiór dotyczył wizualizacji na pomocniku HA.
