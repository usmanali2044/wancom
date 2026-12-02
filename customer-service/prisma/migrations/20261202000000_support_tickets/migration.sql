CREATE TABLE `support_tickets` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `customer_id` INTEGER NOT NULL,
  `request_key` VARCHAR(64) NOT NULL,
  `subject` VARCHAR(160) NOT NULL,
  `category` VARCHAR(30) NOT NULL,
  `status` VARCHAR(25) NOT NULL DEFAULT 'open',
  `messages` JSON NOT NULL,
  `revision` INTEGER NOT NULL DEFAULT 0,
  `rating` INTEGER NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,
  UNIQUE INDEX `support_tickets_customer_id_request_key_key`(`customer_id`, `request_key`),
  INDEX `support_tickets_customer_id_updated_at_idx`(`customer_id`, `updated_at`),
  INDEX `support_tickets_status_updated_at_idx`(`status`, `updated_at`),
  PRIMARY KEY (`id`),
  CONSTRAINT `support_tickets_customer_id_fkey` FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
