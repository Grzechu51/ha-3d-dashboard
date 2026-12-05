# HA3D V2 — fixture / real HA: rendering parity

2026-10-17. **BLOCKED / AWAITING REAL HA EVIDENCE.** Nie ustalono przyczyny zgłoszonej rozbieżności w rzeczywistym HA. Nie wykonano poprawki produktu ani kolejnego art direction. Nie ma dostępu do karty rzeczywistego HA; w załączniku zadania jest opis problemu, bez obrazu B i bez danych D.

## Co udało się rozstrzygnąć

| Przypadek | Dostępny dowód | Wynik |
|---|---|---|
| A: local.18, lokalny fixture | Oryginalne obrazy oraz ponowne uruchomienie dokładnych bundli ZIP-a | Odtworzony; jasny wygląd poprzedniego raportu nie wynika z retuszu ani innego lokalnego renderera |
| B: local.18, real HA | Potwierdzenie użytkownika: V2, panel Build ID `e34800163532…`, ciemniejszy wygląd | Brak samego zrzutu, executing V2 source, hashy i ustawień; przyczyna nieustalona |
| C: local.19, Soft Premium, lokalny fixture | Direct, natywny panel i natywny panel z wersjonowanymi URL | Zgodne przy tych samych warunkach |
| D: local.19, Soft Premium, real HA | Brak wyniku | Niepotwierdzony |

**Lokalny moduł i natywny panel:** 1440×1080, canvas 1440×796, DPR 1 / Medium, fit → iso → ortho, zoom wheel −350, labels OFF, ceilings OFF. Osobno Day/OFF, Night/OFF, Night/warm 2700 K. W każdym porównaniu są identyczne kamera, GLB i manifest. Testy nie zapisują projektu ani nie sterują urządzeniami HA.

- local.18 direct/native: Day/OFF i Night/OFF identyczne bajtowo; Night/warm ma maksymalną różnicę sumy RGB 1, **0 pikseli ponad próg >6**.
- local.19 B direct/native: wszystkie trzy obrazy identyczne bajtowo, **0 pikseli różnicy**.
- Nowe native kontra zrzuty z raportu local.19: Day local.18 i Day B identyczne pikselowo; maksymalna różnica w pozostałych kadrach wynosi 2, bez pikseli ponad próg >6.
- Dodatkowe uruchomienie z `/ha3d_static_build/0.3.0-beta.28-local.N/ha3d-panel.js` i względnym V2 z tego samego katalogu: 0 pikseli ponad próg >6 wobec natywnego fixture. To test wersjonowanej ścieżki URL; nadal nie test serwera/auth rzeczywistego HA.

![Soft Premium: direct / native fixture](../../dist/ha3d-v2-parity/parity-comparison.png)

Szczegółowe pomiary, prywatne zrzuty, audyty z nazwami meshów, readbacki i skrypty reprodukcji pozostają w lokalnych artefaktach weryfikacji.

## Tożsamość danych i wykonywanego kodu

| Element | Lokalny wynik |
|---|---|
| GLB SHA256 | `d725a47e4811e8a7bfb1d066cd2dc34527487c3ad4b78154b326522ba385cf3b` |
| Manifest SHA256, surowe bajty | `4f250a14874489f1699ef33711a57c02859cf97efaa6fd122a92ac5059858c73` |
| Projekt | Ten sam fingerprint ID, rewizja 131; surowe ID pominięte |
| Geometria źródłowa | 81 obiektów semantycznych, 308 meshów glTF, 335 primitives, 54 materiały, 21 tekstur |
| Runtime | 340 mesh instances z własnymi materiałami V2; liczba instances nie jest liczbą unikalnych meshów glTF |
| Silnik | PlayCanvas 2.23.2 / WebGL2 / ANGLE D3D11, RTX 3070 Ti |
| Executing V2 SHA256 local.18 | `97979239fa49b22d7710797122fae9a5f7954853633ec8619b5c086b407bea1f` |
| Executing V2 SHA256 local.19 | `ce9974e7f5eb1aab55fe05e36f17fc0bfe8d419eee75312f2adae426577676f7` |

Executing source pobrano lokalnie przez Chrome DevTools Protocol `Debugger.getScriptSource`, a następnie porównano z plikami w ZIP-ach. Direct/native/versioned uruchamiają dokładne bajty odpowiedniego ZIP-a. CRC obu istniejących ZIP-ów PASS; SHA256 nadal `5f155d74…` dla .18 i `88192c0a…` dla .19.

**Rzeczywisty HA: zgodność GLB, manifestu i wykonywanego V2 pozostaje nieznana.** Build ID panelu potwierdza tożsamość wykonywanego panelu; jest obliczany także z V2 podczas builda, lecz osobny moduł V2 nie ma własnego osadzonego identyfikatora wykonania. Nie należy utożsamiać panelowego Build ID lub ponownie pobranego JS z dowodem bajtów już wykonywanego modułu V2.

