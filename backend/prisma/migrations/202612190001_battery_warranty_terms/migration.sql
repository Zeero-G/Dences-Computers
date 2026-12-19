-- A bill-line snapshot; old receipts retain their saved terms and blank battery coverage.
ALTER TABLE "SaleLine" ADD COLUMN "batteryWarranty" TEXT NOT NULL DEFAULT '';

-- Owner-supplied terms apply to future invoices in all existing shops.
INSERT INTO "AuditEvent" (id,"actorId",action,"entityId",details,"createdAt")
SELECT 'terms-update-202612190001:' || id, 'system:migration', 'BILL_TERMS_UPDATED', id,
 jsonb_build_object('before',"billTerms",'after',$terms$This invoice is generated with the understanding and their full agreement to the following.

* Customer has inspected, checked and found the product in good condition. No refund and/or exchange is allowed.
* The sale-person has upon request shown and explained the features of the product and pointed out defects and limitation, if any.
* No warranty is provided for display, touch , physical damage, water damage, or lightning strikes.
* No items will be accepted for return without presenting the original receipt & Products are sold with the warranties that are granted by the manufacturer, or local distributor.
* Details on product warranty are available on manufacturer's website or the produc's warranty guide found on the product packaging.$terms$,'reason','Owner supplied invoice terms'), CURRENT_TIMESTAMP
FROM "Shop" WHERE "billTerms" IS DISTINCT FROM $terms$This invoice is generated with the understanding and their full agreement to the following.

* Customer has inspected, checked and found the product in good condition. No refund and/or exchange is allowed.
* The sale-person has upon request shown and explained the features of the product and pointed out defects and limitation, if any.
* No warranty is provided for display, touch , physical damage, water damage, or lightning strikes.
* No items will be accepted for return without presenting the original receipt & Products are sold with the warranties that are granted by the manufacturer, or local distributor.
* Details on product warranty are available on manufacturer's website or the produc's warranty guide found on the product packaging.$terms$;
UPDATE "Shop" SET "billTerms"=$terms$This invoice is generated with the understanding and their full agreement to the following.

* Customer has inspected, checked and found the product in good condition. No refund and/or exchange is allowed.
* The sale-person has upon request shown and explained the features of the product and pointed out defects and limitation, if any.
* No warranty is provided for display, touch , physical damage, water damage, or lightning strikes.
* No items will be accepted for return without presenting the original receipt & Products are sold with the warranties that are granted by the manufacturer, or local distributor.
* Details on product warranty are available on manufacturer's website or the produc's warranty guide found on the product packaging.$terms$;
