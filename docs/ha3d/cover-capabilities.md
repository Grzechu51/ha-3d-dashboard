# Asset Library 2B — brak pozycji i sam tilt, local.49, 2026-10-26

Branch: `codex/ha3d-covers-2b`, baza `c315dcbc`. Etap 2B pozostaje IN PROGRESS.
Checkpoint naprawia podnoszenie żaluzji z samym tilt i domyka odbiór osłon bez
raportowanej pozycji na rzeczywistym HA. Nie dodaje modelu ani nowego panelu UI.

## Poprawka

Dotychczas `CoverAnimation` interpretował `open` jako pełne podniesienie także
dla encji udostępniającej wyłącznie sterowanie lamelami. Żaluzja znikała pod kasetą,
mimo że HA nie raportował wysokości i nie pozwalał jej zmieniać.

Animacja korzysta teraz ze wspólnego `resolveHomeAssistantCoverOpenFraction`.
Gdy `supported_features` zawiera funkcje tilt (maska 240), ale żadnej funkcji
podnoszenia (maska 15), samo `open/closed` nie ustala wysokości. Początkowa poza
pozostaje opuszczona, a raportowany `current_tilt_position` obraca wyłącznie lamele.
Rzeczywisty `current_position`, jeżeli jest obecny, nadal ma pierwszeństwo, także
przy sterowaniu tylko do odczytu. Pozostałe encje zachowują istniejące odwzorowanie
znanych stanów krańcowych; opening/closing bez pozycji nie przewiduje postępu.

Wspólny resolver obsługuje ruch części w Edit/Dashboard i wcześniejszy ruch
całego przypisanego obiektu. Schemat, modele, materiały i compiler version 5
pozostają bez zmian. Aktywny panel HA już pokazywał tylko raportowane procenty
i kontrolki zgodne z funkcjami encji; nie wymagał zmiany.

## Weryfikacja źródeł

**36 testów / 15 968 asercji / 0 fail**, sześć plików. Nowe testy odtwarzają
błędne podnoszenie, sprawdzają maski funkcji, pierwszeństwo rzeczywistej pozycji,
zamrożenie przy unavailable i obie rzeczywiste żaluzje GLB w Three/PlayCanvas.
Dolna belka i wysokości lameli pozostają autorskie przy stanach open/closed
i tilt 0/50/100%. Dotychczasowe testy pięciu modeli, szerokości, zasłony i bindingów
nadal przechodzą.

Zakresowy TypeScript: 0 błędów na bazie i w bieżących źródłach. Biome, cztery
bundle oraz walidacja ZIP: PASS. Pozostały zastane uwagi Bun `directory mismatch`
i JSX w rendererze wymiarów. Nie uruchamiano CI ani benchmarków oświetlenia.

## Encje testowe na HA

