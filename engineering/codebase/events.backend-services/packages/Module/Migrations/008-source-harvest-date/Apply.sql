ALTER TABLE {{schema}}.events_event_sources ADD COLUMN IF NOT EXISTS harvested_at timestamptz NULL;

-- Intake serialized these dates from DateTimeOffset values in observation links.
WITH captures AS (
    SELECT observation.catalog_id,
           observation.source_instance || '/' || observation.post_id::text AS source_id,
           min((link ->> 'capturedAtUtc')::timestamptz) AS harvested_at
    FROM {{schema}}.events_observations AS observation
    CROSS JOIN LATERAL jsonb_array_elements(observation.links) AS link
    WHERE observation.source_kind = 'scfd'
      AND observation.state <> 'quarantined'
      AND observation.source_instance IS NOT NULL
      AND observation.post_id IS NOT NULL
      AND link ->> 'capturedAtUtc' IS NOT NULL
    GROUP BY observation.catalog_id, observation.source_instance, observation.post_id
)
UPDATE {{schema}}.events_event_sources AS source
SET harvested_at = LEAST(source.harvested_at, captures.harvested_at)
FROM captures
WHERE source.kind = 'scfd'
  AND source.catalog_id = captures.catalog_id
  AND source.source_id = captures.source_id;
