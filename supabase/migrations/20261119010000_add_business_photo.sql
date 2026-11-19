alter table public.businesses
  add column photo_data text
  check (octet_length(photo_data) <= 524288);
