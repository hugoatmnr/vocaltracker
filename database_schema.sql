-- Create meals table
create table public.meals (
  id uuid primary key default gen_random_uuid(),
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  raw_text text not null,
  total_calories integer default 0,
  total_protein numeric default 0,
  total_carbs numeric default 0,
  total_fat numeric default 0,
  total_salt numeric default 0,
  total_omega3 numeric default 0,
  foods jsonb not null default '[]'::jsonb
);

-- Optional: enable row level security if needed later (though for personal use without login, you can skip)
-- alter table public.meals enable row level security;
-- create policy "Allow public access" on public.meals for all using (true) with check (true);
