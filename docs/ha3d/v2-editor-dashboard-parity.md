# HA3D — wspólny wygląd Dashboard / Edit, local.29

2026-10-18. Local.28 uruchamiało PlayCanvas w Edit, ale mapowało oryginalne tekstury oraz światła Three. Dashboard korzystał z innej, celowo stylizowanej prezentacji. Sam wspólny silnik nie zapewniał zgodnego obrazu.

## Zmiana

- Edit używa teraz tych samych `applyStylizedMaterials`, `PreviewLighting`, `SurfaceResponse`, `PreviewPresentation` i `previewSolar` co Dashboard: Soft Premium, matowa paleta, proceduralne wykończenie podłóg, szkło, hemisferyczny ambient, łagodny key, ograniczona odpowiedź lamp w pomieszczeniach, AO i delikatne krawędzie.
- Nie przerabiano modeli ani plików tekstur. Dashboard celowo zastępuje fotograficzne tekstury swoją prezentacją; identyczna reguła obowiązuje teraz w Edit. Materiały źródłowe i geometria pozostają własnością dotychczasowego grafu, bez zapisu zmienionych materiałów do projektu.
- W Edit nie uruchamia się drugi zestaw dynamicznych lamp/cieni. Prezentacja ma jeden key i zero map cieni, jak Dashboard. Źródła pochodzą z tych samych przypisań HA i efektów katalogowych; stany encji, Auto/Manual, czas, orientacja północy i jakość używają wspólnych danych i preferencji.
- Metadane żywego grafu korzystają z tego samego `buildManifest`, z opcjonalnym rejestrem aktualnych obiektów zamiast nazw eksportu. Nie powstaje GLB przy każdym ruchu. Geometria reaguje od razu, a kosztowniejsza prezentacja odświeża się po zmianach z krótkim opóźnieniem; ruchy samych helperów nie przebudowują oświetlenia.
- Zakresy materiałów żywych siatek są przekazywane do ekstrakcji powierzchni, aby trójkąty podłóg nie były zliczane wielokrotnie. Niewidoczne proxy nie stają się widocznym szkłem; horyzont i techniczne siatki pomijane w eksporcie nie przykrywają wspólnego tła.
- Warstwy edytora powstają dopiero po inicjalizacji Application, żeby nie kolidowały z ID World/Depth. Efekt końcowy czeka na rysowalną scenę. Naprawiono też inicjalizację prezentacji bez lamp; nie dodaje ona fikcyjnego źródła światła.
- Zrzuty kierują efekt końcowy do docelowego render targetu. Pełny odbiór UI eksportu zrzutów pozostaje poza tą próbą.

## Weryfikacja

- 16 testów / 464 asercje / 0 fail: zgodność metadanych rejestru i eksportu, światowe pozycje lamp, brak mutacji projektu, wspólne materiały/shadery, pomijanie tekstur w wejściu Soft Premium, zakresy podłóg, geometria i solar. Targeted TypeScript oraz Biome: PASS.
- Lokalna kopia: PlayCanvas Edit z Soft Premium, Fit/Top, budowanie ściany (18 → 19, rev133), zapis oraz undo (18, rev134). Audyt fixture: brak błędów i wywołań usług HA. Zmiana stanów fixture przełącza aktywne źródła z 6 na 0; jeden key i zero map cieni pozostają stałe.
- Nie wykonano pełnego odbioru wszystkich narzędzi i wszystkich shaderów TSL. Dotychczasowe kontrolery Pascal/R3F nadal obsługują edycję i picking; obraz rysuje PlayCanvas.

## Odbiór w rzeczywistym HA — 2026-10-19

- Zainstalowane local.29 i Build ID z sekcji poniżej potwierdzono w panelu HA. Dashboard i Edit porównano na tym samym projekcie przy Manual 12:00; wspólne materiały, podłogi, przeszklenia, tło i łagodne oświetlenie są widoczne w obu trybach.
- W Edit potwierdzono PlayCanvas 2.23.2 / `playcanvas-editor` i Soft Premium, jeden key, zero map cieni oraz sześć aktywnych źródeł z rzeczywistych przypisań HA. Edytor nie uruchamia dodatkowego renderera Three.
- Dokończono próbę pickingu: kliknięcie ściany otwiera zaznaczenie `Wall 19` i istniejące akcje edycji. Nie wykonywano mutacji sceny HA. Kamera Fit/Iso i zoom działają także w wąskim układzie panelu.
- Przywrócono wcześniejszy tryb Auto; kontrolka potwierdza Auto = 1, Manual = 0. Zapamiętana godzina Manual pozostaje 12:00.
- Magazyn projektów przed aktualizacją i po końcowych próbach ma identyczny SHA256: .
- Oryginalne zrzuty przeglądarki: `dist/ha3d-playcanvas-editor/local29/ha-dashboard-manual12.jpg`, `ha-editor-manual12.jpg` oraz `ha-editor-final-auto-2026-10-19.jpg`. Ostatni pokazuje tryb Auto w nocy i zaznaczoną ścianę.

## Paczka

`dist/ha_3d_dashboard-v0.3.0-beta.28-local.29.zip`, 26 181 205 B, 400 wpisów.

- SHA256: `c241b8ca2904b97816ea46f16e9edb5c4e45bf76cee7913cd6c06ca931eabe5a`.
- Build ID: `962efb63ae410118abf7c11effd53a43e7edd0ef94be44948db45620559e15b1`.
- CRC, tożsamość bundli, komplet ikon, brak danych prywatnych w ZIP-ie, licencje, prywatne artefakty rev132 i zachowanie 28 wcześniejszych ZIP-ów: PASS.
- Siedem plików runtime skopiowano do HA i zweryfikowano SHA256. Kopia poprzedniej instalacji i magazynu projektów jest wyłącznie lokalnie: `dist/ha3d-playcanvas-editor/local29/ha-installed-local28/`.

Bez push, PR, Actions, publikacji, zmiany schematu i migracji projektów.
