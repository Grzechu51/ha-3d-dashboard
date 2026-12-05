# Etap 3 — stan pracy termostatu

Wersja `0.3.0-beta.28-local.78` z 2026-11-24. Źródła są w drzewie roboczym
gałęzi `codex/ha3d-covers-2b`, baza `47bbf6d5`. Bez publikacji i CI.

**Wall Thermostat** pokazuje bieżące działanie i temperaturę obok siebie
na etykiecie Dashboardu i w **Edit → Home Assistant**. Rozpoznane działanie
pochodzi z `hvac_action`, wspólnego z wizualizacją klimatyzatora. Przy braku
tego atrybutu etykieta podaje ustawiony tryb, np. `Mode · Heat`. Przy `Unknown`
lub `Unavailable` odczyt temperatury i nastawy znika, a Edit ukrywa sterowanie.
[Dokumentacja encji climate](https://contributors.home-assistant.io/core/entities/climate/#hvac-actions)

## Odbiór na Home Assistant

Projekt **HA3D TEST - Praca termostatu 3** (`6759c343c3b6722f`, rewizja 2)
powstał z kopii sceny testowej local.64. W projekcie przypisano izolowaną encję
`climate.ha3d_test_termostat_2d` i potwierdzono jej zapis w magazynie HA.
W Edit i Dashboardzie odczytano `Heating · 21.5 °C` przy zadanych 22°C oraz
`Idle · 21.5 °C` po obniżeniu nastawy do 20°C, przy zachowanym trybie `heat`.
Potwierdzono odczyt grzania po pełnym odświeżeniu, stany `Unavailable` i `Unknown`
oraz ukrycie kontrolek w Edit przy niedostępności. Przywrócono tryb `off` i nastawę
22°C. Potwierdzono także wyłączenie pomocnika zapotrzebowania na grzanie.
Odbiór wykonano na wirtualnym termostacie i w przeglądarce Codex.

Przeszło 56 testów Bun i 1989 asercji, zakresowy TypeScript, Biome, cztery
pakiety frontendowe i ZIP. Konfiguracja HA przeszła walidację. Po restarcie
Core potwierdzono zgodność 497 plików instalacji oraz pięciu wcześniejszych
projektów i konfiguracji ze świeżą kopią.

## Paczka i cofnięcie wdrożenia

Paczka `dist/ha_3d_dashboard-v0.3.0-beta.28-local.78.zip` ma SHA256
`27cddca0a45ac1ebfa04c4de73675b8ee3f297fb483110ca60fd85bfe658d07f`.
Build ID `9b508e99db7f1043221296136fea5c3933dcf750ed975245571244131fdcc0f8`.
Świeża kopia konfiguracji, projektów i pięciu zmienionych plików jest w
`dist/ha3d-devices/local78/ha-before/`. Pliki rollbacku sprawdzono względem paczki
local.77.

`python dist/ha3d-devices/local78/deploy.py rollback` przywraca pliki local.77.
Następnie trzeba ponownie uruchomić HA Core. Projekty pozostają w magazynie HA.
