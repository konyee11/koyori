CREATE TABLE "book_api_rate_limits" (
	"user_id" text PRIMARY KEY NOT NULL,
	"window_started_at" timestamp with time zone NOT NULL,
	"request_count" integer NOT NULL,
	CONSTRAINT "book_api_rate_limits_request_count_range" CHECK ("book_api_rate_limits"."request_count" BETWEEN 1 AND 30)
);
--> statement-breakpoint
ALTER TABLE "book_api_rate_limits" ADD CONSTRAINT "book_api_rate_limits_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;