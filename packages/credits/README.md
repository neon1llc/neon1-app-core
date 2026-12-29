# @neon1llc/credits

At-cost AI credits shared by Bright, 1NEON and admin. One ledger per neon1 account (the Cognito `sub`).

- **Units:** micro-dollars (millionths of a dollar), whole numbers. `dollars()` formats them.
- **Ledger:** append-only entries (`grant`, `usage`, `purchase`, `refund`, `adjustment`). Every id is deterministic, so a retried request or webhook appends once. Balance is the sum of entries; free credit counts only for the current month.
- **Free allowance:** each account gets `freeMonthly` a month, and all accounts together can spend at most `freePool`, plus what the owner has added for a set time (`poolAdded`). Free credit is spent first.
- **Paid credit:** exists only after money is received. `quote()` returns the charge that leaves exactly the credit after Stripe's fee (card 2.9% + $0.30, bank 0.8% capped at $5). Nothing is added for profit.
- **Metering:** `metered()` checks the worst case, calls the model, and charges the real input, output, cache and embedding tokens priced from the versioned table in `prices.ts`, plus a fixed infrastructure share per call.
- **Kept seven years:** `retire()`, run daily by 1NEON, ends entries once their whole month is seven years old. Paid credit doesn't run out, so an account's paid balance is first written as one `carry` entry, and the entries behind it then expire through the table's `ttl` attribute, which must be on. The table may remove an ended row a few days late, so the store leaves it out at once; anything reading the table directly must skip rows whose `ttl` has passed and use `current()` before adding entries up. Before January 2034, when the first entries reach the limit, every app that reads the ledger must be on 0.6.0 or later, and 1NEON must be connected to production's ledger, or nothing there ends.
- **Proof:** `report()` returns `margin = collected + carried - Stripe fees - paid cost - balances held - refunds`, which stays zero.

Stores: `MemoryCreditStore` for tests, `KvCreditStore` over any pk/sk table with one index (`get`, `put` with an absent or version guard, `query`, `byIndex`).

`reserve({ requestId })` refuses a repeat of a request that is running or already charged (`duplicate`), so a retry can't charge twice; a released request may run again. `statement()` turns a history into one line per charge, top-up and refund with the balance after it, and `typicalCost(feature, model)` gives the usual price to show beside an action.
