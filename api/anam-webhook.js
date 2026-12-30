/**
 * RapStar Energy demo funnel — Star voice-intake webhook.
 *
 * POST /api/anam-webhook
 *
 * This is the endpoint Anam calls when Star, the funnel's live voice agent,
 * invokes her `save_submission` webhook tool mid-conversation. Anam sends
 * the tool arguments the LLM filled in from the conversation as the JSON
 * body, using the exact field names the page form posts to /api/submit.
 * The intake is written to HighLevel through the same shared writer the
 * form uses (api/_intake.js): contact tagged "rapstar-demo", full-detail
 * note, opportunity in SIA Prospecting at "New Prospect".
 *
 * The JSON response goes back to Star's LLM, so it stays small and
 * speakable: on success she tells the visitor their reference number; on a
 * handled failure she hears what is missing and can ask for it. Handled
 * failures therefore return HTTP 200 with { ok: false, error } — a non-200
 * would only surface to her as a generic tool error.
 *
 * Credentials come from environment variables ONLY (same pair as submit):
 *   GHL_PRIVATE_TOKEN  Private Integration token for the Partner location
 *   GHL_LOCATION_ID    the Partner Program location id
 *
 * Optional hardening: if ANAM_WEBHOOK_SECRET is set in the environment and
 * the Anam tool is configured to send it as the `x-sia-webhook-secret`
 * header, requests without a matching header are refused. Anam does not
 * sign webhook calls, so in production the secret header is the way to
 * know a call really came from Star's tool. It is off until the env var
 * exists, so the demo works the moment this file deploys.
 */

const { createIntake } = require('./_intake');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'POST only.' });
    return;
  }

  const secret = process.env.ANAM_WEBHOOK_SECRET;
  if (secret && req.headers['x-sia-webhook-secret'] !== secret) {
    res.status(401).json({ ok: false, error: 'Unrecognized caller.' });
    return;
  }

  let data = req.body;
  if (typeof data === 'string') {
    try { data = JSON.parse(data); } catch (e) { data = {}; }
  }
  data = data || {};
  // Defensive unwrap: if a caller wraps the tool arguments, use them.
  if (data.arguments && typeof data.arguments === 'object') data = data.arguments;
  else if (typeof data.arguments === 'string') {
    try { data = JSON.parse(data.arguments); } catch (e) { /* keep original */ }
  }

  try {
    const { ref, contactId, opportunityId, notify } = await createIntake(data);
    res.status(200).json({
      ok: true,
      reference: ref,
      contactId,
      opportunityId,
      notify,
      message: 'Submission saved in the team system. Give the visitor their reference number: ' + ref + '.',
    });
  } catch (err) {
    res.status(200).json({
      ok: false,
      error: err.clientMessage || 'The save did not go through. Ask the visitor to use the short form below you on the page as a backup.',
    });
  }
};
