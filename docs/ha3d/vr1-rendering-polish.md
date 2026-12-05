# VR-1 — Rendering Polish, lokalny checkpoint 2026-10-09

Zakres: wyłącznie VR-1. Punktem wyjścia był czysty `b622d6e6` (G1-B,
local.5), po zaakceptowanym G1-A i poprawce układu Dashboardu local.4.
Branch: `codex/vr1-rendering-polish`. Wersja źródłowa pozostaje
`0.3.0-beta.28`; paczka ręczna: `0.3.0-beta.28-local.6`.
Bez push, PR, Actions, merge, release ani zmian main. VR-2 i VR-3 czekają
na akceptację użytkownika. Licencje i BETA_RELEASE_LOCK pozostają zachowane.

## Potwierdzone problemy i minimalne poprawki

1. **Zbyt szeroki i mocny glow.** Tekstura sprite miała biały kanał RGB na
   całej powierzchni, a radialny zanik tylko w alpha. EmissiveNode próbkował RGB;
   NodeMaterial dodawał emisję do koloru sprite. Teraz emisja również próbuje
   radialne alpha, tekstura ma LinearFilter, a siła, opacity i średnica są mniejsze.
   Siła `brightness × 2 → × 0.75`, opacity `× 0.85 → × 0.4`, średnica
   `max(0.4, radius × 2.5) × (0.7 + brightness × 0.3)` →
   `max(0.3, radius × 1.8) × (0.65 + brightness × 0.35)`.
   ON/OFF, RGB/CCT i zależność rozmiaru od obiektu pozostają. To regulacja
   wizualnej poświaty, nie natężenia rzeczywistego światła w pokoju.
2. **Schodkowe sylwetki mimo wysokiego DPR.** Maska G1-A była ograniczona do
   rozdzielczości CSS również przy DPR 2, a alpha konturu była binarna. Teraz
   jej rozmiar uwzględnia DPR i istniejący limit profilu. Cztery przesunięcia
   o ćwierć piksela CSS uśredniają pokrycie konturu. Kolory logicznych ID nadal
   korzystają z NearestFilter: ich interpolacja mogłaby stworzyć fałszywe krawędzie.
   Amber, szerokość w CSS, wspólna maska obiektu wieloczęściowego, widoczność
   przez ściany i brak raycastu pozostają. Nie ma EdgesGeometry per mesh ani
   nowych geometrii co klatkę. Nie dodano FXAA/SMAA ani temporalnego jitteru.
3. **Błąd GPU przy zmianach jakości cieni.** Duża scena D odtworzyła
   `Destroyed texture [Texture "PointShadowDepthTexture"] used in a submit`
   także na zachowanym Before. Three r186 zmieniało rozmiar mapy point shadow
   podczas kodowania renderowania cienia. ItemLightSystem teraz zmienia rozmiar
   istniejących map w efekcie zmiany profilu, przed kodowaniem następnej klatki.
   Test sprawdza zachowanie tożsamości czterech targetów i ich natychmiastowy
   resize bez wywołania frame. Końcowe dwa cykle profili i 24 zmiany w D
   nie wygenerowały tego błędu.

Przejrzano bloom, attenuation, bias/normalBias, filter radius, ACES/exposure,
environment i strukturalne castery okluzji. Nie potwierdzono kolejnej konkretnej
wady uzasadniającej ich zmianę. Materiały i kolory użytkownika, PMREM, ekspozycja,
Day/Dusk/Night, budżety świateł i wall occluders pozostają takie jak w G1-B.
Nie zwiększano globalnej jasności. Stipple na ścianach jest istniejącym efektem
cutaway; screenshot sam nie dowodzi shadow acne.

## Wpływ na profile

| Profil | DPR G1-B | Maska przy canvas 1024×712 | Bloom G1-B | Bezpośrednie lampy HA z okluzją |
|---|---|---|---|---:|
| LOW | 0.65–0.85 | 1024×712 | brak | 2 |
| MEDIUM | 1.25 | 1280×890 | 0.12, skala 0.25 | 4 |
| HIGH | 1.5 | 1536×1068 | 0.2, skala 0.5 | 4 |
| ULTRA | 2 | 2048×1424 | 0.25, skala 0.75 | 4 |

