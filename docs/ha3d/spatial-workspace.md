# Spatial Workspace

Wariant B wybrany przez właściciela 2026-11-25. Wersja
`0.3.0-beta.28-local.92`, branch `codex/ha3d-covers-2b`, baza
`47bbf6d5`. Zmiany źródłowe w drzewie roboczym. Lokalny checkpoint beta.

## Punkt odniesienia

Zaakceptowana makieta i dwa źródłowe zrzuty pozostają w
`dist/ha3d-design-exploration/`. Wzorzec to `b-spatial-workspace.html`
oraz `screenshots/b-spatial-workspace-view.jpg` i
`screenshots/b-spatial-workspace-closed.jpg` w 1440 × 900 px.

- W **Dashboard** projekt, przełącznik trybu i akcje są w trzech pływających
  grupach. Kamera ma osobny pasek przy dolnej krawędzi. Ustawienia,
  urządzenia oraz ich kontrolki zajmują wspólną pozycję kontekstową.
  Kompaktowe znaczniki zachowują nazwy dostępne z klawiatury.
- **Edit** używa tych samych powierzchni i układu nagłówka. **Scene**,
  **Build**, **Library** oraz **More** otwierają panele na żądanie.
  **Scene tools** zawiera wybór poziomu i szczegółowe narzędzia.
  Przełączniki 2D, 3D i Split są pod sceną.
- Na wąskim Dashboardzie panel otwiera się nad dolnym paskiem, a scena
  ponownie dopasowuje się do dostępnej przestrzeni. W Edit pasek
  zaznaczonego obiektu ma własną przestrzeń pod kamerą.

## Wdrożenie

Źródła funkcji urządzeń używają dotychczasowych adapterów. Modele, dane
projektów i silnik 3D pozostają wspólne dla dotychczasowych projektów.
Próby urządzeń wykonano na izolowanym projekcie
**HA3D TEST - Device states and navigation**, rewizja 14.

- W Dashboardzie sprawdzono ustawienia, diagnostykę, Escape, kamerę,
  wyszukiwanie, kontekstowy panel bramy i przełączenie testowej lampy
  Off → On → Off. Na pulpicie płótno miało 996 × 692 px w obu stanach panelu.
- W Edit sprawdzono panel Build, wejście do importu GLB, rozwinięcie
  **Scene tools**, tryby 2D, Split i 3D oraz powrót do Dashboardu. Po
  odświeżeniu local.92 otworzył rewizję 14 bez błędów HA3D w konsoli.
- Na ekranie 320 px Dashboard mieścił się bez poziomego przewijania,
  z widocznym modelem i otwartą listą urządzeń. Przy 412 px w Edit dolna
  krawędź paska kamery była 23 px nad paskiem zaznaczonego obiektu.
  Zrzuty z przeglądarki są w `dist/ha3d-devices/local92/`.
- Konfiguracja HA została zweryfikowana przed restartem. Po restarcie
  potwierdzono zgodność 497 plików instalacji i wszystkich trzech projektów
  ze stanem sprzed wdrożenia.
- 382 testy HA3D i loadera modeli przeszły podczas odbioru local.91.
  Local.92 dopracował rozmieszczenie mobilne. Cztery paczki frontendu
  i kontrola ZIP przeszły. Pełny TypeScript w local.91 nadal raportował
  te same 16 wcześniejszych diagnostyk co local.89.
- ZIP `dist/ha_3d_dashboard-v0.3.0-beta.28-local.92.zip`
  ma SHA256 `c2ecd72bbf866042e810ec83da8090afb3bb978ca4d4f4eabc66b52972b2ea80`.
  Świeża kopia magazynu i podmienionych plików znajduje się w
  `dist/ha3d-devices/local92/ha-before/`.
- Cofnięcie runtime do local.91 wykonuje
  `python -B dist/ha3d-devices/local92/deploy.py rollback`.
  Po przywróceniu plików potrzebny jest restart Core. Skrypt zachowuje
  bieżący magazyn projektów.

## Poprawki po odbiorze local.94

