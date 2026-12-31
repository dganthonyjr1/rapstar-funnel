/**
 * RapStar Energy live contest board — read endpoint.
 *
 * GET /api/board
 *
 * Reads the movement's real submissions back out of the same system
 * the shared intake writer (api/_intake.js) saves into, and returns
 * the public board as JSON:
 *
 *   { ok, updatedAt,
 *     totals: { entries, fans, stores, cities },
 *     cities: [ { city, entries: [ { stageName, city, score, backing } ] } ] }
 *
 * Fan backing: fans draft artists onto a season roster with a can
 * code, saved by the same writer as a "Season draft". The board
 * counts those picks per artist and carries the count on the entry
 * as "backing". Inside a city, artists rank by backing first, then
 * by Entry Score. A draft note never puts the fan's name, email, or
 * phone on the board. Only the picked stage names are read out of
 * it, and nothing else about the fan leaves through this endpoint.
 *
 * Only the live window counts. The writer tags every save from
 * go-live onward with "rapstar-live"; this endpoint reads ONLY
 * contacts carrying that tag, so every proof and test entry saved
 * while the funnel was being built stays off the board. As a second
 * lock, any entry whose reference falls in the build-proof range
 * (RSE-102001 through RSE-103001) or that carries test markers in
 * its saved detail is excluded even if it somehow carries the tag.
 *
 * What the board shows is deliberately small: an artist's stage
 * name, their city, and their Entry Score. Phone numbers, email
 * addresses, and real names never leave through this endpoint.
 *
 * Entry Score (0–100) is computed only from what the entrant sent:
 *   - up to 60 points for how complete the entry is (12 pieces of
 *     the entry: stage name, real name, city, phone, email,
 *     Instagram handle, Instagram followers, TikTok handle, TikTok
 *     followers, other socials, music links, why-you), and
 *   - up to 40 points for the follower reach the entrant stated
 *     (Instagram + TikTok, log scale, capped).
 * No votes, no favorites, no invented numbers.
 *
 * The board groups artist entries by city: the five Takeover
 * cities first (Atlanta, Macon, Savannah, Augusta, Columbus),
 * then "Everywhere else". Inside a city, fan backing ranks first
 * and higher Entry Scores break the tie.
 *
 * Credentials come from environment variables ONLY — never hardcode
 * a key (the same two variables the intake writer uses):
 *   GHL_PRIVATE_TOKEN  Private Integration token for the location
 *   GHL_LOCATION_ID    the location id the funnel writes to
 *
 * Responses are cached in memory for 45 seconds (and carry a
 * matching cache header) so the public page can poll every 30
 * seconds and feel live without hammering the API.
 */

const API_BASE = 'https://services.leadconnectorhq.com';
const API_VERSION = '2021-07-28';
const LIVE_TAG = 'rapstar-live';
const TAKEOVER_CITIES = ['Atlanta', 'Macon', 'Savannah', 'Augusta', 'Columbus'];
const ELSEWHERE = 'Everywhere else';
const TEST_REF_MIN = 102001;
const TEST_REF_MAX = 103001;
const CACHE_MS = 45000;
const MAX_PAGES = 10;

let cache = { at: 0, payload: null };

function emptyCities() {
  return TAKEOVER_CITIES.concat([ELSEWHERE]).map(function (city) {
    return { city: city, entries: [] };
  });
}

function emptyPayload(ok, error) {
  const p = {
    ok: ok,
    updatedAt: new Date().toISOString(),
    totals: { entries: 0, fans: 0, stores: 0, cities: 0 },
    cities: emptyCities(),
  };
  if (error) p.error = error;
  return p;
}

async function apiGet(path, token) {
  const res = await fetch(API_BASE + path, {
    method: 'GET',
    headers: {
      Authorization: 'Bearer ' + token,
      Version: API_VERSION,
      Accept: 'application/json',
    },
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (e) { /* keep null */ }
  if (!res.ok) {
    const msg = (json && (json.message || json.error)) || text.slice(0, 200) || res.statusText;
    throw new Error('API ' + res.status + ': ' + msg);
  }
  return json || {};
}

// The intake note is "Key: value" lines. Pull them into a map.
function parseNote(body) {
  const fields = {};
  String(body || '').split('\n').forEach(function (line) {
    const idx = line.indexOf(':');
    if (idx > 0) {
      const key = line.slice(0, idx).trim();
      if (!(key in fields)) fields[key] = line.slice(idx + 1).trim();
    }
  });
  return fields;
}

function filled(v) {
  return !!v && v !== '-';
}

function parseCount(v) {
  const n = parseInt(String(v || '').replace(/[^0-9]/g, ''), 10);
  return isNaN(n) ? 0 : n;
}

// "Instagram: @handle (12,500 followers)" → { handle, followers }
function parseSocial(lineValue) {
  const v = String(lineValue || '');
  const m = v.match(/\(([^)]*)\)/);
  return {
    handle: v.replace(/\([^)]*\)/, '').trim(),
    followers: m ? parseCount(m[1]) : 0,
  };
}

function isTestEntry(fields, body) {
  const refMatch = String(fields['Reference'] || '').match(/RSE-(\d+)/);
  if (refMatch) {
    const n = parseInt(refMatch[1], 10);
    if (n >= TEST_REF_MIN && n <= TEST_REF_MAX) return true;
  }
  if (/@example\./i.test(body)) return true;
  if (/^test\b/i.test(String(fields['Stage name'] || ''))) return true;
  if (/test entry|voice path test|test submission/i.test(body)) return true;
  return false;
}

