<script setup lang="ts">
import { Link } from '@inertiajs/vue3';
import { Moon, Sun } from '@lucide/vue';
import { computed } from 'vue';
import { Button } from '@/components/ui/button';
import { useAppearance } from '@/composables/useAppearance';
import { home } from '@/routes';

const { resolvedAppearance, updateAppearance } = useAppearance();

const isDark = computed(() => resolvedAppearance.value === 'dark');
</script>

<template>
    <div
        data-surface="public"
        class="flex min-h-svh flex-col px-6 selection:bg-primary selection:text-primary-foreground sm:px-10"
    >
        <header class="flex items-center justify-between py-6">
            <Link
                :href="home()"
                class="font-display text-2xl font-semibold tracking-tight"
            >
                fastimage
            </Link>
            <Button
                variant="ghost"
                size="icon-lg"
                class="-mr-2.5"
                :aria-label="
                    isDark ? 'Włącz jasny motyw' : 'Włącz ciemny motyw'
                "
                @click="updateAppearance(isDark ? 'light' : 'dark')"
            >
                <Sun v-if="isDark" class="size-5" />
                <Moon v-else class="size-5" />
            </Button>
        </header>

        <main class="flex flex-1 flex-col justify-end pt-10 pb-10 sm:pb-14">
            <slot />
        </main>
    </div>
</template>
