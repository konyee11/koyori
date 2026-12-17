const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const yearFormatter = new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
});

const monthDayFormatter = new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    month: "long",
    day: "numeric",
});

const fullDateFormatter = new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "long",
    day: "numeric",
});

export function formatNotificationTime(createdAt: string, now: number): string {
    const created = new Date(createdAt);
    const elapsed = now - created.getTime();

    if (elapsed < MINUTE) {
        return "今";
    }

    if (elapsed < HOUR) {
        return `${Math.floor(elapsed / MINUTE)}分前`;
    }

    if (elapsed < DAY) {
        return `${Math.floor(elapsed / HOUR)}時間前`;
    }

    if (elapsed < 7 * DAY) {
        return `${Math.floor(elapsed / DAY)}日前`;
    }

    return yearFormatter.format(created) === yearFormatter.format(now)
        ? monthDayFormatter.format(created)
        : fullDateFormatter.format(created);
}
