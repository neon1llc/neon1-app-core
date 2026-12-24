# @neon1llc/credits

At-cost AI credits shared by Bright, 1NEON and admin. One ledger per neon1 account (the Cognito `sub`).

- **Units:** micro-dollars (millionths of a dollar), whole numbers. `dollars()` formats them.
- **Ledger:** append-only entries (`grant`, `usage`, `purchase`, `refund`, `adjustment`). Every id is deterministic, so a retried request or webhook appends once. Balance is the sum of entries; free credit counts only for the current month.
- **Free allowance:** each account gets `freeMonthly` a month, and all accounts together can spend at most `freePool`, plus what the owner has added for a set time (`poolAdded`). Free credit is spent first.
- **Paid credit:** exists only after money is received. `quote()` returns the charge that leaves exactly the credit after Stripe's fee (card 2.9% + $0.30, bank 0.8% capped at $5). Nothing is added for profit.
- **Metering:** `metered()` checks the worst case, calls the model, and charges the real input, output, cache and embedding tokens priced from the versioned table in `prices.ts`, plus a fixed infrastructure share per call.
- **Proof:** `report()` returns `margin = collected - Stripe fees - paid cost - balances held - refunds`, which stays zero.

Stores: `MemoryCreditStore` for tests, `KvCreditStore` over any pk/sk table with one index (`get`, `put` with an absent or version guard, `query`, `byIndex`).

`reserve({ requestId })` refuses a repeat of a request that is running or already charged (`duplicate`), so a retry can't charge twice; a released request may run again. `statement()` turns a history into one line per charge, top-up and refund with the balance after it, and `typicalCost(feature, model)` gives the usual price to show beside an action.
