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

Owner/admin create/edit catalogue items, receive costed quantity or serialized stock, generate QR device stickers and view costs/profit. Workers see selling prices and can set an agreed price per bill without changing the catalogue price, bill and record verified payments, but cannot edit inventory or see acquisition costs. Model groups combine colour/storage variants into one customer listing; each variant retains separate stock and barcode. Each serialized device records its own colour, storage and import country; product colour/storage remain for quantity stock and legacy defaults. Product creation does not require a selling price. Receiving sets selling prices: individually per serialized device to reflect battery health/condition, or per item for quantity stock. Billing selects the exact device and uses its saved price; staff stock views show price ranges. Existing device prices are preserved. Owner inventory shows a flat stock overview with colour/storage variants, visible available counts, stock filters and expandable individual device details. Each serialized device stores its own purchase cost, A/AB/B condition grade, received/sold dates, actual OS version, optional battery health and IMEIs; phones require IMEI without a separate serial. Warranty is selected and snapshotted only at sale, with configurable new-phone/accessory suggestions. Search includes device identifiers. Workspace section and shop are kept in the URL so refresh and browser navigation retain the current view. APIs enforce roles and shop scope. Phone listings show price, storage, colour and product warranty; device OS/battery/identifiers remain staff-only.

Customer requests submit to the backend with server-selected prices; optional receipt evidence is private and subject to review. No gateway. Full payment is required before releasing goods. Unpaid invoices do not reserve or deduct stock. Sample catalogue records are removed; only published database products appear.

Employee payroll profiles are linked to worker accounts; no separate employee identity is created. Salary records track monthly rates/payments, not statutory payroll. Outbox events are durable, but cloud synchronization between separate installations is not implemented. A local host/DB can operate through its LAN without internet; a cloud-only installation cannot do that during an outage.

## Brand Commitments

Dences Computers & Mobile. Supplied angular white logo, General Sans, neutral palette, shared customer/staff design. Smooth restrained motion and reduced-motion support. The supplied address is 201 / A Bandaranayake Mawatha, Ratnapura, Rathnapura 70000.

## Evidence on Hand

The original Figma commerce screens and branding informed the storefront. The user supplied the shop address and updated permissions. Shop phone, actual products/prices/photos and final business policies still need owner entry. Never invent them.

Admin Statistics provides shop-specific day/week/month sales and finance summaries, income/expense bar charts, best-selling item rankings with category/model filters, low-stock sellers and available items without sales. Paid bills alone contribute revenue; stock costs, expenses and salary payments determine recorded profit. Periods use Sri Lanka time.

Admin System activity includes a confirmed, permanent business-data reset across all shops. It keeps staff/auth accounts, shop settings, receipt sequences and audit history, and records the reset. Reset retries cannot erase data added afterward.

## Product Principles

Separate physical shops' stock. Save money and stock atomically. Keep receipt numbers and original issued snapshots stable. Owner/admin corrections retain immutable bill revisions and before/after System activity records. Verified paid-stock allocations support transactional device/quantity corrections; changed paid totals require human payment/refund verification. Expenses and salary payments can be corrected with a reason and stale-version checks. Make unpaid/verified/fulfilled states explicit. Do not send hidden costs to unauthorized users. Protect private evidence. No operational decisions from browser-only state.

## Open Decisions

Phone number, hosting, production catalogue, delivery terms, refund/consignment policies and the distributed offline authority pilot remain open. Production needs real printer/scanner validation, HTTPS, private evidence malware/retention controls and backup/restore testing.

## Repository Layout

frontend/ owns web routes/UI. backend/ owns services, schema, SQL migrations and tests. Root DESIGN.md is canonical. Architecture, diagrams and current verification are in docs/.
