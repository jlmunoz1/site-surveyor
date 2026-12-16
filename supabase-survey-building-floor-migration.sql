-- Adds Building and Floor fields to surveys so floors can be named and
-- ordered (by building, then floor number) from the Dashboard's
-- "Organize" screen without opening each floor plan.
--
-- Safe to run more than once. Run in the Supabase SQL Editor.

alter table surveys add column if not exists building text not null default '';
alter table surveys add column if not exists floor text not null default '';

-- Quick check afterwards:
--   select column_name from information_schema.columns
--   where table_name = 'surveys' and column_name in ('building', 'floor');
