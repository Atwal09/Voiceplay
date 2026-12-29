ALTER TABLE rooms DROP CONSTRAINT IF EXISTS rooms_max_mics_check;
ALTER TABLE rooms ADD CONSTRAINT rooms_max_mics_check CHECK (max_mics >= 3);