W local.94 **Scene tools** stał się stale
widoczny w Edit. **More tools → Entity links** pokazuje przypisania
zaznaczonego obiektu przed wyszukiwaniem. Dopasowanie uwzględnia domenę
obiektu. Mapowanie pięter i pomieszczeń jest dostępne pod **More tools →
Project settings → Home Assistant floors and areas**.

**Devices** w trybie Automatic tworzy natywną kartę Encje z aktywnych
powiązań sceny. Nazwy i stany pochodzą z Home Assistant. Tryb Custom cards
oferuje podgląd w edytorze i zachowuje zapisany układ. Domyślna akcja
znacznika oraz wiersza encji otwiera natywne okno szczegółów Home Assistant.
W HA sprawdzono 41 encji demonstracyjnych, wyszukiwanie, natywne okno z listy
i z modelu oraz podgląd zapisanych kart. W domu demo włączono tryb Automatic
i potwierdzono go po odświeżeniu. Poprzedni układ kart jest dostępny po
wybraniu Custom cards. W Edit sprawdzono przypisanie lampy przy ścieżce.

W edytorze pominięto ciągłe zmiany siatek pomocniczych segmentów dachów
i schodów przy wyznaczaniu potrzeby przebudowy światła. Animacje podmodeli
urządzeń uwzględniają położenie obiektu nadrzędnego. Na rzeczywistym HA,
przy aktywnych zraszaczach, między klatkami 304 i 632 licznik przebudów
pozostał na 4, a generacja światła na 1.

W Dashboardzie płótno zajmowało całe 390 × 844 px, również z otwartym
panelem Devices, bez przewijania w bok. W tym samym rozmiarze pasek
**Scene tools** mieścił się w Edit, a bryła domu z widocznymi dachami
została sprawdzona wizualnie. To pomiar w przeglądarce przy rozmiarze
ekranu telefonu. Przeszło 45 testów ukierunkowanych na zapis konfiguracji,
akcje i oświetlenie. Pełne sprawdzenie TypeScript nadal zwraca wcześniejsze
diagnostyki. GitHub Actions nie uruchamiano.

Sprawdzenie konfiguracji HA przed restartem zakończyło się sukcesem.
Po restarcie potwierdzono wersję frontendu i zgodność pięciu podmienionych
plików oraz trzech projektów z kopią sprzed aktualizacji runtime. ZIP
`dist/ha_3d_dashboard-v0.3.0-beta.28-local.94.zip` ma SHA256
`85f68c7d15b39dbaffd17f624c3c6419587c7c0543653df34a89a82aa102abf6`.
Kopia jest w `dist/ha3d-devices/local94/ha-before/`. Polecenie
`python -B dist/ha3d-devices/local94/deploy.py rollback` przywraca runtime
local.93 z zachowaniem projektów. Po przywróceniu plików zrestartuj Core.

## Nawigacja i panele local.96

**Dashboard / Edit** są na wspólnym dolnym pasku z kamerą i układem
widoku. **Scene tools** pozostaje dostępne w Edit, a przy średniej szerokości
zajmuje osobny wiersz, żeby nie zakrywać paska widoku.

**Project settings** ma trzy sekcje: View, Home Assistant i Project.
**Entity links** używa filtra typu encji otwieranego wewnątrz panelu
oraz czytelniejszych wierszy wyników. **Dashboard controls** korzysta z tego
samego stylu do wyboru automatycznej listy i własnych kart.

**View settings** oddziela kamerę, widoczność sceny i porę dnia. Ustawienia
techniczne, narzędzia projektu i diagnostyka rozwijają się osobno. **Devices**
ma 400–496 px szerokości na dużym ekranie. Otwarty panel ma własną kolumnę,
a scena dopasowuje do niej kadr z zachowaniem kierunku i względnego
powiększenia. Na wąskim ekranie panel rozwija się nad dolnym paskiem.

Przeszło 35 ukierunkowanych testów konfiguracji, menu i interakcji.
Odbiór na HA potwierdził przełączanie Dashboard / Edit i 2D / Split / 3D,
brak nakładania paska Scene tools, trzy sekcje projektu, wybór typu encji
wewnątrz panelu oraz obie projekcje w View settings. Na desktopie
Devices zajmował 400 z 1024 px przestrzeni HA3D, a scena 624 px obok.
Sprawdzono natywne okno bramy demonstracyjnej i układ Edit przy 390 px.
Przy szerokościach 390 i 320 px Devices otwierał się nad paskiem.
Konsola nie zgłosiła błędów HA3D. Po sprawdzeniu konfiguracji i restarcie
zweryfikowano sześć plików instalacji oraz wszystkie trzy projekty.

