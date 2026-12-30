# RapStar Energy Movement Funnel — Working Sample

Built for Sudden Impact Agency's package to RapStar Energy (Derrick Buckner). A private demo, staged locally and ready to deploy. Nothing has been sent to RapStar. Copied from the proven Rap Snacks funnel pattern on 2026-12-30 and adapted end to end; the Rap Snacks original was not modified.

## The problem it solves

RapStar's "Fuel The Culture" movement signup runs off a QR code ("SCAN TO JOIN THE MOVEMENT," Atlanta Summer 2026 push), and their artist contests take video submissions through inboxes. Signups and entries land scattered, if they land at all. This demo is the front door: one live host, three doors, everything captured clean into the CRM the moment it happens, and a branded confirmation email in the visitor's inbox inside a minute.

## What is in this folder

- `index.html` — the whole funnel. One page, no build step. Headline "Fuel The Culture.", the live agent embedded up top, a 3-step explainer, a three-doors strip, and a form fallback with a three-way toggle (Join the movement / Artist entry / Store / distributor) capturing the same fields the agent asks for. References carry the prefix `RSE-`.
- `sia-logo-main.png` — SIA's main logo, used in the top bar and footer. RapStar's logo image is NOT used anywhere; their name appears in text only.
- `api/_intake.js` — the shared CRM writer both entry points use.
- `api/submit.js` — the page form's endpoint (POST /api/submit).
- `api/anam-webhook.js` — Star's voice-intake webhook receiver (POST /api/anam-webhook).

## The three doors

1. **Join the movement** (fans): full name, phone, email, city.
2. **Artist entry**: stage name, real name, city, phone, email (spelled back letter by letter), Instagram and TikTok handles with follower counts, other socials, music and video links, and why them.
3. **Stores and distributors**: business name, location, contact name, phone, email, and what they need, routed toward a sales conversation.

## The live agent

- Platform: Anam (same system as Nova, Elena, and Michelle).
- Persona: **Star**, ID `d0074dd9-3663-4c14-9a5f-4e311c472cf5`. Created new for this demo on 2026-12-30 through the Anam API and published at creation. No existing persona was touched (Nova read back intact after the build).
- Face: Anam stock avatar "Hana". Voice: "Amanda - Warm Guide" (warm US female). Model: cara-4.1-express. Language: English.
- Job: greets every visitor, sorts them into one of the three doors, runs that intake, reads phone and email back before closing, and closes honestly (the team reviews, no promises). If asked, she says she is a demo host built by Sudden Impact Agency, never a RapStar employee, never human.
- Widget config (verified by API read-back): inline layout, expanded, text input, transcript, mute button, watermark removal ON.
- Allowlisted origins on Star: `https://rapstar.suddenimpactagency.io`, `https://rapstar-funnel.vercel.app`, `http://localhost:8000`, `http://127.0.0.1:8000`.

## Star saves to the CRM herself

Same proven mechanism as Nova's: an Anam **webhook tool** (Anam has no org-level session-end webhook; the tool is the supported route, and the record lands mid-conversation so she can speak the confirmation).

- Tool `save_submission`, ID `ad2a0893-f11a-4c3b-ad8a-c227228ce3e6`, type `SERVER_WEBHOOK`, POST to `https://rapstar.suddenimpactagency.io/api/anam-webhook`, `awaitResponse: true`, `disableInterruptions: true`, 21 parameters covering all three doors' fields in the form's field names. Attached to Star and verified by read-back.
- Star's prompt carries the "# FINAL STEP - SAVE IT YOURSELF" closing section, worded the way Nova's works: read back phone and email, call the tool, speak the returned reference, re-ask and retry on a missing field, fall back to the form only if the save fails.
- `api/anam-webhook.js` hands the intake to `api/_intake.js` — the same writer the form uses — which creates, in the Partner Program location (`BIJ2D74wM6aEMxqewkvJ`) and from the `GHL_PRIVATE_TOKEN` / `GHL_LOCATION_ID` env vars only: a contact (source "RapStar demo funnel") tagged `rapstar-demo`, a note with the full submission detail, and an opportunity in SIA Prospecting (`2jLJ4RUhCV6PVb58lL0N`) at New Prospect (`c5553071-3508-4b51-a987-8987b7ecb814`). Tag, note, and opportunity calls run in parallel once the contact exists, keeping the chain inside Anam's 10-second webhook limit.
- The webhook returns small speakable JSON `{ ok, reference, message }`; handled failures return HTTP 200 with `{ ok: false, error }` so Star hears what is missing. Optional hardening is built in but off: set `ANAM_WEBHOOK_SECRET` and add the same value as an `x-sia-webhook-secret` header on the tool, and the endpoint refuses calls without it.

