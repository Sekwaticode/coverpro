CREATE TABLE "refund_fees" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contract_id" uuid NOT NULL,
	"payer" text NOT NULL,
	"amount" numeric(12, 2) NOT NULL,
	"waived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "refund_fees_contract_id_unique" UNIQUE("contract_id"),
	CONSTRAINT "refund_fees_payer_check" CHECK ("refund_fees"."payer" IN ('CLIENT', 'PRO')),
	CONSTRAINT "refund_fees_amount_check" CHECK ("refund_fees"."amount" > 0)
);
--> statement-breakpoint
ALTER TABLE "contract_cancellation_requests" ADD COLUMN "refund_fee" numeric(12, 2);--> statement-breakpoint
ALTER TABLE "service_bookings" ADD COLUMN "refund_fee_recovery" numeric(12, 2) DEFAULT '0' NOT NULL;--> statement-breakpoint
ALTER TABLE "refund_fees" ADD CONSTRAINT "refund_fees_contract_id_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "public"."contracts"("id") ON DELETE cascade ON UPDATE no action;