/**
 * Shared intake writer for the RapStar Energy demo funnel.
 *
 * Used by both entry points:
 *   - api/submit.js       (the page form)
 *   - api/anam-webhook.js (Star's Anam webhook tool, called mid-conversation)
 *
 * Takes one intake object (same field names the form posts) and creates, in
 * the CRM, in the Partner Program sub-account:
 *   1. a contact (name, phone, email, city) tagged "rapstar-demo"
 *   2. a note on that contact carrying the full submission detail
 *   3. an opportunity in the SIA Prospecting pipeline at "New Prospect",
 *      named for the fan / artist / business
 *
 * Three doors, one writer:
 *   type "fan"    — Join the movement signup (name, phone, email, city)
 *   type "artist" — Artist entry (contest / performance submissions)
 *   type "biz"    — Store / distributor inquiry
 *   type "draft"  — Season roster draft (can code plus up to three
 *                   artist picks, saved by a fan)
 *
 * Season draft: a fan enters the code off a can and drafts up to
 * three artists from the live board onto a personal roster. The
 * save carries the fan's name and email, the code, and the picked
 * stage names on the note; the board (api/board.js) counts those
 * picks as backing for each artist. This demo accepts any code
 * shaped RSE plus six digits, and the board page says so in plain
 * words. When the season opens for real, the code comes off the
 * can the fan bought.
 *
 * SMS consent: the form's checkbox and Star's spoken ask both arrive
 * here as sms_consent (boolean true, or the string "true" / "yes").
 * The answer and the UTC timestamp of the save are written on the
 * contact note ("SMS consent: YES / no" + "SMS consent recorded:"),
 * and a YES also earns the contact the "sms-consent" tag so the
 * texting list can be pulled in one filter. Texts only ever go to a
 * YES. Consent capture is live in this demo; there is still no SMS
 * send path in this build — sending activates when the brand has its
 * own sending number.
 *
 * Live board marker: every save also earns the contact the
 * "rapstar-live" tag. The live contest board (api/board.js) reads
 * ONLY contacts carrying that tag, so every entry saved before the
 * board opened — including all the proof and test entries from the
 * funnel build — stays off the board. The board starts honest at
 * the live window: only real entries saved from go-live onward
 * count.
 *
 * After a successful save it also sends the visitor a themed
 * confirmation email in RapStar's own brand colors through the
 * CRM conversations API (POST /conversations/messages). EMAIL
 * ONLY — there is no SMS path in this build at all (Don's call,
 * 2026-12-30). Messaging is a follow-on, never a blocker: a failed
 * send never fails the save. The outcome rides back in the resolved
 * value as notify: { email } with "sent" | "failed" | "skipped"
 * (skipped = the contact has no email address).
 *
 * Credentials come from environment variables ONLY — never hardcode a key:
 *   GHL_PRIVATE_TOKEN  Private Integration token for the Partner location
 *   GHL_LOCATION_ID    the Partner Program location id
 *
 * Resolves { ref, contactId, opportunityId, notify }.
 * Throws an Error with .status (HTTP-style) and .clientMessage (safe to show
 * or speak) on missing config, validation failure, or a CRM failure.
 */

const GHL_BASE = 'https://services.leadconnectorhq.com';
const GHL_VERSION = '2021-07-28';
// The conversations/messages endpoint is documented under this version.
const GHL_CONVERSATIONS_VERSION = '2021-04-15';

// SIA Prospecting pipeline (Partner Program location) — read live 2026-12-30.
const PIPELINE_ID = '2jLJ4RUhCV6PVb58lL0N';
const FIRST_STAGE_ID = 'c5553071-3508-4b51-a987-8987b7ecb814'; // "New Prospect"
const TAG = 'rapstar-demo';
// Live-window marker for the contest board — see the header note.
const LIVE_TAG = 'rapstar-live';
const SOURCE = 'RapStar demo funnel';

// Featured product image carried by the confirmation email, so it
// stands out. This is the featured image of the Mixed Berry
// (12-Pack) — the flavor RapStar leads its shop with ("Most
// popular" 12-pack, $34) and the pink can from its own brand
// artwork — taken from the product itself on rapstarenergy.net
// (Shopify product JSON, 2026-12-30) and verified live (HTTP 200,
// image/jpeg). Swap these two constants when RapStar features a
// different product.
const FEATURED_PRODUCT_NAME = 'RapStar Energy Mixed Berry (12-Pack)';
const FEATURED_PRODUCT_IMAGE_URL = 'https://cdn.shopify.com/s/files/1/0569/0297/5581/files/MixedBerry_12pack-scaled.jpg?v=1645441743';

