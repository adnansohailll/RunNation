import { IconBackpack, IconBib, IconGrid, IconPackage, IconShirt, IconShoe, IconWatch } from "./icons.jsx";

/* What can be listed on the Exchange. `key` matches exchange_listings.category;
   the hints fill the listing form's placeholders for that kind of item. */
export const CATEGORIES = [
  { key: "shoes",   label: "Shoes",          short: "Shoes",    accent: "flame",  icon: IconShoe,     titleHint: "e.g. Nike Pegasus 40, worn twice",    sizeHint: "e.g. US 9.5" },
  { key: "bib",     label: "Race bibs",      short: "Race bib", accent: "pink",   icon: IconBib,      titleHint: "e.g. Brooklyn Half bib, May 16",       sizeHint: "e.g. Corral C" },
  { key: "apparel", label: "Apparel",        short: "Apparel",  accent: "blue",   icon: IconShirt,    titleHint: "e.g. Half-zip running top, tags on",  sizeHint: "e.g. M" },
  { key: "tech",    label: "Watches & tech", short: "Tech",     accent: "violet", icon: IconWatch,    titleHint: "e.g. GPS running watch, 2 years old", sizeHint: "e.g. 42 mm" },
  { key: "gear",    label: "Gear",           short: "Gear",     accent: "mint",   icon: IconBackpack, titleHint: "e.g. Hydration vest, 5 L",            sizeHint: "e.g. S/M" },
  { key: "other",   label: "Other",          short: "Other",    accent: "flame",  icon: IconPackage,  titleHint: "e.g. Foam roller",                    sizeHint: "" },
];

/* The "everything" tile in the category row. */
export const ALL_CATEGORIES = { key: "all", label: "All items", accent: "violet", icon: IconGrid };

export const categoryFor = (key) => CATEGORIES.find((c) => c.key === key) ?? CATEGORIES[CATEGORIES.length - 1];

export const CONDITIONS = [
  { key: "new",      label: "New",        hint: "Never used, tags or box on" },
  { key: "like_new", label: "Like new",   hint: "Used once or twice" },
  { key: "good",     label: "Good",       hint: "Some wear, plenty of life left" },
  { key: "fair",     label: "Well loved", hint: "Clearly used, still does the job" },
];

export const conditionLabel = (key) => CONDITIONS.find((c) => c.key === key)?.label ?? key;

export const MAX_PHOTOS = 6;

/* Names are optional on accounts, so fall back to something friendly. */
export const displayName = (name) => String(name || "").trim() || "A runner";
export const firstName = (name) => displayName(name).split(/\s+/)[0];

export const placeLabel = (l) => [l.city, l.state].filter(Boolean).join(", ");

/* "just now", "12m ago", "5h ago", "3d ago", then a date. */
export const timeAgo = (iso) => {
  const seconds = (Date.now() - new Date(iso).getTime()) / 1000;
  if (seconds < 60) return "just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 7 * 86400) return `${Math.floor(seconds / 86400)}d ago`;
  const date = new Date(iso);
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(date.getFullYear() !== new Date().getFullYear() && { year: "numeric" }),
  });
};

/* What an offer puts up, as one line: "Trail shoes + $20 gift card". */
export const offerSummary = (offer) =>
  [offer.offered_listing?.title, offer.offer_text].filter(Boolean).join(" + ");

/* Lowercase and strip accents, so "montreal" finds "Montréal" */
export const fold = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/* GET that sends the login token when there is one; throws the server's error. */
export async function getJson(url, token) {
  const res = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}