## Confirmation email — themed, email only

After a save (form or voice, same writer), the visitor gets exactly ONE message: a themed HTML email through the HighLevel conversations API (`POST /conversations/messages`, Version `2021-04-15` for that endpoint family; CRM calls keep `2021-07-28`). **There is no SMS anywhere in this build** — no text code path exists, and the notify contract is `{ email }` with "sent" | "failed" | "skipped". A failed send never fails the save.

- Subject per door: "You are in — your RapStar demo signup {REFERENCE}" / "entry" for artists / "inquiry" for stores.
- The HTML is one self-contained, table-based body, inline styles only: black background `#000000`, panel `#181124`, closing sub-panel `#24102f`, plum borders `#4c1c35`, white text `#ffffff`, muted `#808080`. Header band in their magenta-to-violet gradient (`linear-gradient(135deg, #e10074 30%, #8f00ff)`, solid `#e10074` fallback) carrying "FUEL THE CULTURE" as literal text, a thin gold `#ffe431` strip under it, the featured product image at 480px under the header, "You are in" as the headline, and the reference big (26px, bold, dark `#090909`) on their gold-to-orange gradient pill (`#ffe431` → `#f95e20`). Body copy adapts per door; the closing line is RapStar's own: "Fuel the culture. Energy for creators, entrepreneurs, artists, athletes, gamers and dreamers."
- Featured product: the **RapStar Energy Mixed Berry (12-Pack)** — the flavor their shop leads with and the pink can of their brand artwork. Its own featured image on RapStar's Shopify CDN: `https://cdn.shopify.com/s/files/1/0569/0297/5581/files/MixedBerry_12pack-scaled.jpg?v=1645441743`, verified live 2026-12-30 (HTTP 200, image/jpeg). Constants `FEATURED_PRODUCT_NAME` / `FEATURED_PRODUCT_IMAGE_URL` at the top of `api/_intake.js` are the one swap point.
- Timing: Star calls her save tool at her closing step, so on the voice path the email fires as the conversation ends — inside the one-minute window. The form path fires right after the submit saves.

## Brand colors — RapStar's own, verified from their code

Pulled 2026-12-30 from the live rapstarenergy.net homepage HTML and its theme CSS (`/cdn/shop/t/17/assets/base.css` and `custom.css`, Shopify theme t/17), the same method used for Rap Snacks. Evidence:

- `#000000` — the theme's main color scheme background (`--color-background: 0,0,0`), white foreground.
- `#090909` — hero near-black; start of the hero gradient and hero button text color.
- Hero gradient, verbatim from their hero section CSS: `linear-gradient(115deg, #090909 0%, #181124 48%, #4c1c35 100%)` — black to deep violet-plum to dark magenta. Applied to the page hero.
- `#e10074` — hot magenta: `--color-button: 225,0,116` in the black scheme, and the button text color on their violet schemes. Their primary action color.
- `#8f00ff` — electric violet: hero primary button hover background and section accent variable (`--rs-pick-energy-accent`, `--rs-energy-worlds-accent`).
- `#8318cd` and `#330680` — their violet and deep purple color schemes (131,24,205 and 51,6,128).
- Gold gradient, verbatim from a theme scheme: `linear-gradient(180deg, rgba(255, 228, 49, 1), rgba(249, 94, 32, 1) 100%)` — `#ffe431` to `#f95e20`. Plus a gold scheme background `#f2a23f` (242,162,63).
- `#181124`, `#24102f`, `#4c1c35` — panel and plum tones from the hero gradient and section CSS. `#808080` — the black scheme's contrast gray (128,128,128).
- Headings font on their site is Titan One (`custom.css`); the page loads Titan One for its headings to match.

