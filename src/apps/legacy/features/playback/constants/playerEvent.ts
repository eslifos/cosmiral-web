/**
 * Events triggered by media player plugins.
 * TODO: This list is incomplete
 */
export enum PlayerEvent {
    Error = 'error',
    FullscreenChange = 'fullscreenchange',
    ItemStarted = 'itemstarted',
    ItemStopped = 'itemstopped',
    MediaStreamsChange = 'mediastreamschange',
    Pause = 'pause',
    PlaybackStart = 'playbackstart',
    PlaybackStop = 'playbackstop',
    PlaylistItemAdd = 'playlistitemadd',
    PlaylistItemMove = 'playlistitemmove',
    PlaylistItemRemove = 'playlistitemremove',
    PromptSkip = 'promptskip',
    RepeatModeChange = 'repeatmodechange',
    /** A segment (intro, credits…) the user skips automatically starts: the screen counts down and skips it. */
    AutoSkip = 'autoskip',
    ShuffleModeChange = 'shufflequeuemodechange',
    StateChange = 'statechange',
    Stopped = 'stopped',
    TimeUpdate = 'timeupdate',
    Unpause = 'unpause',
    VolumeChange = 'volumechange'
}