Przebudowano i sprawdzono ZIP zawierający 497 plików
`dist/ha_3d_dashboard-v0.3.0-beta.28-local.96.zip`. SHA256
`d72c6ff7a03b97012d1694daf574cbaed02018735ed5e8a091a8154137341e99`.
Kopie magazynu i podmienionych plików są w `dist/ha3d-devices/local96/ha-before/`.
`python -B dist/ha3d-devices/local96/deploy.py rollback` przywraca runtime
local.95. W razie potrzeby można następnie cofnąć local.95 poleceniem
`python -B dist/ha3d-devices/local95/deploy.py rollback`. Po wybranym
cofnięciu należy ponownie uruchomić Core.

## Wyrównanie paneli local.97

Przy otwartym panelu Dashboardu pasek Devices / View settings, tytuł
i zawartość korzystają z tych samych wcięć. Układ panelu Dashboard controls
ogranicza szerokość natywnego edytora Lovelace do dostępnego miejsca.
Przed zmianą edytor rozciągał wewnętrzną kolumnę 348-pikselowego panelu
do ok. 2307 px. Kompas ma oddzielne miejsce obok narzędzi edytora na
desktopie oraz miejsce przy Scene tools na telefonie.

Przeszło 15 testów menu Dashboardu i nawigacji rzutu. ZIP
`dist/ha_3d_dashboard-v0.3.0-beta.28-local.97.zip` zawiera 497 plików
i ma SHA256 `eb045ecf20db3a466c95fa7d640d820d2d4cf919d40bffbdb1c5474b4ab4216c`.
Kopia i podmieniane pliki są w `dist/ha3d-devices/local97/ha-before/`.
`python -B dist/ha3d-devices/local97/deploy.py rollback` przywraca runtime
local.96. Po cofnięciu uruchom ponownie Core.

## Szuflada mobilna local.98

Przy otwartym Dashboard controls i zaznaczonym obiekcie, na ekranie
320 × 690 px, przycisk View settings nachodził na dolny pasek. Edytor
pokazuje ustawienia widoku jako ikonę obok nazwy projektu. Wysokość
szuflady zostawia miejsce na kompas, Scene tools, pasek widoku i pasek
zaznaczonego obiektu.

ZIP `dist/ha_3d_dashboard-v0.3.0-beta.28-local.98.zip` zawiera 497 plików
i ma SHA256 `0fabe1dd4c02a38944e9fe494ca9936cdeb91988ba15f6f16f15d1959c97e9a9`.
Kopia i podmieniane pliki są w `dist/ha3d-devices/local98/ha-before/`.
`python -B dist/ha3d-devices/local98/deploy.py rollback` przywraca runtime
local.97. Po cofnięciu uruchom ponownie Core.

## Przejście do edytora local.99

Przycisk Edit wywołuje przełączenie trybu bez przekazywania zdarzenia DOM
jako identyfikatora panelu. W poprzednich wersjach ten argument mógł
uszkodzić stan edytora w karcie i przerwać jego otwieranie.

W Home Assistant potwierdzono wejście do Edit z Dashboardu po odświeżeniu.
Przy szerokościach 320 i 390 px panel oraz natywny edytor kart mieściły się
bez przewijania w bok. Przy otwartej szufladzie **Scene tools** miało 6 px
odstępu od dolnego paska, a przycisk **View settings** kończył się 9,5 px
powyżej narzędzi sceny. Otworzono podgląd kart i wrócono do edytora.
Na desktopie pasek Devices / View settings i sekcje panelu miały te same
krawędzie. Zweryfikowano pięć podmienionych plików i wszystkie trzy projekty.

ZIP `dist/ha_3d_dashboard-v0.3.0-beta.28-local.99.zip` zawiera 497 plików
i ma SHA256 `5ff07c033e99b977b0c0a14f175754e684c5f40a28bebd15d3022325288d950e`.
Kopia i podmieniane pliki są w `dist/ha3d-devices/local99/ha-before/`.
`python -B dist/ha3d-devices/local99/deploy.py rollback` przywraca runtime
local.98. Po cofnięciu uruchom ponownie Core.

