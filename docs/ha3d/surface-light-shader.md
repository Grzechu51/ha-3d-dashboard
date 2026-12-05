# Światło lamp liczone w shaderze

Wersja `0.3.0-beta.28-local.85`. Wspólny renderer PlayCanvas dla Edit i Dashboardu.

## Zmiana

Worker pakuje powierzchnie zasłaniające światło w drzewo BVH i przygotowuje
listę potencjalnych źródeł dla każdej powierzchni. Shader dla każdego piksela
oblicza odległość, kąt padania, tłumienie i przecięcie promienia z geometrią.
Dla LED-a wybiera najbliższy punkt na całej łamanej. Podłoga w scenie bez
odsłoniętych okien oraz ściany korzystają z geometrii projektu. Światło z okien
korzysta z dotychczasowej siatki próbek. Zmiana stanu lampy przesyła jedną
teksturę stanu źródeł. Geometria i ścieżki trafiają na GPU przy przygotowaniu
sceny.

## Pomiar WebGL

Scena kontrolna ma ośmiometrową ścianę, dwa otwory drzwiowe i LED o kształcie L.
Z bufora WebGL odczytano 101 przekrojów. W local.84, przy jakości Medium,
50% jasności bez przeszkód pojawiało się 42–52 cm od ściany w pomiarze
interpolacji siatki. W local.85 ten próg osiągnięto w pierwszej próbce od
strony oświetlonej we wszystkich przekrojach. Osiem centymetrów za ścianą
wszystkie 101 próbek miało wartość 0. W obu punktach za zamkniętymi drzwiami
odczytano 0, a po usunięciu skrzydeł z geometrii testowej 97/255.
Sprawdzono także zapalenie drugiego ramienia LED, czerwony kolor, wyłączenie
źródła i ograniczenie sumy światła przy 100 nakładających się źródłach.

Testy Bun 342/342, zakresowy TypeScript, Biome i budowa czterech wejść
frontendowych zakończyły się poprawnie. Pomiar na fizycznym urządzeniu
mobilnym pozostaje otwarty.

## Wdrożenie i cofnięcie

Walidacja konfiguracji HA przeszła i ponownie uruchomiono Core. W projekcie
**HA3D TEST - Naroza LED i przypisania** o 00:00 potwierdzono światło
na styku ścian i podłogi oraz przy zamkniętych drzwiach w Dashboardzie
i Edit. LED można było wyłączyć niezależnie od lampy w narożniku.
Diagnostyka Dashboardu na tej scenie pokazała 6,2 ms P95 klatki, 3,4 ms
przygotowania cache w workerze i 1,1 ms instalacji. Po próbach przywrócono
oba testowe światła do Off i czas podglądu 12:00. Weryfikacja po restarcie
potwierdziła HTTP 200 workera, zgodność 497 plików z paczką i identyczną
zawartość wszystkich czterech zapisanych projektów.

Paczka `dist/ha_3d_dashboard-v0.3.0-beta.28-local.85.zip` zawiera 497 plików.
SHA256 `ed37306727a7f16132e125f7d11f793c7ad0f9e0e532de12a281c6227e2750b5`.
Build ID `22c34b51aca4834d2ff8e00bddb090eec86249b80ad77fc293dd80c5638ae794`.

Kopia projektów, konfiguracji i sześciu zmienionych plików integracji jest
w `dist/ha3d-devices/local85/ha-before/`. Cofnięcie wersji wykonuje
`python -B dist/ha3d-devices/local85/deploy.py rollback`, po czym trzeba
ponownie uruchomić HA Core. Skrypt cofa pliki integracji.
