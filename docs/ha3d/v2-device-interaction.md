# HA3D V2-2A — interakcje urządzeń

2026-10-17. Implementacja lokalna **PASS**. Użytkownik potwierdził test local.20 w rzeczywistym HA: „przetestowałem i jest ok”. Nie potwierdzono osobno odbioru fizycznego iOS. Poniższy raport opisuje checkpoint V2-2A; nowy HUD local.21 wymaga oddzielnego odbioru.
Checkpoint kończy V2-2A; bez animacji rolet, drzwi i okien.

## Zachowanie

- Kliknięcie modelu lub etykiety korzysta z dokładnego ID obiektu GLB i istniejącego `haConfig.bindings` projektu. Nie ma dopasowywania nazw urządzeń, drugiego klienta WebSocket ani nowego formatu przypisań. Manifest i compiler pozostają bez zmian; instalowane artefakty rev132 zachowano bajtowo.
- [Natywny Picker PlayCanvas](https://api.playcanvas.com/engine/classes/Picker.html) renderuje bufor identyfikatorów wyłącznie przy zaakceptowanym kliknięciu. Jednopikselowy odczyt WebGL2 jest synchroniczny. Geometria domu zasłania obiekty położone za nią; wygenerowane efekty świetlne nie przechwytują wyboru. Ukryte warstwy i obiekty nie uczestniczą w wyborze. Oba rzuty korzystają z bieżącej kamery silnika.
- Wspólny kontrakt wskaźników dla canvasu i etykiet: próg ruchu 8 px, przytrzymanie od 520 ms, anulowanie po wheel, pan/modifier, pointercancel/lost capture i wielodotyku. Powrót kursora do punktu startowego po przeciągnięciu nie uruchamia akcji.
- Jedna encja: krótki tap lampy/switch/input_boolean przełącza ON/OFF zgodnie z akcją V1; hold otwiera more-info. Zapisane `none` i `more-info` są respektowane. Pasek wybranego urządzenia udostępnia jawne More info i obsługiwane ON/OFF. Kilka encji na obiekcie otwiera listę wymagającą jawnego wyboru — bez automatycznej komendy.
- More-info wykorzystuje istniejące `onShowMoreInfo` → `hass-more-info`. Jasność, RGB, RGBW, CCT i kontrolki zależne od możliwości urządzenia należą do natywnego panelu HA. Nie dodano własnych suwaków ani selektora kolorów.
- Bezpośrednie komendy przechodzą przez aktualne `hass.callService` z dokładnym `target.entity_id`. Stan wizualny pochodzi wyłącznie z aktualizacji `hass.states`; brak optymistycznej zmiany stanu. Równoległe komendy tej samej encji są blokowane do zakończenia żądania. Błąd usługi jest widoczny w UI.
- Brakująca encja pokazuje błąd/status i nie wysyła komend. `unavailable`/`unknown` nie udostępniają ON/OFF; more-info pozostaje dostępne. Aktualizacja encji odświeża wszystkie powiązane modele. Adapter respektuje aktywne `color_mode` przy przejściu RGBW → CCT/RGB.

Obsługiwane są istniejące domeny przypisań: `light`, `switch`, `cover`, `sensor`, `binary_sensor`, `climate`, `input_boolean`, `input_number`, `input_select`, `input_text`, `input_datetime`, `number`, `select`, `text`. Pozostałe urządzenia, w tym cover, otwierają natywne more-info; nie dodano ich animacji ani osobnych paneli. `camera` i `media_player` nie należą do obecnego schematu przypisań i nie zostały teraz dodane.

## Dowody lokalne

- **76 testów / 826 asercji / 0 błędów**: interakcje V2, stan światła, istniejący adapter HA, przypisania, project API/session, occlusion/response/materials oraz compiler POC.
- Targeted TypeScript runtime/UI: PASS. Biome 11 zmienionych plików TS/TSX: PASS. Build obu modułów i CSS: PASS; zachowane znane ostrzeżenia Bun directory mismatch oraz upstream JSX key/spread.
- Windows / Chrome / fixture rzeczywistego GLB rev132: wybór modelu w Top/Orthographic, Isometric/Orthographic i Isometric/Perspective; marker ON/OFF, hold i more-info; orbit/pan/wheel bez komend; zewnętrzne zmiany ON/OFF, brightness, RGB/RGBW/CCT; dwa modele jednej encji; dwie różne encje; szybka seria 20 zmian; missing/unavailable, błąd usługi, Projects → ponowne V2: PASS, 0 błędów przeglądarki.
- Aktualizacje stanów zachowują `loadMs`, generację response i liczbę promieni przygotowujących cache. Nie kompilują GLB ani masek. Nadal 0 lokalnych shadow lights / 0 map cieni.
- Fixture dodatkowych przypisań: jawny wybór wielu encji, more-info wszystkich istniejących domen, ukryte markery/modele za sufitem: PASS. Dane testowe nie zmieniały prywatnych plików ani projektu HA.
- Emulowany dotyk Chromium: tap, pinch/pan i drugi palec na canvasie po rozpoczęciu dotyku na markerze: PASS, bez przypadkowych komend. Viewporty 390×844 i 844×390: markery wewnątrz sceny. **Nie jest to dowód działania Safari/iOS/Companion.**
- local.19 / local.20: identyczne piksele na tym samym GLB/kamerze dla Day/OFF, Night/OFF i Night/HA, labels OFF. Materiały, paleta, ekspozycja, shadery prezentacji, modele i algorytm okluzji zachowane. Bez pełnego benchmarku 100 lamp.

Żaden test automatyczny nie łączył się z produkcyjnym HA i nie sterował rzeczywistymi urządzeniami. Samo wyświetlenie natywnego panelu HA, jego kontrolki/capabilities i reakcja fizycznych urządzeń wymagają odbioru użytkownika. Surowe testy, obrazy i kopie pozostają w ignorowanym `dist/ha3d-v2-interaction/`.

## Paczka i odbiór

Manual ZIP: `dist/ha_3d_dashboard-v0.3.0-beta.28-local.20.zip`, **23 294 172 B / 398 wpisów**.
CRC, zgodność trzech bundli, przeliczenie Build ID, brak prywatnego GLB/ID oraz zachowanie 19 starszych ZIP-ów: PASS. Licencja beta, third-party notices i beta lock zachowane.

- Build ID: `487534f9ab303dd8bcd835369728b2c37371d093d02efaeb6945691e582f4daa`
- ZIP SHA256: `8189f924e4285e618bf9ffd6f9605ca0d7e50dabfe3926857ecb368221fb0cfc`

1. Zachowaj obecny katalog integracji i ZIP local.19 do rollbacku. Rozpakuj local.20 do `/config`, aktualizując `custom_components/ha_3d_dashboard`, i zrestartuj HA.
2. Pozostaw zainstalowane prywatne GLB/manifest rev132 w `/config/ha3d_v2_preview/<project-id>/`. Nie wymagają regeneracji. Jeśli projekt ma już inną rewizję, odtwórz artefakty istniejącym compilerem dla tej rewizji; nie zmieniaj ręcznie numerów.
3. Otwórz `/ha-3d?ha3d_v2=1&ha3dRenderingDebug=1`; sprawdź wersję/Build ID. V1 pozostaje domyślny. Wejdź do V2 i wybierz Soft Premium / REAL / HA.
4. Kliknij lampę: ON/OFF. Przytrzymaj albo wybierz More info: natywny panel HA. Sprawdź dostępne brightness, RGB/RGBW i CCT oraz oprawę wyłącznie ON/OFF.
5. Włącz dwie różne lampy. Dla encji przypisanej do kilku modeli sprawdź wszystkie oprawy. Dla obiektu z kilkoma encjami sprawdź jawny wybór.
6. Zmień lampę spoza V2 (inna karta HA, KNX, automatyzacja); sprawdź stan etykiety i światło. Sprawdź missing/unavailable, orbit/pan/pinch, zoom, oba rzuty, Projects → ponowne V2.
7. Powtórz na Windows oraz osobno na iPad/iPhone, Safari i Companion. Rollback: przywróć zachowany katalog local.19 i zrestartuj HA; projekt i prywatne artefakty pozostają oddzielne od integracji.

Branch `codex/ha3d-v2-stylized-direction`, HEAD `107d41db`. Zmiany pozostawiono do przeglądu w working tree, bez stagingu/commitu. Zastane materiały diagnostyki parity zachowane. Source whitespace PASS; globalny diff nadal zgłasza zastaną końcową spację w wygenerowanym shaderze Three.js/V1. Bez push, PR, merge, CI, Actions i release. **STOP po V2-2A.**
