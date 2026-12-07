/**
 * Writes into serviceworker.js the list of files that make up the app shell, so the service worker can keep them
 * on install and the app opens without connection (to watch downloads):
 *  - index.html and everything it loads (runtime, main.jellyfin, the initial node_modules.* bundles, the main CSS),
 *    with the exact URLs of the page (their ?hash included);
 *  - the themes, the Latin fonts and the icon font, with the chunks of the CSS that declares them;
 *  - the chunks of the downloads page, so it opens even if it was never visited online;
 *  - the translations, by language: the service worker keeps English and the languages of the device.
 * It also writes into index.html the translation chunk of each language, so the page asks for the dictionary of the
 * app from the first moment, together with the start bundles, instead of after they run.
 * It also fails the build when serviceworker.js is not self-contained (a webpack chunk without its runtime never
 * registers its events).
 */
const { Compilation, sources, WebpackError } = require('webpack');

const PLUGIN = 'ShellManifestPlugin';
/** The string in src/serviceworker.js that becomes the list. */
const PLACEHOLDER = /(["'`])__JF_SHELL_MANIFEST__\1/;
const SW_FILE = 'serviceworker.js';
/** The same list on its own, for the Android app: its web view has no service worker, it keeps these files itself. */
const MANIFEST_FILE = 'shell-manifest.json';
/** The string in src/index.html that becomes the translation chunk of each language. */
const PAGE_PLACEHOLDER = '__JF_TRANSLATIONS__';
/** Noto Sans for Latin scripts, both weights the app uses; other scripts are loaded when a page needs them. */
const SHELL_FONTS = /(^|\/)(noto-sans-latin(-ext)?-(400|700)-normal|MaterialIcons-Regular)\.[0-9a-f]+\.woff2$/;
/** Modules of the downloads page and its player. */
const DOWNLOADS_MODULES = /[\\/]apps[\\/]modern[\\/](routes[\\/]downloads|features[\\/]downloads)[\\/.]/;
/** Translation chunks: "es-mx-json.<hash>.chunk.js". */
const TRANSLATION = /^(.+)-json\.[0-9a-f]+\.chunk\.js$/;

const attr = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]+)"`))?.[1];

