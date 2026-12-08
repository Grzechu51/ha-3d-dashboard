# HA3D — master roadmap

Główne źródło planu rozwoju. Stan wyjściowy sprawdzony 2026-10-20: branch
`codex/ha3d-asset-library-v1`, baza HEAD `107d41db` i niezacommitowane źródła
local.25–local.32. Git i działający kod mają pierwszeństwo przed historią.
Statusy: **PLANNED / IN PROGRESS / PARTIAL / DONE / BLOCKED**.

## 1 — V2 FOUNDATION

- **Status:** DONE wstępnie; pełny odbiór wszystkich rodzin narzędzi pozostaje PARTIAL.
- **Cel:** wspólna prezentacja i edycja domu w PlayCanvas, z integracją HA.
- **Zakres:** PlayCanvas Dashboard i Edit, Soft Premium, HUD, stany/interakcje HA,
  Surface Response i okluzja, automatyczna kompilacja/cache artefaktów, kondygnacje,
  Painting, sloty i zachowanie autorskich kolorów.
- **Akceptacja:** zapis/reload i podstawowe narzędzia działają; Edit i Dashboard
  zachowują geometrię/kolory; bieżąca ścieżka nie montuje Dashboardu V1.
- **Zależności:** kontrakty Pascal, magazyn projektów HA, compiler sceny.
- **Checkpoint:** local.32, [migracja](playcanvas-editor-migration.md),
  [kolory i odbiór HA](v2-authored-colors.md). `PROJECT_STATUS.md` opisuje starszy stan.
- **Ograniczenia:** kontrolery i źródłowa geometria nadal korzystają z Three/R3F;
  renderer canvasu jest PlayCanvas. Nie zakończono pełnego odbioru każdego narzędzia
  ani wszystkich map PBR. Nie wznawiać szerokiej migracji bez konkretnej regresji.
- **Następny krok:** utrzymywać działające ścieżki i usuwać wykazane regresje.

## 2 — ASSET LIBRARY

- **Status:** DONE w obowiązkowym zakresie 2A–2E.
- **Cel:** modele HA3D z materiałami, wariantami, semantyką urządzeń i stanem HA.
- **Zakres:** istniejący katalog Items/Build, `ItemNode.asset`, `interactive.effects`,
  `node.slots`, istniejące przypisania HA; ruchome części i importowane GLB.
- **Akceptacja:** wybór → montaż → transformacje → Painting → przypisanie HA →
  zapis/reload → ten sam model i reakcja światła w Dashboardzie, bez edycji JSON.
