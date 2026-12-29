# Jak dodać efekt konwersji

Efekt rozkłada zdjęcie na części, gra do końca konwersji i składa nowe. Kod leży w `resources/js/features/converter/effects/`.

`Stage.ts` rysuje wjazd zdjęcia, pilnuje faz i pętli klatek. Efekt rysuje tylko fazy `destroy`, `hold` i `rebuild`. Komponentów Vue nie trzeba ruszać.

## Kroki

1. Utwórz folder, np. `effects/water/`, a w nim klasę, która spełnia `ConversionEffect` z `types.ts`.
2. Dopisz ją w `effects/index.ts`. Import musi być dynamiczny, żeby efekt pobierał się dopiero po wylosowaniu.

Od czego zacząć:

| Efekt                        | Przykład            | Jak działa                                |
| ---------------------------- | ------------------- | ----------------------------------------- |
| Przesuwanie kawałków zdjęcia | `ShredderEffect.ts` | canvas 2D                                 |
| Zmiana każdego piksela       | `FireEffect.ts`     | WebGL, cały obraz liczy shader            |
| Wiele brył w przestrzeni     | `GlassEffect.ts`    | WebGL, siatka trójkątów liczona co klatkę |

`PhotoProgram.ts` to wspólna obsługa WebGL: tworzy canvas, ładuje oba zdjęcia i zwalnia kontekst.

## Sprawdzenie

Otwórz stronę z `?effect=water`, żeby wymusić efekt. Sprawdź jasny i ciemny motyw, telefon, przezroczysty PNG oraz zatrzymanie w połowie.

## Pułapki

- `hold` trwa tak długo jak konwersja, więc musi dobrze wyglądać w pętli.
- Po nieudanej konwersji `result` w fazie `rebuild` to oryginalne zdjęcie.
- Kontekst WebGL trzeba zwolnić w `dispose()`. Przeglądarka pozwala tylko na kilka naraz.
- Gdy konstruktor rzuci błąd, np. przy braku WebGL, zagra niszczarka.
