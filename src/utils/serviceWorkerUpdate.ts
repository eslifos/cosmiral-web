/**
 * A new version of the app installed by the service worker waits until the person chooses it ("There is a new
 * version — Update"), instead of changing the files under a page that is open. Choosing it, the new worker takes
 * over and the page loads again; without choosing, it takes over when every tab of the app is closed.
 */
import globalize from 'lib/globalize';

const BANNER_ID = 'cosmicUpdateBanner';

/** Whether a worker that finished installing is an update (a page was already controlled) and not the first one. */
export const isUpdate = (controlled: boolean, state: string) => controlled && state === 'installed';

const showBanner = (onUpdate: () => void) => {
    if (document.getElementById(BANNER_ID)) return;
    const banner = document.createElement('div');
    banner.id = BANNER_ID;
    banner.setAttribute('role', 'status');
    banner.style.cssText = 'position:fixed;left:50%;bottom:calc(96px + env(safe-area-inset-bottom, 0px));transform:translateX(-50%);z-index:4000;'
        + 'display:flex;align-items:center;gap:12px;max-width:calc(100% - 32px);padding:10px 12px 10px 18px;border-radius:16px;'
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
    banner.append(label, button);
    document.body.appendChild(banner);
};

/** Watches a registration: offers the update when a new worker is waiting, and loads the page once it takes over. */
export const watchForUpdate = (registration: ServiceWorkerRegistration) => {
    // eslint-disable-next-line compat/compat -- only called after a service worker was registered
    const container = navigator.serviceWorker;
    let chosen = false;
    const offer = (worker: ServiceWorker | null) => {
        if (!worker || !isUpdate(!!container.controller, worker.state)) return;
        showBanner(() => {
            chosen = true;
            worker.postMessage({ type: 'jf-skip-waiting' });
        });
    };
    offer(registration.waiting);
    registration.addEventListener('updatefound', () => {
        const worker = registration.installing;
        worker?.addEventListener('statechange', () => offer(worker));
    });
    container.addEventListener('controllerchange', () => {
        if (chosen) window.location.reload();
    });
};
