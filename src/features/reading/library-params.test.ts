import { describe, expect, it } from "vitest";
import { getLibraryHref, parseLibrarySearchParams } from "./library-params";

describe("本棚のURL条件", () => {
    it("既定値を使用する", () => {
        expect(parseLibrarySearchParams({})).toEqual({
            status: "want_to_read",
            source: "all",
            page: 1,
        });
    });

    it("有効な条件を読み取り、URLへ戻せる", () => {
        const input = parseLibrarySearchParams({ tab: "finished", source: "letter", page: "2" });
        expect(input).toEqual({ status: "finished", source: "letter", page: 2 });
        expect(getLibraryHref(input.status, input.source, input.page)).toBe(
            "/library?tab=finished&source=letter&page=2",
        );
    });

    it.each(["0", "-1", "1.5", "1e2", " 2", "", "9007199254740991", "2,3"])(
        "不正なページ %j を既定値へ戻す",
        (page) => {
            expect(parseLibrarySearchParams({ page }).page).toBe(1);
        },
    );

    it("繰り返されたパラメーターは既定値へ戻す", () => {
        expect(parseLibrarySearchParams({ tab: ["finished"], source: ["letter"] })).toEqual({
            status: "want_to_read",
            source: "all",
            page: 1,
        });
    });
});
