ALTER TABLE `technician_jobs`
  ADD COLUMN `support_ticket_id` INTEGER NULL,
  ADD COLUMN `completion_note` TEXT NULL,
  ADD UNIQUE INDEX `technician_jobs_support_ticket_id_key`(`support_ticket_id`);
