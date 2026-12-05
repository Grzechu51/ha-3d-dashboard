# Asset Library 2C — oba skrzydła i kierunki otwierania

Wersja `0.3.0-beta.28-local.61`, gałąź `codex/ha3d-covers-2b`, baza `47bbf6d5`.
Zmiany local.53–61 są w drzewie roboczym. Wdrożenie dotyczy lokalnego HA.

Przegląd local.60 wykazał, że modele okna French oraz drzwi Double i French
mają gotowy ruch obu skrzydeł, lecz ich powiązania z kontaktronami były pomijane.
Local.61 używa istniejącej geometrii i klipów otwarcia. Kompilator 13 ponownie
przygotowuje Dashboard przy pierwszym otwarciu starszego artefaktu.

W **Edit → Home Assistant** przypisz `binary_sensor` klasy `window` albo
`opening` do okna French lub klasy `door` do drzwi Double i French.
**Model opening angle** ustawia rozwarcie 0–90° dla obu skrzydeł danego modelu.
Drzwi korzystają z kierunku **Inward / Outward** z właściwości modelu.
W oknie French dostępne jest rozwarcie. Turn/Tilt dotyczy pojedynczego Casement.
Jeśli użytkownik zmieni pojedyncze okno z zapisanym Tilt na French, obie sceny
zastosują rozwarcie z zapisanym kątem.

## Odbiór na Home Assistant — 2026-11-19

Osobny projekt **HA3D TEST - Dwa skrzydla i kierunki 2C**, ID
`f7fb8c44806e80e9`, rewizja 7. Zaimportowano syntetyczną geometrię, a wszystkie
przypisania i kąty ustawiono przez panel HA w edytorze.

| Model | Kierunek | Zapisany kąt |
| --- | --- | --- |
| Okno French | Oba skrzydła na bocznych zawiasach | 72° |
| Pojedyncze Casement | Prawy zawias | 54° |
| Drzwi Double | Do wewnątrz | 63° |
| Drzwi French | Na zewnątrz | 81° |

Wykorzystano istniejące `binary_sensor.ha3d_test_batch_window` oraz
`binary_sensor.ha3d_test_batch_door`. W Edit i Dashboardzie sprawdzono pozycje
otwarte i zamknięte. Po pełnym przeładowaniu Dashboard pokazał ponownie cztery
otwarte modele. Po utracie odczytu okna zachowały pozycję i pojawił się stan
„niedostępny”. Następnie przywrócono odczyt i zamknięto modele. Potwierdzono
zapis wszystkich czterech wartości w projekcie. Konsola bez błędów.

- 45 testów Bun i 287 asercji, zakresowy TypeScript, Biome i budowa ZIP przeszły.
- Kontrola konfiguracji HA i restart Core przeszły. 445 plików instalacji
  zgodnych z paczką. Wszystkie 15 wcześniejszych projektów zgodne ze świeżą kopią.
- Odbiór wykonano na pomocnikach testowych w przeglądarce Codex. Fizyczne
  urządzenia i ekran dotykowy poza zakresem tej próby.

Zrzuty są w `dist/ha3d-contacts/local61/` jako `edit-open.jpg`,
`dashboard-open.jpg`, `dashboard-unavailable.jpg` i `dashboard-closed.jpg`.

## Paczka i cofnięcie wdrożenia

Paczka `dist/ha_3d_dashboard-v0.3.0-beta.28-local.61.zip` ma SHA256
`aeed6dd5523d26cbb181dc02366934d12cb36cd3e6492cc1514e90599c70556c`.
Build ID `79c49f17f9b6c65e8fdd4b5474f5ac44e7809b0307ba3be8de40714aca33d33e`.
Kopia projektów, konfiguracji i pięciu zmienionych plików jest w
`dist/ha3d-contacts/local61/ha-before/`.

`python dist/ha3d-contacts/local61/deploy.py rollback` przywraca pliki local.60.
Potem trzeba uruchomić ponownie HA Core. Cofnięcie zachowuje projekty
i pomocniki. W local.60 modele dwuskrzydłowe wracają do pozycji autorskiej.

Ten checkpoint zamyka zaplanowane rodziny 2C, odebrane kolejno w local.53–61.
Folding i Garage Roll-Up pozostają poza odebraną obsługą HA. Rozpoczęcie 2D
wymaga decyzji właściciela zgodnie z zasadami kontynuacji repozytorium.
