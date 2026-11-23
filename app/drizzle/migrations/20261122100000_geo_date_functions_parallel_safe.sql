-- Geoportal: geo.date_floor has no exception block, so it is parallel safe
-- (PD-DEC-152).
-- The first version caught data_exception from make_date to return NULL for
-- an impossible date. An exception block starts a subtransaction, which
-- PostgreSQL cannot do in parallel mode: a parallel plan that called the
-- function failed with "cannot start commands during a parallel operation".
-- This version checks year, month and day before it calls make_date, so it
-- never raises, and returns the same result for every input:
--   'YYYY-MM-DD' that is a real date  -> that date
--   'YYYY-MM' with month 01..12       -> the first of that month
--   'YYYY'                            -> 1 January of that year
--   year 0000, month 00 or 13+, day 00 or past the month's end, or any other
--   text, or NULL                      -> NULL
-- geo.date_ceil and geo.date_precision call geo.date_floor and have no
-- exception block of their own; they are restated as PARALLEL SAFE.
CREATE OR REPLACE FUNCTION geo.date_floor(t text) RETURNS date
LANGUAGE plpgsql IMMUTABLE PARALLEL SAFE AS $$
DECLARE
	y int;
	m int;
	d int;
BEGIN
	IF t ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN
		y := substr(t, 1, 4)::int;
		m := substr(t, 6, 2)::int;
		d := substr(t, 9, 2)::int;
		IF y < 1 OR m < 1 OR m > 12 OR d < 1 THEN
			RETURN NULL;
		END IF;
		IF d > extract(day FROM (make_date(y, m, 1) + interval '1 month - 1 day')) THEN
			RETURN NULL;
		END IF;
		RETURN make_date(y, m, d);
	ELSIF t ~ '^[0-9]{4}-[0-9]{2}$' THEN
		y := substr(t, 1, 4)::int;
		m := substr(t, 6, 2)::int;
		IF y < 1 OR m < 1 OR m > 12 THEN
			RETURN NULL;
		END IF;
		RETURN make_date(y, m, 1);
	ELSIF t ~ '^[0-9]{4}$' THEN
		y := t::int;
		IF y < 1 THEN
			RETURN NULL;
		END IF;
		RETURN make_date(y, 1, 1);
	END IF;
	RETURN NULL;
END
$$;
--> statement-breakpoint
ALTER FUNCTION geo.date_ceil(text) PARALLEL SAFE;
--> statement-breakpoint
ALTER FUNCTION geo.date_precision(text) PARALLEL SAFE;
