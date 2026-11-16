-- HIPs 2025: align six geological hazard codes with the official UNDRR reference.
-- Source: UNDRR HIPs online reference and its JSON-LD collection
-- (https://www.preventionweb.net/api/terms/hips), read 16 November 2026: 281 hazards.
-- DELTA held the codes of the contents list of the printed report for these six
-- hazards. The official reference, the profile pages and the canonical URIs use
-- the codes below. No hazard is added or removed, and no event link changes:
-- events reference the hazard by id, never by code.
-- Rows are matched by the stable source id AND the old code, so a second run,
-- or a run on a database already corrected, changes nothing.

UPDATE public.hip_hazard AS h
SET code = m.new_code
FROM (VALUES
	('78531', 'GH0201', 'GH0101'), -- Earthquake
	('78539', 'GH0202', 'GH0201'), -- Lava Flows and Domes
	('78540', 'GH0203', 'GH0202'), -- Ash/Tephra Fall (including Volcanic Ballistic Projectiles)
	('78542', 'GH0204', 'GH0203'), -- Pyroclastic Density Current
	('78543', 'GH0205', 'GH0204'), -- Lahars
	('78546', 'GH0206', 'GH0205')  -- Volcanic Gases and Aerosols
) AS m(source_id, old_code, new_code)
WHERE h.id = m.source_id AND h.code = m.old_code;
--> statement-breakpoint
UPDATE public.specific_hazard AS s
SET code = m.new_code
FROM (VALUES
	('78531', 'GH0201', 'GH0101'),
	('78539', 'GH0202', 'GH0201'),
	('78540', 'GH0203', 'GH0202'),
	('78542', 'GH0204', 'GH0203'),
	('78543', 'GH0205', 'GH0204'),
	('78546', 'GH0206', 'GH0205')
) AS m(source_id, old_code, new_code)
WHERE s.source_ref_id = m.source_id AND s.code = m.old_code;
--> statement-breakpoint
-- Three hazard names held an HTML entity in place of the ampersand.
UPDATE public.hip_hazard
SET name = replace(name::text, '&amp;', '&')::jsonb
WHERE name::text LIKE '%&amp;%';
--> statement-breakpoint
UPDATE public.text_content AS t
SET original_text = replace(t.original_text, '&amp;', '&')
FROM public.specific_hazard AS s
WHERE s.name_text_content_id = t.id AND t.original_text LIKE '%&amp;%';
--> statement-breakpoint
UPDATE public.translation AS tr
SET translation = replace(tr.translation, '&amp;', '&')
FROM public.specific_hazard AS s
WHERE s.name_text_content_id = tr.text_content_id AND tr.translation LIKE '%&amp;%';
--> statement-breakpoint
-- Two hazard names and one cluster name held zero-width spaces (U+200B) that
-- the official reference does not hold. They break exact matching by name.
UPDATE public.hip_hazard
SET name = replace(name::text, U&'\200B', '')::jsonb
WHERE name::text LIKE U&'%\200B%';
--> statement-breakpoint
UPDATE public.hip_cluster
SET name = replace(name::text, U&'\200B', '')::jsonb
WHERE name::text LIKE U&'%\200B%';
--> statement-breakpoint
UPDATE public.text_content AS t
SET original_text = replace(t.original_text, U&'\200B', '')
WHERE t.original_text LIKE U&'%\200B%'
	AND (t.id IN (SELECT name_text_content_id FROM public.specific_hazard)
		OR t.id IN (SELECT name_text_content_id FROM public.hazard_cluster));
--> statement-breakpoint
UPDATE public.translation AS tr
SET translation = replace(tr.translation, U&'\200B', '')
WHERE tr.translation LIKE U&'%\200B%'
	AND (tr.text_content_id IN (SELECT name_text_content_id FROM public.specific_hazard)
		OR tr.text_content_id IN (SELECT name_text_content_id FROM public.hazard_cluster));
--> statement-breakpoint
-- Refuse to finish if either table disagrees with the official reference.
DO $$
DECLARE bad integer;
BEGIN
	SELECT count(*) INTO bad
	FROM (VALUES
		('78531', 'GH0101'), ('78539', 'GH0201'), ('78540', 'GH0202'),
		('78542', 'GH0203'), ('78543', 'GH0204'), ('78546', 'GH0205')
	) AS m(source_id, code)
	LEFT JOIN public.hip_hazard h ON h.id = m.source_id
	LEFT JOIN public.specific_hazard s ON s.source_ref_id = m.source_id
	WHERE h.code IS DISTINCT FROM m.code OR s.code IS DISTINCT FROM m.code;
	IF bad > 0 THEN
		RAISE EXCEPTION 'HIPs 2025 code correction: % of 6 geological hazards do not hold the official code', bad;
	END IF;
	IF (SELECT count(*) FROM public.specific_hazard WHERE code = 'GH0206') > 0
		OR (SELECT count(*) FROM public.hip_hazard WHERE code = 'GH0206') > 0 THEN
		RAISE EXCEPTION 'HIPs 2025 code correction: code GH0206 is not in the official reference';
	END IF;
END $$;