function s(v) {
  return typeof v === 'string' ? v.trim() : v == null ? '' : String(v).trim();
}

function fail(status, clientMessage) {
  const err = new Error(clientMessage);
  err.status = status;
  err.clientMessage = clientMessage;
  return err;
}

async function ghl(path, token, body, version) {
  const res = await fetch(GHL_BASE + path, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + token,
      Version: version || GHL_VERSION,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (e) { /* keep raw text */ }
  if (!res.ok) {
    const msg = (json && (json.message || json.error)) || text.slice(0, 200) || res.statusText;
    throw new Error('The CRM ' + res.status + ': ' + msg);
  }
  return json || {};
}

function escapeHtml(v) {
  return String(v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Sends the visitor their confirmation email through the CRM
 * conversations API: a fully themed HTML email in RapStar's own
 * brand, matching the funnel page — black background (#000000),
 * deep violet-black panels (#181124 / #24102f), their magenta-to-
 * violet gradient (#e10074 → #8f00ff, both pulled from RapStar's own
 * theme CSS on rapstarenergy.net) on the header band, a thin gold
 * strip (#ffe431) under it, the reference big on their gold-to-
 * orange gradient pill (#ffe431 → #f95e20, dark #090909 text),
 * white text (#ffffff), muted gray (#808080), plum borders
 * (#4c1c35), and the featured product image
 * (FEATURED_PRODUCT_IMAGE_URL) prominent under the header.
 * Table-based layout, inline styles only, so email clients render
 * it as built.
 *
 * Timing: Star calls her save tool at her closing step, so on the
 * voice path this email fires as the conversation ends — inside the
 * one-minute window with room to spare. The form path fires right
 * after the submit saves. No separate timing mechanism is needed.
 *
 * Email only — this build has no text-message path at all.
 *
 * Follow-on only: this function never throws. The email is "sent",
 * "failed", or "skipped" (no email address on the contact).
 *
 * Returns { email: "sent"|"failed"|"skipped" }.
 */
async function sendConfirmations({ token, contactId, type, ref, firstName, email, picks }) {
  const noun = type === 'artist' ? 'entry' : type === 'biz' ? 'inquiry' : type === 'draft' ? 'roster' : 'signup';
  const subject = 'You are in — your RapStar demo ' + noun + ' ' + ref;
  const greeting = 'Hi ' + (firstName || 'there') + ',';
  const refCaption = 'Your RapStar demo ' + noun + ' reference';
  const bodyLine = type === 'artist'
    ? 'The team has your artist entry in their system. Here is how it works, in writing: entries are scored on views, likes, and shares, plus how complete the entry is. The rules, the judging, and the dates for the next round come to you at this email, and every entrant hears back with their result. No entry dies in a DM again.'
    : type === 'biz'
      ? 'The team has your store and distributor inquiry in their system. Here is the expectation, in writing: every real store inquiry gets an answer from the sales team at the contact info you gave. No inbox silence, no waiting on a gmail thread.'
      : type === 'draft'
        ? 'The team has your season roster in their system. You drafted: ' + ((picks || []).join(', ') || 'your artists') + '. Your backing now counts on the live board next to each of those names, and artists climb as more fans get behind them. Tell your people to grab a can, enter the code, and back your picks too.'
        : 'The team has your movement signup in their system. You get first word in your city when the 2027 flavors drop, and first word on drops, events, and contests, on the contact info you gave.';
  const thanksLine = type === 'artist'
    ? 'Thanks for stepping up.'
    : type === 'biz'
      ? 'Thanks for reaching out.'
      : 'Welcome to the movement.';
  const closingLine = 'Fuel the culture. Energy for creators, entrepreneurs, artists, athletes, gamers and dreamers.';
  // Every link in this email carries the visitor's reference and UTM
  // tags, so a click traces back to this exact person through the
  // whole follow up sequence.
  const boardUrl = 'https://rapstar.suddenimpactagency.io/live?ref=' + encodeURIComponent(ref)
    + '&amp;utm_source=confirmation_email&amp;utm_medium=email&amp;utm_campaign=confirmation';
  const font = 'font-family:Arial,Helvetica,sans-serif;';
  const bandGradient = 'background-color:#e10074;background:linear-gradient(135deg,#e10074 30%,#8f00ff);';
  const pillGradient = 'background-color:#ffe431;background:linear-gradient(135deg,#ffe431 30%,#f95e20);';

  // Themed HTML email: tables and inline styles only, no external CSS.
  const html = ''
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0;padding:0;background-color:#000000;">'
    + '<tr><td align="center" style="padding:24px 12px;">'
    + '<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background-color:#181124;border:1px solid #4c1c35;border-radius:14px;">'
    // Header band in their magenta-to-violet gradient (solid magenta fallback).
    + '<tr><td align="center" bgcolor="#e10074" style="' + bandGradient + 'padding:22px 24px;border-radius:14px 14px 0 0;">'
    + '<span style="' + font + 'font-size:20px;font-weight:800;letter-spacing:0.14em;color:#ffffff;text-transform:uppercase;">FUEL THE CULTURE</span>'
    + '</td></tr>'
    // Thin gold accent strip under the band — their gold, used sparingly.
    + '<tr><td bgcolor="#ffe431" style="background-color:#ffe431;height:4px;line-height:4px;font-size:4px;">&nbsp;</td></tr>'
    // Featured product image, prominent under the header.
    + '<tr><td align="center" style="padding:24px 24px 4px;">'
    + '<img src="' + FEATURED_PRODUCT_IMAGE_URL + '" alt="' + escapeHtml(FEATURED_PRODUCT_NAME) + '" width="480" style="display:block;max-width:480px;width:100%;height:auto;border-radius:10px;" />'
    + '</td></tr>'
    // Greeting, headline, and the reference caption.
    + '<tr><td style="padding:16px 32px 0;">'
    + '<p style="' + font + 'font-size:16px;color:#ffffff;margin:0 0 10px;">' + escapeHtml(greeting) + '</p>'
    + '<p style="' + font + 'font-size:30px;font-weight:900;color:#ffffff;margin:0;">You are in</p>'
    + '<p style="' + font + 'font-size:14px;color:#808080;margin:8px 0 0;">' + escapeHtml(refCaption) + ':</p>'
    + '</td></tr>'
    // The reference number, big, on their gold gradient.
    + '<tr><td align="center" style="padding:14px 32px 4px;">'
    + '<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>'
    + '<td align="center" bgcolor="#ffe431" style="' + pillGradient + 'border-radius:999px;padding:12px 30px;">'
    + '<span style="' + font + 'font-size:26px;font-weight:900;letter-spacing:0.08em;color:#090909;">' + escapeHtml(ref) + '</span>'
    + '</td></tr></table>'
    + '</td></tr>'
    // Live board button, carrying the reference and UTM tags.
    + '<tr><td align="center" style="padding:16px 32px 0;">'
    + '<a href="' + boardUrl + '" style="' + font + 'display:inline-block;' + pillGradient + 'border-radius:999px;padding:13px 28px;font-size:14px;font-weight:700;color:#090909;text-decoration:none;">Watch the live board</a>'
    + '</td></tr>'
    // Body: the team has it, reviews every real one, reaches out.
    + '<tr><td style="padding:14px 32px 0;">'
    + '<p style="' + font + 'font-size:16px;line-height:1.5;color:#ffffff;margin:0 0 12px;">' + escapeHtml(bodyLine) + '</p>'
    + '<p style="' + font + 'font-size:16px;line-height:1.5;color:#ffffff;margin:0;">' + escapeHtml(thanksLine) + '</p>'
    + '</td></tr>'
    // Closing line in a muted sub-panel, in RapStar's own words.
    + '<tr><td style="padding:22px 32px 28px;">'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#24102f;border:1px solid #4c1c35;border-radius:10px;">'
    + '<tr><td align="center" style="padding:14px 18px;">'
    + '<span style="' + font + 'font-size:13px;line-height:1.5;color:#808080;">' + escapeHtml(closingLine) + '</span>'
    + '</td></tr></table>'
    + '</td></tr>'
    + '</table>'
    + '</td></tr>'
    + '</table>';

  let emailStatus;
  try {
    if (!email) {
      emailStatus = 'skipped';
    } else {
      // emailTo is required in practice: without it the API rejects
      // the send with "Unable to send e-mail, contact's e-mail is
      // invalid" (proven live 2026-12-31, error code
      // CONVERSATIONS_MSG_INVALID_EMAIL), even when the contact
      // carries a valid address. With emailTo set to the contact's
      // own address the same call returns 201, queued. emailTo must
      // match the contact's primary or additional email exactly, or
      // the API rejects it with CONVERSATIONS_MSG_INVALID_EMAILTO.
      await ghl('/conversations/messages', token, {
        type: 'Email',
        contactId,
        emailTo: email,
        subject,
        html,
      }, GHL_CONVERSATIONS_VERSION);
      emailStatus = 'sent';
    }
  } catch (e) {
    emailStatus = 'failed';
  }
  return { email: emailStatus };
}

async function createIntake(data) {
  const token = process.env.GHL_PRIVATE_TOKEN;
  const locationId = process.env.GHL_LOCATION_ID;
  if (!token || !locationId) {
    throw fail(500, 'The demo CRM is not connected yet (missing GHL_PRIVATE_TOKEN / GHL_LOCATION_ID). Your submission was not saved — please use the email option instead.');
  }

  data = data || {};
  const rawType = s(data.type);
  const type = rawType === 'artist' ? 'artist' : rawType === 'biz' ? 'biz' : rawType === 'draft' ? 'draft' : 'fan';

  // SMS consent: boolean true or "true"/"yes" is a yes, anything else
  // is a no. Stamped with the save time so the consent record carries
  // its own timestamp.
  const smsConsent = data.sms_consent === true || /^(true|yes)$/i.test(s(data.sms_consent));
  const consentStamp = new Date().toISOString();

  let firstName = '', lastName = '', contactFullName = '', phone = '', email = '', city = '';
  let displayName = '', detailLines = [];
  let draftPicks = [];

  if (type === 'fan') {
    const fullName = s(data.full_name);
    const parts = fullName.split(/\s+/).filter(Boolean);
    firstName = parts[0] || '';
    lastName = parts.slice(1).join(' ');
    contactFullName = fullName;
    phone = s(data.phone);
    email = s(data.email);
    city = s(data.city);
    displayName = fullName;
    detailLines = [
      'TYPE: Movement signup (RapStar demo funnel)',
      'Full name: ' + (fullName || '-'),
      'City: ' + (city || '-'),
      'Phone: ' + (phone || '-'),
      'Email: ' + (email || '-'),
      'Favorite flavor: ' + (s(data.favorite_flavor) || '-'),
    ];
    if (!displayName || !phone || !email) {
      throw fail(400, 'Missing your name, phone, or email — Star would not let that slide either. Fill them in and send again.');
    }
  } else if (type === 'artist') {
    const realName = s(data.real_name);
    const parts = realName.split(/\s+/).filter(Boolean);
    firstName = parts[0] || '';
    lastName = parts.slice(1).join(' ');
    contactFullName = realName;
    phone = s(data.phone);
    email = s(data.email);
    city = s(data.city);
    displayName = s(data.stage_name) || realName;
    detailLines = [
      'TYPE: Artist entry (RapStar demo funnel)',
      'Stage name: ' + (s(data.stage_name) || '-'),
      'Real name: ' + (realName || '-'),
      'City: ' + (city || '-'),
      'Phone: ' + (phone || '-'),
      'Email: ' + (email || '-'),
      'Instagram: ' + (s(data.ig_handle) || '-') + ' (' + (s(data.ig_followers) || '0') + ' followers)',
      'TikTok: ' + (s(data.tt_handle) || '-') + ' (' + (s(data.tt_followers) || '0') + ' followers)',
      'Other socials: ' + (s(data.other_socials) || '-'),
      'Music / video links: ' + (s(data.music_links) || '-'),
      'Why you: ' + (s(data.why_you) || '-'),
      'Scoring (stated to entrant): views, likes, shares + completeness',
    ];
    if (!displayName || !phone || !email) {
      throw fail(400, 'Missing a name, phone, or email — Star would not let that slide either. Fill them in and send again.');
    }
  } else if (type === 'draft') {
    const fullName = s(data.full_name);
    const parts = fullName.split(/\s+/).filter(Boolean);
    firstName = parts[0] || '';
    lastName = parts.slice(1).join(' ');
    contactFullName = fullName;
    phone = s(data.phone);
    email = s(data.email);
    city = s(data.city);
    displayName = fullName;
    const canCode = s(data.can_code).toUpperCase().replace(/\s+/g, '');
    const rawPicks = Array.isArray(data.picks)
      ? data.picks
      : s(data.picks) ? s(data.picks).split('|') : [];
    const picks = [];
    rawPicks.forEach(function (p) {
      const name = s(p);
      if (name && picks.indexOf(name) === -1) picks.push(name);
    });
    draftPicks = picks;
    detailLines = [
      'TYPE: Season draft (RapStar demo funnel)',
      'Full name: ' + (fullName || '-'),
      'City: ' + (city || '-'),
      'Phone: ' + (phone || '-'),
      'Email: ' + (email || '-'),
      'Can code: ' + (canCode || '-'),
      'Drafted artists: ' + (picks.length ? picks.join(' | ') : '-'),
    ];
    if (!displayName || !email) {
      throw fail(400, 'Missing your name or email. Add both and send again.');
    }
    if (!/^RSE\d{6}$/.test(canCode)) {
      throw fail(400, 'That can code does not read right. It is RSE plus the six numbers off the can. Check it and send again.');
    }
    if (!picks.length || picks.length > 3) {
      throw fail(400, 'Your roster holds up to three artists. Pick at least one and no more than three.');
    }
  } else {
    const contactName = s(data.biz_contact);
    const parts = contactName.split(/\s+/).filter(Boolean);
    firstName = parts[0] || '';
    lastName = parts.slice(1).join(' ');
    contactFullName = contactName;
    phone = s(data.biz_phone);
    email = s(data.biz_email);
    city = s(data.biz_location);
    displayName = s(data.biz_name) || contactName;
    detailLines = [
      'TYPE: Store / distributor inquiry (RapStar demo funnel)',
      'Business name: ' + (s(data.biz_name) || '-'),
      'Location: ' + (city || '-'),
      'Contact name: ' + (contactName || '-'),
      'Phone: ' + (phone || '-'),
      'Email: ' + (email || '-'),
      'Need: ' + (s(data.biz_need) || '-'),
      'Expected volume: ' + (s(data.biz_volume) || '-'),
      'Notes: ' + (s(data.biz_notes) || '-'),
    ];
    if (!displayName || !phone || !email) {
      throw fail(400, 'Missing a business name, phone, or email. Fill them in and send again.');
    }
  }

  const digits = phone.replace(/\D/g, '');
  const ref = 'RSE-' + (digits.slice(-6) || Math.floor(100000 + Math.random() * 900000));
  detailLines.push('Reference: ' + ref);
  detailLines.push('SMS consent: ' + (smsConsent ? 'YES' : 'no'));
  detailLines.push('SMS consent recorded: ' + consentStamp);

  let contactId, opportunityId;
  try {
    // 1) Contact. Tags cannot ride on contact create in this API surface,
    //    so the tag is added in its own call right after.
    const contactResp = await ghl('/contacts/', token, {
      locationId,
      firstName,
      lastName,
      name: contactFullName || displayName,
      email,
      phone,
      city,
      source: SOURCE,
    });
    const contact = contactResp.contact || contactResp;
    contactId = contact.id;
    if (!contactId) throw new Error('The CRM did not return a contact id.');

    // 2) Tag, 3) full-detail note, 4) opportunity — independent of each
    //    other once the contact exists, so they run together. That keeps
    //    the whole chain fast enough for Anam's 10-second webhook limit.
    const [, , oppResp] = await Promise.all([
      ghl('/contacts/' + contactId + '/tags', token, { tags: smsConsent ? [TAG, LIVE_TAG, 'sms-consent'] : [TAG, LIVE_TAG] }),
      ghl('/contacts/' + contactId + '/notes', token, {
        body: detailLines.join('\n'),
      }),
      ghl('/opportunities/', token, {
        locationId,
        pipelineId: PIPELINE_ID,
        pipelineStageId: FIRST_STAGE_ID,
        contactId,
        name: displayName + ' — RapStar demo (' + ref + ')',
        status: 'open',
        source: SOURCE,
      }),
    ]);
    const opportunity = oppResp.opportunity || oppResp;
    opportunityId = opportunity.id || null;
  } catch (err) {
    if (err.status) throw err;
    throw fail(502, 'The CRM did not take that one: ' + (err.message || 'unknown error') + ' — please use the email option so nothing gets lost.');
  }

  // Confirmation email to the visitor. Email only — this build has
  // no text path at all. Follow-on only: whatever happens here, the
  // save above already succeeded and still succeeds.
  const notify = await sendConfirmations({ token, contactId, type, ref, firstName, email, picks: draftPicks });

  return { ref, contactId, opportunityId, notify };
}

module.exports = { createIntake };
