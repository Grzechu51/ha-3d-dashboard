# HA3D — automatyczne artefakty współdzielone w HA, local.30

2026-10-19. Kontynuacja local.29 (zgodny wygląd Edit i Dashboard). V2 pozostaje domyślnym interfejsem `/ha-3d`; ten etap domyka zapis pochodnych scen dla innych urządzeń.

## Zachowanie

- Po zapisie w Edit przejście do Dashboardu czeka na istniejący zapis sceny i konfiguracji HA. Brakujący lub nieaktualny GLB/manifest przygotowuje istniejący konwerter w przeglądarce. Nie zmieniono eksportera, modeli, materiałów ani prezentacji Soft Premium.
- Administrator automatycznie wysyła przygotowaną parę do HA, również gdy pochodzi ona z dotychczasowej pamięci IndexedDB. Kolejne otwarcie używa plików z serwera, bez konieczności konwersji na każdym urządzeniu. Zwykły użytkownik może czytać sceny i nadal przygotować własną kopię, ale nie zapisuje artefaktów na serwerze.
- Cache znajduje się w `/config/ha3d_v2_preview/<project-id>/generated.zip`. Jedno archiwum zawiera wyłącznie `manifest.json` i `scene.glb`. Zastępuje się je atomowo przez plik tymczasowy, flush/fsync i rename. Nie nadpisuje to ręcznie zainstalowanej pary ani dokumentu projektu. Cache przechowuje jedną ostatnią parę na projekt; po usunięciu projektu plik nie jest serwowany, ale jego fizyczne sprzątanie nie należy do tego etapu.
- Upload korzysta z istniejącej uwierzytelnionej trasy z dodatkowym sprawdzeniem administratora. HA sprawdza projekt, rewizję przed i po I/O, limity 2 MiB manifestu / 128 MiB GLB, hash, nagłówek GLB, osadzone zasoby i obecność obiektów. Frontend przed zapisem i przy odczycie dodatkowo waliduje pełną semantykę względem projektu i przypisań encji. Nie dodano publicznego katalogu scen.
- Serializacja zapisów cache zapobiega zastąpieniu nowszej ukończonej sceny przez starszy równoległy upload. Odczyt zawsze wymaga aktualnej rewizji projektu.
- Jeśli podczas przygotowania pojawi się nowsza rewizja, loader ponawia przygotowanie aktualnego zapisu (maksymalnie trzy próby). Ciągła edycja w innym kliencie kończy się czytelnym komunikatem z możliwością ponowienia.
- Niedostępny zapis cache nie blokuje gotowej sceny na bieżącym urządzeniu. `Settings → Update V2 scene` pokazuje przyczynę i `Reload V2` ponawia próbę; upload ma limit 20 s. Wyjście z Dashboardu anuluje oczekiwanie i nie uruchamia poprzedniej sceny po zmianie projektu.
- Brak migracji i zmian formatu projektu, rewizji, przypisań lub ustawień HA. Konwersja nadal wymaga otwarcia Dashboardu w przeglądarce; nie jest zadaniem renderującym działającym bez klienta na serwerze HA.

## Weryfikacja

- 12 testów loadera / 46 asercji: zapis pary, błędy uprawnień/sieci/serwera, anulowanie, odrzucenie uszkodzonego wyniku, zmiana rewizji, ograniczenie liczby prób i ponowienie po błędzie przygotowania.
- 16 testów backendu: prywatny odczyt, admin/non-admin, traversal, limity, błędne zasoby, atomowość po błędzie zapisu, nieaktualne rewizje i równoległe uploady. Wszystkie PASS.
- Lokalna kopia rzeczywistej sceny: Edit 18 → 19 ścian, zapis rev134 → rev135, Dashboard sam przygotował rev135; diagnostyka DOM `source=converted`, bez pozostawionego iframe. Audyt: 1 zapis lokalny, 0 usług HA, 0 błędów. Fixture celowo odrzuca upload HTTP404; nie zablokowało to otwarcia sceny.
- Rzeczywisty HA: local.30 i Build ID potwierdzone w DOM. Istniejący projekt: dotychczasowa kopia IndexedDB → automatyczny zapis `generated.zip` (3 690 451 B) → reload → `Scene source: installed`, bez iframe i bez ponownej konwersji. To dowód odczytu z HA; nie wykonywano osobnego testu na fizycznym drugim urządzeniu.
- Magazyn projektów HA przed i po teście: identyczny SHA256 ; projekty zachowały rev132 i rev263. Nie wykonywano mutacji scen HA ani komend urządzeń. Przywrócono wybór projektu `layout_2026-10-04` i zachowano Auto.
- Biome czterech zmienionych plików, TypeScript loadera i adaptera PlayCanvas, build trzech bundli oraz whitespace źródeł: PASS. Pełny `git diff --check` zgłasza końcowe spacje w wygenerowanych stringach shaderów zależności; nie przerabiano tych bundli ręcznie. Szerszy TypeScript hosta/UI zgłasza błędy w niezmienionych plikach `packages/nodes/src/cabinet/run-ops.ts` i `shared/*-affordance.ts`; brak diagnostyk w zmienionych modułach. Nie deklaruje się zielonego pełnego typechecku repozytorium.

## Paczka i powrót

`dist/ha_3d_dashboard-v0.3.0-beta.28-local.30.zip`, 26 183 303 B, 400 wpisów.

- SHA256: `085257bec879518d74161531ffabfd0f8d89ee916c8d219a4fda7234a4b72100`.
- Build ID: `e4402973d5e81200d1ee30982e78b1de57f4a314344583417ab1423e30841c4a`.
- CRC, zgodność bundli, 84 ikony, licencje/beta lock, brak prywatnych scen w paczce, zachowanie 29 poprzednich ZIP-ów i niezmienione prywatne artefakty rev132: PASS.
- Osiem plików runtime wdrożono do HA po kopii i porównaniu SHA256; HA zrestartowano. Poprzednie pliki i magazyn projektów są wyłącznie lokalnie w ignorowanym `dist/ha3d-artifact-cache/local30/ha-installed-local29/`.
- Rollback tego etapu: przywrócić osiem plików runtime z tej kopii i zrestartować HA albo zainstalować zachowany ZIP local.29. Nie przywracać starego magazynu projektów. Local.29 pomija `generated.zip` i korzysta z dotychczasowego mechanizmu; nie wymaga to V1 ani zmiany projektu. W tej próbie nie przełączano ponownie działającego HA na local.29.
- Zrzuty: `dist/ha3d-artifact-cache/local30/`.

Bez push, PR, Actions i publikacji.
