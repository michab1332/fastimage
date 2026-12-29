import { ConversionError } from '../ConversionError';
import type { WorkerRequest, WorkerResponse } from './protocol';
import { runPipeline } from './runPipeline';

function respond(response: WorkerResponse) {
    self.postMessage(response);
}

self.addEventListener(
    'message',
    async ({ data }: MessageEvent<WorkerRequest>) => {
        try {
            const result = await runPipeline(data.file, data.options);

            respond({ status: 'done', result });
        } catch (error) {
            console.error(error);

            respond({
                status: 'failed',
                code:
                    error instanceof ConversionError
                        ? error.code
                        : 'encoding_failed',
            });
        }
    },
);
