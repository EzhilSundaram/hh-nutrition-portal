-- 0004: one member per mobile number, however it is typed.
-- Members can sign in with their mobile number, so "+91 98765 43210" and
-- "9876543210" must count as the same number. Safe to run more than once.
-- If this reports a duplicate, two members share a number: fix one on the
-- Members page, then run this again.

create unique index if not exists profiles_mobile_key_unique
  on public.profiles (right(regexp_replace(mobile, '\D', '', 'g'), 10))
  where length(regexp_replace(mobile, '\D', '', 'g')) >= 10;
