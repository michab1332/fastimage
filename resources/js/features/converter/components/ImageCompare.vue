<script setup lang="ts">
import { MoveHorizontal } from '@lucide/vue';
import { ref } from 'vue';

defineProps<{
    width: number;
    height: number;
    beforeUrl: string;
    afterUrl: string;
    beforeLabel: string;
    afterLabel: string;
    label: string;
}>();

const position = ref(50);
</script>

<template>
    <!-- A native range input gives mouse, touch, keyboard and screen reader support. -->
    <div
        class="relative w-[min(100vw-5rem,66rem,70svh*var(--ratio))] overflow-hidden rounded-md select-none has-focus-visible:ring-[3px] has-focus-visible:ring-ring"
        :style="{
            '--position': `${position}%`,
            '--ratio': width / height,
            aspectRatio: width / height,
        }"
    >
        <img
            :src="afterUrl"
            :alt="afterLabel"
            class="absolute inset-0 size-full"
        />
        <img
            :src="beforeUrl"
            :alt="beforeLabel"
            class="absolute inset-0 size-full [clip-path:inset(0_calc(100%-var(--position))_0_0)]"
        />

        <span
            class="absolute top-3 left-3 rounded-sm bg-black/70 px-2 py-1 text-sm text-white"
        >
            {{ beforeLabel }}
        </span>
        <span
            class="absolute top-3 right-3 rounded-sm bg-black/70 px-2 py-1 text-sm text-white"
        >
            {{ afterLabel }}
        </span>

        <div
            class="pointer-events-none absolute inset-y-0 left-(--position) w-0.5 -translate-x-1/2 bg-white"
        >
            <span
                class="absolute top-1/2 left-1/2 flex size-10 -translate-1/2 items-center justify-center rounded-full bg-white text-black shadow-md"
            >
                <MoveHorizontal class="size-5" />
            </span>
        </div>

        <input
            v-model.number="position"
            type="range"
            min="0"
            max="100"
            step="any"
            class="absolute inset-0 size-full cursor-ew-resize touch-pan-y opacity-0"
            :aria-label="label"
        />
    </div>
</template>
