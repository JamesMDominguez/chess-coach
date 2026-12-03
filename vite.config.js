// Builds Chess Coach's React pages into app/web/dist as ONE script and ONE
// stylesheet with fixed names. The plain-JS modules (app.js, sounds.js, …)
// stay what they are: the bundle imports them by URL ('/app.js'), so it shares
// the page's one copy of app.js's state instead of bundling its own.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => ({
    plugins: [react()],
    publicDir: false,
    // Asset URLs relative to react.css (the fonts sit beside it in dist/).
    base: './',
    build: {
        outDir: 'app/web/dist',
        emptyOutDir: true,
        sourcemap: mode === 'development',
        minify: mode !== 'development',
        cssCodeSplit: false,
        rollupOptions: {
            input: 'app/web/react/main.jsx',
            // Keep main.jsx's exports: the plain-JS pages import them (an app
            // build drops an entry's exports by default).
            preserveEntrySignatures: 'exports-only',
            external: [/^\/[\w-]+\.js$/],
            output: {
                format: 'es',
                entryFileNames: 'react.js',
                // react.css; the fonts keep their own names (inter-latin-wght-normal.woff2, …).
                assetFileNames: (a) => (a.names?.[0] || a.name || '').endsWith('.css') ? 'react[extname]' : '[name][extname]',
                inlineDynamicImports: true,
            },
        },
    },
}));
