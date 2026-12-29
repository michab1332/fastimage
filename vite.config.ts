import inertia from '@inertiajs/vite';
import { wayfinder } from '@laravel/vite-plugin-wayfinder';
import tailwindcss from '@tailwindcss/vite';
import vue from '@vitejs/plugin-vue';
import laravel from 'laravel-vite-plugin';
import { bunny } from 'laravel-vite-plugin/fonts';
import { defineConfig, lazyPlugins } from 'vite-plus';

export default defineConfig({
    // The Laravel plugin deletes the font manifest of a running dev server when
    // the test process exits, and the unit tests need none of these plugins.
    plugins: process.env.VITEST
        ? []
        : lazyPlugins(() => [
              laravel({
                  input: ['resources/css/app.css', 'resources/js/app.ts'],
                  refresh: true,
                  fonts: [
                      bunny('Instrument Sans', {
                          weights: [400, 500, 600],
                          subsets: ['latin', 'latin-ext'],
                      }),
                      bunny('Funnel Display', {
                          weights: [600],
                          subsets: ['latin', 'latin-ext'],
                      }),
                  ],
              }),
              inertia(),
              tailwindcss(),
              vue({
                  template: {
                      transformAssetUrls: {
                          base: null,
                          includeAbsolute: false,
                      },
                  },
              }),
              wayfinder({
                  formVariants: true,
              }),
          ]),
    // jSquash resolves its .wasm files relative to the module, which pre-bundling breaks.
    optimizeDeps: {
        exclude: [
            '@jsquash/avif',
            '@jsquash/jpeg',
            '@jsquash/oxipng',
            '@jsquash/resize',
            '@jsquash/webp',
        ],
        // Used only in the worker, where Vite would find it too late and reload the page.
        include: ['upng-js'],
    },
    worker: {
        format: 'es',
    },
    server: {
        watch: {
            ignored: [
                '**/.agents/**',
                '**/.claude/**',
                '**/.cursor/**',
                '**/.junie/**',
                '**/vendor/**',
            ],
        },
    },
    lint: {
        ignorePatterns: [
            'vendor/**',
            'node_modules/**',
            'public/**',
            'bootstrap/ssr/**',
            'tailwind.config.js',
            'resources/js/actions/**',
            'resources/js/components/ui/*',
            'resources/js/routes/**',
            'resources/js/wayfinder/**',
        ],
        options: {
            denyWarnings: true,
            typeAware: true,
        },
    },
    fmt: {
        printWidth: 80,
        tabWidth: 4,
        singleQuote: true,
        semi: true,
        singleAttributePerLine: false,
        htmlWhitespaceSensitivity: 'css',
        ignorePatterns: [
            '.github/**',
            'composer.json',
            'resources/js/components/ui/*',
            'resources/views/mail/*',
        ],
        sortTailwindcss: {
            functions: ['clsx', 'cn', 'cva'],
            stylesheet: 'resources/css/app.css',
        },
    },
});
