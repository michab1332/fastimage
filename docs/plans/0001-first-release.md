# Plan 0001: pierwsza wersja

- **Status:** do akceptacji
- **Data:** 29 grudnia 2026
- **Architektura:** [overview.md](../architecture/overview.md)

## 1. Co powstaje

Jedna publiczna strona. Użytkownik wrzuca zdjęcia, wybiera format, pobiera wynik. Zdjęcia nie opuszczają urządzenia.

| W wersji 1                                 | Później                                |
| ------------------------------------------ | -------------------------------------- |
| Odczyt JPEG, PNG, WebP, AVIF, HEIC         | GIF, BMP, TIFF, ICO, QOI, SVG, JPEG XL |
| Zapis JPEG, PNG, WebP, AVIF                | Animacje                               |
| Wiele plików naraz, wspólne ustawienia     | Osobne ustawienia dla pliku            |
| Jakość albo limit wagi, np. „maks. 200 KB” | Presety                                |
| Maksymalna szerokość i wysokość            | Kadrowanie, powiększanie               |
| Usuwanie wszystkich metadanych             | Zachowanie wybranych metadanych        |
| Porównanie przed i po                      |                                        |
| Pobieranie pojedynczo i jako ZIP           | Zapis wprost do folderu                |
| Polski interfejs, tryb jasny i ciemny      | Drugi język                            |
| Strona licencji i prywatności              | Podstrony typu „PNG na WebP”           |

To 20 par formatów zamiast 120.

### Konta

Kod kont ze starter kitu zostaje i nadal przechodzi testy. Nie budujemy pulpitu ani panelu administratora, a strona główna nie linkuje do logowania.

**Zalecenie: wyłączyć rejestrację** do czasu presetów. Konto nic dziś nie daje, a otwarty formularz zbiera dane osobowe i przyciąga boty. To jedna linia w `config/fortify.php`, ale trzeba też usunąć link z `Login.vue` i stronę `Register.vue`. Obie importują trasy, które wtedy przestaną być generowane, więc build by się nie udał.

## 2. Etapy

Etap to kilka małych PR-ów. Każdy scalony PR wdraża stronę, więc `main` musi zawsze działać. Do końca etapu 3 strona główna pokazuje krótką zapowiedź zamiast ekranu powitalnego Laravela.

### Etap 0: prototyp i pomiary

Kod z tego etapu wyrzucamy. Zostają liczby i decyzje.

- [ ] Strona testowa na osobnej gałęzi: dekodowanie, skalowanie i zapis czterech formatów w workerze
- [ ] Zdjęcia 12, 24 i 48 MP, w tym HEIC z iPhone'a, na laptopie, średnim Androidzie i iPhonie
- [ ] Dekoder przeglądarki porównany z jSquash: czas, pamięć, zgodność kolorów
- [ ] Szum canvas w Brave i w trybie prywatnym Safari oraz Firefoksa
- [ ] Wartość `accept`, przy której Safari nie zamienia plików na HEIC
- [ ] Limity pikseli, liczba workerów i szybkość AVIF zapisane w `docs/decisions/`

**Warunek:** zdjęcie 12 MP konwertuje się do każdego formatu na trzech urządzeniach bez zamknięcia karty.

**Jeśli się nie uda:** najpierw obniżamy limit na telefonie, potem dopiero rozważamy inną bibliotekę.

### Etap 1: porządki i fundament

- [ ] Usunięcie katalogu `fastimag/` (286 plików identycznych z głównym projektem)
- [ ] Deploy dopiero po zielonych testach (sekcja 3)
- [ ] Jedna wersja PHP (8.5) i Node (22) lokalnie, w testach i na produkcji
- [ ] Reguły importów w `vite.config.ts`, `noUncheckedIndexedAccess`, skrypty `test` i `test:e2e`
- [ ] `AGENTS.md`, `CLAUDE.md`, szablony w `docs/`, pierwsze decyzje, prawdziwy README
- [ ] `PublicLayout` i strona z zapowiedzią, wyłączona rejestracja

**Warunek:** PR z błędem typów, stylu albo zakazanym importem nie trafia na serwer.

### Etap 2: silnik

- [ ] Typy, lista formatów, rozpoznawanie pliku, limity
- [ ] Dekodowanie: przeglądarka, kodeki zapasowe, HEIC
- [ ] Skalowanie, tło, zapis czterech formatów
- [ ] Szukanie jakości dla limitu wagi
- [ ] `WorkerConverter`: pula, anulowanie, budżet pikseli
- [ ] Testy na prawdziwych zdjęciach: obrót EXIF, profil P3, przezroczystość, uszkodzony plik, animacja

**Warunek:** 20 par przechodzi testy w Chromium i WebKit, a w wynikach nie ma EXIF. HEIC w Chromium idzie przez libheif.

### Etap 3: interfejs

