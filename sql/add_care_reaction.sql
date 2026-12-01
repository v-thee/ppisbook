-- Run once in Supabase > SQL Editor: allows the new "care" reaction on existing databases.
do $$
declare c text;
begin
  select conname into c from pg_constraint
   where conrelid = 'public.reactions'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%haha%';
  if c is not null then execute format('alter table public.reactions drop constraint %I', c); end if;
  alter table public.reactions add constraint reactions_type_check
    check (type in ('like','love','care','haha','wow','sad','angry'));
end $$;