<script setup lang="ts">
import {
    until,
    useMutationObserver,
    usePreferredReducedMotion,
    useResizeObserver,
} from '@vueuse/core';
import { onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue';
import { messages } from '../messages';
import { Shredder } from '../shredder/Shredder';
import type { ConversionJob } from '../types';
import ConverterResultSummary from './ConverterResultSummary.vue';

const props = defineProps<{ jobs: ConversionJob[] }>();

defineEmits<{ compare: [job: ConversionJob] }>();

const previewWidth = 1200;
/** Beyond this many waiting photos the animation skips ahead to keep up. */
const maxBacklog = 2;

const canvas = useTemplateRef('canvas');
const reducedMotion = usePreferredReducedMotion();
const shown = ref<ConversionJob | null>(null);
const isPlaying = ref(false);

const playlist: ConversionJob[] = [];

let shredder: Shredder | null = null;

function loadPreview(blob: Blob) {
    return createImageBitmap(blob, {
        resizeWidth: previewWidth,
        resizeQuality: 'high',
    }).catch(() => null);
}

async function showStill(job: ConversionJob | null) {
    const photo = job ? await loadPreview(job.file) : null;

    if (!isPlaying.value) {
        shown.value = job;
        shredder?.show(photo);
    }
}

async function play(job: ConversionJob, stage: Shredder) {
    const photo = await loadPreview(job.file);

    if (!photo) {
        return;
    }

    if (shown.value?.id !== job.id) {
        shown.value = job;

        if (reducedMotion.value === 'no-preference') {
            await stage.enter(photo);
        }
    }

    if (reducedMotion.value === 'no-preference') {
        await stage.shred();
    }

    await until(() => job.state.status).not.toBe('processing');

    const result =
        job.state.status === 'done'
            ? await loadPreview(job.state.result.blob)
            : null;

    if (reducedMotion.value === 'no-preference') {
        await stage.assemble(result ?? photo);
    } else {
        stage.show(result ?? photo);
    }
}

async function playAll() {
    if (isPlaying.value || !shredder) {
        return;
    }

    isPlaying.value = true;

    for (let job = playlist.shift(); job; job = playlist.shift()) {
        if (playlist.length > maxBacklog) {
            continue;
        }

        shredder.speed = 1 + playlist.length * 0.4;
        await play(job, shredder);
    }

    isPlaying.value = false;

    if (!props.jobs.some(({ id }) => id === shown.value?.id)) {
        void showStill(props.jobs[0] ?? null);
    }
}

watch(
    () => props.jobs.find(({ state }) => state.status === 'processing'),
    (job) => {
        if (job) {
            playlist.push(job);
            void playAll();
        }
    },
    { flush: 'sync' },
);

watch(
    () => props.jobs.some(({ id }) => id === shown.value?.id),
    (isListed) => {
        if (!isListed) {
            void showStill(props.jobs[0] ?? null);
        }
    },
);

useResizeObserver(canvas, ([entry]) => {
    if (entry) {
        shredder?.resize(entry.contentRect.width, entry.contentRect.height);
    }
});

// The bar takes its colour from the theme, which a canvas does not follow.
useMutationObserver(
    () => globalThis.document?.documentElement,
    () => shredder?.draw(),
    { attributeFilter: ['class'] },
);

onMounted(() => {
    if (canvas.value) {
        shredder = new Shredder(canvas.value);
        void showStill(props.jobs[0] ?? null);
    }
});

onBeforeUnmount(() => {
    playlist.length = 0;
    shredder?.destroy();
});
</script>

<template>
    <div class="flex min-h-0 flex-col gap-4">
        <button
            type="button"
            class="relative min-h-0 flex-1 cursor-zoom-in rounded-lg disabled:cursor-default"
            :disabled="isPlaying || shown?.state.status !== 'done'"
            :aria-label="messages.compare"
            @click="shown && $emit('compare', shown)"
        >
            <canvas ref="canvas" class="absolute inset-0 size-full" />
        </button>

        <ConverterResultSummary
            :job="isPlaying ? null : shown"
            @compare="$emit('compare', $event)"
        />
    </div>
</template>
