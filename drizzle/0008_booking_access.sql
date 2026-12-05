CREATE TABLE booking_access (
 token_hash TEXT PRIMARY KEY,
 entry_id TEXT NOT NULL,
 created_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX booking_access_entry ON booking_access(entry_id);
