ALTER TABLE "reading_records"
    ADD COLUMN "created_at" timestamp with time zone;

--> statement-breakpoint

UPDATE "reading_records"
SET "created_at" = COALESCE("finished_at", now());

--> statement-breakpoint

ALTER TABLE "reading_records"
    ALTER COLUMN "created_at" SET DEFAULT now();

--> statement-breakpoint

ALTER TABLE "reading_records"
    ALTER COLUMN "created_at" SET NOT NULL;
