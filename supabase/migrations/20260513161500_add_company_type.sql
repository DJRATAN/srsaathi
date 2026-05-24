-- Add company_type to distinguish between Camera Agencies, Photo Editors, etc.
alter table public.companies add column company_type text;
