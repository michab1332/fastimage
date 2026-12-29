<script setup lang="ts">
import { ImageOff } from '@lucide/vue';
import { onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue';
import { loadThumbnail } from '../lib/loadThumbnail';

const props = defineProps<{ file: File }>();

const canvas = useTemplateRef('canvas');
const isUnreadable = ref(false);

let isUnmounted = false;

onMounted(async () => {
    const thumbnail = await loadThumbnail(props.file, () => isUnmounted);

    if (!thumbnail || !canvas.value) {
        isUnreadable.value = !thumbnail;

        return;
    }

    canvas.value.width = thumbnail.width;
    canvas.value.height = thumbnail.height;
    canvas.value
        .getContext('bitmaprenderer')
        ?.transferFromImageBitmap(thumbnail);
});

onBeforeUnmount(() => {
    isUnmounted = true;
});
</script>

<template>
    <span
        class="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-md bg-accent"
    >
        <ImageOff v-if="isUnreadable" class="size-5" />
        <canvas v-else ref="canvas" class="size-full object-cover" />
    </span>
</template>
