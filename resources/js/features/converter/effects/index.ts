import type { ConversionEffect } from './types';

/** Each effect is downloaded only once it has been picked. */
const effects = {
    shredder: async () =>
        new (await import('./shredder/ShredderEffect')).ShredderEffect(),
    fire: async () => new (await import('./fire/FireEffect')).FireEffect(),
    glass: async () => new (await import('./glass/GlassEffect')).GlassEffect(),
    blackhole: async () =>
        new (await import('./blackhole/BlackHoleEffect')).BlackHoleEffect(),
    dust: async () => new (await import('./dust/DustEffect')).DustEffect(),
    rain: async () => new (await import('./rain/RainEffect')).RainEffect(),
    charge: async () =>
        new (await import('./charge/ChargeEffect')).ChargeEffect(),
    otherside: async () =>
        new (await import('./otherside/OtherSideEffect')).OtherSideEffect(),
    comic: async () => new (await import('./comic/ComicEffect')).ComicEffect(),
    crash: async () => new (await import('./crash/CrashEffect')).CrashEffect(),
    polaroid: async () =>
        new (await import('./polaroid/PolaroidEffect')).PolaroidEffect(),
    origami: async () =>
        new (await import('./origami/OrigamiEffect')).OrigamiEffect(),
    blocks: async () =>
        new (await import('./blocks/BlocksEffect')).BlocksEffect(),
    snake: async () => new (await import('./snake/SnakeEffect')).SnakeEffect(),
    bullettime: async () =>
        new (await import('./bullettime/BulletTimeEffect')).BulletTimeEffect(),
    wanted: async () =>
        new (await import('./wanted/WantedEffect')).WantedEffect(),
    freeze: async () =>
        new (await import('./freeze/FreezeEffect')).FreezeEffect(),
    beach: async () => new (await import('./beach/BeachEffect')).BeachEffect(),
    ufo: async () => new (await import('./ufo/UfoEffect')).UfoEffect(),
    thunder: async () =>
        new (await import('./thunder/ThunderEffect')).ThunderEffect(),
    crystals: async () =>
        new (await import('./crystals/CrystalsEffect')).CrystalsEffect(),
    portal: async () =>
        new (await import('./portal/PortalEffect')).PortalEffect(),
    cat: async () => new (await import('./cat/CatEffect')).CatEffect(),
    press: async () => new (await import('./press/PressEffect')).PressEffect(),
    sword: async () => new (await import('./sword/SwordEffect')).SwordEffect(),
    shield: async () =>
        new (await import('./shield/ShieldEffect')).ShieldEffect(),
    blast: async () => new (await import('./blast/BlastEffect')).BlastEffect(),
    trap: async () => new (await import('./trap/TrapEffect')).TrapEffect(),
    melt: async () => new (await import('./melt/MeltEffect')).MeltEffect(),
    charm: async () => new (await import('./charm/CharmEffect')).CharmEffect(),
    dog: async () => new (await import('./dog/DogEffect')).DogEffect(),
    snack: async () => new (await import('./snack/SnackEffect')).SnackEffect(),
    box: async () => new (await import('./box/BoxEffect')).BoxEffect(),
    flock: async () => new (await import('./flock/FlockEffect')).FlockEffect(),
    laundry: async () =>
        new (await import('./laundry/LaundryEffect')).LaundryEffect(),
} satisfies Record<string, () => Promise<ConversionEffect>>;

export type EffectName = keyof typeof effects;

const names = Object.keys(effects) as EffectName[];

/** Never repeats the previous effect. Opening the page with ?effect=fire forces one. */
export function pickEffect(previous: EffectName | null): EffectName {
    const forced = new URLSearchParams(window.location.search).get('effect');
    const candidates = names.filter((name) => name !== previous);

    return (
        names.find((name) => name === forced) ??
        candidates[Math.floor(Math.random() * candidates.length)] ??
        'shredder'
    );
}

/** Falls back to the shredder, which works without WebGL. */
export function loadEffect(name: EffectName): Promise<ConversionEffect> {
    return effects[name]().catch((error: unknown) => {
        console.warn(error);

        return effects.shredder();
    });
}
