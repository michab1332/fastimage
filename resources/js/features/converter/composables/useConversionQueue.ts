import { computed, onScopeDispose, ref } from 'vue';
import { ConversionError } from '../engine/ConversionError';
import type { Converter, OutputFormat } from '../engine/types';
import type { ConversionJob } from '../types';

export function useConversionQueue(converter: Converter) {
    const jobs = ref<ConversionJob[]>([]);
    const run = ref<AbortController | null>(null);
    const isRunning = computed(() => run.value !== null);

    let nextId = 0;

    function add(files: File[]) {
        jobs.value.push(
            ...files.map((file): ConversionJob => ({
                id: nextId++,
                file,
                state: { status: 'idle' },
            })),
        );
    }

    function remove(id: number) {
        jobs.value = jobs.value.filter((job) => job.id !== id);
    }

    function needsConversion({ state }: ConversionJob, format: OutputFormat) {
        switch (state.status) {
            case 'done':
                return state.result.format !== format;
            case 'failed':
                return state.format !== format;
            default:
                return true;
        }
    }

    async function convert(
        job: ConversionJob,
        format: OutputFormat,
        signal: AbortSignal,
    ) {
        job.state = { status: 'processing' };

        try {
            const result = await converter.convert(
                job.file,
                { format },
                signal,
            );
            job.state = { status: 'done', result };
        } catch (error) {
            if (signal.aborted) {
                job.state = { status: 'idle' };
            } else {
                console.error(error);

                job.state = {
                    status: 'failed',
                    format,
                    code:
                        error instanceof ConversionError
                            ? error.code
                            : 'encoding_failed',
                };
            }
        }
    }

    async function start(format: OutputFormat) {
        if (run.value) {
            return;
        }

        const controller = new AbortController();
        run.value = controller;

        const pending = jobs.value.filter((job) =>
            needsConversion(job, format),
        );

        try {
            for (const job of pending) {
                if (controller.signal.aborted) {
                    break;
                }

                if (jobs.value.includes(job)) {
                    await convert(job, format, controller.signal);
                }
            }
        } finally {
            run.value = null;
        }
    }

    function stop() {
        run.value?.abort();
    }

    function clear() {
        stop();
        jobs.value = [];
    }

    onScopeDispose(() => {
        stop();
        converter.dispose();
    });

    return {
        jobs,
        isRunning,
        add,
        remove,
        clear,
        start,
        stop,
        needsConversion,
    };
}
