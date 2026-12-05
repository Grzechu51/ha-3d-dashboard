# HA3D V2 — automatyczne przygotowanie sceny, local.26

Historyczny checkpoint. [Local.30 dodaje współdzielony cache artefaktów w HA](v2-artifact-cache.md), a [local.29 ujednolica wygląd edytora PlayCanvas i Dashboardu](v2-editor-dashboard-parity.md).

2026-10-18. Rozwiązano otwieranie projektu bez ręcznie zainstalowanego GLB/manifestu. Jeden z zapisanych projektów HA nie miał pochodnych plików V2. To powodowało komunikat `Preview artifact not installed`.

## Zachowanie

- Dashboard nadal uruchamia PlayCanvas pod standardowym `/ha-3d`.
- Pasująca scena zainstalowana w HA jest używana bez zmian. Gdy jej brakuje, jest nieaktualna albo uszkodzona, panel automatycznie przygotowuje scenę z bieżącego zapisu projektu. Błędy uwierzytelniania i serwera nie uruchamiają konwersji.
- Wynik trafia do opcjonalnej pamięci IndexedDB tej przeglądarki i tego adresu HA. Klucz obejmuje wersję konwertera, ID projektu i rewizję. Po edycji nowa rewizja jest przygotowywana ponownie. Inna przeglądarka lub urządzenie przygotowuje własną kopię przy pierwszym otwarciu.
- Nie trzeba uruchamiać desktopowego Scene Compilera ani kopiować plików. Nie dodano zapisu wygenerowanych artefaktów na serwer HA. Wyłączona lub pełna pamięć przeglądarki nie blokuje otwarcia wygenerowanej sceny.
- Zmiana projektu anuluje przygotowanie i usuwa jego iframe. Zakończona konwersja również usuwa iframe przed uruchomieniem sceny PlayCanvas. Przed otwarciem wyniku panel ponownie sprawdza rewizję w HA.
- Błąd przygotowania ma szczegóły, Retry, Projects, Edit i eksport projektu. Pusty projekt kieruje do Edit. Nie zmieniono formatu dokumentu, przypisań encji ani danych HA.

## Projekty Pascal

Istniejące `Projects → Import Pascal JSON` przyjmuje natywny eksport Build JSON (limit 10 MB), waliduje go i tworzy nowy projekt HA w Edit. Po przejściu do Dashboardu scena V2 przygotowuje się automatycznie. Zwykły eksport Pascal nie zawiera przypisań HA; trzeba je skonfigurować w projekcie. Konwerter nie wymyśla przypisań ani nie pomija po cichu nieobsługiwanej geometrii.

## Implementacja i granice etapu

Konwerter korzysta z istniejącego eksportera Pascal w osobnym iframe z własnym store sceny. Wspólne moduły importu i manifestu przeniesiono z narzędzia desktopowego do `apps/editor/lib/ha3d/v2/`; nie skopiowano drugiej implementacji. Techniczny proces przygotowania geometrii nadal używa Three Viewer, a wynik wyświetla PlayCanvas. Nie przywrócono Dashboardu V1 ani jego przełącznika.

**To nie kończy migracji Edit. Narzędzia edytora nadal korzystają z Three.js.** Pełny zakres i kolejność prac opisuje [checkpoint migracji edytora](playcanvas-editor-migration.md).

## Weryfikacja

- Rzeczywisty HA: local.26, istniejący projekt — brak plików → automatyczna konwersja → działający Dashboard; ponowne otwarcie i reload → pamięć przeglądarki. Poprzedni projekt rev132 używa istniejącej sceny. Oba projekty zachowały rewizje 132 i 263. Nie zapisywano ich ani nie wysyłano komend do fizycznych urządzeń.
- Lokalny pełny projekt: konwersja rev132 i otwarcie z pamięci; symulowana rev133 przygotowuje nową scenę; wyjście do Projects podczas konwersji usuwa iframe, a ponowna próba działa.
- 16 testów / 52 asercje / 0 fail: loader, brak/starość sceny, uwierzytelnianie, błędne dane, anulowanie, izolacja klucza pamięci i dotychczasowe testy wspólnego kompilatora.
- Biome 10 zmienionych plików, targeted TypeScript runtime/UI, build trzech bundli i source whitespace: PASS. To nie był pełny test regresji edytora ani test fizycznego iOS.
- ZIP: 400 wpisów, CRC i zgodność bundli: PASS; komplet ikon i licencji; 25 poprzednich lokalnych ZIP-ów zachowanych bajtowo. Prywatna scena rev132 pozostała bez zmian i nie jest częścią paczki.
- Wdrożono siedem zmienionych plików do HA, porównano SHA256 i zrestartowano HA. Poprzednie pliki instalacji zachowano wyłącznie lokalnie w ignorowanym `dist/ha3d-auto-conversion/ha-installed-local25/`.

Paczka: `dist/ha_3d_dashboard-v0.3.0-beta.28-local.26.zip`, 25 607 198 B.

- SHA256: `66f0c24327adbf9f79791b3271dcaf602c55e9f5154463f337c7ffb0df9c0f0d`.
- Build ID: `b54030d4fccb9991a75612147b4d557607eab1270139d4166c0c70f2e273ce75`.

Bez push, PR, Actions i publikacji. Beta lock i licencje zachowane.
