export const motionDuration = {
    instant: 0,
    fast: 150,
    normal: 250,
    slow: 350,
    signature: 600,
} as const;

export const motionEasing = {
    enter: [0, 0, 0.58, 1],
    exit: [0.42, 0, 1, 1],
    move: [0.42, 0, 0.58, 1],
    linear: [0, 0, 1, 1],
} as const;
