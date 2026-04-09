-- Settings Table
create table public.user_settings (
  id uuid primary key default gen_random_uuid(),
  daily_calories_goal integer default 2000,
  protein_goal integer default 150,
  carbs_goal integer default 200,
  fat_goal integer default 70
);

-- Insert a default single row
insert into public.user_settings (daily_calories_goal) values (2000);

-- Weight Tracking Table
create table public.weight_logs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  weight numeric not null
);
