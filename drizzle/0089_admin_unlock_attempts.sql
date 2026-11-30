CREATE TABLE IF NOT EXISTS admin_unlock_attempts (
  admin_email text PRIMARY KEY,
  attempts integer NOT NULL,
  reset_at timestamp with time zone NOT NULL
);
