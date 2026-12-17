CREATE TYPE "public"."card_priority" AS ENUM('low', 'medium', 'high');--> statement-breakpoint
CREATE TABLE "card_dependencies" (
	"card_id" uuid NOT NULL,
	"depends_on_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "card_dependencies_card_id_depends_on_id_pk" PRIMARY KEY("card_id","depends_on_id"),
	CONSTRAINT "card_dependencies_not_self" CHECK ("card_dependencies"."card_id" <> "card_dependencies"."depends_on_id")
);
--> statement-breakpoint
DROP INDEX "cards_listing_idx";--> statement-breakpoint
ALTER TABLE "cards" ADD COLUMN "priority" "card_priority" DEFAULT 'medium' NOT NULL;--> statement-breakpoint
ALTER TABLE "card_dependencies" ADD CONSTRAINT "card_dependencies_card_id_cards_id_fk" FOREIGN KEY ("card_id") REFERENCES "public"."cards"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "card_dependencies" ADD CONSTRAINT "card_dependencies_depends_on_id_cards_id_fk" FOREIGN KEY ("depends_on_id") REFERENCES "public"."cards"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "card_dependencies_depends_on_idx" ON "card_dependencies" USING btree ("depends_on_id");--> statement-breakpoint
CREATE INDEX "cards_listing_idx" ON "cards" USING btree ("priority" DESC NULLS LAST,"votes_count" DESC NULLS LAST,"created_at" DESC NULLS LAST) WHERE "cards"."deleted_at" is null;