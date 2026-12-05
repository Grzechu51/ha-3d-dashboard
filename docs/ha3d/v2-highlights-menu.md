# HA3D V2 — Highlights i menu, local.22

2026-10-18. Dwie zamówione poprawki zaimplementowane i sprawdzone lokalnie. Bazą jest zaakceptowany przez użytkownika w rzeczywistym HA HUD local.21. Domyślnego `/ha-3d` nie zmieniono. Automatyzacja artefaktów pozostaje osobnym etapem.

## Highlights

Sprawdzono źródła V1: `Ha3dDashboardInteractions`, `Ha3dSilhouetteHighlights` i `highlight-contour.ts`. V1 rysuje złoty obrys wszystkich obiektów z włączonym przypisaniem HA, niezależnie od ON/OFF encji. Wybrany obiekt ma jaśniejszy i mocniejszy kontur. Części jednego obiektu współdzielą logiczne ID; kontur jest widoczny także przez ścianę, ale ukryte obiekty i wyłączone warstwy nie uczestniczą w masce. To informacja o interaktywności, bez zmiany stanów HA lub jasności lamp.

V2 odtwarza ten kontrakt w PlayCanvas. Parametry próbkowania, kolory, promienie obrysu i funkcję ograniczania rozdzielczości wydzielono do czystego `highlight-style.ts`, używanego przez oba renderery. W V1 wartości i działanie pozostały takie same.

V2 wykorzystuje osobną maskę ID z najbliższym filtrowaniem, filtrowaną coverage i kompozycję po istniejącym Soft Premium. Pozycja, orientacja, rzut, proporcje i rozmiar maski podążają za bieżącą kamerą. Instancje maski współdzielą geometrię i transformacje źródła, mają własny nielitowany materiał oraz `pick=false` / `castShadow=false`. Nie zmieniają materiałów źródłowych ani bufora pickingu.

ON/OFF działa w belce i Settings, przez istniejącą preferencję `ha3d-dashboard-display:v1`. OFF usuwa efekt z kolejki postprocessingu i wyłącza kamerę maski: 0 dodatkowych przebiegów. ON: maska + coverage + kompozycja, z limitem rozdzielczości takim jak w V1. Nie dodano dynamicznych lamp ani map cieni. Logika stanów, Labels, poleceń HA i oświetlenia pozostaje niezmieniona.

## Boczne menu

Usunięto prowizoryczne zakładki Scene/Menu/Settings/Home Assistant oraz przyciski Build/Edit i Items/Edit. Zachowano współdzielony kontener menu V1, zamykanie i układ sceny. Nagłówek otrzymał niewielki slot na istniejący typ akcji: koło zębate Settings i powrót do kontrolek. Bez nowego systemu routingu lub zależności od edytora w module PlayCanvas.

Menu pokazuje dotychczasową kartę HA. Settings zawiera ustawienia widoku, zwinięte informacje Scene/Diagnostics oraz **Legacy V1**. Funkcje Build/Items pozostają w Edit, dostępne przez istniejący górny przycisk. Konfiguracja karty pozostaje zamontowana przy przejściu Menu ↔ Settings, więc nie jest odtwarzana przy każdym takim przejściu.

Sprawdzono prywatny dokument rev132: CCT, Parapet, Łóżko i Monitor to cztery zapisane karty Mushroom Light. Ich encje mają odpowiednio 4, 2, 1 i 1 przypisanych modeli. Dwie kontrolki Adaptive to osobne zapisane karty Tile encji switch, bez przypisania do modelu 3D. Zachowano całą konfigurację Lovelace, akcje, kontrolki jasności/koloru/CCT i warunek widoczności. Nie ograniczano menu wyłącznie do encji obecnych w GLB. Dokładny audyt pozostaje w ignorowanym `dist/ha3d-v2-highlights-menu/menu-binding-audit.json`.

## Sprawdzenie zmienionych funkcji