[`covers-capabilities-test-package.yaml`](examples/covers-capabilities-test-package.yaml)
zainstalowano jako `/config/packages/ha3d_covers_capabilities_test.yaml`.
Wykorzystuje istniejącą integrację MQTT i wyłącznie tematy
`ha3d/test/capabilities/…`, z lokalną pętlą komenda → raport, bez tematów urządzeń.
Konfiguracja opiera się na [oficjalnym kontrakcie MQTT cover](https://www.home-assistant.io/integrations/cover.mqtt/).

| Encja | Faktycznie raportowane funkcje i atrybuty |
|---|---|
| `cover.ha3d_test_cover_state_only` | Open/Close/Stop, `supported_features: 11`, bez pozycji i tilt |
| `cover.ha3d_test_cover_tilt_only` | tylko tilt, `supported_features: 240`, `current_tilt_position`, bez pozycji |

Brak `current_position` potwierdzono w narzędziu Stany HA dla obu encji.
`script.ha3d_test_cover_capabilities_init` ustawia retained: roleta closed,
żaluzja open/tilt 100 i dostępność online. Te wartości wracają po ponownym
połączeniu MQTT; późniejsze komendy nie są retained. Skrypt `…_state` raportuje
open/closed/opening/closing dla wskazanej encji; `…_availability` steruje wyłącznie
ich wspólną dostępnością. Do testów nie trzeba zmieniać stanu urządzeń fizycznych.

Nie potwierdzono zerowania stanu przez payload `None` w tej instalacji HA,
więc selektor testowy go nie oferuje. `unknown` pozostaje sprawdzony testami
źródeł, a na rzeczywistym HA sprawdzono `unavailable`.

## Odbiór w przeglądarce

Po świeżym backupie, instalacji, poprawnej kontroli konfiguracji i restarcie Core
panel ładuje local.49. Osobny projekt **HA3D TEST - Brak pozycji i tilt 2B**,
`dda431111cc9591c`, rev 3, powstał przez import walidowanej sceny testowej;
obie encje przypisano przez UI. Nie jest to ponowny odbiór montażu z katalogu.

- Roleta: Open/Close/Stop; etykieta znanego stanu bez suwaka i procentu pozycji.
  Opening od closed pozostawia model opuszczony; closing od open pozostawia
  go podniesiony aż do raportu stanu krańcowego. Testowy Stop zachowuje raport
  closed; nie udaje pomiaru położenia w trakcie ruchu.
- Żaluzja: tilt 0/50/100%, dolna belka stale na tej samej wysokości; także przy
  osobno raportowanym open/closed. Brak suwaka pozycji, przyciski podnoszenia
  wyłączone. Procent dotyczy wyłącznie raportowanego tilt.
- Unavailable: poza zamrożona, brak suwaków/starych procentów i wyłączone
  sterowanie. Przywrócenie dostępności ponownie pokazuje raportowany tilt.
- Dashboard po pełnym reloadzie: te same modele i dwa bindingi, prawidłowe
  etykiety stanów. Natywny panel HA z kliknięcia etykiety udostępnia tylko tilt;
  potwierdzono zmianę 0 → 50%. Końcowy stan: roleta closed, żaluzja open/tilt 50%.
  Przywrócono Auto i wyłączono testowe etykiety; projekt pozostaje otwarty.

Po końcowym reloadzie nie wystąpiły błędy konsoli. Pozostały znane ostrzeżenia
Three, eksportera i lit z zewnętrznej karty. Log zachowuje też ogólne wpisy
`Object` sprzed końcowego reloadu. Artefakt Dashboardu zawiera manifest
compiler version 5 i `scene.glb`.

Wszystkie **440 plików instalacji** zgodne z ZIP, w tym 84 ikony przez HTTP.
Sześć wcześniejszych projektów pozostaje bajtowo niezmienionych względem świeżej
kopii: rewizje **257/278/3/10/25/13**. Główna konfiguracja oraz trzy wcześniejsze
pakiety pomocników bez zmian. Nie wywoływano usług urządzeń fizycznych.

## Paczka i rollback

Paczka: `dist/ha_3d_dashboard-v0.3.0-beta.28-local.49.zip`, **26 285 159 B**.
SHA256: `a11f49b3394dcef47bff5d04d5afdd6569cb3950c0380d4b8b4a5e6ead4e44db`.
Build ID: `28a901fc0de5c25dd97cec538f93b46d35353b62ccd596f0f53674b28ee9a601`.

Lokalne dowody i prywatne kopie: ignorowane `dist/ha3d-covers/local49/`.
Backup `ha-before/` zawiera wszystkie 440 plików odebranej local.48,
zweryfikowanych względem poprzedniej paczki. Powrót samego runtime:
`python dist/ha3d-covers/local49/deploy-ha49.py rollback`, następnie restart Core.
Skrypt zachowuje bieżące projekty, konfigurację i pomocniki; nie przywraca starego
magazynu scen. Local.48 przywraca również znany błąd podnoszenia encji tilt-only.

Do dalszego 2B: feedback właściciela, opcjonalna firana, pozostałe strony montażu
i rzeczywiste urządzenia mobilne. Nie jest to zamknięcie całego 2B; 2C–2E pozostają
PLANNED. Bez push, PR, Actions i release. Beta lock, licencja ewaluacyjna oraz
noty Pascal/third-party pozostają zachowane.
