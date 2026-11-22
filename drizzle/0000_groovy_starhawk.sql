CREATE TABLE "books" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"google_volume_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "books_google_volume_id_unique" UNIQUE("google_volume_id"),
	CONSTRAINT "books_google_volume_id_not_blank" CHECK ("books"."google_volume_id" ~ '[^[:space:]]')
);
