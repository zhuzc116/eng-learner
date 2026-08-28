-- Server-enforced quota for the optional Cobalt download adapter.
ALTER TABLE daily_usage ADD COLUMN download_count INTEGER NOT NULL DEFAULT 0;
