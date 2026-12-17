import { useEffect, useState } from "react";

export function useNotificationClock() {
    const [time, setTime] = useState(() => Date.now());

    useEffect(() => {
        const timer = setInterval(() => {
            setTime(Date.now());
        }, 30000);

        return () => clearInterval(timer);
    }, []);

    return time;
}
