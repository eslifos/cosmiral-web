/**
 * A new version of the app installed by the service worker waits until the person chooses it ("There is a new
 * version — Update"), instead of changing the files under a page that is open. Choosing it, the new worker takes
 * over and the page loads again; without choosing, it takes over when every tab of the app is closed. The notice can
 * also be closed (×): it comes back only with another new version.
 */
import globalize from 'lib/globalize';

const BANNER_ID = 'cosmicUpdateBanner';

/** How long the page waits for the new version to take over before loading again anyway. */
export const RELOAD_FALLBACK_MS = 4000;

/** Whether a worker that finished installing is an update (a page was already controlled) and not the first one. */
export const isUpdate = (controlled: boolean, state: string) => controlled && state === 'installed';

/**
 * The worker to activate on "Update": the one waiting now. The banner may have been shown for an older one that a
 * newer version replaced since (it is then "redundant" and would never take over).
 */
export const workerToActivate = (waiting: ServiceWorker | null, shown: ServiceWorker | null) =>
    waiting ?? (shown && shown.state !== 'redundant' ? shown : null);

const showBanner = (onUpdate: () => void) => {
    if (document.getElementById(BANNER_ID)) return;
    const banner = document.createElement('div');
    banner.id = BANNER_ID;
    banner.setAttribute('role', 'status');
    banner.style.cssText = 'position:fixed;left:50%;bottom:calc(96px + env(safe-area-inset-bottom, 0px));transform:translateX(-50%);z-index:4000;'
        + 'display:flex;align-items:center;gap:12px;max-width:calc(100% - 32px);padding:10px 8px 10px 18px;border-radius:16px;'
        + 'background:rgba(8,10,22,0.96);border:1px solid rgba(0,164,220,0.45);box-shadow:0 12px 32px rgba(0,0,0,0.5);color:#fff;font:inherit';
    const label = document.createElement('span');
    label.textContent = globalize.translate('UpdateAvailable');
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = globalize.translate('UpdateNow');
    button.style.cssText = 'flex:none;min-height:44px;padding:8px 18px;border:0;border-radius:22px;font:inherit;font-weight:700;color:#fff;background:#0277bd;cursor:pointer';
    button.addEventListener('click', () => {
        button.disabled = true;
        onUpdate();
    });
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = '×';
    close.title = globalize.translate('ButtonClose');
    close.setAttribute('aria-label', globalize.translate('ButtonClose'));
    close.style.cssText = 'flex:none;width:44px;height:44px;border:0;border-radius:22px;font:inherit;font-size:24px;line-height:1;color:#fff;background:transparent;cursor:pointer';
    close.addEventListener('click', () => banner.remove());
    banner.append(label, button, close);
    document.body.appendChild(banner);
};

/** Watches a registration: offers the update when a new worker is waiting, and loads the page once it takes over. */
export const watchForUpdate = (registration: ServiceWorkerRegistration) => {
    // eslint-disable-next-line compat/compat -- only called after a service worker was registered
    const container = navigator.serviceWorker;
    let chosen = false;
    let shown: ServiceWorker | null = null;
    const reload = () => window.location.reload();
    const update = () => {
        chosen = true;
        const worker = workerToActivate(registration.waiting, shown);
        if (!worker) {
            // Nothing waits any more (it already took over in another tab): the page only needs to load again
            reload();
            return;
        }
        worker.postMessage({ type: 'jf-skip-waiting' });
        // If the new version does not take over in a moment, the page still loads again (never stuck on the notice)
        window.setTimeout(reload, RELOAD_FALLBACK_MS);
    };
    const offer = (worker: ServiceWorker | null) => {
        if (!worker || !isUpdate(!!container.controller, worker.state)) return;
        shown = worker;
        showBanner(update);
    };
    offer(registration.waiting);
    registration.addEventListener('updatefound', () => {
        const worker = registration.installing;
        worker?.addEventListener('statechange', () => offer(worker));
    });
    container.addEventListener('controllerchange', () => {
        if (chosen) reload();
    });
};