Integracja już stosuje wersjonowany katalog assetów. Względny import V2 zachowuje ten katalog, a ścieżki .18 i .19 są różne. Nie znaleziono tutaj utraty wersji przez `new URL`. Cache nie jest potwierdzoną przyczyną.

## Materiały i podłogi — odczyt rzeczywistych obiektów runtime

Audyt wykonano przez zakresy closures runtime w CDP, bez modyfikowania bundli. To nie jest wyłącznie analiza materiałów zapisanych w GLB. Hash kompletnego przypisania materiałów direct/native jest identyczny w obrębie każdej wersji.

- **340/340** materiałów zastąpionych materiałami V2; **0** zachowanych materiałów oryginalnych i **0** przypisanych map diffuse/normal/AO/metalness/gloss/emissive/light/opacity.
- Ściany: 44 instances z właściwą paletą i shaderem podstawy. Slaby: 12 instances. Wyposażenie: 52, teren typu `site`: 2. Pozostałe: stolarka, szyby, sufity, półki i ogrodzenie; kompletne liczby są w pomiarach.
- Slaby 0–9: pięć slabów, po dwie części, otrzymuje floor shader i paletę pomieszczeń 0–4. Maksymalny błąd dopasowania XZ 0,05 m, różnica wysokości poniżej 0,10 m. Wszystkie spełniają tolerancje 0,65 m / 0,60 m.
- Slaby 10–11: dwie części szerokiego slabu otrzymują site fallback. Najlepszy błąd AABB wynosi 12,8 m, więc nie przechodzi klasyfikacji podłogi pokoju. **Nie zachowują poprzedniego drewna ani tekstur.**
- Brak fallbacku budżetu >32 krawędzi w tej scenie; dopasowane obrysy mają 4–7 krawędzi. Brak pominiętych/nieznanych obiektów semantycznych w audycie.
- B: proceduralne drewno na dwóch największych dopasowanych obrysach, pozostałe mineralne. To dotychczasowa polityka proof-of-direction z .19, nie odczyt konfiguracji materiałów użytkownika. Nie rozszerzano jej ani nie uznawano za docelową obsługę authored materials.

Dla rzeczywistego HA nie ma jeszcze takiego odczytu przypisanych materiałów. Nie wolno przenosić powyższego wyniku na nieznany GLB lub niezweryfikowany moduł wykonywany w HA. Klasyfikacja AABB pozostaje przybliżeniem i nie została teraz zmieniona.

## Inicjalizacja i ustawienia

Obie lokalne ścieżki wołają ten sam `mountPreview` → `createPreviewRuntime`. Fixture syntetyzuje projekt z manifestu (ID/revision, ID/type węzłów, bindings), przekierowuje fetch artefaktów i dostarcza początkowo wszystkie lampy ON. Nie dostarcza pełnego projektu ani prawdziwych stanów HA. Renderer korzysta z GLB/manifestu, a projekt służy walidacji i nazwie. Nie znaleziono fixture-only override'u materiałów.

Sekwencja: await container asset ready → instantiate → semantyka/cutaway → nowe materiały → światło/response → postprocess w .19 → unload oryginalnych tekstur → render → ustawienia z React. W lokalnym audycie po starcie i po A→B nie ma przywróconych tekstur. Wszystkie shadery gotowe: .18 **10/10**, .19 **11/11**, failed **0**, brak błędów konsoli. W lokalnym .19 przełączenie B→A→B przywraca identyczny hash pikseli.

Faktyczne ustawienia: ACES (`3`), sRGB (`1`), ekspozycja **1,05**, physical units OFF, MSAA 4. Manifestowy `lighting.exposure` nie steruje tym runtime — ekspozycja jest jawnie ustawiana w `PreviewLighting`. .18 Day ambient 0,53/0,56/0,60 i key 0,75; .19 Day 0,49/0,53/0,58 i key 0,80. Noc odpowiednio 0,25/0,30/0,38 + 0,22 oraz 0,28/0,31/0,35 + 0,24. Szyby opacity 0,16, normal blend, depthWrite OFF; pozostałe materiały matowe. 0 lokalnych GPU lights / 0 shadow maps. .19 B ma jeden aktywny pass AO/krawędzi, 16 próbek.

Wcześniejsze raportowe kadry nie były domyślnym widokiem panelu: miały ortho, labels OFF, inne przybliżenie oraz OFF/warm zamiast żywych stanów HA. To **potwierdzona różnica protokołu**, lecz nie dowód przyczyny ciemnego realistycznego drewna w HA. Pozostałe nierozstrzygnięte możliwości to inne bajty V2, inne artefakty/rewizja, ustawienia albo błąd GPU/shadera na urządzeniu docelowym. Żadnej z nich nie uznano za rozpoznaną usterkę.