- **Zależności:** etap 1; wspólny `PreviewLighting`; licencja każdego assetu.
- **Checkpoint:** 2E — local.73, [brama przesuwna i czujniki ogrodowe](outdoor-gate-sensors.md).
  Local.72: [klimatyzator i rekuperator](wall-hvac.md).
  Local.71: [wentylator podłogowy](floor-fan.md).
  Local.70: [pompa nawadniania](irrigation-pump.md).
  Local.69: [elektrozawór nawadniania](irrigation-solenoid-valve.md).
  Local.68: [sektor zraszania i animacja wody](rotary-sprinkler.md#local68--sektor-zraszania-i-animacja-wody).
  Local.67: [zraszacz wynurzalny obrotowy](rotary-sprinkler.md).
  2D — local.66, [przycisk KNX i panel dotykowy](knx-touch-panel.md).
  Local.65: [gniazdo i podwójny łącznik](double-wall-switch.md).
  Local.64: [czujnik dymu i termostat](smoke-thermostat.md).
  Local.63: [temperatura, zalanie i otwarcie](sensor-devices.md).
  Local.62: [gniazdo smart, łącznik i PIR](electrical-devices.md).
  2C — local.61, [oba skrzydła i kierunki otwierania](opening-pairs.md).
  Local.60: [furtka i regulacja kąta drzwi](wicket-gate.md).
  Local.59: [wybór rozwarcia albo uchyłu](window-contact-modes.md).
  Local.58: [bramy garażowe z encją cover](garage-cover.md).
  Local.57: [okna uchylne oraz drzwi chowane i na szynie](opening-contacts-batch.md).
  Wcześniej [drzwi przesuwne i rozwierne z kontaktronem](door-contact.md)
  i [regulacja kąta okna](window-contact.md#local54--kąt-otwarcia-modelu).
  2B — local.52, [firana i montaż 2D/3D](cover-mounting-and-sheer.md),
  [brak pozycji i sam tilt](cover-capabilities.md),
  [zasłona i odbiór Painting](asset-library-curtains.md),
  [wymiary całej biblioteki](model-sizing.md) i [wcześniejsze osłony](asset-library-covers.md).
  Oświetlenie zamknięte w local.41,
  szczegóły w [Asset Library v1](asset-library-v1.md).
- **Następny krok:** przegląd konkretnych braków w zachowaniach urządzeń w etapie 3.

### 2A — Oświetlenie

**2A.1 — fundament, DONE lokalnie (local.33).** LED liniowy, kinkiet, kinkiet góra/dół,
downlight, plafon i lampa wisząca. Wykorzystać istniejące identyfikatory downlightu
i lampy sufitowej. Wspólne ON/OFF, brightness, RGB/RGBW/CCT zgodnie ze stanem
encji, emisja dyfuzora, lokalna reakcja powierzchni i malowana obudowa. LED ma
ciągłą geometrię emisji oraz ograniczoną liczbę emiterów. Akceptacja i zależności
jak wyżej; wymagane targeted tests, lokalna paczka i screenshoty Edit/Dashboard.
Nie dodawać dynamicznych shadow maps per oprawa.

Odbiór: 14 testów / 317 asercji, zakresowy TypeScript, trzy bundle i lokalny ZIP
PASS. W przeglądarce dodano kinkiet oraz LED, zmieniono transformacje i kolor
obudowy, przypisano encje i potwierdzono zapis/reload oraz Dashboard. Syntetyczna
scena 18 opraw: około 165 FPS, P95 6.2 ms na RTX 3070 Ti; brak przebudowy cache
po zmianie stanu, 0 shadow maps. Nie jest to odbiór na urządzeniach mobilnych ani
nowa instalacja w rzeczywistym HA. CI nie uruchamiano. Ograniczenie: lokalna
odpowiedź punktowa także dla LED i oprawy góra/dół; brak fotometrii liniowej/IES.
Źródła checkpointu: branch `codex/ha3d-asset-library-v1`, commit
`feat(ha3d): checkpoint asset library 2A.1` (obejmuje zachowane źródła local.25–32).

**2026-10-22 — local.34, poprawki odbioru:** przywrócono komplet ikon na HA
i w wyniku builda, usunięto tło nowych miniatur i poprawiono fałszywy błąd
`Non-finite position` przy interleaved position/RGBA. 13 testów / 291 asercji,
TypeScript, Biome i build: PASS. Oba istniejące projekty otwierają się w Edit
i Dashboard na rzeczywistym HA; magazyn projektów bajtowo niezmieniony.
84 ikony przez HTTP i 414 sum plików instalacji: PASS. Paczka, build ID,
backup i rollback w [checkpointcie](asset-library-v1.md#regresje-i-wdrożenie-local34--2026-10-22).
Commit: `fix(ha3d): restore assets and validate interleaved geometry`.
Bez CI/push/PR/release; nie powtarzano pełnego odbioru urządzeń mobilnych.

**2026-10-22 — local.35, światło i zacięcia:** odpowiedź powierzchni na płytach
także bez stref, mocniejsza kalibracja LED i emisja dyfuzorów. Cache okluzji
liczony w Web Workerze; materiały współdzielone wewnątrz obiektu, bez łączenia
emisji osobnych lamp. 9/9 emiterów w obu kopiach scen z odpowiedzią powierzchni.
Test dodania okna: maks. pauza 533 → 133 ms, P95 12.1 → 6.2 ms; krótsze
pauzy nadal występują. 86 testów / 3983 asercje, TypeScript, Biome i cztery
bundle: PASS. Instalacja na HA: 415 sum plików zgodnych, zapis projektów
niezmieniony. Paczka i rollback w [checkpointcie](asset-library-v1.md#światło-i-zacięcia-edycji--local35-2026-10-22).
Końcowy odbiór na HA 2026-10-23: oba projekty w Dashboard i Edit, 9/9 źródeł
z odpowiedzią powierzchni w każdej scenie, cache gotowy bez błędów, 24/24 obrazy
katalogu Lighting załadowane i 0 błędów JS. Magazyn projektów nadal niezmieniony.
Commit: `fix(ha3d): restore unzoned lighting and reduce editing stalls`.
Właściciel 2026-10-23 zgłosił dalszą korektę LED/cienia i polecił wykonać kolejny
krok. To upoważnienie do pierwszego fragmentu 2A.2; nie do rozpoczynania automatyki.

**2A.2 — warianty, DONE lokalnie (local.41).** LED narożny, wpuszczany, podszafkowy; spot,
lampa stojąca, oświetlenie zewnętrzne, RGB i RGBW/CCT, warianty rozmiaru/koloru.
Akceptacja: nowe warianty nie wymagają nowych silników zachowań. Spot sufitowy
i lampa stojąca dodane do istniejącego katalogu, z autorskimi GLB, slotem body,
montażem, wspólnym adapterem HA i zapisem/reload. Local.37 dodaje LED narożny
i wpuszczany; local.38 dodaje słupek ogrodowy i kinkiet elewacyjny, a local.39
LED podszafkowy z rzeczywistym montażem do dna modułu. Local.41 zamyka odbiór 2D/3D.
RGB/RGBW/CCT korzystają ze wspólnego adaptera encji; rozmiar i kolor z istniejących
Scale/Painting. Nie wymagają duplikowania modeli ani osobnego selektora wariantów.
LED korzysta z pełnego odcinka modelu zamiast jednego punktu; wygładzono
schodkowane krawędzie plam i usunięto fałszywe granice na styku trójkątów.
Wersja kompilatora unieważnia stare artefakty w HA i cache przeglądarki bez
zmieniania zapisanych projektów. Odbiór local.36: 93 testy / 4280 asercji, TypeScript, Biome,
cztery bundle i ZIP: PASS. Kopia sceny po dodaniu obu opraw: 11/11 źródeł
z odpowiedzią powierzchni po pełnym reloadzie, 0 usług HA i błędów JS.
Instalacja: 419 sum plików zgodnych, zachowany rollback local.35.
Odbiór na HA: obie sceny Dashboard/Edit, po 9/9 źródeł z odpowiedzią powierzchni,
magazyn projektów bajtowo niezmieniony. Artefakt Dashboardu potwierdza liniowy LED.
Checkpoint i ograniczenia: [local.36](asset-library-v1.md#liniowy-led-krawędzie-światła-i-pierwsze-warianty-2a2--local36-2026-10-23).
Commit: `feat(ha3d): refine LED response and add lighting variants`.

**Local.37, 2026-10-23:** narożny LED z ciągłą ścieżką L i LED wpuszczany
w sufit, dostępne przez ten sam katalog i narzędzie. Jeden emiter na oprawę,
wspólny worker, emisja, adapter HA i malowana obudowa. Ścieżka ma 2–3 punkty;
brak skrótu po przekątnej narożnika. Compiler version 3 automatycznie odtwarza
artefakty, bez migracji zapisanych projektów. 96 testów / 4371 asercji,
TypeScript, Biome i build: PASS. Montaż obu opraw, bindingi, obrót narożnej
o 45°, zapis i pełny reload na kopii: 11/11 źródeł z odpowiedzią, 0 usług/błędów JS.
Paczka: 423 pliki, zweryfikowane po instalacji na HA; rollback local.36 zachowany.
Odbiór na HA po restarcie: obie sceny Dashboard/Edit, po 9/9 aktywnych źródeł,
cache gotowy bez błędów. Nowe LED dostępne w katalogu, 13/13 obrazów załadowanych,
0 błędów konsoli i magazyn projektów bajtowo niezmieniony.
Szczegóły: [local.37](asset-library-v1.md#led-narożny-i-wpuszczany--local37-2026-10-23).
Commit: `feat(ha3d): add corner and recessed LED variants`.
Następny krok: mała grupa opraw zewnętrznych. LED podszafkowy pozostaje PLANNED:
obecny montaż nie obsługuje automatycznego mocowania do spodu szafki.
Nie rozpoczynać pełnej biblioteki 2B–2E.

**Local.38, 2026-10-24:** Outdoor Bollard i Outdoor Wall Light w istniejącym
Lighting. Montaż na podłożu i ścianie, autorskie GLB z malowaną obudową,
przezroczyste miniatury i wspólny adapter/oświetlenie. 96 testów / 4423 asercje,
TypeScript, Biome, cztery bundle i ZIP: PASS. Montaż, przypisanie atrap HA,
zapis i pełny reload kopii: 11/11 źródeł z odpowiedzią powierzchni, 0 usług/błędów JS.
427 plików instalacji zweryfikowanych, w tym 84 niezmienione ikony przez HTTP
(SMB ukrywa ich katalog). Backup i rollback local.37 zachowane.
Po restarcie HA Core oba istniejące projekty działają w Dashboard/Edit;
14 i 9 źródeł, gotowy cache, bez nieobsługiwanych źródeł ani błędów HA3D.
Magazyn projektów bajtowo niezmieniony; nie sterowano urządzeniami.
Szczegóły: [local.38](asset-library-v1.md#oprawy-zewnętrzne--local38-2026-10-24).
Commit: `feat(ha3d): add outdoor lighting fixtures`.
Bez push, PR, Actions i release. STOP po odbiorze opraw zewnętrznych;
LED podszafkowy i pozostałe warianty pozostają do wykonania, 2B–2E PLANNED.

**Local.39, 2026-10-24:** po kontynuacji właściciela dodano Under Cabinet LED
w istniejącym Lighting. Montaż `underside` korzysta z deklarowanego dna wiszącej
szafki, wspólnego resolvera powierzchni i rodzica cabinet. Pełny obrys musi mieścić
się pod płytą; brak montażu na podłodze lub module bez dna. Dodawanie/przenoszenie,
anulowanie i utrzymanie wysokości podczas zmian szafki mają wspólną logikę 2D/3D.
Na zgłoszenie lampy stojącej w narożniku usunięto szeroki pas wygaszania światła
przy granicach pokoju, zachowując okluzję ścian i miękkie cienie wewnątrz podłogi.
To korekta odpowiedzi na podłodze; nie dodano oświetlania pionowych ścian.
182 testy / 5738 asercji, TypeScript, Biome i build: PASS. Odbiór lokalny:
montaż, binding atrapy HA, anulowanie/przeniesienie, zapis i pełny reload Dashboardu,
1/1 źródeł z odpowiedzią, 0 usług/błędów JS. Porównanie narożnej lampy na kopii:
344 → 592 oświetlone próbki, bez zwiększania kalibracji.
429 plików instalacji zgodnych z paczką, komplet 84 ikon. Po restarcie HA oba
istniejące projekty działają w Dashboard/Edit: 14 i 9 źródeł, cache gotowy,
0 nieobsługiwanych źródeł i błędów cache. Magazyn projektów bajtowo niezmieniony.
Backup local.38 zweryfikowany względem wszystkich 427 plików wcześniejszej paczki;
rollback zachowuje projekty i odmawia cofnięcia, gdy używają nowego `underside`.
Szczegóły i ograniczenia: [local.39](asset-library-v1.md#led-pod-szafką-i-światło-przy-ścianach--local39-2026-10-24).
Commit: `feat(ha3d): mount under-cabinet LED and fix light borders`.
Bez push, PR, Actions i release. STOP po tym checkpoincie 2A.2; bez rolet i automatyki.

**Local.40, 2026-10-24 — regresja local.39:** właściciel zgłosił poszarpane
granice światła przy ścianach i wejściu. Odbiór local.39 przeoczył ostre krawędzie
maski; sama liczba oświetlonych próbek nie dowodzi poprawnego obrazu. Przywrócono
zerowanie krawędzi odbiorcy oraz wspólne wygładzanie wszystkich zablokowanych komórek
na 0.65 m. Lampy nadal pomijają dodatkowy pas wygaszania pokoju 0.8 m.
98 testów / 4678 asercji, zakresowy TypeScript, Biome i build: PASS.
Porównanie całego pokoju i elewacji: identyczna scena, kamera, rozdzielczość,
noc i syntetyczne stany HA, 0 usług/błędów JS; ostre schodki zastąpione płynną granicą.
429 plików zgodnych z paczką; restart Core, oba projekty Dashboard/Edit,
14 i 9 źródeł, gotowy cache bez błędów i magazyn projektów bajtowo niezmieniony.
Modele i montaż LED pod szafką zachowane. Backup/rollback local.39 dostępny;
cofnięcie przywraca również znaną regresję granic z tej wersji.
Szczegóły: [local.40](asset-library-v1.md#regresja-poszarpanych-granic-światła--local40-2026-10-24).
Commit: `fix(ha3d): smooth receiver and shadow borders`.
Bez push, PR, Actions i release. STOP po naprawie, bez rozpoczynania nowych modeli.

**Local.41, 2026-10-25 — zamknięcie oświetlenia:** komplet 13 modeli w Lighting,
przezroczyste miniatury i 84 ikony zachowane. Pasek HA udostępnia istniejące 2D/3D/Split.
Poprawiono obrót nowego LED w planie, wyszukiwanie sceny ruchu wewnątrz Shadow DOM
oraz czyszczenie znacznika roboczego po zatwierdzeniu. Narzędzie katalogu ma jednego
właściciela interakcji zamiast konkurującego przenoszenia 2D.
220 testów / 5850 asercji, zakresowy TypeScript, Biome i build: PASS.
Odbiór na lokalnej kopii: dodanie pod szafką, obrót 45°, ruch/anulowanie w 2D,
skala 0.8, niezależny kolor obudowy, binding HA, zapis/reload i Dashboard,
1/1 źródeł, gotowy cache, 0 usług HA i błędów JS.
429 plików instalacji zgodnych z paczką; backup/rollback local.40 zachowany.
Po restarcie Core oba projekty działają w Dashboard/Edit: 16 i 9 źródeł,
gotowy cache bez błędów. Bieżące rewizje 201/278 i magazyn projektów zachowane.
Nie zmieniano algorytmu światła z local.40 ani nie powtarzano benchmarków.
To zamknięcie 2A.2, nie pełnego odbioru wszystkich narzędzi Foundation ani urządzeń
mobilnych. Oświetlanie pionowych ścian i fotometria IES pozostają poza tym zakresem.
Szczegóły: [local.41](asset-library-v1.md#zamknięcie-oświetlenia-2a2--local41-2026-10-25).
Bez push, PR, Actions i release; beta lock i licencje zachowane.

### 2B — Rolety i żaluzje — DONE

Roleta zewnętrzna/materiałowa, żaluzja fasadowa/wewnętrzna, zasłona, opcjonalnie
firana. Wymiary, kolor, orientacja/montaż, podnoszenie i niezależny kąt lameli.
Akceptacja: HA `current_position` 0 = zamknięte, 100 = otwarte;
`current_tilt_position` tylko gdy raportowane; bez dokładnej pozycji pokazywać
znany stan, bez wymyślania procentów. Interpolować rzeczywiste aktualizacje.
Zależności: odebrany katalog i kontrakt części.

**Local.42, 2026-10-25 — pierwszy fragment 2B:** właściciel jawnie rozpoczął etap.
Roleta materiałowa i żaluzja wewnętrzna w istniejącym Items → Blinds & Shades,
autorskie GLB i przezroczyste miniatury. Istniejący montaż ścienny, Scale/Rotation,
sloty body oraz fabric/slats, przypisanie cover i zapis bez nowego schematu.
Wspólna semantyka HA i interpolacja, ruch części zamiast całej obudowy;
kąt lameli niezależny od podnoszenia. Brak pozycji oznacza etykietę znanego stanu,
bez procentów; opening/closing bez pozycji nie przewiduje ruchu. unknown/unavailable
ignoruje stare atrybuty, zatrzymuje animację i wyłącza sterowanie. Kontrolki
Open/Close/Stop/Position/Tilt respektują supported_features. Compiler version 4
odtwarza artefakty automatycznie, bez migracji projektów.
91 testów / 1320 asercji, zakresowy TypeScript, Biome, cztery bundle i ZIP: PASS.
Lokalny panel: montaż trzeciego modelu z katalogu, binding, zapis rev 3 i pełne
otwarcie Dashboardu; pozycje 0/50/100, tilt, stan unavailable, 0 usług HA/błędów JS.
Zmiana stanu nie zwiększyła liczby przebudów prezentacji Edit (6 → 6).
Po korekcie właściciela wdrożono na HA: 434 pliki zgodne, kontrola konfiguracji
i restart Core. Dodano dwie testowe encje cover, trzy suwaki input_number,
przełącznik dostępności i osobny projekt **HA3D TEST - Rolety i zaluzje 2B**, rev 3.
Pozycje 0/50/100, niezależny tilt, unavailable, Stop i sterowanie z natywnego
panelu HA w Dashboardzie: PASS. Oba wcześniejsze projekty bez zmian (201/278).
Późniejsza rewizja 231 pierwszego projektu pochodzi z potwierdzonej edycji
właściciela i została zachowana; oba wcześniejsze projekty otwierają się w Dashboard/Edit.
Odbiór mobilny, pełne Painting/transformacje wszystkich modeli przez UI oraz
warianty zewnętrzne/zasłony pozostają do wykonania. Backup i rollback local.41
w katalogu dowodów; kolejne checkpointy mają być od razu wdrażane i testowane na HA.
Szczegóły: [local.42](asset-library-covers.md), branch `codex/ha3d-covers-2b`.
Bez push, PR, Actions i release; beta lock i licencje zachowane.

**Local.43, 2026-10-25 — poprawka po odbiorze właściciela:** podnoszenie nie ściska
już całej siatki lameli. Wiszące lamele zachowują 45 mm rozstawu i niezależny tilt;
dolna belka zbiera kolejne lamele od dołu w płaski pakiet. Wspólna poprawka
Edit/Dashboard bez zmian modelu ani schematu. 16 testów / 13 427 asercji,
zakresowy TypeScript, Biome, cztery bundle i ZIP: PASS. Wdrożenie na HA,
kontrola konfiguracji i restart Core; 434 pliki zgodne, trzy projekty bajtowo
niezmienione. W projekcie testowym porównano 25/75% przy otwartych lamelach,
50% z tilt 0/100%, oba skrajne położenia oraz Dashboard/reload.
Backup/rollback local.42 w katalogu dowodów; [szczegóły](asset-library-covers.md#local43--stały-rozstaw-lameli-2026-10-25).
Bez push, PR, Actions i release.

**Local.44, 2026-10-25 — osłony zewnętrzne:** Exterior Roller Shutter i Facade
Venetian Blind w istniejącym Blinds & Shades. Kasety, stałe prowadnice, sloty
body/slats; pancerz chowany do kasety oraz szersze lamele fasadowe ze stałym
rozstawem i niezależnym tilt. Wspólny generator/ruch Edit/Dashboard, bez zmian
schematu ani istniejących GLB. 31 testów / 14 754 asercje, TypeScript, Biome,
cztery bundle i ZIP: PASS. Wdrożono na HA, kontrola konfiguracji i restart Core,
438 plików zgodnych. Dwie nowe encje cover i izolowane pomocniki; nowy projekt
**HA3D TEST - Oslony zewnetrzne 2B**, rev 10. Montaż z katalogu, wysokość z panelu
właściwości, bindingi, pozycje 0/50/100, Stop rolety, tilt fasadowej 0/100,
Dashboard i pełny reload: PASS. Trzy wcześniejsze projekty bajtowo niezmienione
względem aktualnego backupu (244/278/3). Backup/rollback local.43 i szczegóły
w [checkpointcie local.44](asset-library-covers.md#local44--osłony-zewnętrzne-2026-10-25).
Bez push, PR, Actions i release; beta lock i licencje zachowane.

**Local.46, 2026-10-25 — wymiary na życzenie właściciela:** cała biblioteka modeli
otrzymała strzałki szerokości/wysokości/głębokości 3D oraz szerokości/głębokości
2D, z podglądem, zapisem i pojedynczym Undo. Cztery osłony przy zmianie szerokości
dopasowują części i luzy, zachowując szerokość prowadnic; pozostałe GLB i inne
osie korzystają ze skali osi. Naprawiono przeliczenie kursora planu w Shadow DOM
HA. Compiler version 5 odtwarza artefakty bez migracji projektów.
50 testów / 15 629 asercji, 0 nowych błędów TypeScript względem 16 zastanych,
Biome i cztery bundle: PASS. Wdrożenie, kontrola konfiguracji i restart Core;
438 plików zgodnych. Nowy projekt **HA3D TEST - Wymiary modeli**, rev 16:
strzałki 2D/3D, Undo/Redo, szersza roleta i żaluzja, pozycje HA i niezależny tilt,
Dashboard/reload i natywne sterowanie HA. Dashboard obu projektów właściciela
otwiera się poprawnie. Cztery wcześniejsze projekty zachowane (257/278/3/10); użyto istniejących
pomocników. Paczka, ograniczenia i rollback local.44 w [checkpointcie](model-sizing.md).
Bez push, PR, Actions i release; beta lock i licencje zachowane.

**Local.48, 2026-10-26 — zasłona i Painting:** odebrano przez UI osobne kolory
części i transformacje czterech osłon w projekcie wymiarów, rev 25. Dodano Curtain
w istniejącym Blinds & Shades: dwie plisowane połówki zbierane poziomo, nieruchoma
szyna, osobne sloty body/fabric i niezależne dopasowanie szerokości. Wspólna
semantyka/interpolacja HA, bez nowych schematów ani silnika zachowań. Odbiór
roboczej local.47 wykrył znikanie prawej powierzchni po Painting; local.48 ma
zamkniętą geometrię tkaniny, widoczną z obu stron także z materiałem jednostronnym.
31 testów / 15 835 asercji, zakresowy TypeScript bez błędów, Biome, cztery bundle
i ZIP: PASS. Wdrożono i zrestartowano HA; 440 plików zgodnych. Osobny projekt
**HA3D TEST - Zaslona 2B**, rev 13: montaż z katalogu, szerokość 2.88 m, obrót,
Painting, binding, pozycje 0/50/100%, Stop, unavailable, natywne sterowanie HA
i Dashboard po pełnym reloadzie. Pięć wcześniejszych projektów zachowane
(257/278/3/10/25); dodano izolowane pomocniki zasłony. Paczka, ograniczenia
i rollback do local.46 w [checkpointcie](asset-library-curtains.md).
Bez push, PR, Actions i release; beta lock i licencje zachowane.

**Local.49, 2026-10-26 — encje bez pozycji i sam tilt:** poprawiono błędne
podnoszenie żaluzji, gdy `open/closed` opisuje tylko lamele. Przy jawnych funkcjach
tilt i braku funkcji podnoszenia stan nie wyznacza wysokości; raportowana pozycja
nadal ma pierwszeństwo. Jeden resolver obsługuje istniejące ruchy Edit/Dashboard.
36 testów / 15 968 asercji, zakresowy TypeScript bez błędów, Biome, cztery bundle
i ZIP: PASS. Wdrożenie na HA, kontrola konfiguracji i restart Core; 440 plików
zgodnych. Dwie izolowane encje MQTT bez `current_position`, funkcje 11/240,
oraz projekt **HA3D TEST - Brak pozycji i tilt 2B**, rev 3. Open/Close/Stop,
opening/closing bez przewidywania pozycji, tilt 0/50/100% bez podnoszenia belki,
unavailable, natywne sterowanie i Dashboard po pełnym reloadzie: PASS.
Sześć wcześniejszych projektów zachowane (257/278/3/10/25/13), główna konfiguracja
i wcześniejsze pomocniki bez zmian. Backup/rollback local.48 i ograniczenia
w [checkpointcie](cover-capabilities.md). Bez push, PR, Actions i release.

**Local.52, odbiór 2026-11-13 — firana, montaż i wąski ekran.** Katalog
Blinds & Shades obejmuje sześć osłon. Sheer Curtain ma osobne materiały szyny
i półprzezroczystej tkaniny oraz korzysta z ruchu istniejącej zasłony.
Wstawianie z katalogu na obie strony prostej ściany działa także w planie 2D.
Panel właściwości osadzony w HA jest widoczny przy wąskim oknie.
51 testów / 17 153 asercji, 0 nowych błędów zakresowego TypeScript, cztery
bundle i ZIP. Na HA zweryfikowano 442 pliki i zachowanie siedmiu wcześniejszych
projektów (257/278/3/10/25/13/3). Projekt **HA3D TEST - Montaz i firana 2B**, rev 23,
zawiera sześć modeli i sześć powiązań z encjami testowymi. Dashboard po reloadzie
zachowuje półprzezroczystość firany i otwiera natywne sterowanie HA. Szczegóły
montażu, odbioru i rollbacku w [checkpointcie local.52](cover-mounting-and-sheer.md).

Właściciel potwierdził działanie po odbiorze dotykowym local.52 i polecił
przejść do pierwszego fragmentu 2C.

### 2C — Okna, drzwi i kontaktrony — DONE

Okno rozwierne/uchylne/rozwierno-uchylne, drzwi wewnętrzne/zewnętrzne/przesuwne,
brama garażowa, furtka. Wiązania `binary_sensor` z właściwą klasą, `cover`
i odpowiednie encje sterujące. Akceptacja: konfigurowalne otwieranie i kierunek;
unavailable = nieznane, bez fałszywej animacji; pojedynczy kontaktron nie rozróżnia
uchyłu i pełnego otwarcia. Zależności: 2B/kontrakt ruchu.

**Local.53 — pierwszy fragment 2C.** Pojedyncze okno rozwierne używa
przypisania `binary_sensor` klasy `window` lub `opening`, istniejącego zawiasu
i klipu GLB. Sprawdzono na HA otwarcie w Edit, otwarcie i zamknięcie w Dashboardzie,
utrzymanie pozycji po utracie odczytu oraz zapis i odświeżenie. Projekt
**HA3D TEST - Kontaktron okna 2C**, rev 2. [Checkpoint local.53](window-contact.md).

**Local.54 — regulacja otwarcia na życzenie właściciela.** Przy przypisaniu
kontaktronu można ustawić kąt skrzydła 0–90°. Nowe przypisania zaczynają od 30°.
Sprawdzono na HA zmianę w Edit, zapis ustawienia oraz otwarcie na 30°
w Dashboardzie po odświeżeniu. [Checkpoint local.54](window-contact.md#local54--kąt-otwarcia-modelu).

**Local.55 — drzwi rozwierne z kontaktronem.** Istniejący model jednoskrzydłowy
reaguje na `binary_sensor` klasy `door`. Edit i Dashboard pokazują otwarcie 30°
zgodnie ze stroną zawiasu i kierunkiem otwarcia określonymi w modelu. Zapis i
odświeżenie sprawdzono w projekcie **HA3D TEST - Kontaktron drzwi 2C**, rev 2.
[Checkpoint local.55](door-contact.md).

**Local.56 — drzwi przesuwne z kontaktronem.** Istniejący model **Sliding**
reaguje na `binary_sensor` klasy `door` i używa ustawionego kierunku przesuwu.
W projekcie **HA3D TEST - Drzwi przesuwne 2C**, rev 2, sprawdzono Edit,
Dashboard, utratę odczytu i ponowne otwarcie po odświeżeniu.
[Checkpoint local.56](door-contact.md#local56--drzwi-przesuwne).

**Local.57 — okna uchylne oraz drzwi chowane i na szynie.** Dwa kierunki uchyłu
z suwakiem 0–60° i dwa warianty drzwi korzystają z istniejącej geometrii i ruchu.
Cztery modele odebrano w jednym projekcie **HA3D TEST - Okna i drzwi 2C**.
[Checkpoint local.57](opening-contacts-batch.md).

**Local.58 — bramy segmentowa i uchylna z encją cover.** Oba istniejące modele
korzystają z raportowanej pozycji 0–100%, własnej geometrii ruchu i wspólnej
semantyki HA. Open/Close/Stop/Position oraz czas interpolacji są dostępne
w panelu przypisania. Na HA sprawdzono Edit, Dashboard, pozycje 0/50/100%,
Stop, unavailable, natywne sterowanie i pełne odświeżenie. Projekt
**HA3D TEST - Bramy garazowe 2C**, rev 3. Zachowano 12 wcześniejszych projektów;
442 pliki instalacji zgodne. [Checkpoint local.58](garage-cover.md).

**Local.59 — wybór rozwarcia albo uchyłu.** Dla pojedynczego Casement przy
przypisaniu kontaktronu można wybrać Turn/Tilt i kąt 0–90° / 0–60°.
Uchył zachowuje dolną krawędź skrzydła, a pojedynczy kontaktron nadal zgłasza
wyłącznie otwarte/zamknięte. Oba tryby, zmianę na tym samym modelu, zapis/reload,
unavailable i usunięcie przypisania sprawdzono na HA. Projekt
**HA3D TEST - Rozwarcie i uchyl 2C**, rev 10, rozwarcie 45° i uchył 12°.
Zachowano 13 wcześniejszych projektów; 442 pliki instalacji zgodne.
[Checkpoint local.59](window-contact-modes.md).

**Local.60 — furtka i regulacja kąta drzwi.** Nowy autorski **Wicket Gate**
w Items → Outdoor ma nieruchome słupki, malowane skrzydło i przypisanie
kontaktronu klasy `door` albo `opening`. Furtka i istniejące drzwi rozwierne
mają osobny kąt 0–90° w przypisaniu HA. Na HA odebrano dodanie z katalogu,
Painting, kąty 0/45/90°, niezależne drzwi 18°, otwarcie/zamknięcie,
unavailable i Dashboard po pełnym odświeżeniu. Projekt
**HA3D TEST - Furtka i kat drzwi 2C**, rev 13. Zachowano 14 wcześniejszych
projektów; 445 plików instalacji zgodne. 44 testy Bun / 273 asercje,
3 testy Python, zakresowy TypeScript, Biome i build: PASS.
[Checkpoint local.60](wicket-gate.md).

**Local.61 — odbiór zaplanowanego zakresu 2C.** Kontaktron animuje oba skrzydła
okna French oraz drzwi Double i French. Kąt 0–90° jest wspólny dla skrzydeł
danego modelu. Na HA sprawdzono cztery modele, w tym okno z prawym zawiasem
oraz drzwi otwierające się do wewnątrz i na zewnątrz. Potwierdzono zmianę stanu
w Edit i Dashboardzie, utratę odczytu okien, odświeżenie i zapis czterech kątów.
45 testów / 287 asercji, zakresowy TypeScript, Biome i build przeszły.
445 plików instalacji zgodnych z paczką. Zachowano 15 wcześniejszych projektów.
[Checkpoint local.61](opening-pairs.md).

Zakres odbioru obejmuje modele wymienione w checkpointach local.53–61.
Folding i Garage Roll-Up pozostają poza odebraną obsługą HA.

### 2D — Gniazda, łączniki i czujniki — DONE

Gniazdo zwykłe/smart, łącznik pojedynczy/podwójny, przycisk KNX, panel dotykowy,
termostat, PIR/obecność, temperatura, zalanie, dym i otwarcie. Akceptacja:
adekwatne domeny/klasy, subtelny wskaźnik lub etykieta; animacja tylko gdy potrzebna.
Zależności: odebrany katalog, wspólne stany.

**Local.62 — pierwszy pakiet.** W Items → Electrical & Sensors są Smart Outlet,
Wall Switch i PIR Motion Sensor. Modele używają montażu ściennego, osobnych
slotów Body/Panel oraz etykiet i sterowania z istniejących powiązań HA.
W osobnym projekcie sprawdzono montaż z katalogu, filtrowanie encji, Painting,
sterowanie, stany PIR i zapis po odświeżeniu. 33 testy i 116 asercji,
zakresowy TypeScript, Biome i build przeszły. 452 pliki instalacji zgodne,
16 wcześniejszych projektów zgodnych z kopią sprzed wdrożenia.
[Checkpoint local.62](electrical-devices.md).

**Local.63 — czujniki temperatury, zalania i otwarcia.** Katalog Electrical &
Sensors obejmuje dwa nowe modele ścienne i jeden podłogowy. Panel przyjmuje
tylko odpowiednie domeny i klasy. Dashboard pokazuje aktualną temperaturę
z jednostką, mokro/sucho, otwarte/zamknięte i stan niedostępny. Odbiór w HA
potwierdził montaż i zapis przypisań oraz zmianę wszystkich etykiet i odświeżenie.
36 testów i 162 asercje, zakresowy TypeScript, Biome i build przeszły.
458 plików zgodnych z paczką, 17 wcześniejszych projektów zgodnych z kopią.
[Checkpoint local.63](sensor-devices.md).

**Local.64 — czujnik dymu i termostat.** Smoke Detector montuje się od spodu
sufitu i pokazuje `Clear`, `Smoke detected` oraz `unavailable`. Wall Thermostat
montuje się na ścianie i korzysta z nastawy oraz trybów encji `climate`.
Na HA potwierdzono alarm, odświeżenie, zmianę trybu i temperatury zadanej w Edit
i w natywnym dialogu Dashboardu. 39 testów i 202 asercje, zakresowy TypeScript,
Biome i build przeszły. 462 pliki zgodne z paczką, 18 wcześniejszych projektów
zgodnych z kopią. [Checkpoint local.64](smoke-thermostat.md).

**Local.65 — zwykłe gniazdo i podwójny łącznik.** Standard Outlet jest lokalnym
modelem ściennym bez sterowania HA. Double Wall Switch pozwala przypisać osobne
encje do lewego i prawego klawisza, również z tej samej domeny. W Dashboardzie
wybór łącznika otwiera dwa oddzielne sterowania. Na HA potwierdzono montaż,
niezależne przełączanie, zapis i odświeżenie. 52 testy Bun i 17 testów Python,
zakresowy TypeScript, Biome i build przeszły. 466 plików zgodnych z paczką,
19 wcześniejszych projektów zgodnych z kopią. [Checkpoint local.65](double-wall-switch.md).

**Local.66 — przycisk KNX i panel dotykowy.** KNX Push Button obsługuje
`button` i `input_button`. **Press** wysyła akcję i wyświetla czas
potwierdzony przez HA. Wall Touch Panel otwiera listę przypisanych urządzeń.
Na HA potwierdzono montaż obu modeli, naciśnięcie przycisku, przełączanie
pomocnika oświetlenia i odczyt temperatury po odświeżeniu. 54 testy Bun i 17
testów Python, zakresowy TypeScript, Biome i build przeszły. 470 plików zgodnych
z paczką, 20 wcześniejszych projektów zgodnych z kopią.
[Checkpoint local.66](knx-touch-panel.md).

Odebrano wszystkie 12 pozycji z etapu 2D, licząc PIR i obecność jako jedną.

### 2E — Ogród i instalacje — DONE

Zraszacz wynurzalny/obrotowy, zawór/elektrozawór, pompa, wentylator,
klimatyzator, rekuperator, opcjonalna warstwa podłogówki, czujniki, brama wjazdowa.
Akceptacja: zraszacz OFF bez wody, ON z lekką stylizowaną animacją; jedna encja
strefy może zasilać kilka modeli. Zależności: katalog i kontrakt ruchu/stanu.

**Local.67 — pierwszy model.** W Items → Outdoor jest **Pop-Up Rotary Sprinkler**
ze slotami Body i Panel. Encja `switch` lub `input_boolean` może sterować kilkoma
zraszaczami. Gdy HA zgłasza `on`, głowica wysuwa się i pokazuje trzy obrotowe
strumienie. Przy `off` głowica chowa się. W osobnym projekcie HA potwierdzono
montaż w 2D i 3D, Painting, zapis wspólnego przypisania, obrót strumieni w Edit
i Dashboardzie po odświeżeniu oraz ich zanik po wyłączeniu. 76 testów Bun,
20 testów Python, zakresowy TypeScript, Biome i ZIP przeszły. 473 pliki instalacji
zgodne z paczką i 21 wcześniejszych projektów zgodnych ze świeżą kopią.
[Checkpoint local.67](rotary-sprinkler.md).

**Local.68 — sektor zraszania i animacja wody.** W Edit → Home Assistant można
ustawić kąt 0–360° i prędkość przemiatania 5–120°/s osobno dla każdego zraszacza.
Głowica płynnie się wysuwa, a strumień rozdziela się na krople, które zachowują
kierunek wypływu. Na HA potwierdzono sektor 120° przy 60°/s i stały kierunek 0°
sterowane jedną encją w Edit i Dashboardzie, także po odświeżeniu. 63 testy Bun,
zakresowy TypeScript, Biome i ZIP przeszły. Zweryfikowano 473 pliki i trzy
projekty z kopii sprzed wdrożenia.
[Checkpoint local.68](rotary-sprinkler.md#local68--sektor-zraszania-i-animacja-wody).

**Local.69 — elektrozawór nawadniania.** W Items → Outdoor jest **Irrigation
Solenoid Valve**. Model i etykieta pokazują stan Open, Closed lub Unavailable.
W Edit i Dashboardzie potwierdzono wspólne sterowanie elektrozaworem i dwoma
zraszaczami z testowej encji `switch`, działanie po odświeżeniu oraz zanik
strumieni po utracie dostępności i po wyłączeniu. 65 testów Bun, zakresowy
TypeScript, Biome i ZIP przeszły. 476 plików instalacji odpowiada paczce.
Porównano wszystkie cztery wcześniejsze projekty ze świeżą kopią.
[Checkpoint local.69](irrigation-solenoid-valve.md).

**Local.70 — pompa nawadniania.** W Items → Outdoor jest **Irrigation Pump**.
Kontrolka oraz etykieta odróżniają Running, Stopped i Unavailable. Wentylator
silnika obraca się przy potwierdzonym stanie `on`. Na HA odebrano montaż w 2D,
sterowanie pompą i zraszaczem z jednej encji testowej w Edit i Dashboardzie,
odświeżenie, utratę dostępności i wyłączenie. Przeszło 86 testów Bun, zakresowy
TypeScript, Biome i ZIP. Zweryfikowano 479 plików i zachowano pięć wcześniejszych
projektów. [Checkpoint local.70](irrigation-pump.md).

**Local.71 — wentylator podłogowy.** W Items → Appliance jest **Floor Fan**
z przypisaniem encji `fan`. Model pokazuje stan i animuje łopatki zgodnie
z procentem zgłaszanym przez HA. Na HA potwierdzono montaż 2D, włączenie w Edit,
sterowanie z Dashboardu, zmianę 30% → 100% w natywnej karcie, odświeżenie
i stan Unavailable. 93 testy Bun, 17 testów Python, zakresowy TypeScript,
Biome i ZIP przeszły. Zweryfikowano 482 pliki, sześć wcześniejszych projektów
zgodnych z kopią. [Checkpoint local.71](floor-fan.md).

**Local.72 — klimatyzator i rekuperator.** W Items → Appliance są **Wall Air
Conditioner** i **Heat Recovery Ventilator**. Klimatyzator steruje klapką według
`hvac_action`. Rekuperator obraca wirnik zgodnie z pracą i procentem encji `fan`.
Na HA potwierdzono montaż ścienny obu modeli, Idle, Cooling i Heating, zmianę
nastawy, wentylację 40% i 100%, odświeżenie, Unavailable i wyłączenie.
97 testów Bun, zakresowy TypeScript, Biome i ZIP przeszły. Zweryfikowano 488
plików instalacji i siedem wcześniejszych projektów. [Checkpoint local.72](wall-hvac.md).

**Local.73 — brama przesuwna i czujniki ogrodowe.** W Items → Outdoor są
**Sliding Driveway Gate**, **Soil Moisture Sensor** i **Rain Sensor**.
Na HA potwierdzono montaż w 2D, sterowanie bramą i ruch skrzydła przy zmianie
pozycji, utrzymanie pozycji przy utracie dostępności, odczyt wilgotności
i stanu deszczu oraz zapis i odświeżenie Dashboardu. 85 testów Bun, zakresowy
TypeScript, Biome i ZIP przeszły. Zweryfikowano 497 plików instalacji i osiem
wcześniejszych projektów. [Checkpoint local.73](outdoor-gate-sensors.md).

Opcjonalna warstwa podłogówki pozostaje odłożona.

## 3 — SMART HOME VISUAL BEHAVIORS

- **Status:** IN PROGRESS.
- **Cel/zakres:** wspólna semantyka rolet/żaluzji, drzwi/okien/kontaktronów,
  gniazd/przełączników, czujników, ogrzewania/klimatyzacji, zraszaczy, bram/furtek
  i dodatkowych urządzeń.
- **Akceptacja:** zachowania reagują tylko na dostępne atrybuty HA, poprawnie
  reprezentują unknown/unavailable i współdzielą adaptery między modelami.
- **Zależności:** katalog i kontrakty urządzeń z etapu 2.
- **Checkpoint:** local.87, [odbiór zachowań urządzeń i nawigacji](device-states-and-navigation.md).
  Local.85: [światło lamp liczone w shaderze](surface-light-shader.md).
  Local.84: [światło w narożnikach i przy drzwiach](light-contact-and-editor-navigation.md#światło-w-narożnikach-i-przy-drzwiach).
  Local.80: [oświetlenie ścian od lamp HA](wall-light-response.md).
  Local.79: [prędkość wentylatorów i odczyty na etykietach](fan-controls-and-bindings.md).
  Local.78: [stan pracy termostatu](thermostat-activity.md).
  Local.77: [stany podwójnego łącznika](double-wall-switch-states.md).
  Local.76: [nawiew i zasięg zraszania](airflow-and-spray-distance.md).
  Local.75: [sterowanie osłonami](dashboard-cover-controls.md).
  Local.74: [czytelne stany urządzeń](dashboard-device-labels.md).
- **Następny krok:** przy kolejnych zgłoszeniach weryfikować konkretne modele
  i ich stany w Edit i Dashboardzie. Odbiór local.87 obejmuje reprezentatywne
  osłony, bramę, czujnik deszczu, HVAC, wentylator i zraszacz.
- **Oświetlenie:** local.85 liczy tłumienie lamp i zasłanianie przez
  przegrody dla każdego piksela. Pomiar WebGL potwierdził ciągłą krawędź
  światła i brak przecieku przez parę zamkniętych drzwi. Odbiór Dashboardu
  i Edit wykonano w izolowanym projekcie HA.

## 4 — EDYTOR I KONFIGURATOR

- **Status:** PARTIAL — Spatial Workspace w Dashboard i Edit, uporządkowany widok Projects,
  uchwyty wymiarów, wybór encji według domeny, skrót z inspektora i odebrany import własnego GLB.
- **Cel/zakres:** wygodne przypisania i podpowiedzi domen HA, parametry animacji,
  montaż/orientacja/wymiary, zakres ruchu, stany wizualne, zarządzanie biblioteką
  i import własnego GLB.
- **Akceptacja:** konfiguracja w UI bez JSON, kompatybilny zapis/reload;
  wykorzystanie już dostępnego importu i paneli zamiast ich duplikowania.
- **Zależności:** sprawdzone potrzeby modeli etapu 2 i zachowań etapu 3.
- **Checkpoint:** [Build, nawierzchnie i wyrównywanie](spatial-workspace.md#build-nawierzchnie-i-wyrównywanie).
  Local.107: [światło akwarium, sterowanie bramą i nawiew](spatial-workspace.md#światło-akwarium-sterowanie-bramą-i-nawiew).
  Local.106: [montaż lamp, przypisania i przyciąganie](spatial-workspace.md#montaż-lamp-przypisania-i-przyciąganie-local106).
  Local.103: [rozmieszczanie obiektów i obsługa urządzeń](spatial-workspace.md#rozmieszczanie-obiektów-i-urządzenia-local103).
  Local.99: [przejście z Dashboardu do Edit](spatial-workspace.md#przejście-do-edytora-local99).
  Local.98: [układ szuflady mobilnej](spatial-workspace.md#szuflada-mobilna-local98).
  Local.97: [wyrównanie paneli i kompasu](spatial-workspace.md#wyrównanie-paneli-local97).
  Local.96: [wspólny pasek trybów i przebudowane panele](spatial-workspace.md#nawigacja-i-panele-local96).
  Local.94: [stałe narzędzia, przypisania encji i natywne Devices](spatial-workspace.md#poprawki-po-odbiorze-local94).
  Local.92: [Spatial Workspace po wyborze wariantu B](spatial-workspace.md).
  [Dom z ogrodem i pomocniki do odbioru na HA](demo-house.md), projekt z dwiema
  kondygnacjami, 54 przypisaniami i 48 pomocnikami.
  Local.89: [pierwsze uporządkowanie nawigacji](interface-redesign.md).
  Local.87: [paski nawigacji, sterowanie i własny GLB](device-states-and-navigation.md).
  Local.84: [nawigacja i powiązania Home Assistant](light-contact-and-editor-navigation.md#nawigacja-i-przypisania).
  Local.79: [wybór i podmiana encji](fan-controls-and-bindings.md#wybór-encji-w-edit).
  Local.46: [strzałki wymiarów całej biblioteki](model-sizing.md).
- **Następny krok:** odebrać przejścia między drzewem sceny, Build i
  inspektorem na projekcie **HA3D Demo — Dom z ogrodem**.

## 5 — WYDAJNOŚĆ I URZĄDZENIA MOBILNE

- **Status:** PARTIAL — shader lamp i tekstura ich stanów local.85,
  szybsze przygotowanie cache local.82, aktualizacje
  buforów światła local.81, doświetlanie ścian local.80, aktualizacje etykiet
  local.79 i pauzy edycji local.35. Odbiór na urządzeniach mobilnych PLANNED.
- **Cel/zakres:** duże instalacje i płynność Windows/iPad/iPhone/Android/tablety
  ścienne; współdzielenie geometrii/materiałów, instancing, cache, aktualizacje
  tylko zmienionych urządzeń, LOD wyłącznie gdy pomiary uzasadnią koszt.
- **Akceptacja:** porównywalne pomiary czasu klatki, draw calls, pamięci i reakcji
  stanów; odbiór na rzeczywistych urządzeniach. Brak przebudowy sceny po stanie lampy.
- **Zależności:** reprezentatywne modele/sceny z etapu 2; obecny Surface Response.
- **Checkpoint:** local.82, [przygotowanie cache światła i diagnostyka](surface-cache-preparation.md).
  Local.94: [usunięcie cyklicznych przebudów światła w Edit](spatial-workspace.md#poprawki-po-odbiorze-local94).
  Local.84: [dolny panel na wąskiej scenie](light-contact-and-editor-navigation.md#nawigacja-i-przypisania).
  Local.81: [aktualizacje buforów światła w scenie z 64 lampami](surface-light-updates.md).
  Local.80: [koszt przygotowania i rysowania ścian](wall-light-response.md#pomiary).
  Local.79: [pomiar aktualizacji etykiet](fan-controls-and-bindings.md#aktualizacje-etykiet).
  Local.35: test dodania okna w Asset Library v1.
- **Następny krok:** zmierzyć czas workera, instalacji cache i płynność
  sceny z wieloma źródłami na rzeczywistym telefonie lub tablecie. Do pomiaru
  użyć wiersza **Surface cache** w diagnostyce Dashboardu.

## 6 — DOPRACOWANIE PRODUKTU

- **Status:** PARTIAL — wdrożono wybrany wariant B interfejsu.
- **Cel/zakres:** UX, diagnostyka serwisowa, import/export, dokumentacja,
  kompatybilność projektów i stabilizacja beta.
- **Akceptacja:** odtwarzalny odbiór instalacji/aktualizacji/rollbacku i projektów,
  opisane ograniczenia. Stable oraz HACS defaults wymagają osobnej decyzji właściciela.
- **Zależności:** odbiór etapów 2–5; `BETA_RELEASE_LOCK`, licencja ewaluacyjna
  i dotychczasowe noty Pascal/third-party pozostają w mocy.
- **Checkpoint:** local.99, [stabilne przejście do edytora](spatial-workspace.md#przejście-do-edytora-local99).
- **Następny krok:** aktualizować na podstawie realnych problemów beta, bez publikacji
  w ramach 2A.1.

## Kontynuacja i checkpointy

Po „kontynuuj” sprawdzić Git, ostatni dokument checkpointu i aktualny etap.
Po większym fragmencie zapisać status, commit/branch, wyniki i ograniczenia testów,
status CI, paczkę i rollback. Staging wyłącznie jawnie wybranych źródeł, bez
buildów, logów, prywatnych scen/GLB i runnerów. Checkpointy etapu 2D są lokalne:
bez push, PR, merge, Actions i release. Łączyć powiązane zmiany z kilku etapów,
gdy można je sprawdzić we wspólnym odbiorze i wdrożyć razem.
