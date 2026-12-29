export type Rect = { x: number; y: number; width: number; height: number };

export type EffectPhase = 'destroy' | 'hold' | 'rebuild';

/** What an effect gets to draw with. Sizes are in CSS pixels. */
export type Scene = {
    context: CanvasRenderingContext2D;
    width: number;
    height: number;
    /** Where the photo stands. */
    rect: Rect;
    photo: ImageBitmap;
    /** Known only during the rebuild phase. */
    result: ImageBitmap | null;
    phase: EffectPhase;
    /** Seconds since the phase began. */
    elapsed: number;
    /** From 0 to 1; stays at 1 while holding for a slow conversion. */
    progress: number;
};

/**
 * Takes a photo apart, keeps moving until the converted one is ready, then
 * puts it back together. The stage calls `update` and `draw` on every frame.
 */
export interface ConversionEffect {
    /** Seconds each phase lasts; `hold` is the minimum. */
    readonly durations: Record<EffectPhase, number>;
    start(scene: Scene): void;
    update(scene: Scene, seconds: number): void;
    draw(scene: Scene): void;
    dispose(): void;
}
