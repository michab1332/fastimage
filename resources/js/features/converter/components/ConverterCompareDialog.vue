<script setup lang="ts">
import { useObjectUrl } from '@vueuse/core';
import { computed } from 'vue';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from '@/components/ui/dialog';
import { outputFormats } from '../engine/formats';
import { formatFileSize } from '../lib/formatFileSize';
import { messages } from '../messages';
import type { ConversionJob } from '../types';
import ImageCompare from './ImageCompare.vue';

const props = defineProps<{ job: ConversionJob | null }>();

defineEmits<{ close: [] }>();

const result = computed(() =>
    props.job?.state.status === 'done' ? props.job.state.result : null,
);

const beforeUrl = useObjectUrl(() => (result.value ? props.job?.file : null));
const afterUrl = useObjectUrl(() => result.value?.blob);
</script>

<template>
    <Dialog :open="result !== null" @update:open="$emit('close')">
        <DialogContent
            v-if="job && result"
            class="w-fit max-w-[calc(100%-2rem)] sm:max-w-[min(72rem,calc(100%-4rem))]"
        >
            <DialogTitle class="truncate pr-8 leading-normal">{{
                job.file.name
            }}</DialogTitle>
            <DialogDescription>
                {{ result.width }} × {{ result.height }} px
            </DialogDescription>
            <ImageCompare
                v-if="beforeUrl && afterUrl"
                :width="result.width"
                :height="result.height"
                :before-url="beforeUrl"
                :after-url="afterUrl"
                :before-label="`${messages.before}, ${formatFileSize(job.file.size)}`"
                :after-label="`${outputFormats[result.format].label}, ${formatFileSize(result.blob.size)}`"
                :label="messages.compareSlider"
            />
        </DialogContent>
    </Dialog>
</template>