/** The scripts and styles index.html loads, as written in the page. */
const pageFiles = html => [ ...html.matchAll(/<(script|link)\b[^>]*>/g) ]
    .map(([ tag, kind ]) => (kind === 'script' ? attr(tag, 'src') : attr(tag, 'rel') === 'stylesheet' && attr(tag, 'href')))
    .filter(url => url && !/^(https?:)?\/\//.test(url));

/**
 * All the files of the chunk groups that hold a chunk passing the test (siblings load together). Only the groups
 * loaded later: the initial ones are already in index.html, with its URLs.
 */
const groupFiles = (compilation, test, withChildren = false) => {
    const files = new Set();
    const seen = new Set();
    const add = group => {
        if (seen.has(group)) return;
        seen.add(group);
        for (const chunk of group.chunks) {
            if (chunk.canBeInitial()) continue;
            for (const file of chunk.files) files.add(file);
        }
        // What those chunks load later on their own
        if (withChildren) for (const child of group.childrenIterable) add(child);
    };
    for (const group of compilation.chunkGroups) {
        if (!group.isInitial() && group.chunks.some(test)) add(group);
    }
    return files;
};

const moduleResource = module => module.resource ?? module.rootModule?.resource ?? '';

/** A chunk with a CSS file that declares one of the fonts. */
const declaresFont = (assets, fonts) => chunk => [ ...chunk.files ]
    .filter(file => file.endsWith('.css'))
    .some(file => {
        const css = assets[file]?.source().toString() ?? '';
        return fonts.some(font => css.includes(font));
    });

/** A chunk with code of the downloads page. */
const holdsDownloads = chunkGraph => chunk => [ ...chunkGraph.getChunkModulesIterable(chunk) ]
    .some(module => DOWNLOADS_MODULES.test(moduleResource(module)));

/**
 * Translation chunk of each language, by normalized code ("es_419" → "es-419"). When two files give the same code
 * ("en-us" and "en_US"), the one written that way wins: it is the one the app loads (src/lib/globalize/locales.ts).
 */
const translationsOf = assets => {
    const translations = {};
    for (const name of Object.keys(assets)) {
        const lang = TRANSLATION.exec(name)?.[1];
        if (!lang) continue;
        const code = lang.toLowerCase().replace(/_/g, '-');
        const kept = translations[code];
        if (!kept || (lang === code && TRANSLATION.exec(kept)[1] !== code)) translations[code] = name;
    }
    return translations;
};

const buildManifest = (compilation, assets) => {
    const html = assets['index.html']?.source().toString() ?? '';
    const page = pageFiles(html);
    const shell = new Set(page);
    for (const name of Object.keys(assets)) {
        if (/^themes\/[^/]+\/theme\.css$/.test(name) || SHELL_FONTS.test(name)) shell.add(name);
    }
    // The CSS chunks that declare those fonts, with their JS part
    const fonts = [ ...shell ].filter(name => SHELL_FONTS.test(name)).map(name => name.split('/').pop());
    for (const file of groupFiles(compilation, declaresFont(assets, fonts))) shell.add(file);
    // The downloads page, with what it loads later
    for (const file of groupFiles(compilation, holdsDownloads(compilation.chunkGraph), true)) shell.add(file);

    return {
        // Kept with the page URL (?hash): a new build asks for new URLs
        shell: [ ...shell ].filter(name => !name.endsWith('.map') && name !== SW_FILE).sort((a, b) => a.localeCompare(b)),
        translations: translationsOf(assets),
        // index.html appends this to every file it loads
        buildQuery: page.map(file => file.split('?')[1]).find(Boolean) ?? ''
    };
};

const fillWorker = (compilation, assets) => {
    const worker = assets[SW_FILE];
    if (!worker) return;
    const code = worker.source().toString();

    if (code.includes('webpackChunk')) {
        compilation.errors.push(new WebpackError(`${PLUGIN}: ${SW_FILE} is a webpack chunk, not a self-contained script: its events would never be registered`));
        return;
    }
    if (!PLACEHOLDER.test(code)) {
        compilation.errors.push(new WebpackError(`${PLUGIN}: ${SW_FILE} has no __JF_SHELL_MANIFEST__ to fill`));
        return;
    }
    const manifest = buildManifest(compilation, assets);
    compilation.updateAsset(SW_FILE, new sources.RawSource(code.replace(PLACEHOLDER, JSON.stringify(JSON.stringify(manifest)))));
    compilation.emitAsset(MANIFEST_FILE, new sources.RawSource(JSON.stringify(manifest)));
};

const fillPage = (compilation, assets) => {
    const page = assets['index.html'];
    if (!page) return;
    const html = page.source().toString();
    if (!html.includes(PAGE_PLACEHOLDER)) {
        compilation.errors.push(new WebpackError(`${PLUGIN}: index.html has no __JF_TRANSLATIONS__ to fill`));
        return;
    }
    compilation.updateAsset('index.html', new sources.RawSource(html.replace(PAGE_PLACEHOLDER, JSON.stringify(translationsOf(assets)))));
};

class ShellManifestPlugin {
    apply(compiler) {
        compiler.hooks.thisCompilation.tap(PLUGIN, compilation => {
            compilation.hooks.processAssets.tap({
                name: PLUGIN,
                // After the real content hashes are written into index.html
                stage: Compilation.PROCESS_ASSETS_STAGE_OPTIMIZE_TRANSFER
            }, assets => {
                fillWorker(compilation, assets);
                fillPage(compilation, assets);
            });
        });
    }
}

module.exports = ShellManifestPlugin;
