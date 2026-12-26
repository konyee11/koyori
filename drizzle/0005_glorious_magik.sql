CREATE TABLE "profile_books" (
	"user_id" text NOT NULL,
	"reading_record_id" uuid NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "profile_books_user_id_reading_record_id_pk" PRIMARY KEY("user_id","reading_record_id"),
	CONSTRAINT "profile_books_user_position_unique" UNIQUE("user_id","position"),
	CONSTRAINT "profile_books_position_range" CHECK ("profile_books"."position" BETWEEN 1 AND 10)
);
--> statement-breakpoint
ALTER TABLE "profile_books" ADD CONSTRAINT "profile_books_reading_record_fk" FOREIGN KEY ("user_id","reading_record_id") REFERENCES "public"."reading_records"("user_id","id") ON DELETE cascade ON UPDATE no action;