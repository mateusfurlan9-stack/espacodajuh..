ALTER TABLE schedule_entries ADD COLUMN reminder_opt_in INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE TABLE reminder_deliveries (
 entry_id TEXT NOT NULL,
 date TEXT NOT NULL,
 start INTEGER NOT NULL,
 phone TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('sending','accepted','failed','unknown','skipped')),
 message_id TEXT NOT NULL DEFAULT '',
 error_code TEXT NOT NULL DEFAULT '',
 updated_at TEXT NOT NULL,
 PRIMARY KEY(entry_id,date,start,phone)
);
