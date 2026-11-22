
import { sql } from "drizzle-orm";
import {
    check,
    pgTable,
    text,
    timestamp,
    uuid,
} from "drizzle-orm/pg-core";

export const books = pgTable(
    "books",
    {
        id: uuid("id").defaultRandom().primaryKey(),

        googleVolumeId: text("google_volume_id")
            .notNull()
            .unique(),

        createdAt: timestamp("created_at", {
            withTimezone: true,
        })
            .notNull()
            .defaultNow(),
    },
    (table) => [
        check(
            "books_google_volume_id_not_blank",
            sql`${table.googleVolumeId} ~ '[^[:space:]]'`,
        ),
    ],
);
