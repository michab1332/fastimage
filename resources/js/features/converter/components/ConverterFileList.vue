<script setup lang="ts">
import type { ConversionJob } from '../types';
import ConverterFileListItem from './ConverterFileListItem.vue';

defineProps<{ jobs: ConversionJob[] }>();

defineEmits<{
    remove: [id: number];
    compare: [job: ConversionJob];
    download: [job: ConversionJob];
}>();
</script>

<template>
    <ul class="divide-y border-y">
        <ConverterFileListItem
            v-for="job in jobs"
            :key="job.id"
            :job="job"
            @remove="$emit('remove', job.id)"
            @compare="$emit('compare', job)"
            @download="$emit('download', job)"
        />
    </ul>
</template>
