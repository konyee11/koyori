import { sql } from "drizzle-orm";
import {
    check,
    foreignKey,
    integer,
    pgTable,
    primaryKey,
    text,
    timestamp,
    unique,
    uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth-schema";

export const books = pgTable(
    "books",
    {
        id: uuid("id").defaultRandom().primaryKey(),

        googleVolumeId: text("google_volume_id").notNull().unique(),

        createdAt: timestamp("created_at", {
            withTimezone: true,
        })
            .notNull()
            .defaultNow(),
    },
    (table) => [
        check("books_google_volume_id_not_blank", sql`${table.googleVolumeId} ~ '[^[:space:]]'`),
    ],
);

export const bookApiRateLimits = pgTable(
    "book_api_rate_limits",
    {
        userId: text("user_id")
            .primaryKey()
            .references(() => user.id, { onDelete: "cascade" }),

        windowStartedAt: timestamp("window_started_at", { withTimezone: true }).notNull(),

        requestCount: integer("request_count").notNull(),
    },
    (table) => [
        check(
            "book_api_rate_limits_request_count_range",
            sql`${table.requestCount} BETWEEN 1 AND 30`,
        ),
    ],
);

export const readingRecords = pgTable(
    "reading_records",
    {
        id: uuid("id").defaultRandom().primaryKey(),

        userId: text("user_id")
            .notNull()
            .references(() => user.id, { onDelete: "cascade" }),

        bookId: uuid("book_id")
            .notNull()
            .references(() => books.id, { onDelete: "restrict" }),

        sourceLetterId: uuid("source_letter_id"),

        status: text("status").notNull(),

        createdAt: timestamp("created_at", {
            withTimezone: true,
        })
            .notNull()
            .defaultNow(),

        finishedAt: timestamp("finished_at", {
            withTimezone: true,
        }),
    },
    (table) => [
        unique("reading_records_user_book_unique").on(table.userId, table.bookId),

        unique("reading_records_user_id_unique").on(table.userId, table.id),

        unique("reading_records_id_source_letter_unique").on(table.id, table.sourceLetterId),

        check("reading_records_status_valid", sql`${table.status} IN ('want_to_read', 'finished')`),

        check(
            "reading_records_status_finished_at_consistent",
            sql`(
        (${table.status} = 'want_to_read' AND ${table.finishedAt} IS NULL)
        OR
        (${table.status} = 'finished' AND ${table.finishedAt} IS NOT NULL)
      )`,
        ),
    ],
);

export const profileBooks = pgTable(
    "profile_books",
    {
        userId: text("user_id").notNull(),
        readingRecordId: uuid("reading_record_id").notNull(),
        position: integer("position").notNull(),
    },
    (table) => [
        primaryKey({
            columns: [table.userId, table.readingRecordId],
        }),

        foreignKey({
            name: "profile_books_reading_record_fk",
            columns: [table.userId, table.readingRecordId],
            foreignColumns: [readingRecords.userId, readingRecords.id],
        }).onDelete("cascade"),

        unique("profile_books_user_position_unique").on(table.userId, table.position),

        check("profile_books_position_range", sql`${table.position} BETWEEN 1 AND 10`),
    ],
);
