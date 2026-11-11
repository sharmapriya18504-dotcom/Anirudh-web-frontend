-- Adds Cloudinary identity to the existing media table.
-- Existing rows and image URLs are kept. The URL column is only widened.
ALTER TABLE `media`
  MODIFY `url` VARCHAR(1000) NOT NULL,
  ADD COLUMN `cloudinary_public_id` VARCHAR(255) NULL AFTER `url`;
