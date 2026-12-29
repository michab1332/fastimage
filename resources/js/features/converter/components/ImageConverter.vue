<script setup lang="ts">
import { promiseTimeout, usePreferredReducedMotion } from '@vueuse/core';
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue';
import { Button } from '@/components/ui/button';
import { useConversionQueue } from '../composables/useConversionQueue';
import { useConversionSettings } from '../composables/useConversionSettings';
import { outputFormats } from '../engine/formats';
import { WorkerConverter } from '../engine/WorkerConverter';
import { isAcceptedFile } from '../lib/acceptedFiles';
import { downloadAll } from '../lib/downloadResults';
import { messages } from '../messages';
import type { ConversionJob } from '../types';
import ConverterCompareDialog from './ConverterCompareDialog.vue';
import ConverterDropzone from './ConverterDropzone.vue';
import ConverterFileList from './ConverterFileList.vue';
import ConverterFormatPicker from './ConverterFormatPicker.vue';
import ConverterOptions from './ConverterOptions.vue';
import ConverterQuestions from './ConverterQuestions.vue';
import ConverterStage from './ConverterStage.vue';

const queue = useConversionQueue(new WorkerConverter());
const { jobs, isRunning } = queue;

const { format, qualities, reduceColors, resize, options } =
    useConversionSettings();
const rejectedCount = ref(0);
const comparedJob = ref<ConversionJob | null>(null);

const isEmpty = computed(() => jobs.value.length === 0);
const hasPending = computed(() =>
    jobs.value.some((job) => queue.needsConversion(job, options.value)),
);
const downloads = computed(() =>
    jobs.value.flatMap(({ file, state }) =>
        state.status === 'done'
            ? [{ sourceName: file.name, result: state.result }]
            : [],
    ),
);

const heading = useTemplateRef('heading');
const stage = useTemplateRef('stage');
const reducedMotion = usePreferredReducedMotion();

// Both views replace the button that was just pressed, which would drop focus.
watch(isEmpty, async () => {
    await nextTick();
    heading.value?.focus();
});

function addFiles(added: File[]) {
    const accepted = added.filter(isAcceptedFile);

    queue.add(accepted);
    rejectedCount.value = added.length - accepted.length;
}

/** On a phone the button sits below a long list, far from the animation. */
async function showStage() {
    const element: HTMLElement | undefined = stage.value?.$el;

    if (!element || element.getBoundingClientRect().top >= 0) {
        return;
    }

    const isReduced = reducedMotion.value === 'reduce';

    element.scrollIntoView({ behavior: isReduced ? 'instant' : 'smooth' });
    await promiseTimeout(isReduced ? 0 : 450);
}

async function startConversion() {
    await showStage();
    await queue.start(options.value);
}

function clearFiles() {
    queue.clear();
    rejectedCount.value = 0;
}

function downloadJob({ file, state }: ConversionJob) {
    if (state.status === 'done') {
        void downloadAll([{ sourceName: file.name, result: state.result }]);
    }
}
</script>

<template>
    <template v-if="isEmpty">
        <section
            class="flex min-h-[calc(100svh-12rem)] flex-col justify-end gap-10"
        >
            <div class="flex flex-col gap-6">
                <h1
                    ref="heading"
                    tabindex="-1"
                    class="font-display text-display font-semibold text-balance outline-none"
                >
                    <span
                        v-for="line in messages.titleLines"
                        :key="line"
                        class="block"
                    >
                        {{ line }}
                    </span>
                </h1>
                <p class="max-w-[42ch] text-xl text-pretty">
                    {{ messages.description }}
                </p>
            </div>

            <div class="flex flex-col items-start gap-5">
                <ConverterDropzone
                    :label="messages.choose"
                    @select="addFiles"
                />
                <div class="text-muted-foreground" role="status">
                    <p v-if="rejectedCount > 0" class="text-foreground">
                        {{ messages.rejected(rejectedCount) }}
                    </p>
                    <p class="pointer-coarse:hidden">{{ messages.dropHint }}</p>
                    <p v-if="rejectedCount === 0">{{ messages.formats }}</p>
                </div>
            </div>
        </section>

        <ConverterQuestions />
    </template>

    <section
        v-else
        class="grid flex-1 gap-x-16 gap-y-6 lg:grid-cols-[minmax(0,28rem)_minmax(0,1fr)]"
    >
        <ConverterStage
            ref="stage"
            :jobs="jobs"
            class="h-[48svh] scroll-mt-4 lg:sticky lg:top-6 lg:order-last lg:h-[calc(100svh-10rem)]"
            @compare="comparedJob = $event"
        />

        <div class="flex flex-col gap-8 lg:justify-end">
            <h1
                ref="heading"
                tabindex="-1"
                class="font-display text-5xl font-semibold tracking-tight outline-none"
            >
                {{ messages.fileCount(jobs.length) }}
            </h1>

            <ConverterFileList
                :jobs="jobs"
                @remove="queue.remove"
                @compare="comparedJob = $event"
                @download="downloadJob"
            />

            <ConverterFormatPicker v-model="format" :disabled="isRunning" />

            <ConverterOptions
                v-model:qualities="qualities"
                v-model:reduce-colors="reduceColors"
                v-model:resize="resize"
                :format="format"
                :disabled="isRunning"
            />

            <div
                class="sticky bottom-0 z-10 -my-3 grid bg-background pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:static"
            >
                <Button
                    v-if="isRunning"
                    class="h-14 text-lg"
                    @click="queue.stop"
                >
                    {{ messages.stop }}
                </Button>
                <Button
                    v-else-if="hasPending || downloads.length === 0"
                    :disabled="!hasPending"
                    class="h-14 text-lg"
                    @click="startConversion"
                >
                    {{ messages.convert(outputFormats[format].label) }}
                </Button>
                <Button
                    v-else
                    class="h-14 text-lg"
                    @click="downloadAll(downloads)"
                >
                    {{ messages.downloadAll(downloads.length) }}
                </Button>
            </div>

            <div class="-mt-5 flex flex-wrap gap-3">
                <ConverterDropzone
                    secondary
                    :label="messages.addMore"
                    @select="addFiles"
                />
                <Button
                    variant="ghost"
                    class="h-11 px-4 text-base"
                    @click="clearFiles"
                >
                    {{ messages.clear }}
                </Button>
            </div>

            <p v-if="rejectedCount > 0" role="status">
                {{ messages.rejected(rejectedCount) }}
            </p>
        </div>
    </section>

    <ConverterCompareDialog :job="comparedJob" @close="comparedJob = null" />
</template>
