/**
 * TV: "Scan to control with your phone", under the keyboard of the search: a QR code that opens the control screen
 * of this server on the phone (#/control?device=…), straight to this TV: arrows, OK and a keyboard to search.
 */
import React, { type FC, useMemo } from 'react';

import { controlUrl } from 'apps/modern/features/remoteTv/remoteTv';
import { useApi } from 'hooks/useApi';
import globalize from 'lib/globalize';
import { encodeQr, qrPath } from 'utils/qrCode';

const QUIET_ZONE = 4;

const PhoneControlCard: FC = () => {
    const { api } = useApi();
    const url = api ? controlUrl(api.basePath, api.deviceInfo.id) : '';
    const qr = useMemo(() => {
        try {
            return url ? encodeQr(url) : null;
        } catch {
            // Too long for the QR codes it makes: no card
            return null;
        }
    }, [ url ]);
    if (!qr) return null;
    const side = qr.length + (QUIET_ZONE * 2);

    return (
        <section className='tvs-phone' aria-label={globalize.translate('RemoteTvScan')}>
            <div className='tvs-phone-qr'>
                <svg viewBox={`0 0 ${side} ${side}`} role='img' aria-label={globalize.translate('RemoteTvScan')} shapeRendering='crispEdges'>
                    <path d={qrPath(qr, QUIET_ZONE)} fill='#000' />
                </svg>
            </div>
            <div className='tvs-phone-text'>
                <strong>{globalize.translate('RemoteTvScan')}</strong>
                <span>{globalize.translate('RemoteTvScanHint')}</span>
            </div>
        </section>
    );
};

export default PhoneControlCard;
