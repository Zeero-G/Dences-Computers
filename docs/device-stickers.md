# Device receiving, bills and QR stickers

## Accounts and salaries

A worker account **is** an employee. Create it in Team with the Employee role and an assigned shop. A salary profile is created automatically, initially at zero. In Money & salaries, select that employee account and save its monthly salary; there is no separate person-entry flow. Earlier standalone salary records are preserved and can be linked explicitly using the optional earlier-record selector. A configured profile or one with payment history cannot be silently replaced. Owner/admin accounts are not employee payroll entries.

## Add and receive items

Owner/admin: Inventory → Add product. Search a model, select item type, storage, colour and condition, without entering a selling price. Manufacturer colour/storage suggestions support manual alternatives. Each model/storage/colour/condition option keeps its own stock. Enter selling prices during receiving, individually per serialized device or per item for quantity stock.

Warranty is **not entered during inventory creation, receiving or device editing**. Receiving asks for quantity, purchase cost and selling price; importer/supplier details are no longer requested. Existing references remain retained in historical records.

Each serialized phone requires a 15-digit IMEI, with optional second IMEI. A separate serial is not required or shown for phones; the backend uses the IMEI for its internal serial identifier. Other serialized devices still require a serial. Enter actual OS version and optional battery health (0–100); blank means unknown. Device version/health/IMEIs stay private to staff. Existing records are retained without guessing missing IMEIs.

## Warranty and payment at sale

Each billing line requires an explicit warranty entry. Shop settings lets the owner set standard new-phone and accessory warranty text, which is suggested when those items enter a bill. Used phones have their warranty chosen per sale. No period is invented by default. Changing a line's warranty does not edit inventory. New bills snapshot the agreed warranty and current terms; stock allocation never substitutes old inventory/device warranty metadata.

Cash and card need no trace number. Only bank transfer requires a reference when payment is recorded. Unpaid invoices do not deduct stock; their transfer reference can be entered when payment is taken.

The bill aligns a larger logo and shop name, removes internal item IDs, shows phone IMEIs rather than serials, includes terms and conditions and puts signatures at the bottom. **Print / save PDF** uses the original bill layout, with a larger brand header and an explicit **Invoice No.** label. Its zero-margin A4 print page removes space for browser date/URL headers and footers; retain the document’s default page margins in the print dialog. The bill’s shop header, terms and signatures are preserved. Shop settings edits future bill terms and defaults. Old issued financial/warranty snapshots remain retained; older bills without a terms snapshot display the standard informational terms.

