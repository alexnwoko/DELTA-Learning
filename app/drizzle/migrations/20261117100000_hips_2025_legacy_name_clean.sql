-- HIPs 2025: clean encoding defects in the legacy English text columns.
-- The HIPs data migration of 16 December 2025 stored an HTML entity ("&amp;")
-- in place of the ampersand, and zero-width spaces (U+200B), in some English
-- names and descriptions. Migration 20261116100000 cleaned the jsonb name and
-- the specific hazard text, but the dashboards read the name_en column, so the
-- defects still showed there.
-- The jsonb name and description are cleaned too, in every language.
-- Only text changes: no id, no code, no other table.
-- Each statement touches only rows that still hold a defect, so a second run,
-- or a run on a database already clean, changes nothing.

UPDATE public.hip_hazard
SET name_en = replace(replace(name_en, '&amp;', '&'), U&'\200B', '')
WHERE name_en LIKE '%&amp;%' OR name_en LIKE U&'%\200B%';
--> statement-breakpoint
UPDATE public.hip_hazard
SET description_en = replace(replace(description_en, '&amp;', '&'), U&'\200B', '')
WHERE description_en LIKE '%&amp;%' OR description_en LIKE U&'%\200B%';
--> statement-breakpoint
UPDATE public.hip_cluster
SET name_en = replace(replace(name_en, '&amp;', '&'), U&'\200B', '')
WHERE name_en LIKE '%&amp;%' OR name_en LIKE U&'%\200B%';
--> statement-breakpoint
UPDATE public.hip_class
SET name_en = replace(replace(name_en, '&amp;', '&'), U&'\200B', '')
WHERE name_en LIKE '%&amp;%' OR name_en LIKE U&'%\200B%';
--> statement-breakpoint
-- The app also reads the multilingual jsonb description, and the jsonb names of
-- clusters and classes. Clean them in every language the same way.
UPDATE public.hip_hazard
SET description = replace(replace(description::text, '&amp;', '&'), U&'\200B', '')::jsonb
WHERE description::text LIKE '%&amp;%' OR description::text LIKE U&'%\200B%';
--> statement-breakpoint
UPDATE public.hip_hazard
SET name = replace(replace(name::text, '&amp;', '&'), U&'\200B', '')::jsonb
WHERE name::text LIKE '%&amp;%' OR name::text LIKE U&'%\200B%';
--> statement-breakpoint
UPDATE public.hip_cluster
SET name = replace(replace(name::text, '&amp;', '&'), U&'\200B', '')::jsonb
WHERE name::text LIKE '%&amp;%' OR name::text LIKE U&'%\200B%';
--> statement-breakpoint
UPDATE public.hip_class
SET name = replace(replace(name::text, '&amp;', '&'), U&'\200B', '')::jsonb
WHERE name::text LIKE '%&amp;%' OR name::text LIKE U&'%\200B%';
--> statement-breakpoint
-- Refuse to finish if any HIPs name or description still holds a defect.
DO $$
DECLARE bad integer;
BEGIN
	SELECT
		(SELECT count(*) FROM public.hip_hazard
			WHERE name_en LIKE '%&amp;%' OR name_en LIKE U&'%\200B%'
				OR description_en LIKE '%&amp;%' OR description_en LIKE U&'%\200B%'
				OR name::text LIKE '%&amp;%' OR name::text LIKE U&'%\200B%'
				OR description::text LIKE '%&amp;%' OR description::text LIKE U&'%\200B%')
		+ (SELECT count(*) FROM public.hip_cluster
			WHERE name_en LIKE '%&amp;%' OR name_en LIKE U&'%\200B%'
				OR name::text LIKE '%&amp;%' OR name::text LIKE U&'%\200B%')
		+ (SELECT count(*) FROM public.hip_class
			WHERE name_en LIKE '%&amp;%' OR name_en LIKE U&'%\200B%'
				OR name::text LIKE '%&amp;%' OR name::text LIKE U&'%\200B%')
	INTO bad;
	IF bad > 0 THEN
		RAISE EXCEPTION 'HIPs 2025 legacy name clean: % rows still hold "&amp;" or a zero-width space', bad;
	END IF;
END $$;
