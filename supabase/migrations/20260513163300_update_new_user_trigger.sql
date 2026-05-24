-- Update the handle_new_user trigger to capture company_id from metadata during signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name, company_id)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email,'@',1)),
    (new.raw_user_meta_data->>'company_id')::uuid
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
