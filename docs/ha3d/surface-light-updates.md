# Etap 5 — aktualizacje doświetlenia powierzchni

Wersja `0.3.0-beta.28-local.81` z 2026-11-24. Źródła są w drzewie roboczym
gałęzi `codex/ha3d-covers-2b`, baza `47bbf6d5`. Bez publikacji i CI.

Zmiana stanu, jasności lub koloru lampy aktualizuje tylko bufory podłóg
i aktywnych ścian, na które wpływa ta lampa. Po wyłączeniu ostatniego
źródła na danej ścianie renderowanie jej nakładki zostaje wyłączone.
Światło przez okna oraz zmiany dnia i nocy nadal aktualizują swoje
powierzchnie. Nowy cache i przywrócenie kontekstu WebGL wymuszają ponowne
wgranie potrzebnych buforów. Format projektu i algorytm okluzji pozostają
bez zmian.

## Pomiary na 64 lampach

Scena syntetyczna obejmowała 16 pokojów 4 × 3,5 m, 64 ściany i 64 aktywne
źródła na dwóch kondygnacjach. Zmieniano jasność i kolor jednego źródła
przy pozostałych włączonych. Obie wersje używały tej samej przygotowanej
geometrii, wag i stanów. Porównane bufory widocznych powierzchni były
identyczne po zmianie lampy i po przejściu do nocy.

| Metryka aktualizacji jednej lampy | local.80 | local.81 |
| --- | ---: | ---: |
| Aktualizacje buforów kolorów | 80 | 5 |
| Rozmiar tablic kolorów przekazanych do warstwy renderującej | 1344 KiB | 84 KiB |
| Mediana obliczeń aktualizacji CPU | 3,18 ms | 0,19 ms |

Czas CPU to mediana 55 prób na wersję w Bun po 10 próbach rozgrzewkowych
na wersję. Wywołania warstwy GPU zastąpiono licznikami. Rozmiar tablic
oznacza dane wejściowe do aktualizacji kolorów, a nie pomiar transferu GPU.

Pierwsze przygotowanie cache mierzono osobno po jednej rozgrzewce i dziewięciu
próbach na wariant. Mediana wyniosła **138 ms** dla samych podłóg oraz **427 ms**
z podłogami i ścianami. Wariant ze ścianami wykonał 368 408 testów promieni
i przygotował 2,39 MiB buforów przekazywanych z workera. Local.81 optymalizuje
aktualizacje po przygotowaniu cache, więc ten koszt pierwszego wczytania
pozostaje do pomiaru na urządzeniach o słabszym CPU.

## Odbiór na Home Assistant

Do **HA3D TEST - Aktualizacje swiatla** (`15ecf3bb0d711a63`, rewizja 3)
zaimportowano dwie strefy z modelami **Floor Lamp**. W Edit przypisano
`light.ha3d_test_wall_lamp` oraz `light.ha3d_test_surface_lamp_b`. Druga encja
korzysta z izolowanego pomocnika w `packages/ha3d_surface_update_test.yaml`.
Oba przypisania potwierdzono po pełnym odświeżeniu i w zapisie projektu.

W Dashboardzie przy 1280 × 720 i jakości Medium liczba aktywnych powierzchni
ścian przebiegła **0 → 2 → 4 → 2 → 0**, a liczba wywołań rysowania
**26 → 28 → 30 → 28 → 26**. Kolejne włączenia przesłały po trzy bufory
kolorów, a wyłączenia po jednym. Każda lampa zmieniała tylko swój obszar.
P95 czasu klatki w tym cyklu wynosiło 8,1 ms, generacja cache pozostała na 1.
Nowy wiersz **Surface color uploads** pokazuje liczbę buforów ostatniej operacji,
która wysłała kolory, oraz sumę od uruchomienia Dashboardu.

Przy 412 × 844 w przeglądarce Codex na Windows przełączono lampę B i odczytano
diagnostykę. Otwarty panel ustawień zasłania większość sceny przy tej szerokości.
Pomiar na fizycznym telefonie lub tablecie pozostaje otwarty. Po próbach obie
lampy testowe pozostawiono wyłączone.

Przeszło 111 testów Bun i 4347 asercji, zakresowy TypeScript, Biome, cztery
kompilacje frontendowe i weryfikacja ZIP. Walidacja konfiguracji HA zakończyła
się sukcesem. Po restarcie Core zweryfikowano **497 plików instalacji**, wszystkie
osiem wcześniejszych projektów, konfigurację i oba pakiety testowe.

## Paczka i cofnięcie wdrożenia

Paczka `dist/ha_3d_dashboard-v0.3.0-beta.28-local.81.zip` ma SHA256
`3f8b746e4490a87407ba60a14fdd10a27425f5aa9afa3197e8bae9f148d12cda`.
Build ID `3d92092a56ad64215e6d5002eb84700e4776cd438a48fddba9a010e30b08f955`.
Kopia aktualnych projektów, konfiguracji oraz pięciu zmienionych plików jest
w `dist/ha3d-devices/local81/ha-before/`. Zgodność pięciu plików cofnięcia
potwierdzono względem ZIP local.80.

`python dist/ha3d-devices/local81/deploy.py rollback` przywraca pliki local.80.
Po cofnięciu potrzebny jest restart HA Core. Polecenie pozostawia aktualne
projekty i pomocniki w Home Assistant.
