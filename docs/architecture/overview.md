# Architektura fastimage

Stan: projekt do akceptacji, 29 grudnia 2026. Zakres i kolejność prac opisuje [plan pierwszej wersji](../plans/0001-first-release.md).

Ten dokument mówi, gdzie co leży, kto od kogo zależy i według jakich zasad piszemy. Gdy kod i dokument się rozjadą, poprawiamy jedno z nich w tym samym PR.

## 1. System w skrócie

Konwersja działa w całości w przeglądarce. Laravel podaje stronę i nigdy nie dostaje zdjęć.

```text
Strona (pages/Converter.vue)
  └─ Moduł konwertera (features/converter)
       ├─ komponenty Vue          wygląd i zdarzenia
       ├─ composables             stan kolejki i ustawień
       └─ engine                  czysty TypeScript, bez Vue
            ├─ WorkerConverter    pula workerów, limity pamięci
            └─ worker             dekodowanie → skalowanie → zapis
                 └─ kodeki        przeglądarka, jSquash, libheif
```

### Najważniejsze decyzje

| Temat             | Decyzja                                 | Powód                                                                                                                               |
| ----------------- | --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Silnik            | TypeScript i gotowe kodeki WASM, bez Go | jSquash ma zapis czterech formatów, skalowanie Lanczos3 i OxiPNG. Go oznaczałoby drugi język, drugi zestaw testów i wolniejszy WebP |
| Backend konwersji | Brak, ale jest interfejs `Converter`    | Serwer można dodać później jako drugą implementację, w dowolnym języku                                                              |
| Stan              | Composables, bez Pinia                  | Stan żyje na jednej stronie                                                                                                         |
| Podział frontendu | Według funkcji, z częścią wspólną       | Zmiana w konwerterze dotyka jednego katalogu                                                                                        |
| SSR               | Wyłączony                               | Jedna strona. Wymagałby procesu Node na serwerze                                                                                    |
| Wielowątkowy WASM | Wyłączony                               | Wymaga nagłówków COOP/COEP, a wielowątkowy OxiPNG używa `eval`. Równoległość dają osobne pliki w osobnych workerach                 |

Gdyby backend był kiedyś potrzebny, Go wraca do gry jako jedna z opcji. Wtedy liczą się pomiary, a nie ta decyzja.

## 2. Struktura katalogów

Trzymamy się układu Laravela i starter kitu. Nowy jest tylko katalog `features/`.

```text
app/                            standardowy układ Laravela
docs/                           sekcja 9
resources/
├── css/app.css                 kolory i tokeny motywu
├── js/
│   ├── app.ts
│   ├── pages/                  strony Inertia, tylko składanie
│   │   ├── Converter.vue       zastępuje Welcome.vue
│   │   ├── Licenses.vue
│   │   └── Privacy.vue
│   ├── layouts/
│   │   └── PublicLayout.vue    nagłówek, stopka, przełącznik motywu
│   ├── components/             wspólne dla wielu funkcji
│   │   └── ui/                 shadcn-vue, dodawane przez CLI
│   ├── composables/            wspólne, np. useAppearance
│   ├── lib/                    wspólne funkcje bez stanu
│   ├── types/                  typy globalne i dane z Laravela
│   └── features/
│       └── converter/          sekcja 4
└── views/app.blade.php         metadane strony i Open Graph
tests/
├── Feature/                    Pest: trasy, nagłówki, uprawnienia
├── Unit/                       Pest: logika PHP bez frameworka
├── e2e/                        Playwright: cała ścieżka użytkownika
└── fixtures/images/            zdjęcia testowe z opisem źródła i licencji
```

Testy jednostkowe TypeScriptu leżą obok kodu: `detectFormat.ts` i `detectFormat.test.ts`.

## 3. Gdzie umieścić nowy plik

Pytania zadajemy po kolei i kończymy na pierwszym „tak”.

1. Używa go tylko jedna funkcja? → `features/<nazwa>/`
2. Jest z shadcn-vue? → `components/ui/`, przez CLI
3. Używają go co najmniej dwie funkcje lub layout? → `components/`, `composables/` albo `lib/`
4. Jest adresem URL? → `pages/`

Plik zaczyna w module. Do części wspólnej przenosimy go przy **drugim** użyciu, nie wcześniej.