Wszystkie profile dostają subtelniejszy radialny glow i pokrycie konturu.
LOW zachowuje maskę w rozdzielczości CSS; pozostałe korzystają z większej maski.
Limity boków pozostają 1024/1536/1536/2048. Jeden target maski pozostaje,
ale shader ocenia cztery pokrycia zamiast jednego. W A ULTRA estymacja Three
wzrosła o około **16.73 MiB** przy tej rozdzielczości; draw calls pozostały 185
(LOW 171). To realny koszt wygładzenia, nie bezkosztowa zmiana.
WebGL2 zachowuje direct PBR, glow, cienie i sylwetki; GTAO/bloom nie są wykonywane.

## Screenshoty i kontrolowane porównanie

Lokalny raport: `dist/visual-audit/index.html`, konfiguracje/metryki:
`dist/visual-audit/comparison.json`. Sześć par Before/After/Difference:
ULTRA 20%, 50%, 100%, OFF, RGB oraz LOW 100%. Before pochodzi z G1-B,
After z końcowego kodu VR-1. Nic nie nadpisuje zaakceptowanych referencji.
Wszystkie oceny estetyki mają status **REVIEW**, do akceptacji użytkownika.

Scena A: dwa pokoje, pełna ściana, cztery bindingi, jedna lampa ON,
oprawa z trzema dodatkowymi meshami. Viewport 1024×768, kamera (11,8,12)
patrzy na (4,1,2), sun elevation −15/azimuth 120, Auto/Night, Labels OFF.
Screenshoty dodatkowe: CCT 2700/6500, Day/Dusk/Night, mobile i WebGL2
w `dist/audit/vr1-images`. Mock HA korzysta z prawdziwego Dashboardu i renderera.

Difference to absolutna różnica RGB ×4 z obszaru canvas bez narzędzi/metryk.
JPEG, ładowanie tekstur i krótkie próby nie tworzą pixel-perfect baseline.
Liczba near-white pixels **nie mierzy wiarygodnie przepalenia**: mniejszy glow
odsłania jasne części oprawy. Nie używać tej liczby jako automatycznego PASS/FAIL.
Subiektywna ocena: glow jest mniejszy i bardziej skupiony, a kontury mają
częściowe pokrycie krawędzi. Ostateczna ocena wyglądu wymaga sceny użytkownika.

Odtworzenie: istniejący `scripts/ha3d/build-graphics-benchmark.py`,
lokalny serwer dla zbudowanej fixture; query
`?scenario=A&polish=1&multipart=1&quality=ultra&brightness=100`.
Warianty: brightness 20/50, `state=off`, `rgb=1`, `cct=2700|6500`,
`backend=webgl`. Snapshot metrics: 1 s rozgrzewki + 2 s pomiaru.
To mały zestaw QA VR-1 w istniejącym benchmarku, nie implementacja VR-3.

## Weryfikacja i benchmark

- Targeted regresje: **182 PASS, 0 FAIL, 7672 assertions, 33 pliki**
  (G1-B: 181 PASS, 0 FAIL). Obejmują A1–A3, save/load/autosave,
  framing/presety/portrait kamery, silhouette i disposal, światła ON/OFF/RGB/CCT,
  okluzję, native/custom Lovelace, adapter more-info, profile i zachowanie puli.
- `bun run check`: PASS, 2725 plików, 9 istniejących infos.
- `bun run check-types`: PASS, 11/11; `bun run build`: PASS, 8/8.
- `git diff --check`: PASS. Pełnego historycznego suite nie powtarzano;
  znane historyczne 47 failures nie są częścią tego checkpointu.
- Browser: WebGPU NVIDIA Ampere, Windows, Chrome 155; wszystkie profile,
  24 przełączenia w dużej scenie, stała kamera i zero zapisów projektu.
  CCT 2700/6500, Day/Dusk/Night oraz viewport 390×844 sprawdzone.
  WebGL2 LOW/ULTRA po około 50 FPS, bez nowych błędów GPU.

