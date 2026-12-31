# PR #23 local verification

Commit `bc09cde3eccf40e9ac25aec99060bc8434d559a4`

Local Next.js production build using Node 24.24.0, npm 11.21.3 and a separate MariaDB database with sample data. This is a filtered extract of the local build and test logs. No Hostinger deployment or GitHub CI result is included.

The test command runs the Node suite, ESLint and TypeScript. The build also runs the project’s migration script. Use an isolated database when repeating it.

```text
> npm run db:migrate && NEXT_TEST_WASM_DIR=node_modules/@next/swc-wasm-nodejs next build --webpack
▲ Next.js 16.5.2 (webpack)
✓ Compiled successfully in 33.2s
  Finished TypeScript in 32.7s ...
✓ Generating static pages using 8 workers (41/41) in 1554ms
Route (app)
✔ activity days follow India time, so 18:30 UTC is already the next day (1.931358ms)
✔ the day filter keeps only the chosen India day, and an empty day means all days (0.466162ms)
✔ activity timestamps are shown in India time (0.35887ms)
✔ event names become readable labels without repeated words (0.354494ms)
✔ every event recorded in the source code has a plain-language label (734.049311ms)
✔ admin activity is a dedicated, searchable and filterable workspace (25.998983ms)
✔ admin overview surfaces active products that need restocking (10.40579ms)
✔ admin overview alerts on captured paid orders waiting for fulfilment (15.855267ms)
✔ notification bell says what it counts and its panel id always exists for aria-controls (5.808557ms)
✔ admin product rows open the selected product editor (11.225916ms)
✔ admin refreshes orders while the overview is open (3.249965ms)
✔ hero slides keep the admin's order and drop unknown, inactive and repeated products (1.856388ms)
✔ hero slides never exceed the slideshow limit (0.601977ms)
✔ the retired access-key-only route cannot issue an administrator session (4.427519ms)
✔ a PIN without a valid access key cannot issue an administrator session (3.033162ms)
✔ the PIN request route cannot set an administrator session (5.112951ms)
✔ a verified administrator session lasts 24 hours (7.070805ms)
✔ mobile Admin navigation uses the accessible drawer instead of a scrolling bottom bar (17.826245ms)
✔ admin order dates must be real calendar days (2.776611ms)
✔ order date filter uses the India calendar day, not UTC (0.603439ms)
✔ order date filter treats empty bounds as open-ended and rejects bad times (0.138819ms)
✔ admin fulfilment view includes paid-order delivery details and keeps payment review separate (9.127909ms)
✔ cancel and refund is only offered and accepted before an order ships (1.617669ms)
✔ order limits accept whole numbers within the supported range (0.363007ms)
✔ order filtering matches fulfilment status and searches item names (0.37784ms)
✔ CSV export includes older batches and filters across all stored orders (5.36016ms)
✔ CSV export escapes spreadsheet formulas, quotes and newlines (0.801939ms)
✔ CSV export includes complete order details and prices for multiple products in one row (1.130935ms)
✔ CSV export keeps orders with no remaining items (0.190958ms)
✔ CSV export fails instead of returning a partial download when a batch fails (3.308948ms)
✔ order listing and CSV export reject unauthenticated requests (4.689149ms)
✔ bag additions enforce one ten-line cap and report the actual quantity (1.660763ms)
✔ direct purchase cleanup removes purchased quantities only (0.965014ms)
✔ cookie bag remains readable and writable when local storage throws (0.602758ms)
✔ currency formatting retains paise and international address rules match checkout (19.091528ms)
✔ plain and styled catalogue text share the same search and colour key (1.670886ms)
✔ catalogue search includes a product's category without sacrificing existing matches (0.25921ms)
✔ category slugs are compact, stable and URL safe (1.682931ms)
✔ managed-category migration retains the legacy category values (6.384912ms)
✔ category delivery estimates are optional and appear on product pages only when set (1.850042ms)
✔ checkout requires an account before it accepts delivery data (9.094519ms)
✔ passwords are validated and can only be checked through their salted hash (335.352691ms)
✔ saved delivery addresses keep the same server-side validation as checkout (0.657109ms)
✔ Hostinger build avoids TypeScript config transpilation and Turbopack native bindings (26.685866ms)
✔ JSON responses are parsed safely (67.714317ms)
✔ empty and non-JSON server failures do not throw (45.888231ms)
✔ inventory release uses MySQL scalar GREATEST instead of aggregate MAX (10.759008ms)
✔ checkout notes are optional, persisted for admins, and scrubbed from abandoned checkouts (10.307488ms)
✔ checkout dismissal releases a pending reservation without treating a retry failure as cancellation (93.430218ms)
✔ payment webhooks bind captured amount and currency before inventory finalization (14.116353ms)
✔ Razorpay receives an order number and item summary without exposing customer details (18.493626ms)
✔ only a full, matching Razorpay refund can close an order or restore stock (23.885556ms)
✔ a captured payment is only shown as successful when it can enter fulfilment (25.935279ms)
✔ unpaid checkouts are not customer orders and are scrubbed before short retention (120.584184ms)
✔ refund completion and requested restock share one once-only transaction (12.654659ms)
✔ retention rechecks payment state and eligible status in the delete statement (8.999536ms)
✔ customer catalog stock excludes open checkout holds while admin stock stays physical (39.653061ms)
✔ rate limiting blocks requests after the configured attempt count (1.667548ms)
✔ the first forwarded address is used (3.858173ms)
✔ HMAC generation and constant-time comparison match known SHA-256 output (11.617996ms)
✔ cross-site writes are rejected while same-origin writes are allowed (4.056231ms)
✔ the customer storefront never exposes an admin navigation link (6.411083ms)
✔ post-login redirects stay on this site (0.635856ms)
✔ shipping adds ₹50 once and rounds the complete cart up to a destination band (2.926871ms)
✔ Mumbai PIN codes use the local band even when the state is Maharashtra (0.259491ms)
✔ missing packed weight is reported separately from a courier quote (4.287642ms)
✔ unserviceable destinations and weights above the configured maximum require a manual quote (0.463268ms)
✔ a simple one-price-per-zone setup includes packing once and safely quotes above 5 kg (1.716778ms)
✔ international delivery stays a manual quote before payment (0.436528ms)
✔ large product photos get several compression attempts and a safe upload response (11.690884ms)
✔ captured paid orders can be marked shipped before tracking is available (4.454801ms)
✔ home categories link to the existing category-filtered shop (22.99728ms)
✔ shipping copy allows one to two weeks and says orders may take longer (80.70004ms)
✔ policy contact details and return-shipping terms stay hidden until configured (13.968481ms)
✔ admin can choose homepage categories and mark products as no-size (5.487493ms)
✔ product slugs turn styled Unicode letters into readable links (13.426774ms)
✔ price bands come from the real catalogue range and cover every price exactly once (63.699911ms)
✔ price bands are empty when there is no real range to split (0.750128ms)
✔ order numbers accept spaces, hyphens and lower case (0.367693ms)
✔ order number problems are specific (0.183356ms)
✔ email, password and code checks give plain messages (2.919101ms)
✔ product descriptions split labelled sections and keep plain text whole (2.26046ms)
✔ Indian PIN validation rejects zero-prefixed and malformed values (1.279308ms)
✔ international destinations and complete Indian state options are available (0.410809ms)
✔ product slugs are normalized and legacy draft slugs are upgraded (0.479563ms)
ℹ tests 85
ℹ suites 0
ℹ pass 85
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 10877.23841
✖ 20 problems (0 errors, 20 warnings)
```
