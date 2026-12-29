import { ConversionError } from './ConversionError';
import type { ConversionOptions, ConversionResult, Converter } from './types';
import workerPath from './worker/converter.worker.ts?worker&url';
import type { WorkerRequest, WorkerResponse } from './worker/protocol';

/**
 * Vite's dev server runs on another origin than Laravel, and browsers refuse
 * to start a worker from there. A same-origin blob may still import it.
 */
function createWorker(): Worker {
    const url = new URL(workerPath, import.meta.url);

    if (url.origin === window.location.origin) {
        return new Worker(url, { type: 'module' });
    }

    const loader = new Blob([`import ${JSON.stringify(url.href)};`], {
        type: 'text/javascript',
    });

    return new Worker(URL.createObjectURL(loader), { type: 'module' });
}

/** Converts one file at a time. Aborting ends the worker; WASM cannot be interrupted. */
export class WorkerConverter implements Converter {
    private worker: Worker | null = null;

    convert(
        file: File,
        options: ConversionOptions,
        signal: AbortSignal,
    ): Promise<ConversionResult> {
        signal.throwIfAborted();

        const worker = this.getWorker();
        const listeners = new AbortController();

        return new Promise<ConversionResult>((resolve, reject) => {
            worker.addEventListener(
                'message',
                ({ data }: MessageEvent<WorkerResponse>) => {
                    if (data.status === 'done') {
                        resolve(data.result);
                    } else {
                        reject(new ConversionError(data.code));
                    }
                },
                { signal: listeners.signal },
            );
            worker.addEventListener(
                'error',
                () => {
                    this.dispose();
                    reject(new ConversionError('encoding_failed'));
                },
                { signal: listeners.signal },
            );
            signal.addEventListener(
                'abort',
                () => {
                    this.dispose();
                    reject(signal.reason);
                },
                { signal: listeners.signal },
            );

            worker.postMessage({ file, options } satisfies WorkerRequest);
        }).finally(() => listeners.abort());
    }

    dispose(): void {
        this.worker?.terminate();
        this.worker = null;
    }

    private getWorker(): Worker {
        this.worker ??= createWorker();

        return this.worker;
    }
}
