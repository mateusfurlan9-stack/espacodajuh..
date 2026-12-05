-- Correct only the obsolete R$50 traditional pedicure in future active catalog
-- bookings whose total still matches the original item prices. Preserve manual
-- prices, historical appointments, payment records and payment deadlines.
CREATE TABLE booking_price_corrections (
 entry_id TEXT PRIMARY KEY,
 previous_services TEXT NOT NULL,
 previous_total INTEGER NOT NULL,
 corrected_total INTEGER NOT NULL,
 corrected_at TEXT NOT NULL,
 reason TEXT NOT NULL
);
--> statement-breakpoint
INSERT INTO booking_price_corrections(entry_id,previous_services,previous_total,corrected_total,corrected_at,reason)
SELECT id,services,total,total-1000,strftime('%Y-%m-%dT%H:%M:%fZ','now'),'Pedicure tradicional corrigida de R$ 50,00 para R$ 40,00'
FROM schedule_entries
WHERE kind='appointment' AND active=1 AND status IN ('pending','confirmed')
 AND date>=date('now','-3 hours') AND json_valid(services) AND json_type(services)='array'
 AND (SELECT COUNT(*) FROM json_each(services) WHERE json_extract(value,'$.id')='pedicure')=1
 AND EXISTS(SELECT 1 FROM json_each(services) WHERE json_extract(value,'$.id')='pedicure' AND json_extract(value,'$.price')=50)
 AND total=(SELECT SUM(CAST(ROUND(json_extract(value,'$.price')*100) AS INTEGER)) FROM json_each(services));
--> statement-breakpoint
UPDATE schedule_entries
SET services=(SELECT json_group_array(json(CASE WHEN json_extract(value,'$.id')='pedicure' THEN json_set(value,'$.price',40) ELSE value END)) FROM json_each(schedule_entries.services)),
 total=(SELECT corrected_total FROM booking_price_corrections WHERE entry_id=schedule_entries.id)
WHERE id IN (SELECT entry_id FROM booking_price_corrections);
