// Public marketing copy for the three build packages, written to cover
// homes, co-ops and condos as well as storefronts. Pricing (fee basis,
// add-on amounts, featured flag) still comes from the published rate card;
// only the descriptive copy is set here, so a copy change ships with a
// deploy and never needs a rate-card re-publish.
//
// applyTierCopy() overlays this copy on a rate-card tier by key. A tier key
// not listed here keeps whatever copy the rate card carries.

export const TIER_COPY = {
  build: {
    forWho: 'Homeowners, co-op and condo owners, and businesses who already have approvals or permits in hand and need a licensed GC to build it right.',
    bestFor: ['Kitchen & bath remodels', 'Apartment upgrades', 'Approved build-outs'],
    inclusions: [
      'Licensed GC services',
      'Full trade coordination: plumbing, electrical, carpentry, tile, paint',
      'Building rules handled: work hours, hallway protection, COIs',
      'Weekly site walks + photo log',
      'Milestone-based payments',
      'Closeout, punch list + final walkthrough'
    ],
    exclusions: ['Board package + permit filing', 'Design development', 'Appliance, fixture + equipment procurement'],
    commitment: 'Construction window only. Work starts once your board approval or permits are in hand.'
  },
  approvals: {
    forWho: 'Apartment owners who still need co-op or condo board approval, and businesses with a lease and a design who haven’t started filing.',
    bestFor: ['Co-op & condo renovations', 'Gut renovations', 'Restaurant & retail build-outs'],
    inclusions: [
      'Everything in Build',
      'Co-op/condo alteration agreement + board package',
      'Insurance certificates (COIs) for your building',
      'DOB/DOH filing coordination',
      'Expediter management',
      'Inspection scheduling + sign-offs'
    ],
    exclusions: ['Design development', 'Appliance, fixture + equipment procurement'],
    commitment: 'From board or filing kickoff through closeout.'
  },
  turnkey: {
    forWho: 'Anyone who wants one contract from closing to move-in day, or from signed lease to opening day.',
    bestFor: ['Full apartment renovations', 'Brownstones & townhouses', 'Franchise & café openings'],
    inclusions: [
      'Everything in Build + Approvals',
      'Design management: layouts, renderings, finish selections',
      'Kitchen, bath + finish packages at manufacturer-direct pricing',
      'Appliance, fixture + equipment procurement coordination',
      'Delivery, storage + install scheduling',
      'Move-in or opening-day handoff'
    ],
    exclusions: [],
    commitment: 'The full chain: design, approvals, construction and handoff.'
  }
};

export function applyTierCopy(tier) {
  const copy = TIER_COPY[tier.key];
  if (!copy) return { ...tier, bestFor: tier.bestFor || [] };
  return { ...tier, ...copy };
}
