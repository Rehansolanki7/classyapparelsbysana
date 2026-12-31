# PR #26 local verification

Commit `e500d71882a4648ed026114f3ec066e074b2a323`

Local Next.js production build using Node 24.24.0, npm 11.21.3 and a separate MariaDB database with sample data. This is a filtered extract of the local build and test logs. No Hostinger deployment or GitHub CI result is included.

The test command runs the Node suite, ESLint and TypeScript. The build also runs the project’s migration script. Use an isolated database when repeating it.

```text
> npm run db:migrate && NEXT_TEST_WASM_DIR=node_modules/@next/swc-wasm-nodejs next build --webpack
▲ Next.js 16.5.2 (webpack)
✓ Compiled successfully in 22.4s
  Finished TypeScript in 11.4s ...
✓ Generating static pages using 8 workers (41/41) in 2.8s
Route (app)
✔ activity days follow India time, so 18:30 UTC is already the next day (20.801252ms)
✔ the day filter keeps only the chosen India day, and an empty day means all days (4.761065ms)
✔ activity timestamps are shown in India time (0.815848ms)
✔ event names become readable labels without repeated words (0.310297ms)
✔ every event recorded in the source code has a plain-language label (1363.048244ms)
✔ admin activity is a dedicated, searchable and filterable workspace (131.914121ms)
✔ admin overview surfaces active products that need restocking (22.716122ms)
✔ admin overview alerts on captured paid orders waiting for fulfilment (13.114094ms)
✔ notification bell says what it counts and its panel id always exists for aria-controls (11.623851ms)
✔ admin product rows open the selected product editor (10.742525ms)
✔ admin refreshes orders while the overview is open (14.283073ms)
✔ hero slides keep the admin's order and drop unknown, inactive and repeated products (1.891266ms)
✔ hero slides never exceed the slideshow limit (0.911271ms)
✔ the retired access-key-only route cannot issue an administrator session (34.650191ms)
✔ a PIN without a valid access key cannot issue an administrator session (25.396828ms)
✔ the PIN request route cannot set an administrator session (38.162466ms)
✔ a verified administrator session lasts 24 hours (72.999388ms)
✔ mobile Admin navigation uses the accessible drawer instead of a scrolling bottom bar (95.301601ms)
✔ admin order dates must be real calendar days (7.045632ms)
✔ order date filter uses the India calendar day, not UTC (0.703989ms)
✔ order date filter treats empty bounds as open-ended and rejects bad times (0.457779ms)
✔ admin fulfilment view includes paid-order delivery details and keeps payment review separate (48.177237ms)
✔ cancel and refund is only offered and accepted before an order ships (4.794194ms)
✔ order limits accept whole numbers within the supported range (0.986514ms)
✔ order filtering matches fulfilment status and searches item names (0.835107ms)
✔ CSV export includes older batches and filters across all stored orders (33.354131ms)
✔ CSV export escapes spreadsheet formulas, quotes and newlines (0.535416ms)
✔ CSV export includes complete order details and prices for multiple products in one row (0.909408ms)
✔ CSV export keeps orders with no remaining items (0.193671ms)
✔ CSV export fails instead of returning a partial download when a batch fails (14.153558ms)
✔ order listing and CSV export reject unauthenticated requests (25.221113ms)
✔ bag additions enforce one ten-line cap and report the actual quantity (13.974388ms)
✔ direct purchase cleanup removes purchased quantities only (4.908115ms)
✔ cookie bag remains readable and writable when local storage throws (1.656613ms)
✔ currency formatting retains paise and international address rules match checkout (32.155928ms)
✔ plain and styled catalogue text share the same search and colour key (2.64492ms)
✔ catalogue search includes a product's category without sacrificing existing matches (0.453402ms)
✔ category slugs are compact, stable and URL safe (1.703203ms)
✔ managed-category migration retains the legacy category values (15.574647ms)
✔ category delivery estimates are optional and appear on product pages only when set (19.438471ms)
✔ checkout requires an account before it accepts delivery data (74.454798ms)
✔ passwords are validated and can only be checked through their salted hash (484.076262ms)
✔ saved delivery addresses keep the same server-side validation as checkout (0.729348ms)
✔ Hostinger build avoids TypeScript config transpilation and Turbopack native bindings (25.304869ms)
✔ JSON responses are parsed safely (21.243238ms)
✔ empty and non-JSON server failures do not throw (25.017216ms)
✔ normalizes a clear base colour without rewriting its description (1.287357ms)
✔ only restores a local shop URL (0.588505ms)
✔ available size matching excludes inactive and sold-out variants (2.169434ms)
✔ inventory release uses MySQL scalar GREATEST instead of aggregate MAX (24.581029ms)
✔ checkout notes are optional, persisted for admins, and scrubbed from abandoned checkouts (31.40618ms)
✔ checkout dismissal releases a pending reservation without treating a retry failure as cancellation (75.530242ms)
✔ payment webhooks bind captured amount and currency before inventory finalization (3.244763ms)
✔ Razorpay receives an order number and item summary without exposing customer details (6.465779ms)
✔ only a full, matching Razorpay refund can close an order or restore stock (2.602726ms)
✔ a captured payment is only shown as successful when it can enter fulfilment (6.916729ms)
✔ unpaid checkouts are not customer orders and are scrubbed before short retention (2.313061ms)
✔ refund completion and requested restock share one once-only transaction (1.273146ms)
✔ retention rechecks payment state and eligible status in the delete statement (4.375694ms)
✔ customer catalog stock excludes open checkout holds while admin stock stays physical (1.010501ms)
✔ rate limiting blocks requests after the configured attempt count (6.122022ms)
✔ the first forwarded address is used (3.048558ms)
✔ Hostinger media and static thumbnails use small responsive candidates (323.563304ms)
✔ HMAC generation and constant-time comparison match known SHA-256 output (47.963229ms)
✔ cross-site writes are rejected while same-origin writes are allowed (5.807579ms)
✔ the customer storefront never exposes an admin navigation link (5.379365ms)
✔ post-login redirects stay on this site (0.696809ms)
✔ shipping adds ₹50 once and rounds the complete cart up to a destination band (2.746563ms)
✔ Mumbai PIN codes use the local band even when the state is Maharashtra (0.314123ms)
✔ missing packed weight is reported separately from a courier quote (0.328575ms)
✔ unserviceable destinations and weights above the configured maximum require a manual quote (0.188724ms)
✔ a simple one-price-per-zone setup includes packing once and safely quotes above 5 kg (0.555997ms)
✔ international delivery stays a manual quote before payment (0.43873ms)
✔ large product photos get several compression attempts and a safe upload response (60.648623ms)
✔ captured paid orders can be marked shipped before tracking is available (10.46023ms)
✔ home categories link to the existing category-filtered shop (7.784494ms)
✔ shipping copy allows one to two weeks and says orders may take longer (8.936468ms)
✔ policy contact details and return-shipping terms stay hidden until configured (7.517562ms)
✔ admin can choose homepage categories and mark products as no-size (8.550276ms)
✔ product slugs turn styled Unicode letters into readable links (4.14711ms)
✔ price bands come from the real catalogue range and cover every price exactly once (96.826126ms)
✔ price bands are empty when there is no real range to split (14.071239ms)
✔ order numbers accept spaces, hyphens and lower case (0.498901ms)
✔ order number problems are specific (0.257117ms)
✔ email, password and code checks give plain messages (0.957091ms)
✔ product descriptions split labelled sections and keep plain text whole (2.462355ms)
✔ Indian PIN validation rejects zero-prefixed and malformed values (1.024161ms)
✔ international destinations and complete Indian state options are available (0.373912ms)
✔ product slugs are normalized and legacy draft slugs are upgraded (0.350017ms)
ℹ tests 89
ℹ suites 0
ℹ pass 89
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 22036.152276
✖ 23 problems (0 errors, 23 warnings)
```
