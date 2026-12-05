# Etap 3 — nawiew i zasięg zraszania

Wersja `0.3.0-beta.28-local.76` z 2026-11-24. Źródła są na gałęzi
`codex/ha3d-covers-2b`, baza `47bbf6d5`.

Po zaznaczeniu zraszacza **Edit → Home Assistant → Sprinkler spray →
Spray distance (m)** pozwala ustawić od 0,5 m do 20 m z krokiem 0,1 m przy
standardowej skali modelu. Wcześniejsze projekty startują od 1,7 m.
Ustawienie zapisuje się osobno dla każdego modelu obok sektora i prędkości.
Krople nadal zachowują kierunek dyszy z chwili wypływu i spadają po łuku.

Klimatyzator pokazuje niebieski strumień podczas chłodzenia, ciepły podczas
grzania i neutralny podczas pozostałych potwierdzonych trybów nawiewu.
Wentylator podłogowy i rekuperator pokazują strugi o prędkości i długości
zależnych od zgłaszanej mocy wentylacji. Efekty znikają po wyłączeniu,
utracie stanu lub ukryciu urządzenia. Edit i Dashboard korzystają z tego
samego przebiegu animacji.

## Odbiór na Home Assistant

W projekcie **HA3D TEST - Zasieg zraszania 3** (`de494f3204db5cf1`, rewizja 5)
porównano strumień o stałym kierunku i zasięgu 6 m ze strumieniem o sektorze
120° i zasięgu 1,7 m. W Edit zapisano 6 m z panelu, a w Dashboardzie
potwierdzono oba strumienie po odświeżeniu i ich zanik po wyłączeniu strefy.
Zapisane 6 m potwierdzono także w magazynie projektu.

W projekcie **HA3D TEST - Nawiew urzadzen 3** (`279e4af1ca8c07a9`, rewizja 4)
potwierdzono nawiew klimatyzatora, wentylatora i rekuperatora. Sprawdzono
chłodzenie i grzanie, wentylator na 75%, rekuperator na 40% i 100%,
odświeżenie Dashboardu oraz zanik efektów w stanie **Unavailable**.
Po próbie przywrócono dostępność, klimatyzator do Idle, rekuperator do
Stopped i zachowano odczyt testowego wentylatora 26% zastany przed próbą
utraty dostępności. Użyto wyłącznie encji testowych.

Przeszło 70 testów Bun i 538 asercji, zakresowy TypeScript, Biome, cztery
pakiety frontendowe, ZIP oraz walidacja konfiguracji HA. Zweryfikowano
497 plików instalacji i zgodność obu wcześniejszych projektów ze świeżą
kopią.

## Paczka i cofnięcie wdrożenia

Paczka `dist/ha_3d_dashboard-v0.3.0-beta.28-local.76.zip` ma SHA256
`9af207e34e9fc08962cd9da2a14f2026c8504365093ddfd6980c3361d4fb5d29`.
Build ID `e87be2a549201b8478e2dbf9dcaab99a806605d60731dcf0fd6570a919473277`.
Świeża kopia konfiguracji, projektów i pięciu zmienionych plików jest w
`dist/ha3d-devices/local76/ha-before/`.

`python dist/ha3d-devices/local76/deploy.py rollback` przywraca pliki local.75.
Następnie trzeba ponownie uruchomić HA Core. Ustawienia zasięgu pozostają
w projektach.