The default terms cover invoice/IMEI retention, stated warranty coverage, collection checks and data backup. They do not introduce a fixed return window, blanket no-refund policy or waiver of consumer rights. References used when drafting: [CAA consumer guidance](https://www.caa.gov.lk/web/images/pdf/publication/a_guide_to_consumer_protection_eng.pdf), [Consumer Affairs Authority Act](https://www.caa.gov.lk/web/images/Act/CAA_Act_E.pdf). Owner can replace the text with the shop's actual approved terms.

## Sticker formats

Phone stickers show shop name, model, storage, OS, condition, colour, battery health, IMEI/second IMEI and QR. They print **no human-readable stock ID, serial, warranty or System line**. The QR still encodes the stable internal stock ID needed by Billing.

Accessory stickers contain **only shop name, product name and QR**. Quantity accessories use a reusable product QR, rather than pretending every accessory is serialized.

- All stickers: **40 mm wide × 46 mm high**, on roll stock.
- One sticker per printed page and per PDF page, including mixed phone/accessory batches.
- Zero page margins; label content has a 3 mm inset to protect the edges. All text is bold. The original side-by-side layout places details on the left and an 18 mm QR on the right, with IMEIs below. Accessory QR is 22 mm.

Select **40 × 46 mm** roll media in the label printer driver, portrait, zero margins, at **Actual size / 100%**, without fit-to-page. Configure gap/black-mark detection for the actual roll in the printer driver; the application does not invent a gap size. Test one label before printing a batch. Physical printer calibration and alignment still need checking on the actual printer.

Open All available device stickers, a variant's QR stickers, an individual device sticker, or Stickers from last receiving. Open the print-ready PDF or download the roll PDF. Text and QR codes are vector graphics, avoiding softened screenshots or scaled bitmap QR images. Print from the PDF viewer at Actual size / 100%; the page is already 40 × 46 mm. Batches have at most 500 eligible records. Phone lists include serialized units; quantity accessories are opened through the product's QR stickers link.

## Avoid repeat labels

Normal batches exclude records marked printed. After a successful physical print, choose **Mark these stickers printed** and confirm. Downloading a PDF or closing/cancelling a print dialog does not mark anything: a browser cannot confirm that paper actually printed.

For a replacement label, deliberately enable **Include already printed stickers (reprint)**. Printed records trigger a reprint confirmation, and marking a duplicate without explicit reprint is rejected server-side. Print marks/reprints are audited. Marking a batch returns the list to its first remaining batch to avoid skipping unprinted items. Labels printed before this feature have no historical print mark; staff can mark them after checking. Quantity-product labels have a product-level mark, so reuse/restocking labels requires the explicit reprint option.

Use a **2D QR-capable USB/Bluetooth keyboard scanner**. Scanning a phone QR into Billing identifies one exact device. A 1D-only barcode scanner cannot read QR. Existing Code 128 endpoints remain for old integrations.

## Inventory layout

All variants appear in one flat stock overview with available counts and in-stock/low-stock/out-of-stock filters. Product actions and device details expand on demand. Selling-price ranges reflect available devices. Search covers names, options, QR IDs and IMEIs. Deleted items remains at the bottom.

## Inventory deletion

Owner/admin can Delete item under Manage product in the stock overview. It removes only that option from active inventory, website and new billing, preserving stock, costs, QR IDs and transactions. Deleted items → Restore item brings it back unpublished. Workers cannot delete/restore or view deleted records. Existing unpaid bills cannot take payment for deleted products until restored.


## Honeywell Xenon 1900

The Xenon 1900 supports the app’s QR labels and Code 128 stock IDs. Use **USB Keyboard (PC)** mode, then **Add CR Suffix All Symbologies** so a scan sends Enter. Keep extra prefixes/Code ID output off and use the keyboard country layout matching the computer. These settings are in Honeywell’s [Xenon 1900/1902 User’s Guide](https://www.honeywellmanual.com/pdf/honeywell-xenon-1900%20manual.pdf), sections 2-4, 2-18 and 5-3. USB Serial/COM and HID POS modes are not the browser keyboard-input workflow.

Open Billing: its scan field receives focus. Scan the Dences QR/barcode, or a recorded device IMEI, second IMEI or serial. IMEI/serial scans resolve to the device’s internal QR ID and use its saved selling price. Pressing Enter submits the input’s current value once, adds the matching device to the bill and displays the last scanned code and result. After every attempt the field clears and is ready for the next scan, including unknown codes, so consecutive scans cannot concatenate after a failed lookup. The Add item button remains available for scanners without an Enter suffix. Unknown codes are rejected; ambiguous identifiers ask for the unique Dences QR. Use each item’s own label; manufacturer retail barcodes must already match a recorded stock identifier to resolve. After editing another field, click the scan field before scanning again.

Software tests cover keyboard input, trailing CR/LF, exact device/pricing resolution and ambiguous identifiers. Physical Xenon 1900 scans and printer alignment still need testing on the actual hardware.


## Word printing

Use **Download Word labels** for a native `.docx` file instead of importing a PDF into Word. Each page is 40 × 46 mm with 3 mm margins, editable bold Arial text, a centered device name, the side-by-side details/QR layout and high-resolution QR images. Set the same roll paper size and Actual size / 100% in Word and the printer driver. The device name is also centered in the browser preview and PDF. Exporting Word labels does not mark them printed; use the existing explicit print-mark action after successful physical printing.
