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

Owner/admin create/edit catalogue items, receive costed quantity or serialized stock, generate barcode labels and view costs/profit. Workers see selling prices and can adjust sale prices, bill and record verified payments, but cannot edit inventory or see acquisition costs. APIs enforce roles and shop scope.

Customer requests submit to the backend with server-selected prices; optional receipt evidence is private and subject to review. No gateway. Full payment is required before releasing goods. Unpaid invoices do not reserve or deduct stock. Sample catalogue records are removed; only published database products appear.

Salary records track monthly rates/payments, not statutory payroll. Outbox events are durable, but cloud synchronization between separate installations is not implemented. A local host/DB can operate through its LAN without internet; a cloud-only installation cannot do that during an outage.

## Brand Commitments

Dences Computers & Mobile. Supplied angular white logo, General Sans, neutral palette, shared customer/staff design. Smooth restrained motion and reduced-motion support. The supplied address is 201 / A Bandaranayake Mawatha, Ratnapura, Rathnapura 70000.

## Evidence on Hand

The original Figma commerce screens and branding informed the storefront. The user supplied the shop address and updated permissions. Shop phone, actual products/prices/photos and final business policies still need owner entry. Never invent them.

## Product Principles

Separate physical shops' stock. Save money and stock atomically. Keep receipt numbers and issued snapshots stable. Make unpaid/verified/fulfilled states explicit. Do not send hidden costs to unauthorized users. Protect private evidence. No operational decisions from browser-only state.

## Open Decisions

Phone number, hosting, production catalogue, delivery terms, refund/consignment policies and the distributed offline authority pilot remain open. Production needs real printer/scanner validation, HTTPS, private evidence malware/retention controls and backup/restore testing.

## Repository Layout

frontend/ owns web routes/UI. backend/ owns services, schema, SQL migrations and tests. Root DESIGN.md is canonical. Architecture, diagrams and current verification are in docs/.
