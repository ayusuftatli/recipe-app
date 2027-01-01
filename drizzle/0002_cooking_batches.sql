ALTER TABLE "plan_entries" ADD COLUMN "is_batch" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "plan_entries" ADD COLUMN "batch_id" text;--> statement-breakpoint
ALTER TABLE "plan_entries" ADD COLUMN "meal" text;--> statement-breakpoint
ALTER TABLE "plan_entries" ADD CONSTRAINT "plan_entries_batch_id_plan_entries_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."plan_entries"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "plan_batch_idx" ON "plan_entries" USING btree ("batch_id");