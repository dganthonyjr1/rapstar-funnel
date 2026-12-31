# RapStar LIVE Contest Board — Deploy Note

Built 2026-12-31. Adds the live contest board to the RapStar funnel: a public
page where real artists enter through Star, get scored, and rank by city —
with RapStar's product for sale on the same page, the fix story, and the
value close. Nothing here has been deployed yet; this note is the exact
upload list for the parent to push through the GitHub upload flow.

## Files to upload (repo: dganthonyjr1/rapstar-funnel)

| Local file | Repo path | Status |
|---|---|---|
| `live.html` | `live.html` | NEW — serves at `https://rapstar.suddenimpactagency.io/live` |
| `api/board.js` | `api/board.js` | NEW — serves at `https://rapstar.suddenimpactagency.io/api/board` |
| `api/_intake.js` | `api/_intake.js` | CHANGED — every new intake now also earns the `rapstar-live` tag (the board's live-window marker). Required: without this upload the board sees nothing. |

No other files change. `index.html`, `api/submit.js`, `api/anam-webhook.js`,
and `sia-logo-main.png` are untouched (live.html reuses the logo as-is).

## Environment variables

**No new env vars.** `api/board.js` reads the same two variables the intake
already uses, both already set on the Vercel project:

- `GHL_PRIVATE_TOKEN` (already set)
- `GHL_LOCATION_ID` (already set)

## How the board stays honest

- The intake writer tags every save from go-live onward with
  `rapstar-live`. The board reads ONLY contacts carrying that tag, so all
  build-proof and test entries (references RSE-102001 through RSE-103001)
  stay off it. As a second lock, the endpoint also drops any entry whose
  reference falls in RSE-102001–RSE-103001 or that carries test markers,
  even if it somehow carries the tag.
- The board publishes stage name, city, and Entry Score only. Phone,
  email, and real name never leave through the endpoint.
- Entry Score (0–100) = up to 60 for how complete the entry is (12
  pieces) + up to 40 for the follower reach the entrant stated
  (Instagram + TikTok, log scale, capped). The formula is printed on
  the page under the board.
- The endpoint caches for 45 seconds; the page polls every 30 seconds.

## Page sections (live.html, top to bottom)

1. Header — "Who's America's Next Rap Star — Live" + live counters
   (artist entries, cities competing, fans joined, stores inquiring).
2. The Board — entries grouped Atlanta, Macon, Savannah, Augusta,
   Columbus, Everywhere else; ranked by Entry Score inside each city.
3. Enter — Star embedded exactly as on the homepage (same agent) plus
   the artist entry form wired to the same `/api/submit` intake, with
   the line "Your stage name and city appear on the live board."
4. Fuel The Movement — all nine real packs with BUY buttons to
   rapstarenergy.net (Mixed Berry verified live 2026-12-31; Orange
   Cream and Blackberry handles, prices, and images taken verbatim
   from the store's own catalog dump,
   hidden_files/ar-build/rstar-products.json):
   Mixed Berry 6-Pack $18 `products/rapstar-energy-mixed-berry-6-pack`,
   12-Pack $34 `products/mixed-berry-12-pack`,
   24-Pack $60 `products/mixed-berry-24-pack`;
   Orange Cream 6-Pack $18 `products/orange-cream-6-pack`,
   12-Pack $34 `products/orange-cream-12-pack`,
   24-Pack $60 `products/orange-cream-24-pack`;
   Blackberry 6-Pack $18 `products/blackberry-6-pack`,
   12-Pack $34 `products/blackberry-12-pack`,
   24-Pack $60 `products/blackberry-24-pack`.
5. What Was Broken / What Is Running Now — six problem/fix pairs.
6. The Value — what the system does, why it was built before asking,
   when to move (today), with the booking door as real `tel:` links
   to Michelle at (302) 618-3977 (she books the 20 minutes with Don).
7. The Film — the results film in a video player.
8. Store door strip — links to `/#form` (the funnel routes all three
   doors through the one form card on the homepage; there is no
   separate store anchor).
9. Footer — "Running live now by Sudden Impact Agency" + fan join link.

---

# RapStar — THE MIRROR + PROOF WALL — deploy addition

Built 2026-12-31, same finish pass. Adds **https://rapstar.suddenimpactagency.io/mirror**
— the page that walks Derrick through his own company twice: five stops,
each pairing the real state of a door on rapstarenergy.net today (from the
verified 25 point audit, with a "See it on your own site" link to the real
page) against the same door running on this funnel. It carries a live
counter strip and a live board summary fed by `/api/board`, the Star embed
under "Do not take our word for any of this. Ask her." with the end
conversation control, and the value / why / when close with the Michelle
tel: door. The same pass adds the proof wall (the SIA client roster) to
`live.html`.

## Upload list (repo paths, then redeploy)

- `mirror.html` — NEW. The Mirror page.
- `vercel.json` — CHANGED, one rewrite added next to the existing three so
  `/mirror` serves `mirror.html`:
  `{ "source": "/mirror", "destination": "/mirror.html" }`
- `live.html` — CHANGED, additions only: one proof wall style block and
  one section (section 9) carrying the ten name roster under the heading
  "Built by the team these names already trust". Nothing else touched.

No new env vars — the Mirror reads the existing `/api/board`.

## Verification done locally (2026-12-31)

- Harness (stub DOM and stub fetch carrying the real board shape):
  19 checks — counters populate (entries / fans / stores), "last read"
  stamp sets, per city counts render for all five Takeover cities
  (Atlanta, Macon, Savannah, Augusta, Columbus), the Everywhere else tile
  stays hidden at zero and appears at one, Star embed present with the
  live agent id, end conversation control present, Michelle tel: door
  present, five stops and five see it links present. The one sweep flag
  was the widget element's own code names, identical in kind to the Rap
  Snacks Mirror; no platform name appears in any visible wording or
  comment.
- Folder served locally: `mirror.html` and `live.html` return HTTP 200;
  every inline script in both pages parses clean.
- All five "See it on your own site" targets are the real pages named in
  the audit: rapstarenergy.net homepage, the RapStar Instagram profile,
  /pages/wholesale-purchase, rapstarenergy.net homepage again (the
  announcement bar lives on every page), and /pages/contact.

## Post-deploy proof (run in order)

1. Open `https://rapstar.suddenimpactagency.io/live` — page renders,
   Star starts, counters show 0s (honest empty board), film plays.
2. Open `https://rapstar.suddenimpactagency.io/api/board` — valid JSON,
   `ok: true`, totals all 0, six city groups, no entries.
3. Submit ONE artist entry through the live page form with a real
   inbox. Expect the `RSE-` reference on screen and the confirmation
   email inside a minute.
4. Within about a minute, refresh `/live`: the entry appears on the
   board under its city with an Entry Score, and the Artist entries
   counter reads 1.
5. Confirm the pre-go-live test entries (RSE-102001–RSE-103001) do NOT
   appear on the board.
