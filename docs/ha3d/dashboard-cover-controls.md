# Etap 3 — sterowanie osłonami w Dashboardzie

Wersja `0.3.0-beta.28-local.75` z 2026-11-23. Źródła są w drzewie roboczym
gałęzi `codex/ha3d-covers-2b`, baza `47bbf6d5`.

Po zaznaczeniu rolety, bramy lub żaluzji w Dashboardzie przycisk
**Cover controls** otwiera kartę HA3D. **More info** otwiera natywną kartę HA.

- Osłona bez odczytu położenia pokazuje raportowany stan i obsługiwane
  przyciski otwarcia, zamknięcia i zatrzymania.
- Żaluzja sterowana samym tiltem udostępnia przyciski lameli i ich suwak,
  jeśli HA raportuje procent wychylenia i pozwala go ustawić.
- Suwak położenia wymaga aktualnego odczytu i funkcji ustawiania pozycji.
  Odczyt urządzenia tylko do odczytu pozostaje widoczny w nagłówku.
- W stanie `unknown`, `unavailable` albo przy braku encji karta pokazuje
  stan bez kontrolek. Dashboard i Edit sprawdzają stan ponownie przed
  wysłaniem polecenia. [Kontrakt encji cover](https://contributors.home-assistant.io/core/entities/cover/)

## Odbiór na Home Assistant

W nowym projekcie **HA3D TEST - Sterowanie oslonami 3** (`6579e6b9e1a92a2f`,
rewizja 3) przypisano dwie osłony z wcześniej zainstalowanego pakietu
testowego. Roleta bez pozycji oferowała **Close**, **Stop** i **Open**.
Potwierdzono otwarcie i zamknięcie, wywołano też Stop. Żaluzja oferowała
trzy przyciski tilt i jeden suwak. Zmiana z 100% na 50% dotarła do HA,
została pokazana w karcie i utrzymała się po odświeżeniu projektu.
Przy utracie dostępności otwarta karta pokazała `unavailable` bez przycisków
sterowania i suwaka. Po powrocie odczytu karta ponownie pokazała 50%.

W istniejącym projekcie testowym bramy potwierdzono zmianę pozycji z 0% na
10% w karcie HA3D i zamknięcie bramy. Sprawdzono dostępność natywnego okna
HA i zamknięcie karty HA3D klawiszem Escape. Po odbiorze przywrócono wyjściowy
stan wszystkich trzech encji testowych.

Przeszło 56 testów Bun i 15 087 asercji, zakresowy TypeScript, Biome, cztery
pakiety frontendowe, ZIP i walidacja konfiguracji HA. Po restarcie
zweryfikowano 497 plików instalacji i zgodność wszystkich dziewięciu
wcześniejszych projektów z kopią sprzed wdrożenia.

## Paczka i cofnięcie wdrożenia

Paczka `dist/ha_3d_dashboard-v0.3.0-beta.28-local.75.zip` ma SHA256
`97a40f1c8bbbaa67b0b6522754956ff9aca9ad30b19ff94ea81c7da33c784f67`.
Build ID `56f0d5e156b78c79d4900e495157a3081c2a7e866e65f0c82c255a39590ae189`.
Świeża kopia konfiguracji, projektów i sześciu zmienionych plików integracji
jest w `dist/ha3d-devices/local75/ha-before/`.

`python dist/ha3d-devices/local75/deploy.py rollback` przywraca pliki local.74.
Następnie trzeba ponownie uruchomić HA Core. Cofnięcie zachowuje projekty i
testowe encje.
