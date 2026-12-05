# Asset Library 2C — furtka i regulacja kąta drzwi

Wersja `0.3.0-beta.28-local.60`, gałąź `codex/ha3d-covers-2b`, baza
`47bbf6d5`. Źródła pozostają lokalne, bez commit/push/PR/Actions/release.
Checkpoint zachowuje wcześniejsze niezacommitowane źródła local.53–59.

## Użycie

W **Items → Outdoor** wybierz **Wicket Gate** i ustaw model na podłożu
w przygotowanym przejściu. Autorski GLB ma wymiary 1,2 × 1,6 × 0,16 m,
288 trójkątów, UV w skali metrów i osobne sloty **Body** oraz **Panel**.
Painting zmienia słupki i skrzydło niezależnie; okucia zachowują swój materiał.
Model korzysta ze standardowych transformacji i zapisu `ItemNode.asset`.
Pochodzenie i licencję opisuje `apps/editor/public/ha3d-assets/v1/gate-provenance.json`.

W **Edit → Home Assistant** przypisz do furtki `binary_sensor` klasy `door`
albo `opening`. **Model opening angle** ustawia rozwarcie 0–90°, domyślnie 30°.
Ten sam suwak jest dostępny dla istniejących jednoskrzydłowych drzwi rozwiernych
z kontaktronem klasy `door`. Każde przypisanie przechowuje własny kąt, także 0°.
Drzwi zachowują stronę zawiasu i kierunek otwierania z parametrów modelu.

Furtka obraca tylko skrzydło wokół lewego zawiasu; słupki pozostają nieruchome.
Nie wycina automatycznie przejścia w ogrodzeniu i nie ma osobnego selektora
strony zawiasu. Obrót całego modelu pozwala dopasować orientację do sceny.
Kontaktron opisuje otwarte/zamknięte; nie steruje zamkiem ani siłownikiem.
Nie dodano obsługi furtki jako `cover`.

Przy `unknown` albo `unavailable` zachowywana jest ostatnia znana pozycja,
a stan pozostaje nieznany. Bez pierwszego znanego odczytu furtka jest zamknięta.
Kompilator 12 dodaje klip ruchu do eksportu i odtwarza starsze artefakty
Dashboardu bez migracji zapisanych projektów. Edit i Dashboard korzystają
z tego samego kontraktu ruchu; próbki obrotu uwzględniają interpolację klipu.

## Odbiór na rzeczywistym HA — 2026-11-18

Projekt **HA3D TEST - Furtka i kat drzwi 2C**, ID `f262043cb6a9d968`, rewizja 13.
Model furtki dodano z katalogu przez przeglądarkę Codex, bez dopisywania go
do JSON projektu. Przypisania do izolowanego `binary_sensor.ha3d_test_wicket_gate`:

- `item_33l9hy35ii7c2632`: furtka, końcowy kąt 90°, Panel w kolorze Terracotta.
- `door_angle`: drzwi z prawym zawiasem i otwieraniem na zewnątrz, kąt 18°.

Sprawdzono kąty furtki 0/45/90° przy stanie Open, osobny kąt drzwi,
otwarcie i zamknięcie z HA, nieruchome słupki, Painting panelu,
Dashboard, utratę odczytu z utrzymaniem pozycji oraz odzyskanie stanu.
Pełne odświeżenie zachowuje malowanie i oba przypisania; powrót do Edit
potwierdza zapisany kąt. Końcowy odczyt magazynu potwierdza 90°/18° i slot panelu.
Nie wykonywano nowego odbioru dotykowego ani kompletnego odbioru wszystkich
transformacji w 2D/3D. Furtka używa istniejącego montażu na podłożu.

- 44 testy Bun / 273 asercje: PASS. Obejmują geometrię GLB, katalog,
  trwałość ustawień, walidację i zgodność ruchu Three/PlayCanvas przy skali
  oraz obrocie; także utrzymanie pozycji bez odczytu i nieruchome słupki.
- 3 testy Python walidacji kąta/trybu okna oraz kąta drzwi: PASS.
- Zakresowy TypeScript, Biome, cztery bundle i ZIP: PASS.
  Nie jest to pełny czysty TypeScript całego repozytorium; zastane błędy
  szerszego entrypointu kompilatora opisuje checkpoint local.59.
- Kontrola konfiguracji HA przed restartem Core: PASS. Wersja local.60
  potwierdzona w działającym panelu. Konsola przeglądarki bez błędów.
- 445 plików instalacji zgodnych z paczką, w tym 84 ikony przez HTTP.
  Wszystkie 14 wcześniejszych projektów identyczne z aktualnym backupem.
  Główna konfiguracja HA bez zmian; sterowano tylko nowymi pomocnikami testowymi.

Dowody lokalne: `dist/ha3d-contacts/local60/edit-angle.jpg` i `dashboard.jpg`.
Testowy pakiet `ha3d_wicket_gate_test.yaml` zawiera jedynie dwa przełączniki
Open/Available oraz szablonowy kontaktron; nie wiąże fizycznych urządzeń.

## Paczka i rollback

Paczka `dist/ha_3d_dashboard-v0.3.0-beta.28-local.60.zip`, SHA256:
`3f06491d7f045b011247f6759a0f0694bde6c8a1fedc3f3c27219433ebb686a9`.
Build ID: `16cf17d0d4fc493d81b62e581dd79334e9e42819c78e99f37446f490552005a7`.

Świeża kopia projektów, konfiguracji i sześciu zmienionych plików integracji:
`dist/ha3d-contacts/local60/ha-before/`. Wdrożono sześć zmienionych plików
runtime oraz trzy nowe pliki modelu/miniatury/pochodzenia.
`python dist/ha3d-contacts/local60/deploy.py rollback` przywraca runtime local.59;
potem uruchom ponownie HA Core. Skrypt zachowuje projekty, pomocniki i nowe
pliki furtki. Starszy runtime pokaże furtkę statycznie i nie obsłuży nowego kąta drzwi.
Nigdy nie przywracać kopii magazynu projektów jako sposobu cofania runtime.

Następny zakres: końcowy odbiór wariantów i kierunków otwierania 2C,
w tym nieodebrany French. Etapy 2D–2E pozostają PLANNED.
