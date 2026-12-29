import type { ConversionErrorCode } from './engine/types';

const pluralRules = new Intl.PluralRules('pl');

type PluralForms = { one: string; few: string; many: string };

function plural(count: number, forms: PluralForms): string {
    const rule = pluralRules.select(count);
    const form = rule === 'one' || rule === 'few' ? forms[rule] : forms.many;

    return `${count} ${form}`;
}

export const messages = {
    titleLines: ['Zmień format zdjęć.', 'Bez wysyłania.'],
    description:
        'Konwersja działa w Twojej przeglądarce, więc zdjęcia zostają na Twoim urządzeniu.',
    choose: 'Wybierz zdjęcia',
    addMore: 'Dodaj więcej',
    clear: 'Wyczyść listę',
    dropHint: 'Możesz też upuścić je na stronę albo wkleić ze schowka.',
    dropActive: 'Puść tutaj',
    formats: 'JPEG, PNG, WebP i AVIF',
    chooseFormat: 'Zamień na',
    convert: (format: string) => `Konwertuj na ${format}`,
    stop: 'Zatrzymaj',
    bang: 'BAM!',
    crash: {
        windowTitle: 'Nie odpowiada',
        description:
            'Twoje zdjęcie napotkało problem i musi zmienić format. Zbieramy piksele, a potem uruchomimy je ponownie.',
        progress: (percent: number) => `Ukończono: ${percent}%`,
        code: 'Kod zatrzymania: ZA_DUZO_MEGABAJTOW',
    },
    wanted: {
        title: 'POSZUKIWANY',
        condition: 'ŻYWY LUB SKOMPRESOWANY',
        reward: 'NAGRODA',
        amount: '1 000 000 PIKSELI',
        caught: 'ZŁAPANY',
    },
    processing: 'Konwertuję…',
    download: (name: string) => `Pobierz ${name}`,
    downloadAll: (count: number) =>
        count === 1 ? 'Pobierz zdjęcie' : 'Pobierz wszystkie (ZIP)',
    compare: 'Przed i po',
    compareFile: (name: string) => `Porównaj przed i po: ${name}`,
    compareSlider: 'Przesuń, żeby porównać zdjęcia',
    before: 'Przed',
    errors: {
        unreadable:
            'Nie udało się otworzyć. Plik jest uszkodzony albo ta przeglądarka go nie czyta.',
        too_many_pixels: 'Zdjęcie jest za duże. Limit to 100 megapikseli.',
        encoding_failed: 'Zapis się nie udał. Spróbuj innego formatu.',
    } satisfies Record<ConversionErrorCode, string>,
    fileCount: (count: number) =>
        plural(count, { one: 'zdjęcie', few: 'zdjęcia', many: 'zdjęć' }),
    rejected: (count: number) =>
        `Pominięto ${plural(count, { one: 'plik', few: 'pliki', many: 'plików' })}. Obsługujemy JPEG, PNG, WebP i AVIF.`,
    remove: (name: string) => `Usuń ${name}`,
};
