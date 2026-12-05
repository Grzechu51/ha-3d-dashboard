# Etapy 3–5 — sterowanie wentylatorami, przypisania i etykiety

Wersja `0.3.0-beta.28-local.79` z 2026-11-24. Źródła są w drzewie roboczym
gałęzi `codex/ha3d-covers-2b`, baza `47bbf6d5`. Bez publikacji i CI.

## Sterowanie i odczyty w Dashboardzie

W **Edit → Home Assistant** i karcie **Fan controls** w Dashboardzie suwak
**Fan speed** korzysta z liczby stopni zgłaszanej przez encję `fan`. **Set speed**
wysyła wybraną wartość po ponownym sprawdzeniu dostępności i możliwości encji.
Etykieta modelu odczytuje prędkość potwierdzoną przez HA. Pole jest dostępne dla
encji obsługujących `SET_SPEED` i raportujących prawidłowy stan.
[Kontrakt encji fan](https://contributors.home-assistant.io/core/entities/fan/#supported-features)

Etykieta obiektu z kilkoma przypisaniami, np. **Wall Touch Panel**, pokazuje dwa
odczyty. Przy większej liczbie pokazuje też liczbę pozostałych encji. Wszystkie
odczyty są w podpowiedzi, nazwie dostępnej i karcie wybranego urządzenia.

## Wybór encji w Edit

**Assign entity** ogranicza domeny do encji zgodnych z wybranym modelem. Filtr
domeny współpracuje z wyszukiwaniem nazwy i identyfikatora. Lista początkowo
renderuje 50 wyników. **Show more** dodaje po 50. Edytor oznacza zajęte
przypisania, a podmiana encji w tej samej domenie zachowuje ustawienia
przypisania, w tym akcje stuknięcia i przytrzymania.

## Aktualizacje etykiet

Test ze 128 podpiętymi obiektami zlicza ustawienia `aria-label` po inicjalizacji.
Zdarzenie niezwiązanej encji i aktualizacja samego czasu ostatniej zmiany dały
po 0 zapisów. Zmiana odczytu jednej encji dała 1 zapis. Test mierzy operacje
na etykietach, a pomiary czasu klatki i odbiór na urządzeniach mobilnych pozostają
osobnymi zadaniami.

## Odbiór na Home Assistant

Projekt **HA3D TEST - Nawiew i przypisania 3-5** (`c6f1f6dfe32d3544`, rewizja 7)
korzysta z istniejących izolowanych pomocników. W Edit potwierdzono 50 wyników,
rozwinięcie do 100, filtr domeny, stan **Bound** i zachowanie akcji **More info**
po podmianie encji wentylatora w obrębie domeny `fan`. Do panelu przypisano
oświetlenie i temperaturę. Dashboard potwierdził osobne odczyty On/Off i 21,5°C.

Wentylator przyjął 60% w Edit i 70% w karcie Dashboardu. W trakcie zmiany
suwaka Edit nadal pokazywał **Stopped** aż do zatwierdzenia. W otwartej karcie
sprawdzono utratę dostępności, zniknięcie suwaka i włącznika oraz powrót 70%.
Pełne odświeżenie Dashboardu zachowało trzy przypisania i potwierdziło bieżące
70%. Po próbie wentylator i oświetlenie wróciły do Off. W przeglądarce
Codex o szerokości 1280 px oba odczyty panelu były widoczne bez obcięcia wartości.

Przeszło 86 testów Bun i 615 asercji, zakresowy TypeScript, Biome, cztery paczki
frontendowe i ZIP. Konfiguracja HA przeszła walidację. Po restarcie porównano
497 plików instalacji oraz sześć wcześniejszych projektów i konfigurację
ze świeżą kopią. Potwierdzono trzy przypisania w magazynie projektu testowego.

## Paczka i cofnięcie wdrożenia

Paczka `dist/ha_3d_dashboard-v0.3.0-beta.28-local.79.zip` ma SHA256
`4f750929c3e1affd8f59bbd87da662b432d60ddca5df598e10d34cb32b1f58f0`.
Build ID `7bf5752585c5f54e07aab6aeb1e55101b6ba9f000e178f639b2be883c58f4dbb`.
Świeża kopia konfiguracji, projektów i sześciu zmienionych plików jest w
`dist/ha3d-devices/local79/ha-before/`. Pliki rollbacku sprawdzono względem
paczki local.78.

`python dist/ha3d-devices/local79/deploy.py rollback` przywraca pliki local.78.
Następnie trzeba ponownie uruchomić HA Core. Projekty pozostają w magazynie HA.
