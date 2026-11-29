-- Dodo Payments for Pro subscriptions.
--
-- Dodo is the merchant of record and the only writer of Pro subscriptions;
-- Razorpay stays the writer of donations. That split is why no table needs to
-- hold two live providers at once — the `provider` columns exist so a row can
-- still be attributed after the fact, and so the checkout ledger's uniqueness
-- is scoped per provider instead of globally.

-- 1) Checkout ledger: attribute every row, and scope uniqueness to the provider.
alter table public.checkout_sessions
  add column if not exists provider text not null default 'razorpay';

do $$
begin
  if exists (
    select 1 from pg_constraint
    where conname = 'checkout_sessions_provider_id_key'
      and conrelid = 'public.checkout_sessions'::regclass
  ) then
    alter table public.checkout_sessions drop constraint checkout_sessions_provider_id_key;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'checkout_sessions_provider_provider_id_key'
      and conrelid = 'public.checkout_sessions'::regclass
  ) then
    alter table public.checkout_sessions
      add constraint checkout_sessions_provider_provider_id_key unique (provider, provider_id);
  end if;
end $$;

-- 2) Receipts: the payment id stays the primary key (the providers share the
--    `pay_` prefix but not the id space in practice); the column records which
--    provider issued it for reconciliation.
alter table public.payment_receipts
  add column if not exists provider text not null default 'razorpay';

-- 3) Identity bridge: one Dodo customer per Supabase user, so a subscription
--    webhook carrying only customer_id can be resolved without relying on
--    checkout metadata surviving into the event.
alter table public.profiles
  add column if not exists dodo_customer_id text;

create unique index if not exists profiles_dodo_customer_id_key
  on public.profiles (dodo_customer_id)
  where dodo_customer_id is not null;

-- 4) Lookup path used by the webhook on every subscription event.
create index if not exists subscriptions_provider_customer_idx
  on public.subscriptions (provider_customer_id);

-- No RLS changes: checkout_sessions, payment_receipts and payment_events are
-- service-role write only, and a user may already read their own subscriptions
-- row. profiles is readable by its owner under the existing policy.

-- Verify after applying:
--   select column_name, data_type, is_nullable from information_schema.columns
--   where table_name = 'checkout_sessions' and column_name = 'provider';
--   select conname from pg_constraint where conname like 'checkout_sessions_provider%';
--   select column_name from information_schema.columns
--   where table_name = 'profiles' and column_name = 'dodo_customer_id';