### Kto kogo może importować

```text
pages → features → components, composables, lib, types
```

- Funkcja nie importuje innej funkcji. Wspólny kod schodzi poziom niżej.
- Z zewnątrz importujemy tylko `@/features/converter`, czyli `index.ts`. To jedyny plik zbiorczy w module.
- `engine/` nie importuje Vue, Inertii ani komponentów. Dzięki temu działa w workerze i da się testować osobno.
- Paczki kodeków importuje tylko `engine/codecs/`. Wyjątkiem jest skalowanie w `engine/resizeImage.ts`.

Pilnuje tego reguła `no-restricted-imports` w sekcji `lint.overrides` pliku `vite.config.ts`.

## 4. Moduł konwertera

```text
features/converter/
├── index.ts                        eksportuje ImageConverter
├── messages.ts                     wszystkie teksty modułu
├── components/
│   ├── ImageConverter.vue          korzeń modułu
│   ├── ConverterDropzone.vue
│   ├── ConverterSettings.vue
│   ├── ConverterSettingsCompression.vue
│   ├── ConverterSettingsResize.vue
│   ├── ConverterFileList.vue
│   ├── ConverterFileListItem.vue
│   ├── ConverterCompareDialog.vue
│   └── ImageCompare.vue
├── composables/
│   ├── useConversionQueue.ts
│   ├── useConversionSettings.ts
│   └── useObjectUrl.ts
├── lib/
│   ├── downloadResults.ts          pojedynczy plik i ZIP
│   ├── formatFileSize.ts
│   └── outputFileName.ts           rozszerzenia i powtórzone nazwy
└── engine/
    ├── types.ts                    kontrakt, sekcja 5
    ├── formats.ts                  jedyna lista formatów
    ├── ConversionError.ts
    ├── WorkerConverter.ts          pula, anulowanie, budżet pikseli
    ├── resizeImage.ts
    ├── targetDimensions.ts
    ├── findQuality.ts              szukanie jakości dla limitu wagi
    ├── input/
    │   ├── detectFormat.ts         po bajtach, nie po rozszerzeniu
    │   ├── readImageInfo.ts        wymiary i animacja z nagłówka
    │   └── limits.ts
    ├── codecs/
    │   ├── decodeImage.ts          wybór dekodera
    │   ├── decodeNative.ts
    │   ├── decodeWasm.ts
    │   ├── decodeHeic.ts
    │   ├── canvasIsReliable.ts     wykrywa szum w odczycie canvas
    │   ├── encodeImage.ts          zapis, jeden wpis na format
    │   └── encodeReducedPng.ts     PNG z paletą 256 kolorów
    └── worker/
        ├── converter.worker.ts     odbiera i wysyła wiadomości
        ├── protocol.ts             typy wiadomości
        └── runPipeline.ts          kolejność kroków
```

### Komponenty

Dziewięć komponentów, każdy z jednym powodem do zmiany.

| Komponent                      | Odpowiada za                                                                                   | Dostaje                                | Zgłasza                                            |
| ------------------------------ | ---------------------------------------------------------------------------------------------- | -------------------------------------- | -------------------------------------------------- |
| `ImageConverter`               | Tworzy kolejkę i ustawienia, składa ekran, ma przyciski „Konwertuj”, „Pobierz ZIP” i „Wyczyść” | nic                                    | nic                                                |
| `ConverterDropzone`            | Przeciąganie, wybór z dysku, wklejanie                                                         | `disabled`                             | `select(files)`                                    |
| `ConverterSettings`            | Wybór formatu, układ sekcji                                                                    | `v-model: ConversionOptions`           |                                                    |
| `ConverterSettingsCompression` | Jakość albo limit wagi                                                                         | `v-model: Compression`, zakres jakości |                                                    |
| `ConverterSettingsResize`      | Maksymalna szerokość i wysokość                                                                | `v-model: ResizeOptions \| null`       |                                                    |
| `ConverterFileList`            | Lista, stan pusty, komunikat dla czytników ekranu                                              | `jobs`                                 | `remove`, `cancel`, `retry`, `compare`, `download` |
| `ConverterFileListItem`        | Jeden plik: status, wagi, różnica, akcje                                                       | `job`                                  | jak wyżej                                          |
| `ConverterCompareDialog`       | Okno, wymiary i wagi obu wersji, zwalnianie adresów obrazów                                    | `job`                                  | `close`                                            |
| `ImageCompare`                 | Suwak między dwoma obrazami, mysz, dotyk i klawiatura                                          | `before`, `after`, opisy               |                                                    |

