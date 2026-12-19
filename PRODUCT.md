# Dences Computers & Mobile

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Next.js, React, TypeScript, PostgreSQL, Prisma 7 and Better Auth. One connected Node application; independent frontend/backend dependency lockfiles. Existing CSS and Motion preserve the approved identity.

## Users

Customers browse new/used phones, computers and accessories in LKR on phones and PCs. Workers bill within their assigned shop and review requests. Owner manages stock and business finances. Malan is admin, with owner business visibility plus account/system controls.

## Product Purpose

One business with two separate shop inventories and one catalogue. Receive products, label them, sell with stock updates and printed receipts, handle customer enquiries/orders, and manage expenses/salary records.

## Capabilities and Constraints

Owner/admin create/edit catalogue items, receive costed quantity or serialized stock, generate QR device stickers and view costs/profit. Workers see selling prices and can set an agreed price per bill without changing the catalogue price, bill and record verified payments, but cannot edit inventory or see acquisition costs. Model groups combine colour/storage variants into one customer listing; each variant retains separate stock and barcode. Each serialized device records its own colour, storage and import country; product colour/storage remain for quantity stock and legacy defaults. Product creation does not require a selling price. Receiving sets selling prices: individually per serialized device to reflect battery health/condition, or per item for quantity stock. Billing selects the exact device and uses its saved price; staff stock views show price ranges. Existing device prices are preserved. Owner inventory shows a flat stock overview with colour/storage variants, visible available counts, stock filters and expandable individual device details. Each serialized device stores its own purchase cost, AA/A/AB/B condition grade, received/sold dates, actual OS version, optional battery health and IMEIs; phones require IMEI without a separate serial. Warranty is selected and snapshotted only at sale, with configurable new-phone/accessory suggestions. Search includes device identifiers. Workspace section and shop are kept in the URL so refresh and browser navigation retain the current view. APIs enforce roles and shop scope. Phone listings show price, storage, colour and product warranty; device OS/battery/identifiers remain staff-only.

Customer requests submit to the backend with server-selected prices; optional receipt evidence is private and subject to review. No gateway. Full payment is required before releasing goods. Unpaid invoices do not reserve or deduct stock. Sample catalogue records are removed; only published database products appear.

Employee payroll profiles are linked to worker accounts; no separate employee identity is created. Salary records track monthly rates/payments, not statutory payroll. Outbox events are durable, but cloud synchronization between separate installations is not implemented. A local host/DB can operate through its LAN without internet; a cloud-only installation cannot do that during an outage.

## Brand Commitments

Dences Computers & Mobile. Supplied angular white logo, General Sans, neutral palette, shared customer/staff design. Smooth restrained motion and reduced-motion support. The supplied address is 201 / A Bandaranayake Mawatha, Ratnapura, Rathnapura 70000.

## Evidence on Hand

The original Figma commerce screens and branding informed the storefront. The user supplied the shop address and updated permissions. Shop phone, actual products/prices/photos and final business policies still need owner entry. Never invent them.

Admin Statistics provides shop-specific day/week/month sales and finance summaries, income/expense bar charts, best-selling item rankings with category/model filters, low-stock sellers and available items without sales. Paid bills alone contribute revenue; stock costs, expenses and salary payments determine recorded profit. Periods use Sri Lanka time.

Admin System activity includes a confirmed, permanent business-data reset across all shops. It keeps staff/auth accounts, shop settings, receipt sequences and audit history, and records the reset. Reset retries cannot erase data added afterward.

## Phone exchanges

Admin, owner and assigned-shop workers scan or select an individual shop phone into an exchange bill. The customer phone is recorded with its model/brand, IMEIs, storage, colour, grade, OS, battery health, country, notes and agreed value. It is a bill-only record: no product, stock lot, stock unit, incoming movement or resale price is created. The customer pays the shop phone's agreed price minus their phone's value; even exchanges and signed refunds are retained. Saving the bill, allocating the outgoing stock, audit and outbox commit together with retry equality checks.

Exchange history is searchable by bill/customer/model/identifier and filtered by shop and Sri Lanka reporting period, with paginated receipt links and both phone details. Workers see selling values and settlement only. Admin/owner additionally see outgoing phone cost, phone margin and total profit. The owner explicitly confirmed the business reporting rule: total exchange profit = shop phone margin + exchange balance. For a LKR 150,000 shop phone costing LKR 120,000 and a customer phone valued at LKR 100,000, payment collected is LKR 50,000 and reported total profit is LKR 80,000 (30,000 + 50,000). Money and Statistics show the margin and added exchange balances separately, then deduct expenses/salaries from combined profit; sales value and actual payments collected remain distinct. This is the owner's operating metric, not a statutory accounting profit calculation. Earlier exchange snapshots that received inventory retain their existing stock and margin-only financial treatment. Exchange bills remain final records and cannot use the general correction editor.

## Product Principles

Fresh admin sign-in opens the mobile shop when it is available; an existing session
also defaults there when the URL has no valid shop. Explicit selections persist
through refresh/navigation after login. Only admins can delete
other login accounts, with confirmation; sessions/credentials are revoked and issued
invoices, salary records and audit history are retained. Self-deletion is blocked.
Password visibility controls are available on login, account creation and password
change forms. Quantity/amount entry permits temporary blank drafts without requiring
Select All, with normal validation before saving.

Phone bill lines can record a separate battery warranty alongside the general
warranty, including outgoing phones in exchanges. Both are saved on the receipt
and retained in correction revisions; missing battery coverage stays blank. The
owner-supplied December invoice terms apply to new bills in existing shops without
rewriting issued receipt terms.

Separate physical shops' stock. Save money and stock atomically. Keep receipt numbers and original issued snapshots stable. Owner/admin corrections retain immutable bill revisions and before/after System activity records. Verified paid-stock allocations support transactional device/quantity corrections; changed paid totals require human payment/refund verification. Expenses and salary payments can be corrected with a reason and stale-version checks. Make unpaid/verified/fulfilled states explicit. Do not send hidden costs to unauthorized users. Protect private evidence. No operational decisions from browser-only state.

## Open Decisions

Phone number, hosting, production catalogue, delivery terms, refund/consignment policies and the distributed offline authority pilot remain open. Production needs real printer/scanner validation, HTTPS, private evidence malware/retention controls and backup/restore testing.

## Repository Layout

frontend/ owns web routes/UI. backend/ owns services, schema, SQL migrations and tests. Root DESIGN.md is canonical. Architecture, diagrams and current verification are in docs/.

Accessory opening-stock workflow imports names/model differences and accessory groups from the owner's `data/Stock.xlsx`. Spreadsheet quantities remain editable suggestions in product specs; importing names does not receive inventory or invent prices/costs. Owner/admin can receive up to 50 selected accessory rows atomically with cost, selling price, warranty and quantity. Receiving quantity stock saves the item warranty and marks its item-type sticker as needing print again. Existing full product creation remains available.

Sticker selection includes category, accessory group, Not printed / Already printed / All, and a copies-per-item setting (500 stickers maximum per download). Quantity accessories appear once per item type with a shared scanning QR; copies repeat that QR. Accessory labels are 30 × 20 mm with the full item name, QR and SYS number; phone/laptop labels retain 40 × 45 mm details. Successful printing must be confirmed manually; download alone never marks labels printed. Physical small-label printer/scanner validation is still required.
