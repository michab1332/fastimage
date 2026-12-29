<script setup lang="ts">
import { outputFormats } from '../engine/formats';
import type { OutputFormat } from '../engine/types';
import { messages } from '../messages';

defineProps<{ disabled: boolean }>();

const format = defineModel<OutputFormat>({ required: true });
</script>

<template>
    <fieldset :disabled="disabled" class="disabled:opacity-50">
        <legend class="mb-2 text-muted-foreground">
            {{ messages.chooseFormat }}
        </legend>
        <div class="flex flex-wrap gap-2">
            <label
                v-for="({ label }, value) in outputFormats"
                :key="value"
                class="flex h-11 cursor-pointer items-center rounded-md border border-foreground/40 px-4 font-medium transition-colors hover:bg-accent has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50"
            >
                <input
                    v-model="format"
                    type="radio"
                    name="output-format"
                    class="sr-only"
                    :value="value"
                />
                {{ label }}
            </label>
        </div>
    </fieldset>
</template>
