/** Look of a button of the bottom bar (the one of the app and the one of Music). */
export const barBtnSx = (active: boolean, narrow: boolean) => ({
    color: active ? '#00a4dc' : 'rgba(255,255,255,0.55)',
    borderRadius: '14px',
    // Narrow phones: tighter, so the tasks ring and the profile picture still fit inside the pill
    padding: narrow ? '10px 9px' : '10px 14px',
    transition: 'all 0.2s',
    position: 'relative',
    flexShrink: 0,
    background: active ? 'rgba(0,164,220,0.15)' : 'transparent',
    '&:hover': {
        color: '#00a4dc',
        background: 'rgba(0,164,220,0.12)'
    },
    '& svg': {
        fontSize: '1.5rem',
        filter: active ? 'drop-shadow(0 0 6px rgba(0,164,220,0.7))' : 'none',
        transition: 'filter 0.2s'
    }
});
