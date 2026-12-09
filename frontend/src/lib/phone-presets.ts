import { phoneColors } from "./phone-colors.ts";
// Reference suggestions only: these never create stock, prices, warranties or listings.
// Manufacturer sources and scope are recorded in docs/phone-presets.md.
export const phonePresetsCheckedOn = "2026-12-09";
export type PhoneBrand = "Apple" | "Samsung" | "Xiaomi";
export type PhonePreset = {
  brand: PhoneBrand;
  model: string;
  storages: string[];
  source: string;
  colors?: string[];
};
const appleSource = "https://support.apple.com/en-us/108044";
const apple = (model: string, storages: string[]): PhonePreset => ({
  brand: "Apple",
  model,
  storages,
  source: appleSource,
});
const samsung = (
  model: string,
  storages: string[],
  source: string,
): PhonePreset => ({ brand: "Samsung", model, storages, source });
const xiaomi = (
  model: string,
  storages: string[],
  slug: string,
): PhonePreset => ({
  brand: "Xiaomi",
  model,
  storages,
  source: `https://www.mi.com/global/product/${slug}/specs/`,
});
const s26 = "https://www.samsung.com/us/smartphones/galaxy-s26/";
const aSeries = "https://www.samsung.com/us/support/answer/ANS10010489/";
const foldables =
  "https://news.samsung.com/global/samsung-galaxy-z-fold8-ultra-fold8-and-flip8foldables-perfected-for-every-way-of-living";
export const phonePresets: PhonePreset[] = [
  apple("iPhone 18 Pro", ["256 GB", "512 GB", "1 TB", "2 TB"]),
  apple("iPhone 18 Pro Max", ["256 GB", "512 GB", "1 TB", "2 TB"]),
  apple("iPhone Duo", ["256 GB", "512 GB", "1 TB", "2 TB"]),
  apple("iPhone 17e", ["256 GB", "512 GB"]),
  apple("iPhone 17", ["256 GB", "512 GB"]),
  apple("iPhone 17 Pro", ["256 GB", "512 GB", "1 TB"]),
  apple("iPhone 17 Pro Max", ["256 GB", "512 GB", "1 TB", "2 TB"]),
  apple("iPhone Air", ["256 GB", "512 GB", "1 TB"]),
  apple("iPhone 16e", ["128 GB", "256 GB", "512 GB"]),
  apple("iPhone 16", ["128 GB", "256 GB", "512 GB"]),
  apple("iPhone 16 Plus", ["128 GB", "256 GB", "512 GB"]),
  apple("iPhone 16 Pro", ["128 GB", "256 GB", "512 GB", "1 TB"]),
  apple("iPhone 16 Pro Max", ["256 GB", "512 GB", "1 TB"]),
  apple("iPhone 15", ["128 GB", "256 GB", "512 GB"]),
  apple("iPhone 15 Plus", ["128 GB", "256 GB", "512 GB"]),
  apple("iPhone 15 Pro", ["128 GB", "256 GB", "512 GB", "1 TB"]),
  apple("iPhone 15 Pro Max", ["256 GB", "512 GB", "1 TB"]),
  apple("iPhone 14", ["128 GB", "256 GB", "512 GB"]),
  apple("iPhone 14 Plus", ["128 GB", "256 GB", "512 GB"]),
  apple("iPhone 14 Pro", ["128 GB", "256 GB", "512 GB", "1 TB"]),
  apple("iPhone 14 Pro Max", ["128 GB", "256 GB", "512 GB", "1 TB"]),
  apple("iPhone 13", ["128 GB", "256 GB", "512 GB"]),
  apple("iPhone 13 mini", ["128 GB", "256 GB", "512 GB"]),
  apple("iPhone 13 Pro", ["128 GB", "256 GB", "512 GB", "1 TB"]),
  apple("iPhone 13 Pro Max", ["128 GB", "256 GB", "512 GB", "1 TB"]),
  apple("iPhone 12", ["64 GB", "128 GB", "256 GB"]),
  apple("iPhone 12 mini", ["64 GB", "128 GB", "256 GB"]),
  apple("iPhone 12 Pro", ["128 GB", "256 GB", "512 GB"]),
  apple("iPhone 12 Pro Max", ["128 GB", "256 GB", "512 GB"]),
  apple("iPhone 11 Pro", ["64 GB", "256 GB", "512 GB"]),
  apple("iPhone 11 Pro Max", ["64 GB", "256 GB", "512 GB"]),
  apple("iPhone SE (3rd generation)", ["64 GB", "128 GB", "256 GB"]),
  samsung("Galaxy S26", ["256 GB", "512 GB"], s26),
  samsung("Galaxy S26+", ["256 GB", "512 GB"], s26),
  samsung(
    "Galaxy S26 Ultra",
    ["256 GB", "512 GB", "1 TB"],
    "https://www.samsung.com/us/smartphones/galaxy-s26-ultra/",
  ),
  samsung("Galaxy Z Fold8 Ultra", ["256 GB", "512 GB", "1 TB"], foldables),
  samsung("Galaxy Z Fold8", ["256 GB", "512 GB", "1 TB"], foldables),
  samsung("Galaxy Z Flip8", ["256 GB", "512 GB"], foldables),
  samsung("Galaxy A57 5G", ["128 GB", "256 GB"], aSeries),
  samsung("Galaxy A37 5G", ["128 GB", "256 GB"], aSeries),
  samsung("Galaxy A27 5G", ["128 GB"], aSeries),
  samsung("Galaxy A17 5G", ["128 GB"], aSeries),
  xiaomi("Xiaomi 17", ["256 GB", "512 GB"], "xiaomi-17"),
  xiaomi("Xiaomi 17 Ultra", ["512 GB", "1 TB"], "xiaomi-17-ultra"),
  xiaomi("Xiaomi 17T", ["256 GB", "512 GB"], "xiaomi-17t"),
  xiaomi("Xiaomi 17T Pro", ["256 GB", "512 GB", "1 TB"], "xiaomi-17t-pro"),
  xiaomi("Redmi Note 17", ["128 GB", "256 GB"], "redmi-note-17"),
  xiaomi("Redmi Note 15", ["128 GB", "256 GB", "512 GB"], "redmi-note-15"),
  xiaomi(
    "Redmi Note 15 5G",
    ["128 GB", "256 GB", "512 GB"],
    "redmi-note-15-5g",
  ),
  xiaomi("Redmi Note 15 Pro 5G", ["256 GB", "512 GB"], "redmi-note-15-pro-5g"),
  xiaomi(
    "Redmi Note 15 Pro+ 5G",
    ["256 GB", "512 GB"],
    "redmi-note-15-pro-plus-5g",
  ),
  xiaomi("Redmi 15", ["128 GB", "256 GB"], "redmi-15"),
].map((preset) => ({ ...preset, colors: phoneColors[preset.model] ?? [] }));
export const commonPhoneStorages = [
  "32 GB",
  "64 GB",
  "128 GB",
  "256 GB",
  "512 GB",
  "1 TB",
  "2 TB",
];
export function findPhonePreset(model: string, brand?: string) {
  const normalize = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
  return phonePresets.find(
    (p) =>
      normalize(p.model) === normalize(model) &&
      (!brand || normalize(p.brand) === normalize(brand)),
  );
}
