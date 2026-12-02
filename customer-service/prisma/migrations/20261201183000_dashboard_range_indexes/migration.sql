-- Range scans for the operations dashboard. Counts stay aggregated; these indexes keep city, expiry and daily series off a full table read.
CREATE INDEX `customers_created_at_idx` ON `customers`(`created_at`);
CREATE INDEX `customers_city_status_idx` ON `customers`(`city`, `status`);
CREATE INDEX `customers_expires_at_idx` ON `customers`(`expires_at`);
CREATE INDEX `radius_usage_usage_date_idx` ON `radius_usage`(`usage_date`);
