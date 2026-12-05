# Asset Library 2C — bramy garażowe

Wersja `0.3.0-beta.28-local.58`, gałąź `codex/ha3d-covers-2b`, baza
`47bbf6d5`. Źródła checkpointu pozostają lokalne, bez push/PR/Actions/release.

W **Edit → Home Assistant** przypisz encję `cover` do modelu drzwi
**Garage Sectional** albo **Garage Tilt-Up**. Ruchome części wykorzystują
istniejącą geometrię bramy. Panel udostępnia **Open / Close / Stop / Position**
według możliwości encji i **Time ms** do wygładzania aktualizacji położenia.
Nie trzeba ustawiać osi ani przesunięcia całego modelu.

`current_position` oznacza 0 = zamknięte i 100 = otwarte. Bez pozycji
wykorzystywany jest znany stan `open` albo `closed`. `opening` i `closing`
bez procentów utrzymują ostatnią potwierdzoną pozycję. `unknown` i `unavailable`
ignorują stare atrybuty, utrzymują pozycję i blokują sterowanie. Przy pierwszym
nieznanym odczycie pokazywana jest pozycja autorska. Animacja nie zapisuje
stanu HA do geometrii projektu. Kompilator 10 odtwarza starsze artefakty
Dashboardu bez zmiany zapisanych projektów.

## Odbiór na Home Assistant — 2026-11-18

Projekt **HA3D TEST - Bramy garazowe 2C**, ID `d9f9143f57c3457a`, rewizja 3,
zawiera dwa modele przypisane przez UI do `cover.ha3d_test_garage`.
Jest to izolowana encja szablonowa z pomocnikami pozycji i dostępności.

- Edit: Open, Close, pozycja 50%, Stop oraz unavailable z utrzymaniem pozycji
  i wyłączonym sterowaniem.
- Dashboard: pozycje 0/50/100%, sterowanie z natywnego panelu HA, unavailable
  z utrzymaniem otwarcia i przywrócenie dostępności.
- Pełne odświeżenie: zapisane przypisania i oba modele na 50%; brak błędów konsoli.
- 50 testów / 203 asercje, zakresowy TypeScript, Biome i budowa ZIP: PASS.
- Konfiguracja HA sprawdzona przed restartem Core; 442 pliki instalacji zgodne.
  Wszystkie 12 wcześniejszych projektów zgodne z aktualną kopią sprzed wdrożenia.

Dowody lokalne znajdują się w `dist/ha3d-contacts/local58/`, m.in.
`dashboard-reload-50.jpg`, `dashboard-open.jpg`, `dashboard-closed.jpg`
i `edit-unavailable.jpg`. Pomocnik zmienia pozycję od razu; odbiór Stop
potwierdza obsługę usługi i zachowanie pozycji, bez testu fizycznego napędu.

## Paczka i cofnięcie wdrożenia

Paczka `dist/ha_3d_dashboard-v0.3.0-beta.28-local.58.zip` ma SHA256
`8a62e04771d324acaf4ce1fef702c07b3cbdb6eb7a618685a3c42371d6c20a1b`.
Build ID: `cdc8e6a5c9035485ba31ff4ccfd9a1a0e0194f144b69f27a36a543bfd737d4cd`.

Aktualna kopia projektów, konfiguracji i pięciu zmienionych plików integracji:
`dist/ha3d-contacts/local58/ha-before/`.
`python dist/ha3d-contacts/local58/deploy.py rollback` przywraca runtime
local.57; potem uruchom ponownie HA Core. Cofnięcie zachowuje projekty
i pomocniki testowe. Bramy po cofnięciu tracą nową animację HA.

Następny zakres 2C: wybór reprezentowanego trybu okna rozwierno-uchylnego,
bez wnioskowania o uchyle z pojedynczego kontaktronu. 2D–2E pozostają PLANNED.