Dane idą w dół przez propsy, zdarzenia w górę. Zagnieżdżenie ma dwa poziomy, więc `provide/inject` nie jest potrzebne.

Własny jest właściwie tylko `ImageCompare` i obszar upuszczania. Reszta składa się z shadcn-vue. Trzeba dodać `slider`, `radio-group` i `progress`; `button`, `card`, `dialog`, `input`, `label`, `select` i `tooltip` już są.

### Composables

| Nazwa                           | Trzyma                                                              | Zwraca                                                            |
| ------------------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `useConversionQueue(converter)` | Listę zadań i ich stany                                             | `jobs`, `addFiles`, `start`, `cancel`, `retry`, `remove`, `clear` |
| `useConversionSettings()`       | Bieżące opcje, zapis w `localStorage` ze sprawdzeniem przy odczycie | `options`, `reset`                                                |
| `useObjectUrl(blob)`            | Adres `blob:`                                                       | `url`, zwalniany automatycznie                                    |

Kolejka dostaje `Converter` jako argument. W testach podajemy prostą atrapę zamiast prawdziwego WASM.

## 5. Typy

Typ leży przy kodzie, który jest jego właścicielem. `types/` na najwyższym poziomie jest tylko dla typów globalnych i danych z Laravela. Kontrakt silnika:

```ts
type OutputFormat = 'jpeg' | 'png' | 'webp' | 'avif';
type InputFormat = OutputFormat | 'heic';

type Compression =
    | { mode: 'quality'; quality: number }
    | { mode: 'targetSize'; maxBytes: number };

type OutputOptions =
    | { format: 'png' }
    | { format: 'jpeg'; compression: Compression; background: string }
    | { format: 'webp' | 'avif'; compression: Compression };

type ResizeOptions = { maxWidth: number | null; maxHeight: number | null };

type ConversionOptions = {
    output: OutputOptions;
    resize: ResizeOptions | null;
};

type ConversionResult = {
    blob: Blob;
    format: OutputFormat;
    width: number;
    height: number;
    warnings: ConversionWarning[];
};

interface Converter {
    convert(
        file: File,
        options: ConversionOptions,
        signal: AbortSignal,
    ): Promise<ConversionResult>;
    dispose(): void;
}
```

Stan zadania to unia. Wynik istnieje tylko wtedy, gdy zadanie się udało:

```ts
type ConversionJob = { id: string; file: File } & (
    | { status: 'idle' | 'queued' | 'processing' | 'cancelled' }
    | { status: 'done'; result: ConversionResult }
    | { status: 'failed'; code: ConversionErrorCode }
);
```

- Kody błędów: `unsupported_format`, `corrupt_input`, `too_many_pixels`, `out_of_memory`, `target_size_unreachable`, `codec_load_failed`, `unknown`.
- Ostrzeżenia: `animation_dropped`, `transparency_flattened`, `color_profile_ignored`.
- Silnik zwraca kod, a `messages.ts` zamienia go na tekst. `Record<ConversionErrorCode, string>` sprawia, że brak tłumaczenia nie przejdzie kompilacji.
- Kompilacja nie sprawdza danych z zewnątrz, takich jak `localStorage`, więc sprawdzamy je w kodzie.

Zasady: `strict`, włączone `noUncheckedIndexedAccess`, bez `any`, bez `enum` (unie tekstowe), `type` domyślnie, a `interface` dla kontraktu, który ktoś implementuje.

## 6. Silnik konwersji

### Kroki

1. Rozpoznanie formatu po pierwszych bajtach.
2. Odczyt wymiarów i animacji z nagłówka. Zbyt duży plik odpada, zanim zajmie pamięć.
3. Dekodowanie z obrotem według EXIF i konwersją do sRGB.
4. Skalowanie, jeśli wybrane: Lanczos3, światło liniowe, bez powiększania.
5. Tło dla JPEG.
6. Zapis. Przy limicie wagi wyszukiwanie binarne po jakości, maks. 7 prób.