## Jeden zestaw danych z rzeczywistego HA

Zbierz go z aktualnie zainstalowanej wersji; jeżeli nadal jest to .18, zachowaj ten stan do zebrania dowodu. Nie trzeba teraz instalować kolejnej paczki ani czyścić cache.

1. Otwórz `/ha-3d?ha3d_v2=1&ha3dRenderingDebug=1`, wejdź do V2 Preview. W .19 wybierz **Soft Premium**. Ustaw **Medium / REAL / OFF / Day**, **Labels OFF**, **Ceilings OFF**, następnie **Fit → Isometric → Orthographic**. Nie zmieniaj zoomu. Zrób zrzut panelu z widocznymi kontrolkami. Odpowiednik lokalny bez dodatkowego zoomu: [local.18](../../dist/ha3d-v2-parity/local18-native-canonical.png), [local.19 B](../../dist/ha3d-v2-parity/local19-native-canonical.png). Różne rozmiary canvasu wymagają potem odtworzenia kadru według JSON, nie oceny identyczności pikseli teraz.
2. Otwórz [parity-diagnostic.js](../../tools/ha3d-v2-poc/parity-diagnostic.js), skopiuj całość. W Chrome/Edge F12 → **Sources → Snippets → New snippet**, wklej i uruchom **Ctrl+Enter**. Diagnostyka wymaga flagi URL, pokazuje pole Ctrl+A/Ctrl+C oraz przycisk **Save parity JSON**. Zapisz `ha3d-parity.json`; zamknij nakładkę przyciskiem Close.
3. W DevTools **Sources** użyj Ctrl+P → `ha3d-v2-preview.js`. Wybierz faktycznie załadowany plik z wersjonowanej ścieżki HA. Wyłącz pretty print `{}` jeśli jest aktywny; zapisz źródło przez Ctrl+S jako `ha3d-v2-preview-executed.js`. Nie pobieraj go ponownie przez adres URL — chodzi o źródło już załadowane w tej karcie.
4. Prześlij **jeden zestaw: zrzut + `ha3d-parity.json` + zapisany executing V2 JS**. Bez HAR, tokenów, modelu i eksportu całego projektu.

Skrypt działa na istniejącym .18/.19 i nie zmienia konfiguracji renderera. Pobiera autoryzowany manifest/GLB do pamięci, eksportuje ich hashe, fingerprint ID projektu/meshów/slotów i rewizję; nie eksportuje bajtów modelu, nazw projektu, encji ani surowych ID. W JSON jawnie odróżnia świeże odpowiedzi sieciowe od executing function fingerprints. **Nie udaje odczytu przypisanych materiałów, ambientu ani ekspozycji**, których istniejący publiczny runtime nie wystawia. Dokładne źródło V2 jest potrzebne do zamknięcia tej luki. Diagnostykę sprawdzono w obu wersjach: flaga, pole kopiowania, pobranie JSON, brak surowych prywatnych identyfikatorów i niezmieniony stan renderera PASS. Działa również bez Web Crypto, potrzebnego tylko w secure context: fallback dla HA na zwykłym HTTP sprawdzono na 15 wejściach względem `node:crypto`, w tym granicach paddingu SHA256 i całym GLB. Eksport w przeglądarce przeszedł zarówno z Web Crypto, jak i bez niego.

Jeżeli zestaw pochodzi z .18, nadal potrzebny będzie osobny odbiór D po instalacji istniejącego .19. Zgodność Soft Premium w realnym HA pozostaje warunkiem sukcesu.

## Stan checkpointu

Branch `codex/ha3d-v2-stylized-direction`, HEAD **107d41db**. Początkowy working tree: dwa zmodyfikowane bundle panelu/CSS i nieśledzony bundle V2, zgodne z istniejącym ZIP-em .19. Ten etap dodaje narzędzie diagnostyczne, raport i sanityzowane pomiary; **bez stagingu i commitu**, ponieważ nie potwierdzono poprawki produktu. Wygenerowane bundle i starsze ZIP-y zachowane.

Nie zmieniono kodu renderera, palety, oświetlenia, modelu ani konfiguracji użytkownika. Nie uruchamiano benchmarków 100 lamp, typecheck/build produktu ani CI. Sprawdzenie składni JS i lokalne testy przeglądarkowe diagnostyki PASS. `git diff --check` nadal zgłasza wyłącznie zastany whitespace wewnątrz wygenerowanej zależności V1; źródła dodane w tym etapie sprawdzono osobno.

**Nowy ZIP / Build ID nie powstał.** Bez push, PR, merge, GitHub Actions i release. Najmniejszy następny krok to powyższy zestaw z rzeczywistego HA. STOP.