Applied: page background and panels use their blacks and violet-blacks; the hero carries their exact 115-degree gradient; the kicker pill, submit button, and toggle states use the magenta-to-violet pair; headline accent uses the gold gradient; step numbers are gold; the agent card border is magenta with a violet glow. The email uses the same palette as described above. The functional green (live dot, confirmation box) matches the Rap Snacks build.

## Verified before handoff (2026-12-30)

- `node --check` clean on all three api files; the page's inline form script passes a syntax check; the page serves HTTP 200 locally with all three doors present.
- Local logic tests (mocked fetch, no network; `/tmp/rapstar-intake-tests.js`): **46 checks, 0 failures.** Cover: no-env behavior (500, zero API calls); validation blocks before any call on all three doors; fan happy path makes exactly one conversation send (the email) and zero SMS-typed calls; the email carries the full theme (colors, gradient band text, gold strip, featured image above the headline, reference on the pill, closing line, no text-message promise); artist and biz subjects and note types switch correctly; a conversations-API outage still returns a successful save with `notify: { email: "failed" }`; the webhook speaks the reference, unwraps an `arguments` wrapper, returns handled failures as 200 with a reason, and refuses callers when `ANAM_WEBHOOK_SECRET` is set.
- Star and her tool were created through the Anam API and read back: published, correct voice/avatar/model, tool attached with the right URL and flags, prompt with the FINAL STEP section, widget origins exactly as listed. Nova was read back afterward and is unchanged.
- Not exercised: an actual spoken conversation and a live save (both need the deployed endpoint plus a real browser and microphone). That is the post-deploy proof below.

## Deploy checklist (browser phase — NOT done here)

Staged locally only. No GitHub repo, Vercel project, or DNS was created in this build pass.

1. Create GitHub repo `dganthonyjr1/rapstar-funnel` (public, main) and push this folder's contents to the root: `index.html`, `sia-logo-main.png`, `api/_intake.js`, `api/submit.js`, `api/anam-webhook.js`, `README.md`.
2. In Vercel (Don Anthony's projects), import the repo as project `rapstar-funnel` (framework: Other, no build command, output = root). It lands on `https://rapstar-funnel.vercel.app`, already allowlisted on Star.
3. Set the project's Production env vars (values from the Rap Snacks funnel's Vercel project — the same Partner location integration): `GHL_PRIVATE_TOKEN` (the "Rap Snacks Funnel" Private Integration token) and `GHL_LOCATION_ID` = `BIJ2D74wM6aEMxqewkvJ`. Redeploy after setting them. (Optional later: `ANAM_WEBHOOK_SECRET` plus the matching tool header.)
4. Add the custom domain `rapstar.suddenimpactagency.io` to the Vercel project; in IONOS DNS add a CNAME host `rapstar` pointing at the Vercel DNS target the project shows (the Rap Snacks pattern used `*.vercel-dns-016.com`; copy the exact target Vercel displays for this project). Touch no other DNS records.
5. Confirm the domain serves the page and Star starts (her allowlist already carries both the custom domain and the vercel.app origin).

## Post-deploy proof protocol

Run in order; do not call it done until all four pass.

1. **Form test (fan door):** submit the form as a fan with the owner's own email (don@suddenimpactagency.io — use a plus variant such as don+rapstar@ if HighLevel flags a duplicate contact). Expect an `RSE-` reference on screen.
2. **Verify in HighLevel:** the contact exists in the Partner location with source "RapStar demo funnel" and tag `rapstar-demo`; the note carries the full signup detail and reference; the opportunity sits in SIA Prospecting at New Prospect.
3. **Verify the email:** the themed confirmation ("You are in — your RapStar demo signup RSE-…") is in the owner's inbox, sent as the conversation ended (inside a minute), with the Mixed Berry image, the FUEL THE CULTURE band, and the reference on the gold pill.
4. **Voice test:** open the live page, tap Star, and run one full door out loud (artist entry is the richest): she reads phone and email back, calls her save tool, and speaks the `RSE-` reference. Verify that second save in HighLevel the same way. Repeat quickly for the store door if time allows.