Duża scena D: 12 pokoi, 24 lampy ON, 101 węzłów, 1024×768.
Każdy profil: 2.5 s rozgrzewki + 5 s pomiaru; poniżej powtórzony ciepły cykl.

| Profil | FPS | ms/klatkę | Draw calls | Render calls | Tekstury | Estymacja MiB |
|---|---:|---:|---:|---:|---:|---:|
| LOW | 49.96 | 20.02 | 626 | 17 | 63 | 154.2 |
| MEDIUM | 50.00 | 20.00 | 1160 | 43 | 80 | 228.7 |
| HIGH | 50.02 | 19.99 | 1160 | 43 | 80 | 367.3 |
| ULTRA | 49.99 | 20.00 | 1160 | 43 | 80 | 582.4 |

Pierwszy końcowy cykl D dał ULTRA **39.78 FPS / 25.14 ms**. Ciepłe powtórzenie
nie powtórzyło spadku, ale wcześniejsza próba pozostaje w wynikach.
Po 24 zmianach: MEDIUM 48.05→49.44 FPS, 80→80 tekstur,
239386201→239799686 B (+0.394 MiB). Kamera, zaznaczenie i liczby węzłów
pozostały bez zmian; zapisów 0. Brak systematycznego spadku w tej próbie,
ale wzrost estymacji i krótki czas nie dowodzą braku długookresowego wycieku.

Istniejący limiter 50 FPS ukrywa zapas GPU. Frame time jest czasem pomiędzy
klatkami, nie pomiarem GPU. Pamięć to `Three.info.memory.total`, nie fizyczna VRAM.
Surowe wyniki: `dist/audit/vr1-large-profiles-final.json`,
`vr1-large-profiles-warm.json`, `vr1-large-switching-final.json`,
`vr1-large-final-errors.json`, `vr1-webgl-low-final.json` oraz logi `vr1-*.log`.

## Ograniczenia i test w rzeczywistym HA

Nie testowano fizycznego telefonu/tabletu, ciężkich katalogowych GLB ani pełnego
frontend HA. Mock i testy adapterów nie udowadniają pełnego lifecycle custom cards
i hass-more-info. Nie wykonano pełnej macierzy materiałów szkło/metal/drewno,
lamp przy suficie, nakładających się urządzeń i wszystkich artefaktów cieni.
Sceny te oraz context/device loss wymagają dalszej oceny; nie deklarujemy ich PASS.
VR-1 nie dodaje Device Visibility ani nowych modeli G2/G3.

1. Zainstalować ręcznie local.6, zrestartować HA, odświeżyć frontend/cache;
   potwierdzić wersję `0.3.0-beta.28-local.6` i świeży frontend.
2. Własna lampa: OFF/20/50/100%, RGB i CCT, Day/Dusk/Night/Auto.
   OFF bez poświaty, 20% mały glow, 100% czytelna oprawa bez wielkiej białej plamy.
3. LOW i ULTRA: kontury amber, obiekt wieloczęściowy bez wireframe,
   urządzenie za ścianą, kilka nakładających się urządzeń, hover/selection.
   Highlights OFF usuwa kontury; Labels OFF usuwa etykiety.
4. Pełna ściana blokuje bezpośrednie światło; sprawdzić oprawę przy suficie,
   self-shadow, acne, peter-panning i migotanie przy ruchu kamery.
5. Przełączyć LOW/ULTRA 20–30 razy, także przy wielu lampach ON i otwartym Menu.
   Bez błędów GPU, resetu kamery, zmiany encji, zaznaczenia czy revision/autosave.
6. Fit/Iso/Top/Front/Right, kondygnacje, portrait, obrót telefonu, Menu/Projects/Edit;
   tap/hold/toggle, natywne more-info i istniejące karty/bindingi.
7. Edit/save/load i przejścia pomiędzy widokami; projekt i materiały zachowane.
   Sprawdzić konsolę, płynność i temperaturę na docelowym urządzeniu.

Po tym checkpointcie STOP — VR-2 dopiero po wyniku testu i akceptacji użytkownika.