## Rozmieszczanie obiektów i urządzenia local.103

Sufity pozostają niewidoczne w 3D podczas montażu lamp i zmiany piętra.
Pasek edytora ma przełącznik siatki, zmianę kroku przyciągania i tryb
**Snap corners**. Pierwszy narożnik wskazuje obiekt, który ma się przesunąć.
Drugi wskazuje miejsce docelowe na obiekcie tej samej kondygnacji.
Tryb działa na obiektach stojących na podłodze i zachowuje ich wysokość.
Wybrane obiekty mają uchwyty obrotu oraz skrót do kolorów i materiałów.
Uchwyty wymiarów okna rysują się przed ścianą.

W inspektorze okna **Window covering** dodaje osłonę i dopasowuje ją
do otworu. **Refit** przelicza wymiary po zmianie okna. Dostępne są trzy
nowe lampy wiszące, akwarium z osobnym światłem i bąbelkami, oraz kontaktron
i przyciski impulsu, otwarcia i zamknięcia dla bramy przesuwnej.
Biblioteka i lista Devices grupują urządzenia według funkcji. Kopia obiektu
zachowuje przypisania i ich opcje. Dashboard pozwala otworzyć szczegóły encji
kliknięciem modelu, a powiązaną osłonę także kliknięciem okna.

Przeszły 582 testy automatyczne. W projekcie testowym w HA potwierdzono
montaż lampy bez sufitu, przełączenie kondygnacji, obrót lampy, otwarcie
palety, połączenie narożników w 2D i 3D oraz dopasowanie żaluzji do okna.
Uchwyt szerokości zadziałał na dwóch prostopadłych ścianach i zachował
kąt obu żaluzji. Kopia odziedziczyła powiązanie HA. Kliknięcie szyby
otworzyło More info. W Dashboardzie potwierdzono lokalne przełączniki
akwarium oraz panel bramy z demonstracyjnymi encjami dla kontaktronu,
napędu i impulsu. Wersję zbudowano lokalnie i wdrożono
po sprawdzeniu konfiguracji HA. ZIP
`dist/ha3d-devices/local100/ha_3d_dashboard-v0.3.0-beta.28-local.103.zip`
zawiera 505 plików i ma SHA256
`c10b4dc3cf155dbca9d61487ddf5e6bd082ce1ff14b9524cbfe49dc9b36f21c0`.
Kopia sprzed aktualizacji znajduje się w `dist/ha3d-devices/local100/ha-before-103/`.
`python -B dist/ha3d-devices/local100/deploy.py rollback 103` przywraca
pliki local.102. Kolejne cofnięcia z argumentami `102`, `101` i `100` przywracają local.99.
Po cofnięciu plików uruchom ponownie Core.

## Montaż lamp, przypisania i przyciąganie local.106

W 2D i 3D punkt montażu lampy można wskazać na rzucie podłogi.
Jeśli poziom nie ma sufitu, edytor tworzy ukryte mocowanie na podstawie
obrysu podłogi. Na piętrze z istniejącym sufitem montaż działa również
gdy kamera znajduje się poniżej niego. Sufit pozostaje ukryty w 3D.

We wspólnym panelu **Link or replace an entity** pole **Control to link**
wybiera funkcję bramy albo akwarium przed wyszukaniem encji.
Światło i pompka akwarium mają odrębne przypisania oraz lokalne
przełączniki. Wersjonowany model otwiera górę także w istniejących scenach.
Osłony okien mają galerię z podpisanymi miniaturami i wybór strony montażu.
**Snap corners** pokazuje punkty urządzeń, przedmiotów i końców ścian
oraz pozwala kierować przyciąganie do narożników okien i drzwi.

