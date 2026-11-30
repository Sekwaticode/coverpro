CREATE TABLE "board_tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" text,
	"agency_id" uuid,
	"title" text NOT NULL,
	"notes" text,
	"tag" text,
	"status" text DEFAULT 'TODO' NOT NULL,
	"priority" text DEFAULT 'MEDIUM' NOT NULL,
	"due_date" date,
	"position" integer DEFAULT 0 NOT NULL,
	"assignee_id" text,
	"contract_id" uuid,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "board_tasks_owner_check" CHECK ("board_tasks"."account_id" IS NULL OR "board_tasks"."agency_id" IS NULL),
	CONSTRAINT "board_tasks_status_check" CHECK ("board_tasks"."status" IN ('TODO', 'IN_PROGRESS', 'REVIEW', 'DONE')),
	CONSTRAINT "board_tasks_priority_check" CHECK ("board_tasks"."priority" IN ('HIGH', 'MEDIUM', 'LOW'))
);
--> statement-breakpoint
ALTER TABLE "board_tasks" ADD CONSTRAINT "board_tasks_account_id_accounts_auth_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("auth_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "board_tasks" ADD CONSTRAINT "board_tasks_agency_id_agency_metadata_id_fk" FOREIGN KEY ("agency_id") REFERENCES "public"."agency_metadata"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "board_tasks" ADD CONSTRAINT "board_tasks_assignee_id_accounts_auth_id_fk" FOREIGN KEY ("assignee_id") REFERENCES "public"."accounts"("auth_id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "board_tasks" ADD CONSTRAINT "board_tasks_contract_id_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "public"."contracts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "board_tasks_account_idx" ON "board_tasks" USING btree ("account_id","status");--> statement-breakpoint
CREATE INDEX "board_tasks_agency_idx" ON "board_tasks" USING btree ("agency_id","status");