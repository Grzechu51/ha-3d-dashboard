# Asset Library 2B — firana, montaż 2D/3D i wąski ekran

Wersja `0.3.0-beta.28-local.52`, odbiór 2026-11-13. Branch
`codex/ha3d-covers-2b`, baza `95cb9d19` (local.49).

## Zmiany

- **Sheer Curtain** w katalogu Items → Blinds & Shades. Dwie półprzezroczyste,
  plisowane połówki zbierają się po bokach nieruchomej szyny. Model ma
  2,4 × 2,4 × 0,16 m, osobne sloty `body` i `fabric` i korzysta ze wspólnego
  ruchu zasłon oraz dopasowania szerokości. Autorski GLB ma 1556 trójkątów,
  a domyślna tkanina ma krycie 30%. W bibliotece jest sześć modeli osłon.
- Plan 2D przekazuje stronę prostej ściany i współrzędne punktu do tej samej
  obsługi wstawiania obiektu ściennego, której używa widok 3D. Kliknięcie poza
  ścianą odrzuca wstawienie. Odbiór dotyczy ścian prostych.
- Mobilny panel właściwości korzysta z tego samego Shadow DOM i stylów co edytor
  osadzony w HA. Po otwarciu na wąskim ekranie panel pozostaje w obrębie widoku.

## Odbiór na Home Assistant

W projekcie **HA3D TEST - Montaz i firana 2B**, `a2051864c42844cd`, rev 23,
wstawiono z katalogu cztery rolety i żaluzje na ścianie w 3D. W planie 2D
wstawiono zasłonę i firanę na przeciwległych stronach prostopadłej ściany.
Każdy model ma aktywne przypisanie testowe. Zasłona i firana współdzielą
`cover.ha3d_test_curtain`, dzięki czemu reagują na to samo położenie.

- W oknie 563 × 894 otwarto właściwości, ustawiono wysokość 0,2 m, szerokość
  2,88 m i ponownie zapisano obrót 180°. Rozpoczęcie przesuwania i Escape
  pozostawiło zapisaną pozycję, obrót oraz tylną stronę montażu.
- Przez Painting ustawiono kremową szynę i tkaninę `Firana teal` z kryciem 30%.
  Po pełnym odświeżeniu Dashboardu widoczna jest półprzezroczysta firana obok
  nieprzezroczystej zasłony. Artefakt compiler version 5 zawiera sześć osłon,
  sześć powiązań i brak brakujących powiązań. Eksporter koduje pomalowaną
  tkaninę istniejącą ścieżką transmisji z `pascalGlassOpacity: 0.3`.
- Testowa encja przeszła Close, Open, Stop i ustawienie 50%. Przy `unavailable`
  suwak znikał, a przyciski były wyłączone. Przywrócono dostępność i 50%.
  Po odświeżeniu Dashboardu etykieta otwiera natywne okno encji HA z pozycją 50%.

Po kontroli konfiguracji i restarcie Core zweryfikowano **442 pliki** instalacji,
w tym 84 ikony przez HTTP. Porównanie aktualnego magazynu z kopią potwierdziło
zachowanie siedmiu wcześniejszych projektów (rewizje 257/278/3/10/25/13/3).
Główna konfiguracja i cztery pakiety pomocników są identyczne z kopią.
Do sterowania wykorzystano wyłącznie istniejące encje testowe. Wąski widok
sprawdzono w przeglądarce desktopowej. Odbiór na fizycznym urządzeniu dotykowym
pozostaje do wykonania.

## Testy i wdrożenie

**51 testów, 17 153 asercje, 0 niepowodzeń** w ośmiu plikach. Testy obejmują
obie strony i różne kąty ścian, sześć modeli oraz ruch, wymiary i materiały
obu wariantów zasłony. Porównanie zakresowego TypeScript wykazało ten sam błąd
`TS2322` w `packages/nodes/src/item/floorplan-move.ts` na bazie i w bieżących
źródłach. Biome, cztery bundle i walidacja ZIP zakończone pomyślnie.

Paczka `dist/ha_3d_dashboard-v0.3.0-beta.28-local.52.zip` ma 26 299 507 B.
SHA256 `2e0898e380ae22444269361eadbd001fa102e703238138d2a7b313a23dcf9fb0`.
Build ID `1df1e33698048892178b2063bed4093529a9948fda04aea29426ac8eec913150`.
Raport, zrzuty i kopia sprzed local.52 są w ignorowanym
`dist/ha3d-covers/local52/`.

Aby wrócić do ostatniego odebranego runtime local.49, uruchomić
`python dist/ha3d-covers/local52/deploy.py rollback`, a następnie zrestartować
Core. Skrypt korzysta z kopii `dist/ha3d-covers/local50/ha-before/`, sprawdza ją
względem ZIP i zachowuje bieżący magazyn projektów oraz pliki modelu firany.
W local.49 firana pozostaje statyczna po rekompilacji, a wstawianie z katalogu
na ścianę w 2D wraca do zachowania sprzed poprawki.
