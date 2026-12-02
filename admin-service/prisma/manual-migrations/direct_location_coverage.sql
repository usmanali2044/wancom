ALTER TABLE `branches`
  ADD COLUMN `location_id` INTEGER NULL,
  ADD UNIQUE INDEX `branches_location_id_key` (`location_id`),
  ADD CONSTRAINT `branches_location_id_fkey` FOREIGN KEY (`location_id`) REFERENCES `locations` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
