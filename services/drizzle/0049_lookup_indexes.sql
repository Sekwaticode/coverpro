CREATE INDEX "agency_members_agency_idx" ON "agency_members" USING btree ("agency_id");--> statement-breakpoint
CREATE INDEX "agency_portfolios_agency_idx" ON "agency_portfolios" USING btree ("agency_id");--> statement-breakpoint
CREATE INDEX "freelancer_portfolios_freelancer_idx" ON "freelancer_portfolios" USING btree ("freelancer_id");--> statement-breakpoint
CREATE INDEX "notifications_recipient_created_idx" ON "notifications" USING btree ("recipient_id","created_at");--> statement-breakpoint
CREATE INDEX "notifications_agency_created_idx" ON "notifications" USING btree ("agency_id","created_at");--> statement-breakpoint
CREATE INDEX "tradesafe_transactions_contract_idx" ON "tradesafe_transactions" USING btree ("contract_id");--> statement-breakpoint
CREATE INDEX "tradesafe_transactions_booking_idx" ON "tradesafe_transactions" USING btree ("booking_id");--> statement-breakpoint
CREATE INDEX "tradesafe_transactions_client_idx" ON "tradesafe_transactions" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX "tradesafe_transactions_updated_idx" ON "tradesafe_transactions" USING btree ("updated_at");