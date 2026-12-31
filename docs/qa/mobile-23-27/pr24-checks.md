# PR #24 local verification

Commit `cd855cfa0ff7c18f28d9d5ca8c5a64de97b6d5b1`

Local Next.js production build using Node 24.24.0, npm 11.21.3 and a separate MariaDB database with sample data. This is a filtered extract of the local build and test logs. No Hostinger deployment or GitHub CI result is included.

The test command runs the Node suite, ESLint and TypeScript. The build also runs the project’s migration script. Use an isolated database when repeating it.

```text
> npm run db:migrate && NEXT_TEST_WASM_DIR=node_modules/@next/swc-wasm-nodejs next build --webpack
▲ Next.js 16.5.2 (webpack)
✓ Compiled successfully in 14.7s
  Finished TypeScript in 22.8s ...
✓ Generating static pages using 8 workers (41/41) in 1744ms
Route (app)
✔ activity days follow India time, so 18:30 UTC is already the next day (2.288334ms)
✔ the day filter keeps only the chosen India day, and an empty day means all days (0.649697ms)
✔ activity timestamps are shown in India time (0.573623ms)
✔ event names become readable labels without repeated words (0.405971ms)
✔ every event recorded in the source code has a plain-language label (1053.096089ms)
✔ admin activity is a dedicated, searchable and filterable workspace (14.736936ms)
✔ admin overview surfaces active products that need restocking (2.373412ms)
✔ admin overview alerts on captured paid orders waiting for fulfilment (1.794971ms)
✔ notification bell says what it counts and its panel id always exists for aria-controls (0.908498ms)
✔ admin product rows open the selected product editor (1.265524ms)
✔ admin refreshes orders while the overview is open (1.905747ms)
✔ hero slides keep the admin's order and drop unknown, inactive and repeated products (19.442467ms)
✔ hero slides never exceed the slideshow limit (0.609617ms)
✔ the retired access-key-only route cannot issue an administrator session (15.041254ms)
✔ a PIN without a valid access key cannot issue an administrator session (83.170824ms)
✔ the PIN request route cannot set an administrator session (22.79422ms)
✔ a verified administrator session lasts 24 hours (37.381682ms)
✔ mobile Admin navigation uses the accessible drawer instead of a scrolling bottom bar (75.780385ms)
✔ admin order dates must be real calendar days (15.524801ms)
✔ order date filter uses the India calendar day, not UTC (0.645592ms)
✔ order date filter treats empty bounds as open-ended and rejects bad times (0.313652ms)
✔ admin fulfilment view includes paid-order delivery details and keeps payment review separate (13.972555ms)
✔ cancel and refund is only offered and accepted before an order ships (3.531444ms)
✔ order limits accept whole numbers within the supported range (2.034321ms)
✔ order filtering matches fulfilment status and searches item names (0.444028ms)
✔ CSV export includes older batches and filters across all stored orders (11.721129ms)
✔ CSV export escapes spreadsheet formulas, quotes and newlines (0.736608ms)
✔ CSV export includes complete order details and prices for multiple products in one row (1.59497ms)
✔ CSV export keeps orders with no remaining items (0.442165ms)
✔ CSV export fails instead of returning a partial download when a batch fails (16.453975ms)
✔ order listing and CSV export reject unauthenticated requests (6.950529ms)
✔ bag additions enforce one ten-line cap and report the actual quantity (1.491524ms)
✔ direct purchase cleanup removes purchased quantities only (1.033245ms)
✔ cookie bag remains readable and writable when local storage throws (0.805132ms)
✔ currency formatting retains paise and international address rules match checkout (31.193239ms)
✔ plain and styled catalogue text share the same search and colour key (1.372596ms)
✔ catalogue search includes a product's category without sacrificing existing matches (0.2727ms)
✔ category slugs are compact, stable and URL safe (7.520366ms)
✔ managed-category migration retains the legacy category values (43.625088ms)
✔ category delivery estimates are optional and appear on product pages only when set (12.769795ms)
✔ checkout requires an account before it accepts delivery data (28.918436ms)
✔ passwords are validated and can only be checked through their salted hash (2880.551459ms)
✔ saved delivery addresses keep the same server-side validation as checkout (1.066855ms)
✔ Hostinger build avoids TypeScript config transpilation and Turbopack native bindings (79.091027ms)
✔ JSON responses are parsed safely (8.475183ms)
✔ empty and non-JSON server failures do not throw (21.662382ms)
✔ normalizes a clear base colour without rewriting its description (2.501044ms)
✔ only restores a local shop URL (0.350718ms)
✔ available size matching excludes inactive and sold-out variants (20.327359ms)
✔ inventory release uses MySQL scalar GREATEST instead of aggregate MAX (36.462709ms)
✔ checkout notes are optional, persisted for admins, and scrubbed from abandoned checkouts (61.145612ms)
✔ checkout dismissal releases a pending reservation without treating a retry failure as cancellation (20.865172ms)
✔ payment webhooks bind captured amount and currency before inventory finalization (1.583613ms)
✔ Razorpay receives an order number and item summary without exposing customer details (1.460598ms)
✔ only a full, matching Razorpay refund can close an order or restore stock (0.842638ms)
✔ a captured payment is only shown as successful when it can enter fulfilment (1.284854ms)
✔ unpaid checkouts are not customer orders and are scrubbed before short retention (3.880389ms)
✔ refund completion and requested restock share one once-only transaction (1.133044ms)
✔ retention rechecks payment state and eligible status in the delete statement (0.873695ms)
✔ customer catalog stock excludes open checkout holds while admin stock stays physical (2.740033ms)
✔ rate limiting blocks requests after the configured attempt count (19.844512ms)
✔ the first forwarded address is used (49.157473ms)
✔ HMAC generation and constant-time comparison match known SHA-256 output (23.027091ms)
✔ cross-site writes are rejected while same-origin writes are allowed (5.070109ms)
✔ the customer storefront never exposes an admin navigation link (4.132348ms)
✔ post-login redirects stay on this site (0.522617ms)
✔ shipping adds ₹50 once and rounds the complete cart up to a destination band (2.677699ms)
✔ Mumbai PIN codes use the local band even when the state is Maharashtra (0.258529ms)
✔ missing packed weight is reported separately from a courier quote (3.491263ms)
✔ unserviceable destinations and weights above the configured maximum require a manual quote (0.330678ms)
✔ a simple one-price-per-zone setup includes packing once and safely quotes above 5 kg (0.299781ms)
✔ international delivery stays a manual quote before payment (0.394594ms)
✔ large product photos get several compression attempts and a safe upload response (75.674584ms)
✔ captured paid orders can be marked shipped before tracking is available (6.490617ms)
✔ home categories link to the existing category-filtered shop (339.852635ms)
✔ shipping copy allows one to two weeks and says orders may take longer (40.01812ms)
✔ policy contact details and return-shipping terms stay hidden until configured (35.058115ms)
✔ admin can choose homepage categories and mark products as no-size (52.508423ms)
✔ product slugs turn styled Unicode letters into readable links (2.295074ms)
✔ price bands come from the real catalogue range and cover every price exactly once (83.372407ms)
✔ price bands are empty when there is no real range to split (10.558958ms)
✔ order numbers accept spaces, hyphens and lower case (3.789282ms)
✔ order number problems are specific (0.598892ms)
✔ email, password and code checks give plain messages (0.947837ms)
✔ product descriptions split labelled sections and keep plain text whole (4.023886ms)
✔ Indian PIN validation rejects zero-prefixed and malformed values (1.913469ms)
✔ international destinations and complete Indian state options are available (0.548575ms)
✔ product slugs are normalized and legacy draft slugs are upgraded (0.719513ms)
ℹ tests 88
ℹ suites 0
ℹ pass 88
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 20030.015435
✖ 22 problems (0 errors, 22 warnings)
```
