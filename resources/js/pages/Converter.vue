<script setup lang="ts">
import { Head } from '@inertiajs/vue3';
import { ImageConverter } from '@/features/converter';

defineProps<{ title: string }>();
</script>

<template>
    <Head :title="title" />

    <ImageConverter />
</template>
