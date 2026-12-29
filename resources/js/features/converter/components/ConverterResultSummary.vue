<script setup lang="ts">
import { TransitionPresets, useTransition } from '@vueuse/core';
import { computed } from 'vue';
import { Button } from '@/components/ui/button';
import { formatFileSize, formatSizeChange } from '../lib/formatFileSize';
import { messages } from '../messages';
import type { ConversionJob } from '../types';

const props = defineProps<{ job: ConversionJob | null }>();

defineEmits<{ compare: [job: ConversionJob] }>();

const result = computed(() =>
    props.job?.state.status === 'done' ? props.job.state.result : null,
);

const change = computed(() =>
    props.job && result.value
        ? result.value.blob.size / props.job.file.size
        : 1,
);

const animatedChange = useTransition(change, {
    duration: 700,
    transition: TransitionPresets.easeOutExpo,
});
</script>

<template>
    <!-- The height is fixed so the photo does not jump when the numbers appear. -->
    <div class="flex h-14 items-center justify-between gap-4">
        <template v-if="job && result">
            <p class="flex min-w-0 flex-wrap items-baseline gap-x-3">
                <span
                    class="font-display text-4xl font-semibold tracking-tight tabular-nums sm:text-5xl"
                    aria-hidden="true"
                >
                    {{ formatSizeChange(animatedChange) }}
                </span>
                <span class="sr-only">{{ formatSizeChange(change) }}</span>
                <span class="text-muted-foreground tabular-nums">
                    {{ formatFileSize(job.file.size) }} →
                    {{ formatFileSize(result.blob.size) }}
                </span>
            </p>
            <Button variant="outline" size="lg" @click="$emit('compare', job)">
                {{ messages.compare }}
            </Button>
        </template>
    </div>
</template>
