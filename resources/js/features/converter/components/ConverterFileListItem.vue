<script setup lang="ts">
import { Download, X } from '@lucide/vue';
import { Button } from '@/components/ui/button';
import { formatFileSize } from '../lib/formatFileSize';
import { messages } from '../messages';
import type { ConversionJob } from '../types';
import FileThumbnail from './FileThumbnail.vue';

defineProps<{ job: ConversionJob }>();

defineEmits<{ remove: []; compare: []; download: [] }>();
</script>

<template>
    <li class="flex items-center gap-3 py-2">
        <button
            type="button"
            class="rounded-md enabled:cursor-zoom-in"
            :disabled="job.state.status !== 'done'"
            :aria-label="messages.compareFile(job.file.name)"
            @click="$emit('compare')"
        >
            <FileThumbnail :file="job.file" />
        </button>

        <div class="min-w-0 flex-1">
            <p class="truncate" :title="job.file.name">{{ job.file.name }}</p>
            <p class="text-sm text-muted-foreground tabular-nums">
                <template v-if="job.state.status === 'processing'">
                    {{ messages.processing }}
                </template>
                <template v-else-if="job.state.status === 'failed'">
                    {{ messages.errors[job.state.code] }}
                </template>
                <template v-else>
                    {{ formatFileSize(job.file.size) }}
                    <template v-if="job.state.status === 'done'">
                        → {{ formatFileSize(job.state.result.blob.size) }}
                    </template>
                </template>
            </p>
        </div>

        <div class="-mr-2.5 flex">
            <Button
                v-if="job.state.status === 'done'"
                variant="ghost"
                size="icon-lg"
                :aria-label="messages.download(job.file.name)"
                @click="$emit('download')"
            >
                <Download />
            </Button>
            <Button
                v-if="job.state.status !== 'processing'"
                variant="ghost"
                size="icon-lg"
                :aria-label="messages.remove(job.file.name)"
                @click="$emit('remove')"
            >
                <X />
            </Button>
        </div>
    </li>
</template>