W projekcie odbiorowym sprawdzono montaż dwóch lamp na parterze w 2D i 3D
oraz trzeciej pod istniejącym ukrytym sufitem piętra. Zapisano zewnętrzną
roletę, przyciągnięcie rogu obiektu do ściany, impuls bramy oraz osobne
encje światła i pompki akwarium. W Dashboardzie potwierdzono widoczne
bąbelki po włączeniu pompki i ich zniknięcie po wyłączeniu bez użycia encji.
Zweryfikowano konfigurację HA i zachowanie wszystkich trzech projektów
użytkownika. Przeszło 349 testów HA3D i 17 testów modelu projektu.
Szersza próba testów historii edytora zgłosiła 19 błędów rozwiązywania
`@pascal-app/core` w procesach potomnych Bun na Windows.

Lokalny ZIP `dist/ha3d-devices/local100/ha_3d_dashboard-v0.3.0-beta.28-local.106.zip`
zawiera 505 plików i ma SHA256
`e698c9cfb66014a11d8daf75735c7acd7e5dbcfde5bd3968395cd7b00a8b4868`.
`python -B dist/ha3d-devices/local100/deploy.py rollback 106` przywraca
pliki local.105 z kopii `dist/ha3d-devices/local100/ha-before-106/`.
Po cofnięciu plików uruchom ponownie Core.

## Światło akwarium, sterowanie bramą i nawiew

Akwarium ma jasną listwę i podświetloną taflę wody. W panelu przypisań
bramy i akwarium funkcje są widoczne nad wspólną wyszukiwarką encji.
W Dashboardzie przyciski impulsu, otwarcia i zamknięcia pokazują nazwę
przypisanej encji. Klimatyzator pokazuje niebieskie fale chłodzenia,
pomarańczowe fale grzania i wygasza efekt po ustaniu nawiewu.

W oddzielnym projekcie odbiorowym sprawdzono światło akwarium bez encji,
wybór funkcji i wynik wyszukiwania dla bramy oraz chłodzenie, grzanie i
Idle klimatyzacji. Przywrócono początkowy stan demonstracyjnej encji HA.
Przeszło 350 testów HA3D. Bazę wydania stanowi beta.29 z przyciskiem
instalacji z PR #50. Beta.30 obejmuje też odebrany montaż lamp przy
ukrytym suficie, dopasowanie osłon do okien i przyciąganie narożników.

Przed aktualizacją lokalną wykonano kopię instalacji i projektów. Po
wdrożeniu potwierdzono poprawną konfigurację, działający panel i wszystkie
trzy projekty użytkownika. Kopia lokalnego wdrożenia znajduje się w
`dist/ha3d-devices/local100/ha-before-107/`.
`python -B dist/ha3d-devices/local100/deploy.py rollback 107` przywraca
pliki local.106. Po cofnięciu plików uruchom ponownie Core.

## Build, nawierzchnie i wyrównywanie

Build grupuje narzędzia konstrukcyjne, otwory, prace na zewnątrz, instalacje
i wykończenie. Kafelki mają większe miniatury i widoczne etykiety.
Modular Cabinet znajduje się w Library → Kitchen.

Outdoor → Paving & paths rysuje w 2D i 3D obrys kostki, kamiennej
ścieżki, betonu, tarasu z desek, kostki w układzie koszykowym, żwiru lub asfaltu.
Trzy ostatnie materiały mają autorskie tekstury z mapami normalnych
i są dostępne także w Painting. Warianty korzystają
z edytowalnej płyty z grubością i materiałem. Na ukształtowanym gruncie
wysokość płaskiej góry jest ustalana przy pierwszym punkcie obrysu.

Plot boundary korzysta ze wspólnego kroku siatki i trybów Grid, Lines i Off.
Lines przyciąga do osi pozostałych narożników. Magnes Snap corners pozwala
wskazać narożnik nawierzchni, przedmiotu lub koniec ściany, a następnie
wyrównać go do punktu odniesienia w obu osiach albo tylko w X lub Z
kondygnacji. Przy wyborze punktu odniesienia w trybie jednej osi pojawia
się przerywana prowadnica.

W osobnym projekcie testowym potwierdzono rysowanie ścieżki w 2D i kostki
w 3D, przeciąganie narożnika działki w obu widokach, wyrównanie ścieżki
w osi X oraz teksturę ścieżki po zapisaniu i odświeżeniu Dashboardu.
Przeszło 36 testów zakresowych. W lokalnym podglądzie potwierdzono
załadowanie trzech nowych miniatur i wybór żwiru.
