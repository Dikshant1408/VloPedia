/**
 * Shared bundle -> item resolution.
 *
 * The Valorant bundles endpoint does not ship an item list, so contents are
 * derived by matching the bundle name against skin/buddy/card/spray display
 * names. This logic previously lived inside the bundle detail page, which meant
 * sitemap.ts could not tell an indexable bundle from an empty one and ended up
 * submitting noindex URLs. Both call sites now import from here.
 */

export const DEFAULT_SKIN_PRICE = 1775;

export interface ResolvedSkin {
  uuid: string;
  displayName: string;
  displayIcon: string;
  contentTierUuid?: string;
}

export interface BundleAccessory {
  uuid: string;
  displayName: string;
  displayIcon: string;
  type: string;
  href: string;
}

export interface BundleItemsPayload<TSkin = ResolvedSkin> {
  skins: TSkin[];
  accessories: BundleAccessory[];
  totalCost: number;
}

export function cleanBundleName(bundleName: string): string {
  return bundleName.replace(/(Signature|Capsule|Bundle|Collection|\/\/)/gi, "").trim();
}

/**
 * Builds the predicate used to match a cosmetic's display name to a bundle.
 * VCT team capsules name their items differently ("VCT25 x Team"), so they get
 * a dedicated branch instead of the generic substring test.
 */
export function createBundleMatcher(bundleName: string): (itemTitle: string) => boolean {
  const vctMatch = bundleName.match(/VCT(?:25|26)?\s*x\s*([A-Za-z0-9]+)/i);
  const teamTag = vctMatch ? vctMatch[1].toLowerCase() : null;
  const cleanName = cleanBundleName(bundleName);

  return (itemTitle: string) => {
    const t = itemTitle.toLowerCase();
    if (teamTag) {
      return (t.includes("vct") && t.includes(teamTag)) || t.includes(bundleName.toLowerCase());
    }
    return (
      t.includes(bundleName.toLowerCase()) ||
      (cleanName.length >= 4 && t.includes(cleanName.toLowerCase()))
    );
  };
}

interface BundleItemSource {
  skins: any[];
  buddies: any[];
  cards: any[];
  sprays: any[];
}

export function resolveBundleItems(
  bundleName: string,
  source: BundleItemSource
): BundleItemsPayload {
  const matches = createBundleMatcher(bundleName);

  const skins: ResolvedSkin[] = source.skins
    .filter((s: any) => matches(s.displayName) && (s.chromas?.[0]?.fullRender || s.displayIcon))
    .slice(0, 16)
    .map((s: any) => ({
      uuid: s.uuid,
      displayName: s.displayName,
      displayIcon: s.chromas?.[0]?.fullRender ?? s.chromas?.[0]?.displayIcon ?? s.displayIcon,
      contentTierUuid: s.contentTierUuid,
    }));

  const accessories: BundleAccessory[] = [];

  source.buddies
    .filter((b: any) => matches(b.displayName))
    .slice(0, 8)
    .forEach((b: any) => {
      accessories.push({
        uuid: b.uuid,
        displayName: b.displayName,
        displayIcon: b.displayIcon,
        type: "Gun Buddy",
        href: "/buddies",
      });
    });

  source.cards
    .filter((c: any) => matches(c.displayName))
    .slice(0, 8)
    .forEach((c: any) => {
      accessories.push({
        uuid: c.uuid,
        displayName: c.displayName,
        displayIcon: c.largeArt ?? c.displayIcon,
        type: "Player Card",
        href: "/playercards",
      });
    });

  source.sprays
    .filter((sp: any) => matches(sp.displayName))
    .slice(0, 8)
    .forEach((sp: any) => {
      accessories.push({
        uuid: sp.uuid,
        displayName: sp.displayName,
        displayIcon: sp.fullTransparentIcon ?? sp.displayIcon,
        type: "Spray",
        href: "/sprays",
      });
    });

  return { skins, accessories, totalCost: 0 };
}

/** A bundle is only worth indexing if we can actually enumerate its contents. */
export function isBundlePopulated(payload: {
  skins: unknown[];
  accessories: unknown[];
}): boolean {
  return payload.skins.length > 0 || payload.accessories.length > 0;
}