Metadane nie trafiają do wyniku, bo zapisujemy same piksele. Dlatego **zawsze oddajemy nowy plik**, nawet gdy jest większy od oryginału. Pierwotny plan zwracał wtedy oryginał, a to po cichu zostawiałoby w zdjęciu lokalizację. Interfejs pokazuje, że plik urósł, i proponuje inny format.

### Kodeki

| Zadanie                      | Biblioteka                         | Licencja   | WASM po Brotli      |
| ---------------------------- | ---------------------------------- | ---------- | ------------------- |
| Odczyt JPEG, PNG, WebP, AVIF | Przeglądarka (`createImageBitmap`) |            | 0                   |
| Odczyt zapasowy              | `@jsquash/*`                       | Apache-2.0 | 40–267 KB na format |
| Odczyt HEIC w Safari         | Przeglądarka                       |            | 0                   |
| Odczyt HEIC poza Safari      | `libheif-js`                       | LGPL-3.0   | 364 KB              |
| Zapis JPEG (MozJPEG)         | `@jsquash/jpeg`                    | Apache-2.0 | 50 KB               |
| Zapis PNG (OxiPNG)           | `@jsquash/oxipng`                  | Apache-2.0 | 64 KB               |
| Zapis WebP                   | `@jsquash/webp`                    | Apache-2.0 | 102 KB              |
| Zapis AVIF                   | `@jsquash/avif`                    | Apache-2.0 | 842 KB              |
| Skalowanie                   | `@jsquash/resize`                  | Apache-2.0 | 15 KB               |
| PNG z paletą 256 kolorów     | `upng-js`                          | MIT        | brak, czysty JS     |
| Nagłówki plików              | `image-size`                       | MIT        |                     |

Rozmiary zmierzyłem 29 grudnia 2026 na bieżących wersjach paczek. Każdy kodek pobiera się dopiero przy pierwszym użyciu.

### Znane pułapki

- **Biblioteka do palety PNG.** `libimagequant` daje ładniejsze przejścia, ale jest na GPL albo płatnej licencji. `upng-js` nie robi ditheringu, więc na gładkich gradientach widać pasy. Dlatego opcja jest domyślnie wyłączona. Obrazów poniżej 1024 pikseli nie przyjmuje poprawnie, więc zapisujemy je bezstratnie.
- **Szum w canvas.** Brave, tryb prywatny Firefoksa i Safari potrafią lekko zmieniać piksele czytane z canvas, żeby utrudnić śledzenie. Dla konwertera to cicha utrata jakości. `canvasIsReliable.ts` rysuje przy starcie workera znany wzór i porównuje odczyt. Gdy się różni, czytamy przez jSquash.
- **Dekoder zapasowy a kolory.** Dekodery jSquash nie zamieniają profilu P3 na sRGB. Plik z innym profilem dostaje ostrzeżenie `color_profile_ignored`.
- **Limit canvas na iOS.** Przed iOS 18 było to 16,7 MP, potem według testów 67 MP. Zdjęcie 24 MP na starszym iPhonie może się nie otworzyć.
- **Pole wyboru pliku w Safari.** Niektóre wartości `accept` każą Safari zamienić JPEG lub PNG na HEIC jeszcze przed oddaniem pliku stronie. Wartość ustalamy testem na iPhonie.
- **Dokładność PNG.** Canvas ma 8 bitów na kanał i mnoży kolor przez przezroczystość. PNG 16-bitowy lub półprzezroczysty nie wróci bit w bit, więc nie piszemy „bezstratnie” w interfejsie.
- **Vite.** Paczki `@jsquash/*` muszą być w `optimizeDeps.exclude`, a workery w formacie `es`.

### Praca równoległa i pamięć

- Jeden worker przetwarza jeden plik. Liczba workerów: rdzenie minus jeden, maks. 4 na komputerze, 2 na telefonie.
- `WorkerConverter` pilnuje sumy pikseli w toku. Duże pliki idą pojedynczo.
- Anulowanie zamyka workera. Po dużym pliku worker też jest zamykany, bo pamięć WASM nie maleje.
- W kolejce trzymamy `File` i `Blob`, nigdy surowe piksele.

Limity ustala etap 0. Wartości startowe: 100 MP na komputerze, 25 MP na telefonie.

## 7. Laravel

