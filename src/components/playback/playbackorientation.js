import { playbackManager } from './playbackmanager';
import layoutManager from '../layoutManager';
import Events from '../../utils/events.ts';

let orientationLocked;

function onOrientationChangeSuccess() {
    orientationLocked = true;
}

function onOrientationChangeError(err) {
    orientationLocked = false;
    // Usual outside full screen or on a device that does not rotate
    console.info('orientation not locked: ' + err);
}

/**
 * The function that locks (or unlocks) the screen, called on the screen object: screen.orientation.lock called
 * loose fails with "Illegal invocation", and the video never turned to landscape on Android.
 */
function screenCall(modern, legacyNames) {
    const screen = window.screen;
    if (typeof screen.orientation?.[modern] === 'function') {
        return (...args) => screen.orientation[modern](...args);
    }
    const legacy = legacyNames.map(name => screen[name]).find(fn => typeof fn === 'function');
    return legacy ? (...args) => legacy.apply(screen, args) : null;
}

Events.on(playbackManager, 'playbackstart', function (e, player) {
    const isLocalVideo = player.isLocalPlayer && !player.isExternalPlayer && playbackManager.isPlayingVideo(player);

    if (isLocalVideo && layoutManager.mobile) {
        const lockOrientation = screenCall('lock', [ 'lockOrientation', 'mozLockOrientation', 'msLockOrientation' ]);

        if (lockOrientation) {
            try {
                const promise = lockOrientation('landscape');
                if (promise?.then) {
                    promise.then(onOrientationChangeSuccess, onOrientationChangeError);
                } else {
                    // returns a boolean
                    orientationLocked = promise;
                }
            } catch (err) {
                onOrientationChangeError(err);
            }
        }
    }
});

Events.on(playbackManager, 'playbackstop', function (e, playbackStopInfo) {
    if (orientationLocked && !playbackStopInfo.nextMediaType) {
        const unlockOrientation = screenCall('unlock', [ 'unlockOrientation', 'mozUnlockOrientation', 'msUnlockOrientation' ]);

        if (unlockOrientation) {
            try {
                unlockOrientation();
            } catch (err) {
                console.error('error unlocking orientation: ' + err);
            }
            orientationLocked = false;
        }
    }
});
