<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue';
import { Button } from '@/components/ui/button';
import { useConversionQueue } from '../composables/useConversionQueue';
import { outputFormats } from '../engine/formats';
import type { OutputFormat } from '../engine/types';
import { WorkerConverter } from '../engine/WorkerConverter';
import { isAcceptedFile } from '../lib/acceptedFiles';
import { downloadAll } from '../lib/downloadResults';
import { messages } from '../messages';
import type { ConversionJob } from '../types';
import ConverterCompareDialog from './ConverterCompareDialog.vue';
import ConverterDropzone from './ConverterDropzone.vue';
import ConverterFileList from './ConverterFileList.vue';
import ConverterFormatPicker from './ConverterFormatPicker.vue';
import ConverterShredder from './ConverterShredder.vue';

const queue = useConversionQueue(new WorkerConverter());
const { jobs, isRunning } = queue;

const format = ref<OutputFormat>('webp');
const rejectedCount = ref(0);
const comparedJob = ref<ConversionJob | null>(null);

const isEmpty = computed(() => jobs.value.length === 0);
const hasPending = computed(() =>
    jobs.value.some((job) => queue.needsConversion(job, format.value)),
);
const downloads = computed(() =>
    jobs.value.flatMap(({ file, state }) =>
        state.status === 'done'
            ? [{ sourceName: file.name, result: state.result }]
            : [],
    ),
);

const heading = useTemplateRef('heading');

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
    <section v-if="isEmpty" class="flex flex-col gap-10">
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
            <ConverterDropzone :label="messages.choose" @select="addFiles" />
            <div class="text-muted-foreground" role="status">
                <p v-if="rejectedCount > 0" class="text-foreground">
                    {{ messages.rejected(rejectedCount) }}
                </p>
                <p class="pointer-coarse:hidden">{{ messages.dropHint }}</p>
                <p v-if="rejectedCount === 0">{{ messages.formats }}</p>
            </div>
        </div>
    </section>

    <section
        v-else
        class="grid flex-1 gap-x-16 gap-y-6 lg:grid-cols-[minmax(0,28rem)_minmax(0,1fr)]"
    >
        <ConverterShredder
            :jobs="jobs"
            class="h-[48svh] lg:sticky lg:top-6 lg:order-last lg:h-[calc(100svh-10rem)]"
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

            <div class="flex flex-col gap-3">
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
                    @click="queue.start(format)"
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

                <div class="flex flex-wrap gap-3">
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
            </div>

            <p v-if="rejectedCount > 0" role="status">
                {{ messages.rejected(rejectedCount) }}
            </p>
        </div>
    </section>

    <ConverterCompareDialog :job="comparedJob" @close="comparedJob = null" />
</template>
