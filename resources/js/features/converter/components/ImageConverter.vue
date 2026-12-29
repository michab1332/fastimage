<script setup lang="ts">
import { computed, ref } from 'vue';
import { Button } from '@/components/ui/button';
import { isAcceptedFile } from '../lib/acceptedFiles';
import { messages } from '../messages';
import type { SelectedFile } from '../types';
import ConverterDropzone from './ConverterDropzone.vue';
import ConverterFileList from './ConverterFileList.vue';

const files = ref<SelectedFile[]>([]);
const rejectedCount = ref(0);
const isEmpty = computed(() => files.value.length === 0);

let nextId = 0;

function addFiles(added: File[]) {
    const accepted = added.filter(isAcceptedFile);

    files.value.push(...accepted.map((file) => ({ id: nextId++, file })));
    rejectedCount.value = added.length - accepted.length;
}

function removeFile(id: number) {
    files.value = files.value.filter((selected) => selected.id !== id);
}

function clearFiles() {
    files.value = [];
    rejectedCount.value = 0;
}
</script>

<template>
    <section class="flex flex-col gap-10">
        <div v-if="isEmpty" class="flex flex-col gap-6">
            <h1 class="font-display text-display font-semibold text-balance">
                <span
                    v-for="line in messages.titleLines"
                    :key="line"
                    class="block"
                >
                    {{ line }}
                </span>
            </h1>
            <p class="max-w-[42ch] text-xl text-pretty">
                {{ messages.description }}
            </p>
        </div>

        <div v-else class="flex max-w-3xl flex-col gap-8">
            <h1 class="font-display text-5xl font-semibold tracking-tight">
                {{ messages.fileCount(files.length) }}
            </h1>
            <ConverterFileList :files="files" @remove="removeFile" />
        </div>

        <div class="flex flex-col gap-5">
            <div class="flex flex-wrap items-center gap-3">
                <ConverterDropzone
                    :label="isEmpty ? messages.choose : messages.addMore"
                    @select="addFiles"
                />
                <Button
                    v-if="!isEmpty"
                    variant="ghost"
                    size="lg"
                    class="h-14 px-4 text-lg sm:px-6"
                    @click="clearFiles"
                >
                    {{ messages.clear }}
                </Button>
            </div>

            <div class="text-muted-foreground" role="status">
                <p v-if="rejectedCount > 0" class="text-foreground">
                    {{ messages.rejected(rejectedCount) }}
                </p>
                <template v-if="isEmpty">
                    <p class="pointer-coarse:hidden">{{ messages.dropHint }}</p>
                    <p v-if="rejectedCount === 0">{{ messages.formats }}</p>
                </template>
                <p v-else>{{ messages.notReady }}</p>
            </div>
        </div>
    </section>
</template>
