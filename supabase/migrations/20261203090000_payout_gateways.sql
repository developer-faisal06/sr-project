-- Payout gateways rework (Noman, 2026-12-03): the user Withdrawal tab
-- gets one dropdown section per payout gateway, multiple accounts per
-- gateway (user_payout_accounts already allows it), a full bank-info
-- gateway, and three more international payout gateways (Payoneer,
-- Wise, PayPal). bKash / Nagad / Rocket are intentionally NOT added.
-- Payout-only gateways keep deposit_enabled=false so they never
-- appear as deposit options; usdt_trc20 stays the live deposit
-- gateway and additionally becomes withdrawal-enabled.

update public.payment_gateways
set name = 'Binance Pay', enabled = true, deposit_enabled = false,
    withdrawal_enabled = true, currency = 'USDT', network = 'Binance',
    sort_order = 1, updated_at = now()
where code = 'binance_pay';

update public.payment_gateways
set name = 'USDT (TRC-20)', withdrawal_enabled = true,
    sort_order = 2, updated_at = now()
where code = 'usdt_trc20';

update public.payment_gateways
set name = 'Touch ''n Go eWallet', enabled = true, deposit_enabled = false,
    withdrawal_enabled = true, currency = 'MYR', network = 'Wallet',
    sort_order = 3, updated_at = now()
where code = 'touchngo';

update public.payment_gateways
set name = 'Bank Transfer', enabled = true, deposit_enabled = false,
    withdrawal_enabled = true, currency = 'USD',
    network = 'Bank Wire / Local Bank', sort_order = 4, updated_at = now()
where code = 'bank_transfer';

insert into public.payment_gateways
  (code, name, enabled, deposit_enabled, withdrawal_enabled, currency, network, instructions, sort_order)
values
  ('payoneer', 'Payoneer', true, false, true, 'USD', 'Payoneer', 'Withdraw to your Payoneer account (email).', 5),
  ('wise', 'Wise', true, false, true, 'USD', 'Wise', 'Withdraw to your Wise account (email or IBAN).', 6),
  ('paypal', 'PayPal', true, false, true, 'USD', 'PayPal', 'Withdraw to your PayPal account (email).', 7)
on conflict (code) do update
  set name = excluded.name, enabled = true, deposit_enabled = false,
      withdrawal_enabled = true, currency = excluded.currency,
      network = excluded.network, instructions = excluded.instructions,
      sort_order = excluded.sort_order, updated_at = now();
