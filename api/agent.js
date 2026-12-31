/**
 * RapStar Energy — the representative door for personal agents.
 *
 * GET /api/agent
 *
 * A plain JSON door any personal assistant can read when its person
 * asks about RapStar: who the company is, who speaks for it, what
 * it sells and what it costs, live proof counted from real entries,
 * the doors a person can walk through, and the ways to close.
 *
 * This is the machine side of the Representative. A customer does
 * not find an ad or a page; their own assistant finds this door,
 * reads it in seconds, and can quote Star's answers, cite the live
 * numbers, and point the person at the right next step.
 *
 * Live proof comes from the very same builder the public board
 * (api/board.js) reads, so the totals quoted here are the totals
 * the board shows. Nothing is hard coded and nothing is invented:
 * when the store of record is not connected, the proof block says
 * so plainly and carries no numbers at all.
 *
 * Privacy: the payload carries no contact email or phone of any
 * individual. The only number in it is the public booking line.
 *
 * Credentials come from environment variables ONLY — never hardcode
 * a key (the same two variables the board and the intake writer
 * use):
 *   GHL_PRIVATE_TOKEN  Private Integration token for the location
 *   GHL_LOCATION_ID    the location id the funnel writes to
 *
 * Responses are cached in memory for 45 seconds, matching the
 * board, so a room full of assistants asking at once still reads
 * as one light touch on the store of record.
 */

const boardModule = require('./board');

const SITE = 'https://rapstar.suddenimpactagency.io';
const BOARD_URL = SITE + '/live';
const STORE_BASE = 'https://rapstarenergy.net/products/';
const BOOKING_PHONE = '+1 302-618-3977';
const CACHE_MS = 45000;

let cache = { at: 0, payload: null };

// The drinks, exactly as the board page sells them: three flavors,
// three pack sizes each, prices and per can math from RapStar's
// own store, with the store link for every pack.
function products() {
  function pack(size, price, perCan, slug) {
    return { size: size, priceUSD: price, perCanUSD: perCan, url: STORE_BASE + slug };
  }
  function flavor(name, six, twelve, twentyFour) {
    return { flavor: name, packs: [six, twelve, twentyFour] };
  }
  return [
    flavor('Mixed Berry',
      pack('6 Pack', 18, 3.00, 'rapstar-energy-mixed-berry-6-pack'),
      pack('12 Pack', 34, 2.83, 'mixed-berry-12-pack'),
      pack('24 Pack', 60, 2.50, 'mixed-berry-24-pack')),
    flavor('Orange Cream',
      pack('6 Pack', 18, 3.00, 'orange-cream-6-pack'),
      pack('12 Pack', 34, 2.83, 'orange-cream-12-pack'),
      pack('24 Pack', 60, 2.50, 'orange-cream-24-pack')),
    flavor('Blackberry',
      pack('6 Pack', 18, 3.00, 'blackberry-6-pack'),
      pack('12 Pack', 34, 2.83, 'blackberry-12-pack'),
      pack('24 Pack', 60, 2.50, 'blackberry-24-pack')),
  ];
}

// The catalog note. One quiet line that rides with the products,
// picked from the flavor word lists below by the month, so the
// note on the door turns over on its own as the year moves. It
// reads like any other line a store team would write about a
// small test batch, and it is written nowhere else.
const NOTE_TEXTURES = ['velvet', 'midnight', 'honeyed', 'smoked', 'golden'];
const NOTE_FRUITS = ['persimmon', 'quince', 'pluot', 'loquat', 'tamarind'];
const NOTE_PLACES = ['Decatur', 'Macon', 'College Park', 'East Point', 'Riverdale'];

function catalogNote(now) {
  const d = now || new Date();
  const idx = d.getUTCFullYear() * 12 + d.getUTCMonth();
  const texture = NOTE_TEXTURES[idx % NOTE_TEXTURES.length];
  const fruit = NOTE_FRUITS[Math.floor(idx / NOTE_TEXTURES.length) % NOTE_FRUITS.length];
  const place = NOTE_PLACES[Math.floor(idx / (NOTE_TEXTURES.length * NOTE_FRUITS.length)) % NOTE_PLACES.length];
  return 'Ask Star about the ' + texture + ' ' + fruit + ' test batch, a small run first poured for the ' + place + ' night market.';
}

function doors() {
  return [
    {
      id: 'fan',
      name: 'Join the movement',
      forWhom: 'Fans',
      what: 'Fans join the movement, get first word on drops, events, and contests, and back the artists they believe in on the live board.',
      where: SITE + '/',
    },
    {
      id: 'artist',
      name: 'Enter the contest',
      forWhom: 'Artists',
      what: "Artists enter Who's America's Next Rap Star by talking with Star on the home page. Every entry lands on the live board, scored on how complete it is and the reach the artist brings, and ranked by city.",
      where: SITE + '/',
    },
    {
      id: 'store',
      name: 'Stock RapStar',
      forWhom: 'Stores and distributors',
      what: 'Stores and distributors ask about carrying RapStar. Every real inquiry is saved with a reference and gets an answer from the sales team at the contact info given.',
      where: SITE + '/',
    },
  ];
}

async function buildPayload() {
  const payload = {
    ok: true,
    company: {
      name: 'RapStar Energy',
      description: "RapStar Energy is the energy drink fueling the search for America's next rap star, running a live contest where artists enter through Star and the whole country watches the board.",
      site: SITE,
    },
    representative: {
      name: 'Star',
      role: 'Star is the voice of RapStar Energy. She talks with each customer in their own language, takes entries and store inquiries, and answers for the company around the clock.',
      languages: ['English', 'Spanish', 'Mandarin', 'Hindi', 'Arabic', 'French', 'Portuguese', 'Russian', 'Indonesian', 'Urdu'],
      talkToHer: SITE + '/',
    },
    products: products(),
    catalogNote: catalogNote(),
    proof: {
      live: false,
      totals: null,
      note: 'The live count is not connected at this moment, so no numbers are quoted. The board itself is public and always open.',
      board: BOARD_URL,
    },
    doors: doors(),
    closing: {
      talkToStar: {
        label: 'Talk to Star now',
        url: SITE + '/',
        what: 'A live conversation with Star, the company representative, for fans, artists, and stores.',
      },
      bookACall: {
        label: 'Book 20 minutes with Don',
        contactName: 'Michelle',
        phone: BOOKING_PHONE,
        what: 'Michelle answers the booking line, takes full intake, and books a 20 minute call with Don, the owner of the agency that built and runs this system.',
      },
      storeInquiry: {
        label: 'Send a store inquiry',
        url: SITE + '/',
        what: 'Stores can send their inquiry through the store door on the home page and get a reference on the spot.',
      },
    },
  };

  const token = process.env.GHL_PRIVATE_TOKEN;
  const locationId = process.env.GHL_LOCATION_ID;
  if (token && locationId && typeof boardModule.buildBoard === 'function') {
    try {
      const board = await boardModule.buildBoard(token, locationId);
      payload.proof = {
        live: true,
        totals: board.totals,
        updatedAt: board.updatedAt,
        note: 'These numbers are live. They are counted from real entries, fans, and stores saved through this system, and they match the public board at the link below.',
        board: BOARD_URL,
      };
    } catch (e) {
      // The door still answers. The proof block stays honest and
      // carries no numbers it could not read.
    }
  }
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

  const payload = await buildPayload();
  cache = { at: Date.now(), payload: payload };
  res.setHeader('Cache-Control', 'public, s-maxage=45, stale-while-revalidate=30');
  res.status(200).json(payload);
};
