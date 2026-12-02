-- Retire the system_settings.min_deposit setting. The site's minimum
-- deposit / investment is now dynamic: the smallest min_amount among the
-- enabled investment plans (Plan Manager is the single source of truth).
-- Applied AFTER the companion frontend deploy, which no longer selects
-- or writes this column.
--
-- Also fixes a data inconsistency found during the change: the Custom
-- Amount plan's min_amount was 100 while its own range label says
-- "$200 - $100,000" (applied separately ahead of this migration).
drop function if exists public.admin_update_system_settings(jsonb);
alter table public.system_settings drop column if exists min_deposit;
