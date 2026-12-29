<!DOCTYPE html>
<html lang="en" @class(['dark' => ($appearance ?? 'system') == 'dark'])>
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">

        {{-- Inline script to detect system dark mode preference and apply it immediately --}}
        <script>
            (function() {
                const appearance = '{{ $appearance ?? "system" }}';

                if (appearance === 'system') {
                    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;

                    if (prefersDark) {
                        document.documentElement.classList.add('dark');
                    }
                }
            })();
        </script>

        {{-- Inline style to set the HTML background color based on our theme in app.css --}}
        <style>
            html {
                background-color: oklch(1 0 0);
            }

            html.dark {
                background-color: oklch(0.145 0 0);
            }
        </style>

        <link rel="icon" href="/favicon.ico" sizes="any">
        <link rel="icon" href="/favicon.svg" type="image/svg+xml">
        <link rel="apple-touch-icon" href="/apple-touch-icon.png">

        @fonts

        @vite(['resources/css/app.css', 'resources/js/app.ts', "resources/js/pages/{$page['component']}.vue"])
        <x-inertia::head>
            <title>{{ isset($page['props']['title']) ? $page['props']['title'].' - fastimage' : 'fastimage' }}</title>
        </x-inertia::head>

        {{-- Rendered here, because sites that show link previews do not run JavaScript --}}
        @if ($page['component'] === 'Converter')
            @include('partials.search-metadata', $page['props'])
        @else
            <meta name="robots" content="noindex">
        @endif
    </head>
    <body class="font-sans antialiased">
        <x-inertia::app />
        <noscript>fastimage converts images inside your browser, so it needs JavaScript.</noscript>
    </body>
</html>
