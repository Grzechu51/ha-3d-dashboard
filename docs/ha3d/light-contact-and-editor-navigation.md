# Etapy 3 i 4 — światło przy krawędziach i nawigacja edytora

Wersja `0.3.0-beta.28-local.84` z 2026-11-24. Źródła są w drzewie roboczym
gałęzi `codex/ha3d-covers-2b`, baza `47bbf6d5`. Bez publikacji i CI.

## Światło w narożnikach i przy drzwiach

W poprzednim rendererze lampy wygaszały światło przy każdej wykrytej
krawędzi siatki odbiornika. Powstawał ciemny pas przy styku ścian i podłogi
oraz lokalne plamy przy fragmentach siatki wokół otworów. Widoczne krawędzie
zachowują teraz natężenie wynikające z odległości i kąta padania światła.
Pojedynczy zasłonięty punkt styku pozostaje ciemny. Miękki cień w obrębie
powierzchni nadal wynika z zasłoniętych próbek. Światło okienne zachowuje
dotychczasową logikę wygaszania.

W syntetycznym narożniku z jedną lampą waga w widocznym narożniku podłogi
zmieniła się z 0 do 0,733, a na pionowym styku ścian z 0 do 1,002 na każdej
ścianie. W tych próbach liczby testowanych promieni były identyczne.
Testy regresji obejmują również zasłoniętą krawędź, LED przy ościeżu i cień
po drugiej stronie przegrody.

Na HA otwarto tę samą scenę, kamerę Fit i godzinę 00:00 przed zmianą oraz
po wdrożeniu local.84. Projekt **HA3D TEST - Naroza LED i przypisania**
(`16b3d2a3ad90a0dc`, rewizja 6 po odbiorze) ma lampę podłogową w narożniku
i liniowy LED przy zamkniętych drzwiach. Po zmianie światło dochodzi wyraźniej
do styku ścian i podłogi oraz do krawędzi przy drzwiach. Skrzydło i zacieniona
strona przegrody pozostają ciemne. Porównanie dotyczy sceny testowej.
Użyto istniejących izolowanych helperów. Po próbach przywrócono Off i 12:00.

## Nawigacja i przypisania

Na komputerze **Home Assistant bindings** w rozwiniętych właściwościach
wybranego obiektu otwiera istniejącą kartę Home Assistant, zachowując wybór.
W karcie wyszukiwarka encji jest zaraz pod nazwą obiektu. Dla obiektu bez
przypisań wybór otwiera się od razu. Dla przypisanego obiektu sekcja
**Assign or change entity** jest zwinięta, więc sterowanie pozostaje widoczne.
Podmiana encji w tej samej domenie zachowuje akcje obiektu.

Na wąskim ekranie Edit pokazuje status zapisu oraz przyciski widoku w osobnym
rzędzie. W Dashboardzie V2 przy szerokości panelu poniżej 700 px menu znajduje
się pod sceną. Przy 412 × 844 kamera miała do dyspozycji prostokąt 412 × 459 px,
a otwarte menu zajmowało 412 × 336 px. Sprawdzono przełączenie 2D/3D, wyszukanie
przypisanej encji i otwarcie menu przy tej szerokości w przeglądarce Codex.
Odbiór na fizycznym urządzeniu mobilnym pozostaje otwarty.

Na desktopie sprawdzono skrót z właściwości lampy, podmianę dwóch testowych
encji w obrębie domeny `light`, zachowanie ustawienia **Hold action → More
info**, powrót do pierwotnego przypisania i odświeżenie Dashboardu.

## Wdrożenie i cofnięcie

Przeszły 163 testy Bun i 6140 asercji, Biome, zakresowy TypeScript renderera,
cztery kompilacje frontendowe oraz weryfikacja paczki ZIP. Szerszy TypeScript
obejmujący edytor wykazał te same 12 zastanych błędów w `packages/nodes`
w porównaniu bazowym i po zmianie edytora.

Konfiguracja HA przeszła walidację. Po restarcie zweryfikowano **497 plików**,
HTTP 200 workera, stan konfiguracji i obu pakietów pomocniczych. Dwa projekty
użytkowe i jeden wcześniejszy test pozostają zgodne z obiema kopiami. Sześć
starszych projektów oznaczonych `HA3D TEST` widnieje w kopii `local83/ha-before/`,
lecz brak ich już w świeżej kopii sprzed local.84. Przyczyna zmiany jest
nieustalona. Geometria projektu odbiorczego jest identyczna z kopią z local.84.

ZIP `dist/ha_3d_dashboard-v0.3.0-beta.28-local.84.zip` ma SHA256
`462b67da37aa4f6ee70254474de1fe0da80e06a6f331f31c2c071983aa84a50d`.
Build ID `468744412718523a6685b9a70ed1dc759dd4e4b6df0245d7cf08b90a5a93608a`.
Świeża kopia jest w `dist/ha3d-devices/local84/ha-before/`. Siedem plików
cofnięcia jest zgodnych z paczką local.82. `python
dist/ha3d-devices/local84/deploy.py rollback` przywraca local.82. Następnie
trzeba ponownie uruchomić HA Core. Magazyn projektów pozostaje aktualny.
