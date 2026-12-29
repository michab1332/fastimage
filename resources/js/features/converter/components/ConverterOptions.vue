<script setup lang="ts">
import { ChevronDown } from '@lucide/vue';
import type { LossyFormat, OutputFormat, Resize } from '../engine/types';
import { messages } from '../messages';
import ConverterResizePicker from './ConverterResizePicker.vue';

defineProps<{ format: OutputFormat; disabled: boolean }>();

const qualities = defineModel<Record<LossyFormat, number>>('qualities', {
    required: true,
});
const reduceColors = defineModel<boolean>('reduceColors', { required: true });
const resize = defineModel<Resize | null>('resize', { required: true });
</script>

<template>
    <details class="group">
        <summary
            class="flex w-fit cursor-pointer list-none items-center gap-1.5 rounded-sm font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden"
        >
            {{ messages.options }}
            <ChevronDown
                class="size-5 transition-transform group-open:rotate-180"
            />
        </summary>

        <fieldset
            :disabled="disabled"
            class="mt-5 flex min-w-0 flex-col gap-6 disabled:opacity-50"
        >
            <label v-if="format === 'png'" class="flex cursor-pointer gap-3">
                <input
                    v-model="reduceColors"
                    type="checkbox"
                    class="mt-0.5 size-5 shrink-0 cursor-pointer accent-primary"
                />
                <span>
                    <span class="block font-medium">
                        {{ messages.reduceColors }}
                    </span>
                    <span class="text-sm text-muted-foreground">
                        {{ messages.reduceColorsHint }}
                    </span>
                </span>
            </label>
            <label v-else class="flex flex-col gap-2">
                <span class="flex justify-between">
                    <span class="text-muted-foreground">
                        {{ messages.quality }}
                    </span>
                    <span class="font-medium tabular-nums">
                        {{ qualities[format] }}
                    </span>
                </span>
                <input
                    v-model.number="qualities[format]"
                    type="range"
                    min="10"
                    max="100"
                    class="h-6 w-full cursor-pointer accent-primary"
                />
                <span class="text-sm text-muted-foreground">
                    {{ messages.qualityHint }}
                </span>
            </label>

            <ConverterResizePicker v-model="resize" />
        </fieldset>
    </details>
</template>