W pierwszej wersji backend jest prawie pusty i tak ma zostać.

| Element            | Miejsce                                            | Zasada                                                                        |
| ------------------ | -------------------------------------------------- | ----------------------------------------------------------------------------- |
| Trasy stron        | `routes/web.php`                                   | `Route::inertia()` wystarcza, dopóki strona nie potrzebuje danych             |
| CSP                | `app/Http/Middleware/AddContentSecurityPolicy.php` | Nonce z `Vite::useCspNonce()`, także dla skryptu motywu w `app.blade.php`     |
| Kontroler          | `app/Http/Controllers/<Obszar>/`                   | Czyta żądanie, woła akcję, zwraca odpowiedź                                   |
| Walidacja          | `app/Http/Requests/<Obszar>/`                      | Form Request                                                                  |
| Operacja biznesowa | `app/Actions/<Obszar>/`                            | Klasa z metodą `handle`, gdy logika nie mieści się w kilku liniach kontrolera |
| Uprawnienia        | `app/Policies/`                                    | Policy na model                                                               |

Repozytoriów, serwisów-worków i interfejsów z jedną implementacją nie dodajemy. Eloquent jest warstwą dostępu do danych.

### CSP

```text
default-src 'self'
script-src 'self' 'nonce-…' 'wasm-unsafe-eval'
worker-src 'self'
connect-src 'self'
img-src 'self' blob: data:
style-src 'self' 'unsafe-inline'
object-src 'none'; base-uri 'self'; frame-ancestors 'none'
```

`connect-src 'self'` blokuje wysyłkę do obcych serwerów. Że nic nie idzie też do naszego, sprawdza test e2e.

## 8. Zasady kodu

### Nazwy

| Co                            | Zapis                            | Przykład                |
| ----------------------------- | -------------------------------- | ----------------------- |
| Komponent, strona, klasa TS   | PascalCase                       | `ConverterFileList.vue` |
| Composable                    | `use` + camelCase                | `useConversionQueue.ts` |
| Pozostałe pliki TS            | camelCase, nazwa głównej funkcji | `detectFormat.ts`       |
| Katalog w `js/`               | małe litery                      | `features/converter`    |
| Kod, nazwy plików i interfejs | po angielsku                     |                         |
| Dokumentacja                  | po polsku                        |                         |

Komponent ma co najmniej dwa słowa w nazwie, a części jednego modułu dzielą przedrostek (`Converter…`). Tak zaleca przewodnik stylu Vue.

### Kiedy dzielić

- **Komponent:** gdy ma dwa niezależne powody do zmiany albo powtarza się. 200 linii to sygnał do sprawdzenia, nie limit.
- **Composable:** gdy logika ma stan lub cykl życia. Funkcja bez stanu to zwykła funkcja w `lib/`.
- **Moduł:** gdy pojawia się osobna rzecz, którą użytkownik potrafi nazwać, np. „presety”.

### Czego nie robimy

- Komentarzy, które powtarzają kod. Komentarz wyjaśnia powód albo pułapkę.
- Warstw, opcji i parametrów „na przyszłość”.
- Plików `utils.ts`, `helpers.ts`, klas `Manager` i `Service` bez konkretnej nazwy. Istniejący `lib/utils.ts` jest dla shadcn-vue i nic do niego nie dokładamy.
- `try/catch`, który ukrywa błąd lub zamienia go na wartość domyślną.
- Testów, które sprawdzają tylko to, że atrapa została wywołana.
- Haseł reklamowych, ozdobnych gradientów i emoji w interfejsie. Tekst mówi, co się stanie albo co się stało.

### Zależności

Nowa paczka wymaga w PR odpowiedzi: po co, jaka licencja, kiedy ostatnio wydana, ile waży u użytkownika. Kodeki przypinamy do dokładnej wersji i aktualizujemy pojedynczo.

### Testy

| Co                                                | Czym                                     |
| ------------------------------------------------- | ---------------------------------------- |
| Wymiary, nazwy plików, szukanie jakości, kolejka  | Vitest (`vp test`)                       |
| Kodeki i cały potok na prawdziwych zdjęciach      | Vitest w przeglądarce, Chromium i WebKit |
| Dodanie plików, konwersja, pobranie, brak wysyłki | Playwright, Chromium, Firefox i WebKit   |
| Trasy, nagłówki                                   | Pest, nowe testy w składni `it()`        |

