# Etapy 3 i 5 — doświetlanie ścian

Wersja `0.3.0-beta.28-local.80` z 2026-11-24. Źródła są w drzewie roboczym
gałęzi `codex/ha3d-covers-2b`, baza `47bbf6d5`. Bez publikacji i CI.

## Reakcja na stan lampy

Dashboard V2 rozjaśnia pionowe powierzchnie ścian po stronie źródła. Siła
efektu zależy od zasięgu, kąta padania i widoczności źródła. Przegrody zasłaniają
światło, a próbki są ograniczone do właściwej kondygnacji. Ściany korzystają
z tej samej ścieżki przygotowania geometrii i testów widoczności co podłoga.
Włączenie lampy zmienia intensywność przygotowanych powierzchni. Ściany,
na których nie działa żadne aktywne źródło, pomijają dodatkowe rysowanie.
Format projektu i liczba źródeł GPU pozostają bez zmian.

Dokumentacja Homescape opisuje wspólny shader z limitem 24 świateł oraz
ograniczanie wpływu do pomieszczenia. HA3D wykorzystuje istniejący cache
i testy widoczności w statycznej geometrii. Porównanie dotyczyło mechanizmów
opisanych w dokumentacji. Bezpośrednie porównanie wyglądu tej samej sceny
pozostaje do zrobienia. [Dokumentacja renderera Homescape](https://github.com/muratozturkdev/homescape/blob/main/CLAUDE.md#L426)

## Pomiary

Test syntetyczny używał tej samej podłogi 4 × 3 m, dwóch ścian, jednej lampy
i tych samych przeszkód. Zmieniano wyłącznie udział ścian jako odbiorników.
Po 12 próbach rozgrzewkowych zmierzono 30 prób na wariant w naprzemiennej kolejności.

| Metryka | Podłoga | Podłoga i ściany |
| --- | ---: | ---: |
| Mediana przygotowania cache | 4,05 ms | 7,18 ms |
| Nakładki powierzchni | 1 | 3 |
| Testy promieni widoczności | 965 | 2089 |
| Dane buforów do przekazania z workera | 30 KiB | 54 KiB |
| Niezerowe próbki ścian | 0 | 768 |

Podłoga miała 648 niezerowych próbek o identycznych wagach w obu wariantach.

W projekcie testowym w Home Assistant, przy jakości Medium i niezmienionym
kadrze 1280 × 720, **Diagnostics** pokazało **15 → 17 → 15 draw calli**
w cyklu Off → On → Off. Liczba aktywnych powierzchni ścian zmieniła się
**0 → 2 → 0** z dwóch przygotowanych. W każdym odczycie P95 wynosiło 8,1 ms,
a generacja cache pozostała na 1. Są to odczyty z jednej małej sceny
w przeglądarce Codex na Windows. Pomiar większej instalacji i odbiór mobilny
pozostają otwarte.

## Odbiór na Home Assistant

W projekcie **HA3D TEST - Swiatlo scian 3-5** (`1be4b0f10091bd93`, rewizja 7)
wstawiono z katalogu **Floor Lamp** w Edit 3D i przypisano
`light.ha3d_test_wall_lamp`. W Dashboardzie włączono i wyłączono światło,
potwierdzając rozjaśnienie podłogi i dwóch powierzchni ścian po stronie lampy
oraz powrót do stanu Off. Przypisanie i ścieżkę modelu potwierdzono w zapisie
projektu. Lampa korzysta z odizolowanego pomocnika w
`packages/ha3d_wall_response_test.yaml` i pozostała wyłączona po próbie.

Przeszło 40 testów Bun i 4016 asercji, zakresowy TypeScript, Biome, budowa
czterech paczek frontendowych i ZIP. Konfiguracja HA przeszła walidację.
Po restarcie zweryfikowano 497 plików instalacji, siedem wcześniejszych
projektów i konfigurację względem świeżej kopii oraz zawartość pakietu testowego.

## Paczka i cofnięcie wdrożenia

Paczka `dist/ha_3d_dashboard-v0.3.0-beta.28-local.80.zip` ma SHA256
`f8263173a0c590415e7c67a5f54a3514a963cbe735f783a8ae6d58b7f4c5ccb5`.
Build ID `b799b190642f14143dffe57158a582006a39b664084d9b462b960fd3a49e8455`.
Świeża kopia projektów, konfiguracji i sześciu zmienionych plików znajduje się
w `dist/ha3d-devices/local80/ha-before/`. Sześć plików rollbacku porównano
z paczką local.79.

`python dist/ha3d-devices/local80/deploy.py rollback` przywraca pliki local.79.
Następnie trzeba ponownie uruchomić HA Core. Polecenie pozostawia aktualne
projekty i pakiet testowy w Home Assistant.
