/**
 * RapStar Energy demo funnel — form submit endpoint.
 *
 * POST /api/submit  (JSON body from the funnel page form)
 *
 * Creates the submission in HighLevel (the CRM) via the shared writer in
 * api/_intake.js: a contact tagged "rapstar-demo", a full-detail note,
 * and an opportunity in the SIA Prospecting pipeline at "New Prospect".
 * Star's voice intake writes through the very same writer — see
 * api/anam-webhook.js.
 *
 * Credentials come from environment variables ONLY — never hardcode a key:
 *   GHL_PRIVATE_TOKEN  Private Integration token for the Partner location
 *   GHL_LOCATION_ID    the Partner Program location id
 *
 * Returns JSON: { ok: true, ref, contactId, opportunityId, notify }
 *          or   { ok: false, error } with a message the page can show.
 * notify is { email } with "sent" | "failed" | "skipped" for the
 * confirmation email the shared writer sends after the save. Email
 * only — this build has no text-message path at all.
 */

const { createIntake } = require('./_intake');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'POST only.' });
    return;
  }

  let data = req.body;
  if (typeof data === 'string') {
    try { data = JSON.parse(data); } catch (e) { data = {}; }
  }

  try {
    const { ref, contactId, opportunityId, notify } = await createIntake(data || {});
    res.status(200).json({ ok: true, ref, contactId, opportunityId, notify });
  } catch (err) {
    res.status(err.status || 500).json({
      ok: false,
      error: err.clientMessage || 'Something went wrong saving that — please use the email option so nothing gets lost.',
    });
  }
};
