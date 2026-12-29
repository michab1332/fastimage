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
    formats: 'JPEG, PNG, WebP, AVIF i HEIC',
    notReady: 'Konwersji jeszcze tu nie ma. Pracujemy nad nią.',
    fileCount: (count: number) =>
        plural(count, { one: 'zdjęcie', few: 'zdjęcia', many: 'zdjęć' }),
    rejected: (count: number) =>
        `Pominięto ${plural(count, { one: 'plik', few: 'pliki', many: 'plików' })}. Obsługujemy JPEG, PNG, WebP, AVIF i HEIC.`,
    remove: (name: string) => `Usuń ${name}`,
};
