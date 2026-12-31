# PR #25 local verification

Commit `7993f5adf04b97582a721c40cd7e699cb4b54d51`

Local Next.js production build using Node 24.24.0, npm 11.21.3 and a separate MariaDB database with sample data. This is a filtered extract of the local build and test logs. No Hostinger deployment or GitHub CI result is included.

The test command runs the Node suite, ESLint and TypeScript. The build also runs the project’s migration script. Use an isolated database when repeating it.

```text
> npm run db:migrate && NEXT_TEST_WASM_DIR=node_modules/@next/swc-wasm-nodejs next build --webpack
▲ Next.js 16.5.2 (webpack)
✓ Compiled successfully in 24.5s
  Finished TypeScript in 14.5s ...
✓ Generating static pages using 8 workers (41/41) in 2.3s
Route (app)
✔ activity days follow India time, so 18:30 UTC is already the next day (34.155627ms)
✔ the day filter keeps only the chosen India day, and an empty day means all days (5.154286ms)
✔ activity timestamps are shown in India time (10.849526ms)
✔ event names become readable labels without repeated words (0.643058ms)
✔ every event recorded in the source code has a plain-language label (996.011152ms)
✔ admin activity is a dedicated, searchable and filterable workspace (53.955331ms)
✔ admin overview surfaces active products that need restocking (13.158731ms)
✔ admin overview alerts on captured paid orders waiting for fulfilment (8.708865ms)
✔ notification bell says what it counts and its panel id always exists for aria-controls (15.134494ms)
✔ admin product rows open the selected product editor (6.236705ms)
✔ admin refreshes orders while the overview is open (26.623041ms)
✔ hero slides keep the admin's order and drop unknown, inactive and repeated products (10.63281ms)
✔ hero slides never exceed the slideshow limit (0.316025ms)
✔ the retired access-key-only route cannot issue an administrator session (18.683384ms)
✔ a PIN without a valid access key cannot issue an administrator session (23.18523ms)
✔ the PIN request route cannot set an administrator session (30.928791ms)
✔ a verified administrator session lasts 24 hours (20.578546ms)
✔ mobile Admin navigation uses the accessible drawer instead of a scrolling bottom bar (294.202302ms)
✔ admin order dates must be real calendar days (23.584971ms)
✔ order date filter uses the India calendar day, not UTC (10.959231ms)
✔ order date filter treats empty bounds as open-ended and rejects bad times (0.472861ms)
✔ admin fulfilment view includes paid-order delivery details and keeps payment review separate (35.239107ms)
✔ cancel and refund is only offered and accepted before an order ships (27.528175ms)
✔ order limits accept whole numbers within the supported range (12.291867ms)
✔ order filtering matches fulfilment status and searches item names (0.701646ms)
✔ CSV export includes older batches and filters across all stored orders (316.480625ms)
✔ CSV export escapes spreadsheet formulas, quotes and newlines (22.489252ms)
✔ CSV export includes complete order details and prices for multiple products in one row (25.760664ms)
✔ CSV export keeps orders with no remaining items (0.300512ms)
✔ CSV export fails instead of returning a partial download when a batch fails (22.56753ms)
✔ order listing and CSV export reject unauthenticated requests (91.004263ms)
✔ bag additions enforce one ten-line cap and report the actual quantity (1.410642ms)
✔ direct purchase cleanup removes purchased quantities only (4.810449ms)
✔ cookie bag remains readable and writable when local storage throws (0.801236ms)
✔ currency formatting retains paise and international address rules match checkout (9.611073ms)
✔ plain and styled catalogue text share the same search and colour key (1.382841ms)
✔ catalogue search includes a product's category without sacrificing existing matches (11.870874ms)
✔ category slugs are compact, stable and URL safe (1.509501ms)
✔ managed-category migration retains the legacy category values (77.887544ms)
✔ category delivery estimates are optional and appear on product pages only when set (7.878505ms)
✔ checkout requires an account before it accepts delivery data (68.125223ms)
✔ passwords are validated and can only be checked through their salted hash (375.715537ms)
✔ saved delivery addresses keep the same server-side validation as checkout (0.934376ms)
✔ Hostinger build avoids TypeScript config transpilation and Turbopack native bindings (45.320879ms)
✔ JSON responses are parsed safely (37.711841ms)
✔ empty and non-JSON server failures do not throw (8.881695ms)
✔ normalizes a clear base colour without rewriting its description (1.445765ms)
✔ only restores a local shop URL (0.381113ms)
✔ available size matching excludes inactive and sold-out variants (0.454053ms)
✔ inventory release uses MySQL scalar GREATEST instead of aggregate MAX (8.956538ms)
✔ checkout notes are optional, persisted for admins, and scrubbed from abandoned checkouts (236.228905ms)
✔ checkout dismissal releases a pending reservation without treating a retry failure as cancellation (114.940947ms)
✔ payment webhooks bind captured amount and currency before inventory finalization (16.216753ms)
✔ Razorpay receives an order number and item summary without exposing customer details (3.247517ms)
✔ only a full, matching Razorpay refund can close an order or restore stock (33.843673ms)
✔ a captured payment is only shown as successful when it can enter fulfilment (4.17344ms)
✔ unpaid checkouts are not customer orders and are scrubbed before short retention (10.769506ms)
✔ refund completion and requested restock share one once-only transaction (25.953574ms)
✔ retention rechecks payment state and eligible status in the delete statement (6.460481ms)
✔ customer catalog stock excludes open checkout holds while admin stock stays physical (6.180501ms)
✔ rate limiting blocks requests after the configured attempt count (49.985209ms)
✔ the first forwarded address is used (38.589509ms)
✔ Hostinger media and static thumbnails use small responsive candidates (94.235915ms)
✔ HMAC generation and constant-time comparison match known SHA-256 output (62.590856ms)
✔ cross-site writes are rejected while same-origin writes are allowed (13.681979ms)
✔ the customer storefront never exposes an admin navigation link (39.748072ms)
✔ post-login redirects stay on this site (1.023981ms)
✔ shipping adds ₹50 once and rounds the complete cart up to a destination band (15.761633ms)
✔ Mumbai PIN codes use the local band even when the state is Maharashtra (9.963523ms)
✔ missing packed weight is reported separately from a courier quote (17.531551ms)
✔ unserviceable destinations and weights above the configured maximum require a manual quote (6.586601ms)
✔ a simple one-price-per-zone setup includes packing once and safely quotes above 5 kg (3.077651ms)
✔ international delivery stays a manual quote before payment (1.977455ms)
✔ large product photos get several compression attempts and a safe upload response (57.232783ms)
✔ captured paid orders can be marked shipped before tracking is available (2.333201ms)
✔ home categories link to the existing category-filtered shop (1.526357ms)
✔ shipping copy allows one to two weeks and says orders may take longer (1.288199ms)
✔ policy contact details and return-shipping terms stay hidden until configured (0.713584ms)
✔ admin can choose homepage categories and mark products as no-size (2.023696ms)
✔ product slugs turn styled Unicode letters into readable links (12.348993ms)
✔ price bands come from the real catalogue range and cover every price exactly once (44.674154ms)
✔ price bands are empty when there is no real range to split (0.966745ms)
✔ order numbers accept spaces, hyphens and lower case (0.289095ms)
✔ order number problems are specific (0.1728ms)
✔ email, password and code checks give plain messages (0.467764ms)
✔ product descriptions split labelled sections and keep plain text whole (1.306536ms)
✔ Indian PIN validation rejects zero-prefixed and malformed values (5.121367ms)
✔ international destinations and complete Indian state options are available (1.106545ms)
✔ product slugs are normalized and legacy draft slugs are upgraded (2.334443ms)
ℹ tests 89
ℹ suites 0
ℹ pass 89
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 22045.902787
✖ 22 problems (0 errors, 22 warnings)
```
