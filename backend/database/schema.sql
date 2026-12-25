-- Secure Login System with Two-Factor Authentication
-- Works with MySQL 8 and with TiDB Cloud, which is MySQL-compatible.
-- Import directly:  mysql -u root -p < schema.sql
-- Safe to run again: existing tables and data are kept.

CREATE DATABASE IF NOT EXISTS secure_login CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
USE secure_login;

CREATE TABLE IF NOT EXISTS users (
  id                  INT UNSIGNED NOT NULL AUTO_INCREMENT,
  full_name           VARCHAR(100) NOT NULL,
  email               VARCHAR(254) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT 'Stored in lower case',
  password_hash       CHAR(60) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT 'bcrypt',
  failed_login_count  TINYINT UNSIGNED NOT NULL DEFAULT 0,
  locked_until        DATETIME NULL,
  password_changed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS user_two_factor (
  user_id            INT UNSIGNED NOT NULL,
  secret_ciphertext  VARBINARY(128) NOT NULL COMMENT 'AES-256-GCM',
  secret_iv          BINARY(12) NOT NULL,
  secret_auth_tag    BINARY(16) NOT NULL,
  is_enabled         BOOLEAN NOT NULL DEFAULT FALSE,
  last_used_step     BIGINT UNSIGNED NULL COMMENT 'Last accepted TOTP time step, blocks replay',
  setup_started_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  enabled_at         DATETIME NULL,
  PRIMARY KEY (user_id),
  CONSTRAINT fk_two_factor_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS backup_codes (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id     INT UNSIGNED NOT NULL,
  code_hash   BINARY(32) NOT NULL COMMENT 'HMAC-SHA-256',
  used_at     DATETIME NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_backup_codes_user_hash (user_id, code_hash),
  CONSTRAINT fk_backup_codes_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS sessions (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id       INT UNSIGNED NOT NULL,
  token_hash    BINARY(32) NOT NULL COMMENT 'SHA-256 of the session identifier',
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_seen_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at    DATETIME NOT NULL,
  revoked_at    DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_sessions_token (token_hash),
  KEY ix_sessions_user (user_id),
  KEY ix_sessions_expires (expires_at),
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS two_factor_challenges (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id      INT UNSIGNED NOT NULL,
  token_hash   BINARY(32) NOT NULL COMMENT 'SHA-256 of the challenge identifier',
  attempts     TINYINT UNSIGNED NOT NULL DEFAULT 0,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at   DATETIME NOT NULL,
  consumed_at  DATETIME NULL COMMENT 'Set once completed or cancelled',
  PRIMARY KEY (id),
  UNIQUE KEY uq_challenges_token (token_hash),
  KEY ix_challenges_user (user_id),
  KEY ix_challenges_expires (expires_at),
  CONSTRAINT fk_challenges_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Every attempt, including ones for emails that do not exist, so there is no user foreign key.
CREATE TABLE IF NOT EXISTS login_attempts (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  email_hash    BINARY(32) NOT NULL COMMENT 'HMAC-SHA-256 of the submitted email',
  ip_address    VARCHAR(45) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  was_successful BOOLEAN NOT NULL,
  attempted_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY ix_attempts_ip_time (ip_address, was_successful, attempted_at),
  KEY ix_attempts_email_time (email_hash, attempted_at),
  KEY ix_attempts_time (attempted_at)
) ENGINE=InnoDB;

-- Request counters, shared by every running copy of the API.
CREATE TABLE IF NOT EXISTS rate_limits (
  key_hash   BINARY(32) NOT NULL COMMENT 'HMAC-SHA-256 of the limit name and the address or user',
  hits       INT UNSIGNED NOT NULL,
  resets_at  DATETIME(3) NOT NULL,
  PRIMARY KEY (key_hash),
  KEY ix_rate_limits_resets (resets_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS login_history (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id       INT UNSIGNED NOT NULL,
  was_successful BOOLEAN NOT NULL,
  method        ENUM('password','totp','backup_code') NOT NULL,
  failure_reason ENUM('wrong_password','wrong_code','account_locked') NULL,
  ip_address    VARCHAR(45) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  device        VARCHAR(100) NOT NULL,
  user_agent    VARCHAR(255) NOT NULL,
  logged_in_at  DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_history_user_time (user_id, logged_in_at),
  CONSTRAINT fk_history_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id     INT UNSIGNED NOT NULL,
  token_hash  BINARY(32) NOT NULL COMMENT 'SHA-256 of the emailed token',
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at  DATETIME NOT NULL,
  used_at     DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_reset_token (token_hash),
  KEY ix_reset_user (user_id),
  KEY ix_reset_expires (expires_at),
  CONSTRAINT fk_reset_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;
