# Diagnostyka kadru kamery G1-A

Diagnostyka działa automatycznie w DEV. W paczce produkcyjnej jest domyślnie
wyłączona. Włącz ją tylko na czas testu przez parametr `ha3dCameraDebug=1`
w adresie panelu HA, np. `/ha_3d_dashboard?ha3dCameraDebug=1`. Jeśli adres ma już
parametry, dodaj `&ha3dCameraDebug=1`. Przeładuj panel i otwórz projekt.

1. Otwórz konsolę narzędzi deweloperskich przeglądarki i filtruj `[ha3d/camera]`.
2. Rozwiń narzędzia widoku. Wybierz preset, który powoduje oddalenie.
3. Odczekaj około 20 sekund bez obracania ani powiększania widoku.
4. Zachowaj wpis `requested` i późniejsze `settled-pose sample` albo skopiuj
   ostatni pomiar poleceniem w konsoli:

   ```js
   copy(JSON.stringify(window.__ha3dCameraDiagnostics, null, 2))
   ```

5. Zapisz wynik lokalnie jako JSON. Powtórz dla Fit/Iso/Top/Front/Right,
   All/Level/Solo oraz przy otwartym i zamkniętym Menu. Zmiana presetu, kondygnacji
   lub rozmiaru viewportu rozpoczyna nowy pomiar; obiekt na `window` przechowuje
   tylko ostatni pomiar. Konsola zachowuje wcześniejsze wypisane wpisy.
6. Do wyniku dopisz wersję paczki, preset, tryb kondygnacji, typ kamery,
   przeglądarkę i informację, czy odskok wystąpił w trakcie czy po animacji.
7. Usuń parametr z adresu i przeładuj panel, aby wyłączyć diagnostykę.

Pomiar zawiera źródło i listę składników bounds, min/max/center/size, żądaną
pozycję i target, próbki rzeczywistej pozycji i targetu, endpoint controls,
FOV/aspect/zoom/projection oraz clipping/frustum. Błędy braku bounds lub
nieprawidłowych parametrów kadrowania również trafiają do konsoli.
Zbierane są najwyżej 40 próbek co 0,5 s; logi pojawiają się przy próbkach
1, 4, 12 i 40. Wartości `at` oznaczają czas od otwarcia strony w ms.

Kod niczego nie wysyła i nie zmienia stanu encji HA. Dane obejmują jednak
identyfikatory elementów i wymiary projektu; przejrzyj je przed udostępnieniem.
Nie dołączaj tokenów, całego obiektu `hass` ani pełnego eksportu sceny.

Bez pomiaru rzeczywistego projektu nie uznajemy ekstremalnego oddalenia w HA za
naprawione. Lokalny fixture potwierdza zachowanie konkretnej sceny kontrolnej.
