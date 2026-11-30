import React, { FunctionComponent } from 'react';
import { TaskProps } from '../types/taskProps';
import Box from '@mui/material/Box';
import LinearProgress from '@mui/material/LinearProgress';
import Typography from '@mui/material/Typography';

const TaskProgress: FunctionComponent<TaskProps> = ({ task }: TaskProps) => {
    const progress = task.CurrentProgressPercentage;

    return (
        <Box
            sx={{
                display: 'flex',
                alignItems: 'center',
                height: '1.2rem',
                mr: 2,
                minWidth: '170px'
            }}
        >
            {progress != null ? (
                <>
                    <Box sx={{ width: '100%', mr: 1 }}>
                        <LinearProgress variant='determinate' value={progress} aria-label={task.Name ?? ''} />
                    </Box>
                    <Box>
                        <Typography
                            variant='body1'
                        >{`${Math.round(progress)}%`}</Typography>
                    </Box>
                </>
            ) : (
                <Box sx={{ width: '100%' }}>
                    <LinearProgress aria-label={task.Name ?? ''} />
                </Box>
            )}
        </Box>
    );
};

export default TaskProgress;
