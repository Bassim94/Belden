-- CreateIndex
CREATE UNIQUE INDEX "quotation_request_maintenance_request_id_service_provider_i_key" ON "quotation_request"("maintenance_request_id", "service_provider_id");

