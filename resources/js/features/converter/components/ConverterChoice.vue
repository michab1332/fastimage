<script setup lang="ts" generic="T extends string">
defineProps<{ name: string; value: T }>();

const selected = defineModel<T>({ required: true });
</script>

<template>
    <label
        class="flex h-11 cursor-pointer items-center rounded-md border border-foreground/40 px-4 font-medium transition-colors hover:bg-accent has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50"
    >
        <input
            v-model="selected"
            type="radio"
            class="sr-only"
            :name="name"
            :value="value"
        />
        <slot />
    </label>
</template>
