CREATE TABLE "chapters" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"position" integer NOT NULL,
	"pinned" boolean DEFAULT false NOT NULL,
	"rules" jsonb
);
--> statement-breakpoint
CREATE TABLE "chapter_members" (
	"chapter" text NOT NULL,
	"recipe" text NOT NULL,
	CONSTRAINT "chapter_members_chapter_recipe_pk" PRIMARY KEY("chapter","recipe")
);
--> statement-breakpoint
ALTER TABLE "recipes" ADD COLUMN "total_minutes" double precision;--> statement-breakpoint
ALTER TABLE "recipes" ADD COLUMN "rating" integer;--> statement-breakpoint
ALTER TABLE "recipes" ADD COLUMN "cooking_notes" text;--> statement-breakpoint
ALTER TABLE "recipes" ADD COLUMN "auto_sauce" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "chapter_members" ADD CONSTRAINT "chapter_members_chapter_chapters_id_fk" FOREIGN KEY ("chapter") REFERENCES "public"."chapters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chapter_members" ADD CONSTRAINT "chapter_members_recipe_recipes_id_fk" FOREIGN KEY ("recipe") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;