function entryScore(fields) {
  const ig = parseSocial(fields['Instagram']);
  const tt = parseSocial(fields['TikTok']);
  const pieces = [
    fields['Stage name'], fields['Real name'], fields['City'],
    fields['Phone'], fields['Email'],
    ig.handle, ig.followers > 0 ? 'y' : '',
    tt.handle, tt.followers > 0 ? 'y' : '',
    fields['Other socials'], fields['Music / video links'], fields['Why you'],
  ];
  const completeCount = pieces.filter(filled).length;
  const completenessPts = Math.round((completeCount / pieces.length) * 60);
  const reach = ig.followers + tt.followers;
  const reachPts = reach > 0 ? Math.min(40, Math.round((40 * Math.log10(reach + 1)) / 5)) : 0;
  return Math.min(100, completenessPts + reachPts);
}

function cityGroup(rawCity) {
  const norm = String(rawCity || '').split(',')[0].trim().toLowerCase();
  for (let i = 0; i < TAKEOVER_CITIES.length; i++) {
    const c = TAKEOVER_CITIES[i].toLowerCase();
    if (norm === c || norm.indexOf(c + ' ') === 0) return TAKEOVER_CITIES[i];
  }
  return ELSEWHERE;
}

async function buildBoard(token, locationId) {
  // Page through the location's contacts and keep only the ones
  // carrying the live-window tag.
  const liveContacts = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const data = await apiGet('/contacts/?locationId=' + encodeURIComponent(locationId) + '&limit=100&page=' + page, token);
    const contacts = data.contacts || [];
    contacts.forEach(function (c) {
      if ((c.tags || []).indexOf(LIVE_TAG) !== -1) liveContacts.push(c);
    });
    if (contacts.length < 100) break;
  }

  const payload = emptyPayload(true);
  const groups = {};
  payload.cities.forEach(function (g) { groups[g.city] = g; });
  const distinctCities = {};
  // Season draft picks, counted per artist stage name (lowercased)
  // while the notes stream past, then laid onto the entries below.
  const backing = {};

  // Each live contact's intake note carries its door and detail.
  await Promise.all(liveContacts.map(async function (contact) {
    let notesData;
    try {
      notesData = await apiGet('/contacts/' + contact.id + '/notes', token);
    } catch (e) {
      return; // a note read failing never breaks the whole board
    }
    const notes = notesData.notes || [];
    const note = notes.find(function (n) {
      return typeof n.body === 'string' && n.body.indexOf('TYPE:') === 0 && n.body.indexOf('RapStar demo funnel') !== -1;
    });
    if (!note) return;
    const fields = parseNote(note.body);
    if (isTestEntry(fields, note.body)) return;

    const typeLine = String(fields['TYPE'] || '');
    if (typeLine.indexOf('Artist entry') === 0) {
      const stageName = fields['Stage name'] || '';
      if (!stageName) return;
      const cityRaw = fields['City'] || '';
      const groupName = cityGroup(cityRaw);
      groups[groupName].entries.push({
        stageName: stageName,
        city: cityRaw || groupName,
        score: entryScore(fields),
        backing: 0,
      });
      const cityKey = cityRaw.split(',')[0].trim().toLowerCase();
      if (cityKey) distinctCities[cityKey] = true;
      payload.totals.entries += 1;
    } else if (typeLine.indexOf('Season draft') === 0) {
      // Count this fan's picks as backing. Only the picked stage
      // names are read; the fan's own detail stays off the board.
      String(fields['Drafted artists'] || '').split('|').forEach(function (p) {
        const key = p.trim().toLowerCase();
        if (key && key !== '-') backing[key] = (backing[key] || 0) + 1;
      });
    } else if (typeLine.indexOf('Movement signup') === 0) {
      payload.totals.fans += 1;
    } else if (typeLine.indexOf('Store / distributor inquiry') === 0) {
      payload.totals.stores += 1;
    }
  }));

  // Lay the backing counts onto the entries now that every note
  // has been read, then rank: fans lead, Entry Score breaks ties.
  payload.cities.forEach(function (g) {
    g.entries.forEach(function (e) {
      e.backing = backing[e.stageName.trim().toLowerCase()] || 0;
    });
    g.entries.sort(function (a, b) {
      if (b.backing !== a.backing) return b.backing - a.backing;
      if (b.score !== a.score) return b.score - a.score;
      return a.stageName.localeCompare(b.stageName);
    });
  });
  payload.totals.cities = Object.keys(distinctCities).length;
  payload.updatedAt = new Date().toISOString();
  return payload;
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') {
    res.status(405).json({ ok: false, error: 'GET only.' });
    return;
  }

  const now = Date.now();
  if (cache.payload && now - cache.at < CACHE_MS) {
    res.setHeader('Cache-Control', 'public, s-maxage=45, stale-while-revalidate=30');
    res.status(200).json(cache.payload);
    return;
  }

  const token = process.env.GHL_PRIVATE_TOKEN;
  const locationId = process.env.GHL_LOCATION_ID;
  if (!token || !locationId) {
    res.status(200).json(emptyPayload(false, 'The board is not connected yet.'));
    return;
  }

  try {
    const payload = await buildBoard(token, locationId);
    cache = { at: Date.now(), payload: payload };
    res.setHeader('Cache-Control', 'public, s-maxage=45, stale-while-revalidate=30');
    res.status(200).json(payload);
  } catch (err) {
    // Serve the last good board if there is one; otherwise an
    // honest empty board. The page keeps polling either way.
    if (cache.payload) {
      res.status(200).json(cache.payload);
    } else {
      res.status(200).json(emptyPayload(false, 'The board could not load just now.'));
    }
  }
};

// The representative door (api/agent.js) reads its live proof from
// this very builder, so the numbers an assistant quotes are the
// numbers the board shows. Nothing else about this module changes.
module.exports.buildBoard = buildBoard;
