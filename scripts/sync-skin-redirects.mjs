/**
 * Syncs UUID -> clean-slug 301 redirects for skin pages into vercel.json.
 *
 * The skin detail route is statically exported with `dynamicParams = false`, so
 * only the clean display-name slugs are built. Any UUID URL that is not present
 * in vercel.json's redirect list returns a hard 404. New skins added to the
 * Valorant API therefore need a matching redirect, otherwise Google reports 404s.
 *
 * Usage:  node scripts/sync-skin-redirects.mjs
 * Run it after a patch that adds new skins, then commit the updated vercel.json.
 */

import { readFileSync, writeFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const API = "https://valorant-api.com/v1/weapons/skins";
const VERCEL_JSON = join(__dirname, "../vercel.json");

/**
 * API entries that are not real weapon skins. They still arrive from
 * /v1/weapons/skins, so they must be excluded from page generation, the
 * sitemap, and redirect creation.
 */
const NON_SKIN_DISPLAY_NAMES = ["Random Favorite Skin"];

function slugify(text) {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function isRealSkin(displayName) {
  if (displayName.toLowerCase().startsWith("standard")) return false;
  return !NON_SKIN_DISPLAY_NAMES.includes(displayName);
}

async function main() {
  const res = await fetch(API);
  if (!res.ok) throw new Error(`API ${res.status}`);
  const { data: skins } = await res.json();

  const vercel = JSON.parse(readFileSync(VERCEL_JSON, "utf8"));
  const existing = new Set(vercel.redirects.map(r => r.source));

  // Only redirect to targets that are actually built.
  const builtSlugs = new Set(
    skins.filter(s => isRealSkin(s.displayName)).map(s => slugify(s.displayName)).filter(Boolean)
  );

  const additions = [];
  const skippedNonSkin = [];

  for (const skin of skins) {
    if (!isRealSkin(skin.displayName)) {
      skippedNonSkin.push(skin.displayName);
      continue;
    }
    const slug = slugify(skin.displayName);
    if (!slug || !builtSlugs.has(slug)) continue;

    const source = `/skins/${skin.uuid}`;
    if (existing.has(source)) continue;

    additions.push({ source, destination: `/skins/${slug}`, permanent: true });
    existing.add(source);
  }

  if (additions.length === 0) {
    console.log("vercel.json redirects already in sync.");
  } else {
    vercel.redirects.push(...additions);
    writeFileSync(VERCEL_JSON, JSON.stringify(vercel, null, 2) + "\n");
  }

  console.log(`redirects before: ${vercel.redirects.length - additions.length}`);
  console.log(`redirects added:  ${additions.length}`);
  console.log(`redirects after:  ${vercel.redirects.length}`);
  if (skippedNonSkin.length) {
    console.log(`excluded non-skins: ${[...new Set(skippedNonSkin)].join(", ")}`);
  }
  for (const a of additions) console.log(`  + ${a.source} -> ${a.destination}`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});