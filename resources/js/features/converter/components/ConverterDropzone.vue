<script setup lang="ts">
import { useDropZone, useEventListener, useFileDialog } from '@vueuse/core';
import { Button } from '@/components/ui/button';
import { acceptAttribute } from '../lib/acceptedFiles';
import { messages } from '../messages';

defineProps<{ label: string }>();

const emit = defineEmits<{ select: [files: File[]] }>();

function select(files: Iterable<File> | null | undefined) {
    const selected = [...(files ?? [])];

    if (selected.length > 0) {
        emit('select', selected);
    }
}

const { open, onChange } = useFileDialog({
    accept: acceptAttribute,
    multiple: true,
    reset: true,
});

onChange(select);

const { isOverDropZone } = useDropZone(
    () => globalThis.document?.documentElement,
    {
        onDrop: select,
    },
);

useEventListener('paste', (event) => {
    select(event.clipboardData?.files);
});
</script>

<template>
    <Button size="lg" class="h-14 px-6 text-lg sm:px-8" @click="open()">
        {{ label }}
    </Button>

    <Teleport to="body">
        <Transition
            enter-active-class="transition-[clip-path] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none"
            enter-from-class="[clip-path:inset(100%_0_0_0)]"
            enter-to-class="[clip-path:inset(0)]"
            leave-active-class="transition-opacity duration-150 motion-reduce:transition-none"
            leave-to-class="opacity-0"
        >
            <div
                v-if="isOverDropZone"
                class="pointer-events-none fixed inset-0 z-50 flex items-end bg-foreground p-6 text-background sm:p-10"
            >
                <p class="font-display text-display font-semibold text-balance">
                    {{ messages.dropActive }}
                </p>
            </div>
        </Transition>
    </Teleport>
</template>
