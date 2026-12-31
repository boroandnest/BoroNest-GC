// Standard NYC apartment layouts a client can pick on the price guide when
// they don't have a floorplan handy. Each one carries a simple schematic
// (rooms as rectangles on a 100 x 64 grid, drawn by components/brand/
// floorplan-picker.js), a typical size range and what usually matters for a
// renovation in that layout. Staff see the pick next to the quote request.
export const LAYOUTS = [
  {
    key: 'studio', label: 'Studio', sqft: '350–550 sf', rooms: '1 room · 1 bath',
    note: 'Kitchen usually on one wall; bath is often interior with no window, so venting matters.',
    plan: [['Living', 0, 0, 58, 64], ['Kitchen', 58, 0, 22, 34], ['Bath', 80, 0, 20, 34], ['Foyer', 58, 34, 42, 30]]
  },
  {
    key: 'alcove', label: 'Alcove / junior one', sqft: '450–650 sf', rooms: '1 room + alcove · 1 bath',
    note: 'A sleeping alcove off the living room. Common in postwar doorman buildings.',
    plan: [['Alcove', 0, 0, 34, 28], ['Living / dining', 34, 0, 66, 40], ['Bath', 0, 28, 34, 18], ['Kitchen', 0, 46, 34, 18], ['Foyer', 34, 40, 66, 24]]
  },
  {
    key: 'one_bed', label: 'One bedroom', sqft: '600–850 sf', rooms: '3 rooms · 1 bath',
    note: 'Bedroom and bath share a wall; galley kitchen off the living room.',
    plan: [['Bedroom', 0, 0, 40, 40], ['Bath', 40, 0, 18, 24], ['Living', 58, 0, 42, 44], ['Kitchen', 40, 24, 18, 40], ['Closets', 0, 40, 40, 24], ['Foyer', 58, 44, 42, 20]]
  },
  {
    key: 'flex', label: 'One bed + flex room', sqft: '700–900 sf', rooms: '4 rooms · 1 bath',
    note: 'A small extra room (nursery or office) carved from the living room. Often a pressurized-wall candidate.',
    plan: [['Bedroom', 0, 0, 36, 40], ['Bath', 36, 0, 16, 24], ['Living', 52, 0, 30, 46], ['Flex room', 82, 0, 18, 22], ['Kitchen', 82, 22, 18, 26], ['Closets', 36, 24, 16, 22], ['Foyer', 52, 46, 48, 18]]
  },
  {
    key: 'railroad', label: 'Railroad', sqft: '500–800 sf', rooms: 'Rooms in a line · 1 bath',
    note: 'Rooms open into each other front to back. Walls are often load-bearing brick in prewar walk-ups.',
    plan: [['Living', 0, 16, 26, 32], ['Kitchen', 26, 16, 16, 32], ['Hall', 42, 16, 12, 32], ['Bedroom', 54, 16, 20, 32], ['Bath', 74, 16, 10, 32], ['Bedroom', 84, 16, 16, 32]]
  },
  {
    key: 'floor_through', label: 'Brownstone floor-through', sqft: '800–1,200 sf', rooms: '4–5 rooms · 1–2 baths',
    note: 'One full floor of a townhouse: living at one end, bedrooms at the other, kitchen and baths stacked in the middle.',
    plan: [['Living / dining', 0, 0, 40, 64], ['Kitchen', 40, 0, 14, 38], ['Bath', 54, 0, 14, 22], ['Bath', 54, 22, 14, 16], ['Bedroom', 68, 0, 32, 38], ['Hall', 40, 38, 28, 26], ['Bedroom', 68, 38, 32, 26]]
  },
  {
    key: 'two_bed', label: 'Two bedroom', sqft: '900–1,300 sf', rooms: '4–5 rooms · 1–2 baths',
    note: 'Split or stacked bedrooms; second bath is often a small en-suite.',
    plan: [['Bedroom', 0, 0, 34, 30], ['Bath', 34, 0, 14, 16], ['Bath', 34, 16, 14, 14], ['Bedroom', 0, 30, 34, 34], ['Living', 48, 0, 52, 40], ['Kitchen', 48, 40, 22, 24], ['Foyer', 70, 40, 30, 24]]
  },
  {
    key: 'classic_six', label: 'Classic six (prewar)', sqft: '1,500–2,100 sf', rooms: '6 rooms · 2+ baths',
    note: 'Living, formal dining, kitchen, two bedrooms and a staff room off a gallery. Plaster walls and old risers: prewar work runs higher.',
    plan: [['Bedroom', 0, 0, 30, 26], ['Bath', 30, 0, 12, 13], ['Bath', 30, 13, 12, 13], ['Bedroom', 0, 26, 30, 18], ['Living', 0, 44, 42, 20], ['Gallery', 42, 26, 22, 38], ['Dining', 42, 0, 30, 26], ['Kitchen', 72, 0, 28, 26], ['Staff rm', 64, 26, 18, 22], ['Foyer', 64, 48, 36, 16], ['Powder', 82, 26, 18, 22]]
  }
];

export const LAYOUT_KEYS = LAYOUTS.map(l => l.key);
export const layoutOf = key => LAYOUTS.find(l => l.key === key) || null;

export const BUILDING_ERAS = {
  prewar: 'Prewar (before ~1940)',
  postwar: 'Postwar',
  new: 'New construction (2000+)',
  unknown: 'Not sure'
};

export const ATTACHMENT_PURPOSES = {
  floorplan: 'Floorplan',
  competing_quote: 'Quote to compare',
  room_photo: 'Room photo'
};

// The extra fields the price guide sends with a saved quote. Anything not
// recognized is dropped; strings are trimmed and capped.
export function readQuoteExtras(body = {}) {
  const s = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
  const layoutKey = LAYOUT_KEYS.includes(body.layoutKey) ? body.layoutKey : null;
  const buildingEra = Object.hasOwn(BUILDING_ERAS, body.buildingEra) ? body.buildingEra : null;
  const ids = Array.isArray(body.attachmentIds) ? body.attachmentIds : [];
  const attachmentIds = [...new Set(ids.filter(id => typeof id === 'string' && /^[0-9a-f-]{36}$/i.test(id)))].slice(0, 10);
  const wantsRendering = body.wantsRendering === true;
  return {
    layoutKey,
    buildingEra,
    attachmentIds,
    wantsComparison: body.wantsComparison === true,
    wantsRendering,
    renderingNotes: wantsRendering ? s(body.renderingNotes, 1000) || null : null
  };
}
