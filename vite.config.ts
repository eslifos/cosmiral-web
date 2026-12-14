/// <reference types="vitest" />
/// <reference types="vite/client" />
import { defineConfig } from 'vite';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
    plugins: [ tsconfigPaths() ],
    test: {
        coverage: {
            include: [ 'src' ]
        },
        environment: 'jsdom',
        // Node 25+ has a localStorage of its own that, without --localstorage-file, is empty and hides the one
        // of jsdom: the tests that keep things in localStorage fail
        poolOptions: {
            forks: { execArgv: [ '--no-experimental-webstorage' ] }
        },
        restoreMocks: true
    }
});
