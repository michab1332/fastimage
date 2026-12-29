<script setup lang="ts">
import { outputFormats } from '../engine/formats';
import type { OutputFormat } from '../engine/types';
import { messages } from '../messages';
import ConverterChoice from './ConverterChoice.vue';

defineProps<{ disabled: boolean }>();

const format = defineModel<OutputFormat>({ required: true });
</script>

<template>
    <fieldset :disabled="disabled" class="disabled:opacity-50">
        <legend class="mb-2 text-muted-foreground">
            {{ messages.chooseFormat }}
        </legend>
        <div class="flex flex-wrap gap-2">
            <ConverterChoice
                v-for="({ label }, value) in outputFormats"
                :key="value"
                v-model="format"
                name="output-format"
                :value="value"
            >
                {{ label }}
            </ConverterChoice>
        </div>
    </fieldset>
</template>
