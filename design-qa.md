# TripNote 浅蓝渐变首页 · Design QA

**Findings**

- No remaining P0/P1/P2 layout or interaction issues. System typography, font hierarchy, plan button width/height, restore link, brand mark and content order match the designs closely. The page gradient has the approved restrained pale blue-to-near-white palette.
- Intentional deviation: the live route is an offline schematic from itinerary coordinates, not a raster map from the mock. A subtle coordinate grid replaces illustrated roads and terrain; the app does not invent map features or request map or routing services on the homepage. For a loop, the visible shape closes where the itinerary returns to the start. Up to four spaced labels reflect the selected trip, so they can differ from the mock's illustrative stops. Date formatting uses the existing app formatter.
- Small differences: live text and tap targets retain the app's system sizes. Header and controls vary by a few to about 20 pixels from the mock; this is acceptable on differing viewport heights.

**Evidence**

- Source visuals (390 × 844 logical): `/Users/mfcheer/.codex/generated_images/01a062b1-92c2-7201-89de-2919c8c63072/exec-b0b6ae0d-74d5-4435-aad5-7eec1a99a9c5.png` (852 × 1846, personal trip) and `/Users/mfcheer/.codex/generated_images/01a062b1-92c2-7201-89de-2919c8c63072/exec-5f23d350-b320-4fad-bd27-7df0b4e3075c.png` (832 × 1814, first launch).
- Browser screenshots at 390 × 844 CSS and physical pixels: `/tmp/tripnote-blue-route.jpg` (local fixture created from the Northeast itinerary), `/tmp/tripnote-blue-empty.jpg` (no personal trip). Desktop adaptation at 1280 × 720: `/tmp/tripnote-blue-desktop.jpg`.
- Final normalized comparisons: `/tmp/tripnote-blue-route-qa.png` and `/tmp/tripnote-blue-empty-qa.png` (780 × 844 each). At 1× the route markers, photo crop, labels and controls are clear without a separate focused crop.
- Initial P2: empty state was too high and the map read as a blank block. Increased first-launch spacing, tightened the active route group, and added a low-contrast map grid and tint grounded in the coordinate projection. Initial evidence: `/tmp/tripnote-blue-route-initial.png` and `/tmp/tripnote-blue-empty-initial.png`; final state recaptured above.
- Verified example opens the existing example itinerary, restore goes to data management, and continue opens the personal trip. An existing trip with no positioned items shows no route. No console errors in the checked flows. Test backup was used only in a separate local origin.

final result: passed
