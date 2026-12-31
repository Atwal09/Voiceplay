-- Announcement banners are now a static image the admin uploads.
-- The procedural art key stays as a label for the old seeded rows but is no longer required.
ALTER TABLE banners ADD COLUMN IF NOT EXISTS image_url text;
ALTER TABLE banners ALTER COLUMN art_key DROP NOT NULL;
