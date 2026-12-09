# Device receiving, bills and QR stickers

## Accounts and salaries

A worker account **is** an employee. Create it in Team with the Employee role and an assigned shop. A salary profile is created automatically, initially at zero. In Money & salaries, select that employee account and save its monthly salary; there is no separate person-entry flow. Earlier standalone salary records are preserved and can be linked explicitly using the optional earlier-record selector. A configured profile or one with payment history cannot be silently replaced. Owner/admin accounts are not employee payroll entries.

## Add and receive items

Owner/admin: Inventory → Add product. Search a model, select item type, storage, colour and condition, and set its selling price. Manufacturer colour/storage suggestions support manual alternatives. Each model/storage/colour/condition option keeps its own stock and price.

Warranty is **not entered during inventory creation, receiving or device editing**. Receiving asks for quantity and purchase cost; importer/supplier details are no longer requested. Existing references remain retained in historical records.

Each serialized phone requires a 15-digit IMEI, with optional second IMEI. A separate serial is not required or shown for phones; the backend uses the IMEI for its internal serial identifier. Other serialized devices still require a serial. Enter actual OS version and optional battery health (0–100); blank means unknown. Device version/health/IMEIs stay private to staff. Existing records are retained without guessing missing IMEIs.

## Warranty and payment at sale

Each billing line requires an explicit warranty entry. Shop settings lets the owner set standard new-phone and accessory warranty text, which is suggested when those items enter a bill. Used phones have their warranty chosen per sale. No period is invented by default. Changing a line's warranty does not edit inventory. New bills snapshot the agreed warranty and current terms; stock allocation never substitutes old inventory/device warranty metadata.

Cash and card need no trace number. Only bank transfer requires a reference when payment is recorded. Unpaid invoices do not deduct stock; their transfer reference can be entered when payment is taken.

The bill aligns a larger logo and shop name, removes internal item IDs, shows phone IMEIs rather than serials, includes terms and conditions and puts signatures at the bottom. **Download clean PDF** produces an authenticated A4 PDF without browser URLs/page headers. Browser Print still requires **Headers and footers off** in the print dialog; a website cannot reliably change that browser setting. Shop settings edits future bill terms and defaults. Old issued financial/warranty snapshots remain retained; older bills without a terms snapshot display the standard informational terms.

The default terms cover invoice/IMEI retention, stated warranty coverage, collection checks and data backup. They do not introduce a fixed return window, blanket no-refund policy or waiver of consumer rights. References used when drafting: [CAA consumer guidance](https://www.caa.gov.lk/web/images/pdf/publication/a_guide_to_consumer_protection_eng.pdf), [Consumer Affairs Authority Act](https://www.caa.gov.lk/web/images/Act/CAA_Act_E.pdf). Owner can replace the text with the shop's actual approved terms.

## Sticker formats

Phone stickers show shop name, model, storage, OS, condition, colour, battery health, IMEI/second IMEI and QR. They print **no human-readable stock ID, serial, warranty or System line**. The QR still encodes the stable internal stock ID needed by Billing.

Accessory stickers contain **only shop name, product name and QR**. Quantity accessories use a reusable product QR, rather than pretending every accessory is serialized.

- Phones: **62 × 42 mm**, 3 columns × 5 rows, 15 per A4 page.
- Accessories: **45 × 24 mm**, 4 columns × 10 rows, 40 per A4 page.
- Both use 2 mm gaps and 10 mm top/left PDF margins. Mixed types begin separate pages.

Use blank adhesive A4 sheets, or pre-cut stock matching these exact dimensions. Print A4 portrait at **Actual size / 100%**, without fit-to-page. Test plain-paper alignment first. Physical printer/adhesive alignment is not verified.

Open All available device stickers, a variant's QR stickers, an individual device sticker, or Stickers from last receiving. Download A4 PDF or print the sheet. Batches have at most 500 eligible records. Phone lists include serialized units; quantity accessories are opened through the product's QR stickers link.

## Avoid repeat labels

Normal batches exclude records marked printed. After a successful physical print, choose **Mark these stickers printed** and confirm. Downloading a PDF or closing/cancelling a print dialog does not mark anything: a browser cannot confirm that paper actually printed.

For a replacement label, deliberately enable **Include already printed stickers (reprint)**. Printed records trigger a reprint confirmation, and marking a duplicate without explicit reprint is rejected server-side. Print marks/reprints are audited. Marking a batch returns the list to its first remaining page to avoid skipping unprinted items. Labels printed before this feature have no historical print mark; staff can mark them after checking. Quantity-product labels have a product-level mark, so reuse/restocking labels requires the explicit reprint option.

Use a **2D QR-capable USB/Bluetooth keyboard scanner**. Scanning a phone QR into Billing identifies one exact device. A 1D-only barcode scanner cannot read QR. Existing Code 128 endpoints remain for old integrations.

## Inventory layout

Only items with grouped model options appear in the model → storage → colour tree. Standalone items stay in the always-visible Detailed product table and photo uploads section. That table has no tree or collapsed device lists; available device details and editing remain accessible. Search covers names, options, QR IDs and IMEIs. Deleted items is at the bottom, after the detailed table.

## Inventory deletion

Owner/admin can Delete item in the tree or detailed table. It removes only that option from active inventory, website and new billing, preserving stock, costs, QR IDs and transactions. Deleted items → Restore item brings it back unpublished. Workers cannot delete/restore or view deleted records. Existing unpaid bills cannot take payment for deleted products until restored.
