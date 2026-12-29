import { computed, reactive, ref, shallowRef } from 'vue';
import type {
    ConversionOptions,
    LossyFormat,
    OutputFormat,
    Resize,
} from '../engine/types';

export function useConversionSettings() {
    const format = ref<OutputFormat>('webp');
    // The same number means something else in every codec, so each keeps its own.
    const qualities = reactive<Record<LossyFormat, number>>({
        webp: 80,
        avif: 60,
        jpeg: 80,
    });
    const reduceColors = ref(false);
    // Shallow, because a reactive proxy cannot be sent to the worker.
    const resize = shallowRef<Resize | null>(null);

    const options = computed<ConversionOptions>(() => ({
        output:
            format.value === 'png'
                ? { format: format.value, reduceColors: reduceColors.value }
                : { format: format.value, quality: qualities[format.value] },
        resize: resize.value,
    }));

    return { format, qualities, reduceColors, resize, options };
}
