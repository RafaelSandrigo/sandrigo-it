CREATE TYPE "public"."card_status" AS ENUM('idea', 'in_progress', 'done');--> statement-breakpoint
CREATE TABLE "cards" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" varchar(120) NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"image_key" varchar(32),
	"author_name" varchar(40) NOT NULL,
	"status" "card_status" DEFAULT 'idea' NOT NULL,
	"votes_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "cards_description_length" CHECK (char_length("cards"."description") <= 5000),
	CONSTRAINT "cards_votes_count_non_negative" CHECK ("cards"."votes_count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "votes" (
	"card_id" uuid NOT NULL,
	"voter_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "votes_card_id_voter_id_pk" PRIMARY KEY("card_id","voter_id")
);
--> statement-breakpoint
ALTER TABLE "votes" ADD CONSTRAINT "votes_card_id_cards_id_fk" FOREIGN KEY ("card_id") REFERENCES "public"."cards"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cards_listing_idx" ON "cards" USING btree ("votes_count" DESC NULLS LAST,"created_at" DESC NULLS LAST) WHERE "cards"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "votes_voter_idx" ON "votes" USING btree ("voter_id");