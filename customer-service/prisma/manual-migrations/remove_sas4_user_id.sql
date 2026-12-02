-- Run this once against an existing isp_customer database.
-- Fresh databases created from customer.sql already omit these columns.
USE `isp_customer`;

ALTER TABLE `customers` DROP COLUMN `sas4_user_id`;
ALTER TABLE `customer_sync_events` DROP COLUMN `sas4_user_id`;
