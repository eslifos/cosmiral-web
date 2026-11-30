import Extension from '@mui/icons-material/Extension';
import Icon from '@mui/material/Icon';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import ListSubheader from '@mui/material/ListSubheader';
import React, { useEffect } from 'react';

import ListItemLink from 'components/ListItemLink';
import globalize from 'lib/globalize';
import Dashboard from 'utils/dashboard';
import { useConfigurationPages } from 'apps/dashboard/features/plugins/api/useConfigurationPages';

const PluginDrawerSection = () => {
    const {
        data: pagesInfo,
        error
    } = useConfigurationPages({ enableInMainMenu: true });

    useEffect(() => {
        if (error) console.error('[PluginDrawerSection] unable to fetch plugin config pages', error);
    }, [ error ]);

    return (
        <List
            aria-labelledby='plugins-subheader'
            subheader={
                <ListSubheader component='li' id='plugins-subheader'>
                    {globalize.translate('TabPlugins')}
                </ListSubheader>
            }
        >
            <ListItem disablePadding>
                <ListItemLink
                    to='/dashboard/plugins'
                    includePaths={[
                        '/configurationpage',
                        '/dashboard/plugins/repositories'
                    ]}
                    excludePaths={pagesInfo?.map(p => `/${Dashboard.getPluginUrl(p.Name)}`)}
                >
                    <ListItemIcon>
                        <Extension />
                    </ListItemIcon>
                    <ListItemText primary={globalize.translate('TabPlugins')} />
                </ListItemLink>
            </ListItem>

            {pagesInfo?.map(pageInfo => (
                <ListItem key={pageInfo.PluginId} disablePadding>
                    <ListItemLink
                        to={`/${Dashboard.getPluginUrl(pageInfo.Name)}`}
                    >
                        <ListItemIcon>
                            <Icon>{pageInfo.MenuIcon ?? 'folder'}</Icon>
                        </ListItemIcon>
                        <ListItemText primary={pageInfo.DisplayName} />
                    </ListItemLink>
                </ListItem>
            ))}
        </List>
    );
};

export default PluginDrawerSection;
