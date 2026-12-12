# Connected shop-management increment — 9 December 2026

The user authorized backend implementation and changed catalogue permissions: workers can bill using selling prices; owner/admin alone add/edit products, receive stock, generate labels and view costs/financial records. Admin is Malan, with business visibility plus account/system controls. Owner has business administration without the admin-only activity screen or creation of owner/admin accounts. These directions supersede earlier worker-catalogue-edit proposals.

## Implemented

- Next.js API handlers connected to PostgreSQL through modular backend services and Prisma.
- Better Auth email/password sessions, no public registration, role/shop checks, account disabling/revocation, password change and one-time admin bootstrap.
- Two empty shops, with the supplied address: 201 / A Bandaranayake Mawatha, Ratnapura, Rathnapura 70000. Phone was not supplied; settings expose it for entry. No fictional number is used.
- Real published catalogue with empty/error/loading states. All old sample product records and demo submission copy removed. Storefront hero photos remain category illustrations, not product listings.
- Product/category/condition/specification/warranty editing without an initial selling price; PNG/JPEG/WebP photo upload; recoverable item deletion and owner/admin restoration. Deleted items are excluded from active inventory, website requests and billing; stock and transaction history are retained. Restoring leaves the item unpublished.
- Shop-specific quantity stock and serial/IMEI stock; supplier/bill references, costed receiving, low-stock indicators, movement/audit records.
- Unique QR device stickers, 40 × 46 mm roll format, one sticker per page for both phones and accessories, protected batch/PDF export (up to 500 per batch), per-product and last-receiving filters. Existing Code 128 API remains for compatibility. Keyboard scanner entry accepts the exact same stock ID; use a 2D QR reader.
- Searchable manufacturer phone presets, model-specific colour selection with manual fallback, flat variant stock overview with stock filters and per-device OS/battery entry/editing. Physical identifiers stay immutable; sold-device details cannot be edited. Phone customer listings omit staff device details and free-form technical specs.
- Selling prices entered during receiving, individually per serialized device (with legacy prices preserved) or per item for quantity stock. Inventory shows available-device price ranges; billing requires an individual device and snapshots its price. Public listings and requests use the lowest available device price without exposing device metadata.
- Workspace section and shop in the URL survive refresh and browser back/forward navigation.
- Selling-price adjustments by workers, cash/card/transfer references, paid and unpaid bills, immutable receipt snapshots, print/PDF with logo/address/phone, quantities, signatures and payment status.
- Transactional FIFO quantity costing and exact serialized unit costing; duplicate-operation validation and oversell protection.
- Customer order/quotation/contact submissions with server-selected prices and private optional receipt evidence. Review queue, linked paid-bill requirement, preparation/dispatch/completion statuses.
- Worker-linked employee profiles, configured monthly salaries, one payment per employee/month, payment history, expenses and daily/weekly/monthly/yearly/all-time recorded-profit summaries.
- Durable audit and outbox records. Admin activity view; owners can manage workers; admin can create owner/admin accounts.
- Both dependency roots, database integration/HTTP tests, updated Docker configurations and fail-closed CI gates.

## Deliberate limits

There is no gateway or bank API. Staff must check the real payment; a receipt file is not proof. Unpaid invoices neither reserve stock nor allow goods to leave. The app records payments; it does not move money.

Salary management tracks employee rates and monthly payments. It does not calculate statutory deductions, attendance, overtime, advances or split monthly payments. Business reports are based on recorded bills/expenses/salaries, not a complete accounting ledger. Returns/refunds/exchanges, consignments, supplier debt settlement, cash-shift reconciliation and multi-shop combined financial exports remain later business modules from the broader plan.

Private attachments and product photos are currently in PostgreSQL. Evidence has type/size/signature checks, authenticated access and attachment download, but no malware scanning or retention automation. Add those before external production use. Product images are public only while the associated item is published. The planned S3-compatible storage boundary can replace byte storage later.

The application can run on a shop PC and continue LAN billing without internet while PostgreSQL and the host remain available. It is not a browser-only offline app. Outbox events are persisted but not delivered to another installation. Cloud/shop replication, acknowledgement, authority failover, conflict recovery and time-limited offline authorization still need the planned pilot. Do not run independent writable copies against the same stock.

Real label scanner and receipt-printer checks, responsive screenshots at the requested device widths, malware handling, restore/recovery, hosting and HTTPS are rollout tasks. Browser sign-in/inventory rendered successfully at the available viewport; viewport resizing failed in the tool. No physical printing or production deployment is claimed.

Current billing refinement: warranty is required on sale lines and not entered in inventory; cash/card omit trace references, transfers require them on payment. Clean bill PDFs include logo, terms and bottom signatures without browser chrome. Phone stickers omit serial/warranty/visible ID; accessory stickers contain only name/shop/QR. Explicit audited print marks skip completed labels; intentional reprints remain possible. Earlier payroll profiles can be explicitly linked to worker accounts without dropping their payments. See [current usage](device-stickers.md).


## Admin maintenance and bill printing

System activity includes an admin-only **Clear business data** control. The admin must type `CLEAR BUSINESS DATA`. It permanently removes products/photos, stock, bills, requests/private uploads, expenses, salary payments and payroll profiles across all shops in one transaction. Accounts/authentication, shop settings, receipt sequences and prior audit entries remain. The reset adds an audit entry and shop outbox reset markers; retrying the same operation does not clear newly added records. Rollback tests use their own isolated database, never the live local database.

Bills use the original on-screen layout for **Print / save PDF**. A named zero-margin A4 print page suppresses the browser-added date/URL header/footer while keeping the bill's logo, shop information, terms and signatures. The separate hand-positioned PDF download is removed from the bill controls; its API remains for existing integrations.
