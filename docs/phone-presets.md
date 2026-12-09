# Phone model and storage suggestions

Checked against manufacturer references on 9 December 2026. These are staff product-entry suggestions, not a seeded public catalogue, a warranty/availability claim or a complete worldwide model database.

## Use

In **Inventory → Add product**, use **Start with a phone model**:

1. Choose Apple, Samsung or Xiaomi.
2. Choose the model. The form fills product name, brand, model group and Phones category, and selects serial/IMEI tracking for the new phone.
3. Choose/type Storage in its normal editable field; a model-specific datalist suggests capacities. Enter the actual colour, condition, price and other details yourself.
4. Save and receive real stock as usual. Suggestions do not create products until you save, and never set quantities or prices.

For another variant of a saved model, use **Add option**. Its storage suggestions follow that model. Existing-product editing does not show the preset autofill control, preventing it from replacing identity fields. All original form fields remain editable subject to existing stock/role rules. Models missing from the picker and regional storage options can be typed manually. A saved custom model remains available in the existing model-group datalist.

Scope: iPhone 11 Pro–18 Pro families, Air, Duo and SE 3 for used/current stock; current Galaxy S26, Fold8/Flip8 and selected A-series; Xiaomi 17/17T and selected Redmi models. Manufacturer pages differ by region; these global/US reference capacities are suggestions, not a restriction on imported stock. Storage means internal capacity, not RAM, virtual memory or microSD expansion. No speculative models or bank/shop/policy data are populated.

## Reference sources

The source URL for each model is retained in `frontend/src/lib/phone-presets.ts`, alongside the checked date. Recheck before updating this reference list; the runtime does not scrape manufacturers or require an external service.

- [Apple model identification and capacities](https://support.apple.com/en-us/108044)
- [Apple iPhone 18 Pro specifications](https://www.apple.com/iphone-18-pro/specs/)
- [Samsung S26 and S26+ capacities](https://www.samsung.com/us/smartphones/galaxy-s26/)
- [Samsung S26 Ultra capacities](https://www.samsung.com/us/smartphones/galaxy-s26-ultra/)
- [Samsung current A-series reference](https://www.samsung.com/us/support/answer/ANS10010489/)
- [Samsung Fold8/Flip8 specification tables](https://news.samsung.com/global/samsung-galaxy-z-fold8-ultra-fold8-and-flip8foldables-perfected-for-every-way-of-living)
- [Xiaomi 17 specifications](https://www.mi.com/global/product/xiaomi-17/specs/)
- [Xiaomi 17 Ultra specifications](https://www.mi.com/global/product/xiaomi-17-ultra/specs/)
- [Xiaomi 17T specifications](https://www.mi.com/global/product/xiaomi-17t/specs/)
- [Xiaomi 17T Pro specifications](https://www.mi.com/global/product/xiaomi-17t-pro/specs/)
- [Redmi Note 17 specifications](https://www.mi.com/global/product/redmi-note-17/specs/)
- [Redmi Note 15 specifications](https://www.mi.com/global/product/redmi-note-15/specs/)
- [Redmi Note 15 5G specifications](https://www.mi.com/global/product/redmi-note-15-5g/specs/)
- [Redmi Note 15 Pro 5G specifications](https://www.mi.com/global/product/redmi-note-15-pro-5g/specs/)
- [Redmi Note 15 Pro+ 5G specifications](https://www.mi.com/global/product/redmi-note-15-pro-plus-5g/specs/)
- [Redmi 15 specifications](https://www.mi.com/global/product/redmi-15/specs/)

## Model-specific colours

The searchable model field and colour selector use manufacturer colour names, with a manual fallback. Storage suggestions remain editable. Verified colour references use the Apple identification page above, the Samsung S26/Fold8 pages above and each Xiaomi model's specification page above. Regional colours can differ; the suggestions do not imply the shop stocks them.

Additional Samsung colour references:

- [Galaxy A57 5G](https://www.samsung.com/us/smartphones/galaxy-a57-5g/)
- [Galaxy A37 5G](https://www.samsung.com/us/smartphones/galaxy-a37-5g/)
- [Galaxy A17 5G](https://www.samsung.com/us/smartphones/galaxy-a17-5g/)
- [Galaxy A27 5G: Black / Blue / Light Pink](https://www.samsung.com/uk/smartphones/galaxy-a/galaxy-a27-5g-black-256gb-sm-a276bzkceub/)
- [Galaxy A27 5G: Light Green](https://www.samsung.com/africa_en/business/smartphones/galaxy-a/galaxy-a27-5g-light-green-128gb-sm-a276blgiafb/)

See [device receiving and QR stickers](device-stickers.md) for individual phone details and printing.
