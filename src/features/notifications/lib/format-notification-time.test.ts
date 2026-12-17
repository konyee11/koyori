import { expect, it } from "vitest";
import { formatNotificationTime } from "./format-notification-time";

const now = Date.parse("2026-06-10T15:00:00Z");

it.each([
    [0, "今"],
    [59_999, "今"],
    [60_000, "1分前"],
    [3_599_999, "59分前"],
    [3_600_000, "1時間前"],
    [86_399_999, "23時間前"],
    [86_400_000, "1日前"],
    [604_799_999, "6日前"],
    [604_800_000, "6月4日"],
] as const)("日付をまたいでも経過時間が %i ms なら「%s」と表示する", (elapsed, expected) => {
    expect(formatNotificationTime(new Date(now - elapsed).toISOString(), now)).toBe(expected);
});

it.each([
    ["2025-12-31T14:59:59Z", "2026-01-08T15:00:00Z", "2025年12月31日"],
    ["2025-12-31T15:00:00Z", "2026-01-08T15:00:00Z", "1月1日"],
    ["2025-12-10T15:00:00Z", "2025-12-31T14:59:59Z", "12月11日"],
    ["2025-12-10T15:00:00Z", "2025-12-31T15:00:00Z", "2025年12月11日"],
    ["2025-12-31T14:00:00Z", "2025-12-31T15:00:00Z", "1時間前"],
])("JSTで作成日時 %s と現在日時 %s の年を判定する", (created, current, expected) => {
    expect(formatNotificationTime(created, Date.parse(current))).toBe(expected);
});
