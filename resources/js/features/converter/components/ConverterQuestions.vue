<script setup lang="ts">
import { messages } from '../messages';
</script>

<template>
    <section
        class="mt-24 grid gap-x-16 gap-y-10 border-t pt-14 md:grid-cols-2 lg:grid-cols-3"
    >
        <div
            v-for="{ question, answer } in messages.questions"
            :key="question"
            class="flex flex-col gap-3"
        >
            <h2 class="font-display text-2xl font-semibold text-balance">
                {{ question }}
            </h2>
            <p class="max-w-[52ch] text-pretty">{{ answer }}</p>
        </div>
    </section>
</template>
