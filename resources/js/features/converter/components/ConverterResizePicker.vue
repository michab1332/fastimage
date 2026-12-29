<script setup lang="ts">
import { computed, ref } from 'vue';
import { Input } from '@/components/ui/input';
import type { Resize } from '../engine/types';
import { messages } from '../messages';
import ConverterChoice from './ConverterChoice.vue';

const resize = defineModel<Resize | null>({ required: true });

const percents = [75, 50, 25];
const maxWidth = ref<number | string>(1920);

const choice = computed({
    get() {
        if (!resize.value) {
            return 'original';
        }

        return resize.value.unit === 'percent'
            ? `${resize.value.percent}`
            : 'width';
    },
    set(value: string) {
        if (value === 'original') {
            resize.value = null;
        } else if (value === 'width') {
            resize.value = { unit: 'pixels', maxWidth: Number(maxWidth.value) };
        } else {
            resize.value = { unit: 'percent', percent: Number(value) };
        }
    },
});

/** An unfinished number is ignored until it makes sense. */
function applyWidth(value: number | string) {
    const width = Number(value);

    if (Number.isInteger(width) && width > 0) {
        resize.value = { unit: 'pixels', maxWidth: width };
    }
}

function restoreWidth() {
    if (resize.value?.unit === 'pixels') {
        maxWidth.value = resize.value.maxWidth;
    }
}
</script>

<template>
    <fieldset>
        <legend class="mb-2 text-muted-foreground">{{ messages.size }}</legend>
        <div class="flex flex-wrap gap-2">
            <ConverterChoice v-model="choice" name="size" value="original">
                {{ messages.originalSize }}
            </ConverterChoice>
            <ConverterChoice
                v-for="percent in percents"
                :key="percent"
                v-model="choice"
                name="size"
                :value="`${percent}`"
            >
                {{ percent }}%
            </ConverterChoice>
            <ConverterChoice v-model="choice" name="size" value="width">
                {{ messages.maxWidth }}
            </ConverterChoice>
            <div v-if="choice === 'width'" class="flex items-center gap-2">
                <Input
                    v-model="maxWidth"
                    type="number"
                    inputmode="numeric"
                    min="1"
                    step="1"
                    class="h-11 w-24 border-foreground/40 text-base md:text-base"
                    :aria-label="messages.maxWidthInput"
                    @update:model-value="applyWidth"
                    @blur="restoreWidth"
                />
                px
            </div>
        </div>
    </fieldset>
</template>
