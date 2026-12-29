<script setup lang="ts">
import { X } from '@lucide/vue';
import { Button } from '@/components/ui/button';
import { formatFileSize } from '../lib/formatFileSize';
import { messages } from '../messages';
import type { SelectedFile } from '../types';

defineProps<{ files: SelectedFile[] }>();

defineEmits<{ remove: [id: number] }>();
</script>

<template>
    <ul class="divide-y border-y">
        <li
            v-for="{ id, file } in files"
            :key="id"
            class="flex items-center gap-4 py-2"
        >
            <span class="min-w-0 flex-1 truncate" :title="file.name">
                {{ file.name }}
            </span>
            <span class="text-muted-foreground tabular-nums">
                {{ formatFileSize(file.size) }}
            </span>
            <Button
                variant="ghost"
                size="icon-lg"
                class="-mr-2.5"
                :aria-label="messages.remove(file.name)"
                @click="$emit('remove', id)"
            >
                <X />
            </Button>
        </li>
    </ul>
</template>