- [ ] Makieta ekranu dla telefonu i komputera, zaakceptowana przed kodowaniem
- [ ] Kolejka i ustawienia, potem komponenty z tabeli w architekturze
- [ ] Komunikaty: zły plik, za duży plik, wynik większy od oryginału, limit wagi nieosiągalny
- [ ] Porównanie przed i po, ZIP, ostrzeżenie przy zamykaniu karty w trakcie pracy
- [ ] Testy e2e, `docs/modules/converter.md`, `docs/components/image-compare.md`

**Warunek:** 50 zdjęć po 12 MP przechodzi na laptopie bez błędu, a interfejs reaguje poniżej 200 ms.

### Etap 4: publikacja

- [ ] CSP i test, że podczas konwersji nie wychodzi żadne żądanie z danymi pliku
- [ ] Strona licencji, w tym LGPL dla libheif, oraz polityka prywatności
- [ ] Obsługa klawiaturą i czytnikiem ekranu, WCAG 2.2 AA
- [ ] Tytuł, opis i podgląd linku w `app.blade.php`
- [ ] Sprawdzenie na serwerze: typ `application/wasm`, kompresja i długi cache plików z `build/`
- [ ] Próba wycofania wersji według `docs/guides/deploy.md`

**Warunek:** e2e zielone w trzech przeglądarkach, brak blokujących błędów dostępności.

## 3. Zmiany w deployu

Obecny skrypt jest prosty i czytelny, więc go zostawiamy i poprawiamy trzy rzeczy:

1. **Testy przed wdrożeniem.** Dziś `tests.yml` i `deploy.yml` startują równolegle, a deploy nie sprawdza typów ani stylu. `tests.yml` dostaje `workflow_call`, a deploy `needs`.
2. **Stare pliki zostają.** `rsync --delete` usuwa poprzednie pliki z `public/build/assets`. Ktoś z otwartą kartą dostałby 404 przy pobieraniu kodeka. Chronimy ten katalog filtrem `protect` i usuwamy z niego pliki starsze niż 30 dni.
3. **Wycofanie.** Ręczne uruchomienie deployu z podaniem wcześniejszego commita. Nie cofa migracji, więc każda musi działać także ze starszym kodem.

Katalogi `releases/` z dowiązaniem `current` dają wdrożenie bez przerwy, ale wymagają zmian na serwerze. Wrócimy do tego, gdy kilkanaście sekund trybu serwisowego zacznie przeszkadzać.

## 4. Cele do sprawdzenia w etapie 0

| Miara                     | Cel             | Szacunek z pierwotnych pomiarów |
| ------------------------- | --------------- | ------------------------------- |
| 12 MP do JPEG na laptopie | 6 s             | 3,9 s                           |
| 12 MP do WebP na laptopie | 4 s             | 2,3 s                           |
| 12 MP do AVIF na laptopie | 10 s            | 7,5 s                           |
| Pobranie kodeka AVIF      | do 1 MB         | 0,84 MB                         |
| Pozostałe kodeki zapisu   | do 150 KB każdy | 50–102 KB                       |

Szacunek to czas jSquash z pierwotnego planu (1,57 MP, Node) przeliczony na 12 MP. Nie obejmuje dekodowania ani skalowania. Telefony będą wolniejsze, a o ile, pokaże etap 0.

## 5. Ryzyka

| Ryzyko                                                         | Co robimy                                                                                                             |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Brak pamięci na telefonie                                      | Etap 0 przed resztą, limity, duże pliki pojedynczo                                                                    |
| jSquash rzadko aktualizowany (ostatnia zmiana w styczniu 2026) | Przypięte wersje, import tylko w silniku. Kodeki da się zbudować samemu z libwebp i libavif                           |
| Luka bezpieczeństwa w kodeku                                   | Audyt zależności w CI. Kodek działa w workerze i piaskownicy WASM                                                     |
| Licencja LGPL dla HEIC                                         | Osobny, niezmieniony plik i informacja na stronie licencji. Przed płatną wersją pytamy prawnika, także o patenty HEVC |
| Zakres rośnie                                                  | Nowe pomysły trafiają do kolumny „Później”                                                                            |

## 6. Decyzje do podjęcia

1. **HEIC poza Safari w wersji 1?** Zalecenie: tak. To główny powód, dla którego ktoś szuka konwertera, a biblioteka pobiera się tylko przy pliku HEIC.
2. **Rejestracja wyłączona do czasu presetów?** Zalecenie: tak.
3. **Tylko polski na start?** Pierwotny plan zakładał też angielski. Zalecenie: polski, bo teksty i tak są w jednym pliku. Jeśli celujesz w ruch z zagranicy, lepiej dodać i18n od razu.
4. **Czy `fastimage.dev-mb.pl` to adres docelowy?** Jeśli testowy, blokujemy go przed wyszukiwarkami, a produkcja dostaje osobną domenę.
