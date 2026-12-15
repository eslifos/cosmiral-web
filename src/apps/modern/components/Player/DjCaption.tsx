/**
 * Under the name of the DJ while it talks: what it says, as soon as the server wrote it (for those who do not hear it
 * well, and in case no voice could read it).
 */
import type { Api } from '@jellyfin/sdk';
import { useQuery } from '@tanstack/react-query';
import React, { type FC } from 'react';

import { type DjTalkItem, getTalk } from '../../features/dj/api';

const DjCaption: FC<{ api: Api, item: DjTalkItem }> = ({ api, item }) => {
    const { data } = useQuery({
        queryKey: [ 'CosmiralDjTalk', item.TalkId ],
        queryFn: ({ signal }) => getTalk(api, item.TalkId, signal),
        // Until it is written: the talk may play while the machines of the DJ still work on it
        refetchInterval: query => (query.state.data?.Text ? false : 2000),
        retry: false
    });
    if (!data?.Text) return null;
    return <p className='abp-dj-caption' aria-live='polite'>“{data.Text}”</p>;
};

export default DjCaption;
