CREATE TABLE "reading_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"book_id" uuid NOT NULL,
	"source_letter_id" uuid,
	"status" text NOT NULL,
	"finished_at" timestamp with time zone,
	CONSTRAINT "reading_records_user_book_unique" UNIQUE("user_id","book_id"),
	CONSTRAINT "reading_records_user_id_unique" UNIQUE("user_id","id"),
	CONSTRAINT "reading_records_id_source_letter_unique" UNIQUE("id","source_letter_id"),
	CONSTRAINT "reading_records_status_valid" CHECK ("reading_records"."status" IN ('want_to_read', 'finished')),
	CONSTRAINT "reading_records_status_finished_at_consistent" CHECK ((
        ("reading_records"."status" = 'want_to_read' AND "reading_records"."finished_at" IS NULL)
        OR
        ("reading_records"."status" = 'finished' AND "reading_records"."finished_at" IS NOT NULL)
      ))
);
--> statement-breakpoint
ALTER TABLE "reading_records" ADD CONSTRAINT "reading_records_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reading_records" ADD CONSTRAINT "reading_records_book_id_books_id_fk" FOREIGN KEY ("book_id") REFERENCES "public"."books"("id") ON DELETE restrict ON UPDATE no action;