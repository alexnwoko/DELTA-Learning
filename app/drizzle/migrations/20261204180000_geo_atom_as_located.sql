-- Human effects by location (PD-DEC-172): an atom may carry the share of a
-- record's figure that was entered for one footprint division. Such atoms are
-- marked 'as_located'; the map sums them per record and area instead of taking
-- one whole-record atom.
ALTER TABLE geo.impact_atom DROP CONSTRAINT IF EXISTS geo_atom_derivation_chk;
--> statement-breakpoint
ALTER TABLE geo.impact_atom ADD CONSTRAINT geo_atom_derivation_chk
	CHECK (derivation IN ('as_recorded', 'footprint_intersect', 'downward_split', 'as_located'));
