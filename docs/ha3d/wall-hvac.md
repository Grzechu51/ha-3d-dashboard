# Asset Library 2E — klimatyzator i rekuperator

Wersja `0.3.0-beta.28-local.72` z 2026-11-23. Źródła są w drzewie roboczym
gałęzi `codex/ha3d-covers-2b`, baza `47bbf6d5`.

Oba modele są w **Items → Appliance**, korzystają z montażu na ścianie oraz
oddzielnych slotów Body i Panel. Przypisania są w **Edit → Home Assistant**.

- **Wall Air Conditioner** przyjmuje `climate`. Klapka otwiera się przy pracy
  z nawiewem potwierdzonej przez `hvac_action`. Chłodzenie i grzanie mają
  odpowiednio niebieską i ciepłą kontrolkę. Sam tryb, bez odczytu pracy,
  daje etykietę trybu i zamkniętą klapkę. Sterowanie trybem i nastawą korzysta
  z istniejących kontrolek HA.
- **Heat Recovery Ventilator** przyjmuje `fan`. Kontrolka i etykieta pokazują
  pracę, zatrzymanie lub brak dostępności. Widoczny wirnik korzysta z prędkości
  wizualizacji proporcjonalnej do `percentage`. Przy `on` bez procentu obraca
  się ze stałą prędkością, a etykieta pokazuje sam stan. W **More info** można
  ustawić procent, jeśli encja udostępnia tę funkcję.

Wersja 16 kompilatora automatycznie odtwarza starsze artefakty Dashboardu.

## Odbiór na Home Assistant

W projekcie **HA3D TEST - Klimat i wentylacja 2E** (`9a9004a1f6032dc9`, rewizja 5)
zamontowano oba modele na planie 2D i przypisano `climate.ha3d_test_air_conditioner`
oraz `fan.ha3d_test_hrv`. W Edit potwierdzono **Idle** przy trybie chłodzenia
oraz start wentylacji na **40%**. W Dashboardzie potwierdzono **Cooling**, zmianę
na **Heating** z natywnej karty, zmianę nastawy z 22°C na 22,5°C oraz regulację
rekuperatora z 40% na 100%. Przypisania i stany przetrwały odświeżenie. Przy
utracie dostępności oba modele pokazały **Unavailable**. Po teście obie encje
przywrócono do dostępności i wyłączono. Odbiór obejmował encje szablonowe HA.

W artefakcie sceny sprawdzono rodzica ściennego i osobne węzły ruchomych
części. Przeszło 97 testów Bun i 542 asercje, zakresowy TypeScript, Biome,
cztery pakiety frontendowe, ZIP oraz walidacja konfiguracji HA. HA Core
uruchomił się po restarcie. 488 plików instalacji odpowiada paczce, a siedem
wcześniejszych projektów jest zgodnych z kopią sprzed wdrożenia.

## Paczka i cofnięcie wdrożenia

Paczka `dist/ha_3d_dashboard-v0.3.0-beta.28-local.72.zip` ma SHA256
`395d182649a3a67b7a3e4c09a1d56c8e32280ea98859e8d8f1a46f1b91566dd3`.
Build ID `773a004bd5473116d0d93f40f1466ea21327551787845ac8b3ec0a16d6302538`.
Kopia konfiguracji, projektów i pięciu plików integracji jest w
`dist/ha3d-devices/local72/ha-before/`. Pakiet testowy HA to `ha3d_hvac_test.yaml`.

`python dist/ha3d-devices/local72/deploy.py rollback` przywraca pliki local.71.
Następnie trzeba ponownie uruchomić HA Core. Cofnięcie zachowuje projekty,
pliki modeli i pomocniki. W local.71 oba modele wyświetlają się statycznie.
