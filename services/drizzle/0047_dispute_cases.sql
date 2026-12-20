CREATE TABLE "dispute_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"dispute_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"author_role" text NOT NULL,
	"author_id" text,
	"admin_id" uuid,
	"requested_from" text,
	"body" text NOT NULL,
	"files" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "dispute_entries_kind_check" CHECK (("dispute_entries"."kind" = 'STATEMENT' AND "dispute_entries"."author_role" IN ('CLIENT', 'PRO')) OR ("dispute_entries"."kind" IN ('REQUEST', 'NOTE') AND "dispute_entries"."author_role" = 'ADMIN'))
);
--> statement-breakpoint
ALTER TABLE "contract_milestones" ADD COLUMN "submission_files" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "dispute_entries" ADD CONSTRAINT "dispute_entries_dispute_id_contract_disputes_id_fk" FOREIGN KEY ("dispute_id") REFERENCES "public"."contract_disputes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dispute_entries" ADD CONSTRAINT "dispute_entries_author_id_accounts_auth_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."accounts"("auth_id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dispute_entries" ADD CONSTRAINT "dispute_entries_admin_id_admin_users_id_fk" FOREIGN KEY ("admin_id") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "dispute_entries_dispute_created_idx" ON "dispute_entries" USING btree ("dispute_id","created_at");