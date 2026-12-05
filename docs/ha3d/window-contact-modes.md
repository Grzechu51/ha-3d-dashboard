# Asset Library 2C — wybór rozwarcia albo uchyłu

Wersja `0.3.0-beta.28-local.59`, gałąź `codex/ha3d-covers-2b`, baza
`47bbf6d5`. Źródła pozostają lokalne, bez push/PR/Actions/release.

W **Edit → Home Assistant** przypisz `binary_sensor` klasy `window` albo
`opening` do pojedynczego okna **Casement**. **Show open contact as** wybiera
**Turn** (rozwarcie, 0–90°) albo **Tilt** (uchył, 0–60°). Suwak
**Model opening angle** ustawia kąt reprezentujący stan Open.
Tryb i kąt zapisują się w przypisaniu HA, osobno dla każdego modelu.
Starsze przypisania zachowują dotychczasowe rozwarcie.

To jawny wybór wizualizacji: pojedynczy kontaktron nie rozróżnia rozwarcia
i uchyłu. Nie dodano automatycznego rozpoznawania trybu ani osobnej rodziny
geometrii. Oba tryby korzystają z tego samego skrzydła, materiałów i wymiarów.
Rozwarcie respektuje stronę zawiasu; uchył obraca skrzydło wokół dolnej krawędzi.
Wariant French pozostaje poza zakresem.

Przy `unknown` lub `unavailable` model utrzymuje ostatnią pozycję.
Przed pierwszym znanym odczytem pokazuje pozycję autorską. Usunięcie
przypisania przywraca tę pozycję bez zmiany geometrii zapisanej w projekcie.
Kompilator 11 dodaje klip uchyłu i odtwarza starsze artefakty Dashboardu.

## Odbiór na HA — 2026-11-18

Projekt **HA3D TEST - Rozwarcie i uchyl 2C**, ID `f36bc90803f2e279`, rewizja 10.
Dwa modele mają przypisania do izolowanej encji `binary_sensor.ha3d_test_tilt_turn`:
`window_turn` — rozwarcie 45°, `window_tilt` — uchył 12°.

- Edit: oba tryby i kąty, przełączenie Turn → Tilt na tym samym oknie,
  przywrócenie pozycji autorskiej po Remove i ponowne przypisanie.
- Dashboard: otwarcie, zamknięcie, unavailable z utrzymaniem pozycji,
  odzyskanie odczytu i pełne odświeżenie. Powrót do Edit zachowuje Tilt i 12°.
- Konsola bez błędów. 442 pliki instalacji zgodne z ZIP; 13 wcześniejszych
  projektów zgodne z aktualną kopią sprzed wdrożenia.
- 41 testów Bun / 186 asercji oraz 18 testów Python: PASS.
  Testy geometrii obejmują oba zawiasy, stałą dolną krawędź i zgodność
  klipu PlayCanvas z pozycją Edit z tolerancją poniżej 0,5 mm w testowym modelu.
- Zakresowy TypeScript, build pakietu viewer, Biome i cztery bundle/ZIP: PASS.
  Rozszerzenie kontroli TypeScript na cały entrypoint kompilatora ujawnia
  zastane błędy `SelectionPath`, typowania węzłów oraz zależności `packages/nodes`;
  nie jest to pełny czysty check całego repozytorium.
- Konfiguracja HA sprawdzona przed restartem Core. Sterowano wyłącznie
  nowymi pomocnikami testowymi, bez fizycznych urządzeń.

Dowody lokalne: `dist/ha3d-contacts/local59/edit-final.jpg`,
`edit-turn-tilt-front.jpg`, `dashboard-unavailable.jpg` i `dashboard-closed-front.jpg`.

## Paczka i rollback

Paczka `dist/ha_3d_dashboard-v0.3.0-beta.28-local.59.zip`, SHA256:
`7809340c9fc851a6f70b3f611d891dac2e4fa04cbf9eb1bd91d7cbdaffa45ae0`.
Build ID: `942dd2270b747c31e65b1fb40f5743d2b80db063a7f5479d7a37af713d4da36f`.

Świeża kopia projektów, konfiguracji i sześciu zmienionych plików integracji:
`dist/ha3d-contacts/local59/ha-before/`.
`python dist/ha3d-contacts/local59/deploy.py rollback` przywraca runtime local.58;
potem uruchom ponownie HA Core. Skrypt zachowuje projekty i pomocniki.
Starszy runtime nie obsługuje ustawienia Tilt i pokazuje dotychczasowe rozwarcie.

Następny zakres: furtka i uzupełnienie odbioru 2C. Etapy 2D–2E pozostają PLANNED.
