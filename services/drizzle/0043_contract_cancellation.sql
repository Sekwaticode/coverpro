ALTER TYPE "public"."contract_milestone_status" ADD VALUE 'CANCELLED';--> statement-breakpoint
ALTER TYPE "public"."contract_status" ADD VALUE 'CANCELLED';--> statement-breakpoint
CREATE TABLE "contract_cancellation_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contract_id" uuid NOT NULL,
	"requested_by" text NOT NULL,
	"reason" text NOT NULL,
	"status" text DEFAULT 'REQUESTED' NOT NULL,
	"response_note" text,
	"responded_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "contracts" ADD COLUMN "cancelled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "contracts" ADD COLUMN "cancelled_by" text;--> statement-breakpoint
ALTER TABLE "contracts" ADD COLUMN "cancellation_reason" text;--> statement-breakpoint
ALTER TABLE "contract_cancellation_requests" ADD CONSTRAINT "contract_cancellation_requests_contract_id_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "public"."contracts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contract_cancellation_requests" ADD CONSTRAINT "contract_cancellation_requests_requested_by_accounts_auth_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."accounts"("auth_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "contract_cancellation_requests_open_unique" ON "contract_cancellation_requests" USING btree ("contract_id") WHERE "contract_cancellation_requests"."status" = 'REQUESTED';