- **22 testy PASS / 139 asercji / 0 fail**, 5 plików: maska i widoczność V2, dotychczasowy kontrakt obrysu V1, interakcje, preferencje i konfiguracja menu. Bez pełnej regresji całego projektu i benchmarku 100 lamp.
- Targeted TypeScript runtime/UI: PASS. Biome 7 zmienionych TS/TSX: PASS. Build modułów V1/V2 i CSS: PASS. Znane ostrzeżenia Bun directory mismatch i upstream JSX key/spread pozostają.
- Chromium / Windows / fixture rzeczywistego GLB rev132: Highlights ON/OFF, Top/Orthographic, Iso/Perspective, orbit/zoom oraz resize po otwarciu menu: PASS. W tej scenie maska obejmuje 6 obiektów / 7 części geometrii, bez konturów części wewnątrz wspólnego ID.
- Picking modelu przy Highlights ON i Labels OFF: jedna komenda na tap, właściwy stan OFF, mocniejszy obrys wybranego obiektu. More-info i ponowne ON: PASS. Orbit/zoom i zewnętrzne zmiany OFF/ON bez dodatkowych komend; obrysy pozostają niezależne od stanu lamp.
- Włączenie Highlights nie zmienia preferencji Labels. OFF przetrwało Projects → Dashboard V2 i ponowne utworzenie runtime. Wybrany obiekt jest czyszczony po zamknięciu panelu urządzenia. Cache oświetlenia zachowuje generację 1 i 29686 promieni; 0 lokalnych shadow lights.
- Menu nie ma prowizorycznych zakładek ani Build/Items; Settings działa, Legacy V1 jest poza głównym menu kontrolek i poprawnie przełącza do V1 z tym samym projektem. Istniejący eksport i awaryjny ekran braku artefaktów pozostawiono bez zmian.
- Porównanie sceny local.21 i local.22 z Highlights OFF, tą samą kamerą, godziną 12:00 i Labels OFF: bez widocznej regresji materiałów/oświetlenia; średnia różnica odczytanych screenshotów JPEG około 0.218/255. To porównanie screenshotów, nie deklaracja identyczności surowych pikseli GPU.
- Konsola aplikacji: 0 błędów. Fixture nie zawiera natywnego frontendu Lovelace, dlatego nie służy do ponownego odbioru prawdziwych kart Mushroom/Tile. Kontrakt i konfigurację zachowano; nowa paczka nie była testowana przez agenta w rzeczywistym HA ani na fizycznym iOS.

Nie zmieniono systemu światła, PlayCanvas, GLB, manifestu sceny, Scene Compilera, formatu projektów, przypisań ani danych HA. Prywatne artefakty rev132 i 21 starszych ZIP-ów zachowane bajtowo. Licencja beta, third-party notices i beta lock pozostają.

## Paczka

Manual ZIP: `dist/ha_3d_dashboard-v0.3.0-beta.28-local.22.zip`, **23 306 148 B / 398 wpisów**.

- Build ID: `d6374206199054bef24931d4fd0290ae2af2aaf0cb34f61b4b22a616a9d9d694`
- SHA256: `d27ce078cd541b9fa232f044e4944cb7785ac5174300de4c1a8f79834ca9348f`

CRC, przeliczenie Build ID, zgodność trzech bundli i izolacja modułu V2 od Three: PASS. Bez prywatnego GLB, identyfikatorów projektu/encji, logów i testów w ZIP. Surowe dowody i screenshot `highlights-settings.jpg` pozostają w ignorowanym `dist/ha3d-v2-highlights-menu/`.

Instalacja: zaktualizować katalog integracji z ZIP i zrestartować HA. Zachować dotychczasowe GLB/manifest, jeśli rewizja projektu nie zmieniła się. Nie jest wymagana ich regeneracja z powodu tych poprawek. W V2 sprawdzić Highlights, własne karty HA oraz Settings → Legacy V1.

Branch `codex/ha3d-v2-stylized-direction`, HEAD `107d41db`. Zmiany w working tree, bez stagingu/commitu. Source whitespace PASS; globalny diff nadal zawiera znaną końcową spację wygenerowanego shadera Three.js/V1. Bez push, PR, Actions i release. **STOP po tych dwóch poprawkach.**
