CREATE TABLE "foods" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"source" text NOT NULL,
	"source_id" text,
	"nutrients_per_100g" text NOT NULL,
	"created_at" text NOT NULL,
	CONSTRAINT "foods_source_source_id_unique" UNIQUE("source","source_id")
);
--> statement-breakpoint
CREATE TABLE "grocery_checks" (
	"key" text PRIMARY KEY NOT NULL,
	"sig" text NOT NULL,
	"checked" boolean NOT NULL,
	"checked_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "grocery_manual" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"created_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "grocery_terms" (
	"name_key" text PRIMARY KEY NOT NULL,
	"canonical" text NOT NULL,
	"aisle" text NOT NULL,
	"source" text NOT NULL,
	"created_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pantry_staples" (
	"key" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"needed" boolean DEFAULT false NOT NULL,
	"created_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "plan_entries" (
	"id" text PRIMARY KEY NOT NULL,
	"date" text NOT NULL,
	"recipe_id" text NOT NULL,
	"servings" double precision,
	"position" integer NOT NULL,
	"shopped" boolean DEFAULT false NOT NULL,
	"created_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recipe_versions" (
	"id" text PRIMARY KEY NOT NULL,
	"recipe_id" text NOT NULL,
	"version_number" integer NOT NULL,
	"title" text NOT NULL,
	"servings" double precision,
	"yield_g" double precision,
	"ingredients" text NOT NULL,
	"steps" text NOT NULL,
	"notes" text,
	"source_url" text,
	"change_note" text,
	"created_at" text NOT NULL,
	CONSTRAINT "recipe_versions_recipe_id_version_number_unique" UNIQUE("recipe_id","version_number")
);
--> statement-breakpoint
CREATE TABLE "recipes" (
	"id" text PRIMARY KEY NOT NULL,
	"current_version_id" text NOT NULL,
	"tags" text DEFAULT '[]' NOT NULL,
	"photo_path" text,
	"archived" boolean DEFAULT false NOT NULL,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "plan_entries" ADD CONSTRAINT "plan_entries_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_versions" ADD CONSTRAINT "recipe_versions_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "plan_entries_date_idx" ON "plan_entries" USING btree ("date");--> statement-breakpoint
CREATE INDEX "recipe_versions_recipe_idx" ON "recipe_versions" USING btree ("recipe_id");
--> statement-breakpoint
CREATE FUNCTION reject_version_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
	RAISE EXCEPTION 'recipe_versions rows are immutable';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER recipe_versions_no_update BEFORE UPDATE ON recipe_versions
FOR EACH ROW EXECUTE FUNCTION reject_version_update();
--> statement-breakpoint
CREATE TABLE drizzle.sqlite_import (
	imported_at timestamptz NOT NULL DEFAULT now(),
	row_counts jsonb NOT NULL
);