Każdy naprawiony błąd dostaje test. Progu pokrycia nie ustalamy.

## 9. Dokumentacja

```text
docs/
├── README.md               spis i zasady
├── architecture/
│   └── overview.md         ten dokument
├── modules/
│   ├── _template.md
│   └── converter.md        jak działa moduł i jak go zmieniać
├── components/
│   ├── _template.md
│   └── image-compare.md
├── guides/
│   ├── _template.md
│   ├── add-format.md
│   └── deploy.md
├── decisions/
│   ├── _template.md
│   └── 0001-….md           jedna decyzja na plik
└── plans/
    └── 0001-first-release.md
```

| Katalog       | Odpowiada na pytanie               | Kiedy powstaje plik                                                                                    |
| ------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `modules/`    | Jak działa ta funkcja?             | Z każdym katalogiem w `features/`                                                                      |
| `components/` | Jak użyć tego własnego komponentu? | Gdy ma własną obsługę klawiatury, gestów lub stan. Prosta nakładka na shadcn-vue nie dostaje dokumentu |
| `guides/`     | Jak to zrobić krok po kroku?       | Gdy czynność się powtarza                                                                              |
| `decisions/`  | Dlaczego tak?                      | Gdy odwrócenie decyzji kosztuje więcej niż dzień                                                       |
| `plans/`      | Co robimy teraz?                   | Przed większą pracą. Po zakończeniu dostaje status i zostaje jako historia                             |

Dokument opisuje to, czego nie widać w kodzie. Nie przepisuje listy propsów, bo ta jest w typach. Wszystkie własne komponenty opisujemy w `docs/components/`, a pole „Zasięg” mówi, czy komponent jest wspólny, czy należy do modułu.

### Szablon komponentu: `docs/components/_template.md`

```markdown
# NazwaKomponentu

Jedno zdanie: co robi i dla kogo.

- **Kod:** `resources/js/…/NazwaKomponentu.vue`
- **Zasięg:** wspólny | moduł converter
- **Dlaczego własny:** czego brakowało w shadcn-vue

## Użycie

Najkrótszy działający przykład.

## Zachowanie

Stany, przypadki brzegowe, co się dzieje przy braku danych.

## Dostępność

Klawisze, role, komunikaty dla czytnika ekranu.

## Ograniczenia

Czego świadomie nie obsługuje.
```

### Szablon modułu: `docs/modules/_template.md`

```markdown
# Nazwa modułu

Jedno zdanie: co użytkownik może dzięki niemu zrobić.

- **Kod:** `resources/js/features/…`
- **Wejście:** co eksportuje `index.ts`

## Przepływ

Droga danych od akcji użytkownika do wyniku.

## Gdzie co zmienić

| Chcę zmienić | Plik |

## Pułapki

Rzeczy, które już kogoś zaskoczyły.
```

### Szablon decyzji: `docs/decisions/_template.md`

```markdown
# 0000: Tytuł decyzji

- **Status:** przyjęta | zastąpiona przez 0000
- **Data:** RRRR-MM-DD

## Problem

## Decyzja

## Odrzucone opcje

## Skutki
```

### Szablon instrukcji: `docs/guides/_template.md`

```markdown
# Jak zrobić X

**Kiedy:** sytuacja, w której tego potrzebujesz.

## Kroki

1. Krok i polecenie.

## Sprawdzenie

Skąd wiadomo, że się udało.

## Gdy coś pójdzie nie tak
```

## 10. Pliki dla agentów

Jedno źródło: `AGENTS.md` w katalogu głównym. `CLAUDE.md` zawiera tylko `@AGENTS.md`. Oba są dziś w `.gitignore`, więc trzeba je stamtąd usunąć.

