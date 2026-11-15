-- Migration 018: Fix deployment history foreign key constraint
-- Ensure deployment_instence_history.deployment_instance_id references the canonical deployment_instances table.

DO $$
BEGIN
    -- Check for orphaned records before modifying the foreign key constraint
    IF EXISTS (
        SELECT 1
        FROM deployment_instence_history dih
        LEFT JOIN deployment_instances di ON dih.deployment_instance_id = di.id
        WHERE di.id IS NULL
    ) THEN
        RAISE EXCEPTION 'Cannot apply migration 018: deployment_instence_history contains records with deployment_instance_id missing in deployment_instances';
    END IF;
END $$;

-- Drop foreign key constraint referencing legacy deployement_instance table
ALTER TABLE deployment_instence_history
    DROP CONSTRAINT IF EXISTS fk_deployment_instance_id;

-- Add foreign key constraint referencing canonical deployment_instances table
ALTER TABLE deployment_instence_history
    ADD CONSTRAINT fk_deployment_instance_id
    FOREIGN KEY (deployment_instance_id)
    REFERENCES deployment_instances(id)
    ON DELETE CASCADE;

-- Reversible Rollback SQL:
-- ALTER TABLE deployment_instence_history DROP CONSTRAINT IF EXISTS fk_deployment_instance_id;
-- ALTER TABLE deployment_instence_history ADD CONSTRAINT fk_deployment_instance_id FOREIGN KEY (deployment_instance_id) REFERENCES deployement_instance(id) ON DELETE CASCADE;
