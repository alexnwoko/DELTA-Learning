-- Geoportal: geo date functions are parallel restricted (PD-DEC-152).
-- geo.date_floor has an EXCEPTION block, so it starts a subtransaction, and
-- PostgreSQL cannot do that inside a parallel worker: a parallel plan that
-- calls it fails with "cannot start commands during a parallel operation".
-- geo.date_ceil and geo.date_precision call geo.date_floor, so a worker that
-- ran either of them would fail the same way. Restricted functions still run,
-- in the leader only. The functions stay IMMUTABLE and their bodies are
-- unchanged.
ALTER FUNCTION geo.date_floor(text) PARALLEL RESTRICTED;
--> statement-breakpoint
ALTER FUNCTION geo.date_ceil(text) PARALLEL RESTRICTED;
--> statement-breakpoint
ALTER FUNCTION geo.date_precision(text) PARALLEL RESTRICTED;
