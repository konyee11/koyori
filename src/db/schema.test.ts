import { describe, expect, it } from "vitest";
import { getTableConfig } from "drizzle-orm/pg-core";
import { books } from "./schema";

describe("books schema", () => {
    it("Google BooksのVolume IDに必要な制約がある", () => {
        const config = getTableConfig(books);

        const googleVolumeId = config.columns.find(
            (column) => column.name === "google_volume_id",
        );

        expect(googleVolumeId).toBeDefined();
        expect(googleVolumeId?.notNull).toBe(true);
        expect(googleVolumeId?.isUnique).toBe(true);

        expect(config.checks.map((check) => check.name)).toContain(
            "books_google_volume_id_not_blank",
        );
    });
});