Badanie [Evaluating AGENTS.md](https://iclr.cc/virtual/2026/10018749) pokazało, że pliki generowane automatycznie i powtarzające treść repo pogarszają wyniki agentów i podnoszą koszt. Dlatego plik jest krótki i zawiera tylko to, czego nie widać w kodzie. Laravel Boost instalujemy z opcją `--mcp`, żeby dawał narzędzia, ale nie dopisywał swoich zasad.

Treść:

```markdown
# fastimage

Konwerter zdjęć działający w przeglądarce. Laravel 13, Inertia 3, Vue 3, TypeScript.

## Zanim zaczniesz

- Push na `main` wdraża stronę. Pracuj na gałęzi, scalaj przez PR.
- Zdjęcia nigdy nie trafiają na serwer. Nie dodawaj żądań z danymi pliku.

## Polecenia

- `composer ci:check`: wszystkie kontrole
- `npm run check:fix`: format i lint frontendu (Vite+, nie ESLint ani Prettier)
- `npm run test`: testy TypeScriptu, importy z `vite-plus/test`
- `npm run test:e2e`: testy w przeglądarkach

## Zasady

- Miejsce nowego pliku: docs/architecture/overview.md, sekcja 3.
- `features/converter/engine` nie importuje Vue.
- `components/ui` pochodzi z shadcn-vue. Zmiany wyglądu rób w miejscu użycia.
- Nie edytuj `resources/js/{actions,routes,wayfinder}`, są generowane.
- Kod i interfejs po angielsku, dokumentacja po polsku.
- Bez warstw i opcji na przyszłość. Bez komentarzy powtarzających kod.

## Dokumentacja

- Zmieniasz konwerter: docs/modules/converter.md
- Dodajesz format: docs/guides/add-format.md
- Zmieniasz zachowanie opisane w docs: popraw dokument w tym samym PR.
```

Regułę dopisujemy, gdy agent popełni błąd, którego by uniknęła. Regułę, którą może sprawdzić linter, przenosimy do lintera.

## 11. Jak system ma rosnąć

| Gdy pojawi się             | Robimy                                                                                               |
| -------------------------- | ---------------------------------------------------------------------------------------------------- |
| Nowy format                | Wpis w `formats.ts`, koder w `encodeImage.ts` lub dekoder, zdjęcie testowe, wpis na stronie licencji |
| Presety na koncie          | `features/presets/` oraz model, Form Request i Policy w Laravelu                                     |
| Konwersja na serwerze      | Druga implementacja `Converter`, wybierana w `ImageConverter.vue`. Pozostałe komponenty bez zmian    |
| Drugi język                | Biblioteka i18n zamiast `messages.ts`                                                                |
| Podstrony dla wyszukiwarek | Włączenie SSR i proces Node na serwerze                                                              |
| Panel administratora       | Osobna decyzja, prawdopodobnie Filament zamiast własnych ekranów                                     |

## Źródła

- Vue: [composables](https://vuejs.org/guide/reusability/composables.html), [przewodnik stylu](https://vuejs.org/style-guide/rules-strongly-recommended.html), [zarządzanie stanem](https://vuejs.org/guide/scaling-up/state-management.html)
- Podział według funkcji (opinie praktyków, nie oficjalne zalecenie): [certificates.dev](https://certificates.dev/blog/structuring-a-large-vue-app-a-feature-based-folder-architecture), [alexop.dev](https://alexop.dev/posts/how-to-structure-vue-projects/)
- Laravel: [struktura](https://laravel.com/docs/13.x/structure), [CSP w Vite](https://laravel.com/docs/13.x/vite), [Boost](https://laravel.com/docs/13.x/boost), [SSR w Inertii](https://laravel.com/inertia/docs/v3/server-side-rendering)
- Narzędzia: [Vite+ test](https://viteplus.dev/guide/test), [Vite+ lint](https://viteplus.dev/config/lint), [no-restricted-imports](https://oxc.rs/docs/guide/usage/linter/rules/eslint/no-restricted-imports)
- Dokumentacja: [Diátaxis](https://diataxis.fr/)
- Kodeki: [jSquash](https://github.com/jamsinclair/jSquash), [libheif-js](https://www.npmjs.com/package/libheif-js)
- Pułapki: [szum canvas w Brave](https://github.com/brave/brave-browser/issues/10000), [w Firefoksie](https://bugzilla.mozilla.org/show_bug.cgi?id=1876149), [w WebKit](https://bugs.webkit.org/show_bug.cgi?id=266181), [limit canvas na iOS](https://lionpuro-com.pages.dev/posts/canvas-is-finally-usable-on-safari), [zamiana na HEIC w Safari](https://bugs.webkit.org/show_bug.cgi?id=303803)
