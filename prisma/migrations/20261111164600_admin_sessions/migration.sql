-- Adds revocable admin sessions and login lockout columns.
-- Existing admin rows, password hashes, and content are kept.
ALTER TABLE `admins`
  ADD COLUMN `last_login_at` DATETIME(0) NULL AFTER `password_hash`,
  ADD COLUMN `failed_logins` INTEGER NOT NULL DEFAULT 0 AFTER `last_login_at`,
  ADD COLUMN `locked_until` DATETIME(0) NULL AFTER `failed_logins`;

CREATE TABLE `admin_sessions` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `admin_id` INTEGER NOT NULL,
  `token_hash` CHAR(64) NOT NULL,
  `csrf_hash` CHAR(64) NOT NULL,
  `user_agent` VARCHAR(255) NULL,
  `ip` VARCHAR(64) NULL,
  `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
  `last_seen_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
  `expires_at` DATETIME(0) NOT NULL,
  `revoked_at` DATETIME(0) NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `token_hash` (`token_hash`),
  INDEX `admin_id` (`admin_id`),
  CONSTRAINT `admin_sessions_ibfk_1` FOREIGN KEY (`admin_id`) REFERENCES `admins` (`id`) ON DELETE CASCADE ON UPDATE NO ACTION
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `contact_enquiries`
  MODIFY `status` ENUM('new', 'read', 'in_progress', 'replied', 'closed') NOT NULL DEFAULT 'new';
