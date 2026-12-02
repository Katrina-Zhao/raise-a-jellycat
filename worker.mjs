const actions = new Set(['feed', 'hug', 'play', 'sleep']);
const clean = value => typeof value === 'string' ? value.trim() : '';
const secret = () => crypto.randomUUID().replaceAll('-', '');
const digest = async value => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))), n => n.toString(16).padStart(2,'0')).join('');
const response = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
const error = (message, status) => response({ error: message }, status);

async function roomView(db, room, role) {
  const [events, totals, notes] = await db.batch([
    db.prepare('SELECT id, actor, kind, created_at FROM jelly_care WHERE room_id = ? ORDER BY created_at DESC, id DESC LIMIT 30').bind(room.id),
    db.prepare('SELECT kind, COUNT(*) AS total FROM jelly_care WHERE room_id = ? GROUP BY kind').bind(room.id),
    db.prepare('SELECT id, actor, message, created_at FROM jelly_notes WHERE room_id = ? ORDER BY created_at DESC, id DESC LIMIT 30').bind(room.id),
  ]);
  return {
    id: room.id, toy: room.toy, petName: room.pet_name, giver: room.giver_name,
    guest: room.guest_name, invite: role === 'giver' && !room.guest_name ? room.invite : null,
    role, events: events.results, notes: notes.results, totals: Object.fromEntries(totals.results.map(x => [x.kind, x.total])),
  };
}

async function handle(request, url, db) {
  const {pathname} = url;
  const get = request.method === 'GET';
  if (!get && (request.method !== 'POST' || request.headers.get('Origin') !== url.origin)) {
    return error('This request could not be processed.', 403);
  }
  if (!get && !request.headers.get('content-type')?.startsWith('application/json')) return error('Invalid request format.', 415);
  const raw = get ? '' : await request.text();
  if (raw.length > 2048) return error('The request is too long.', 413);
  let data;
  try { data = raw ? JSON.parse(raw) : {}; } catch { return error('Invalid request format.', 400); }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return error('Invalid request format.', 400);
  const name = clean(data.name);
  if (!get && (pathname === '/api/create' || pathname === '/api/join')) {
    if (!name || name.length > 20) return error('Enter a nickname between 1 and 20 characters.', 400);
    const key = secret();
    const keyHash = await digest(key);
    if (pathname === '/api/create') {
      const toy = catalog.find(item => item.id === data.toy);
      const pet = clean(data.petName);
      if (!toy || pet.length > 24) return error('Choose a plush and enter a name of up to 24 characters.', 400);
      const id = crypto.randomUUID();
      const invite = Array.from(crypto.getRandomValues(new Uint8Array(10)), n => n.toString(16).padStart(2,'0')).join('').toUpperCase();
      const room = await db.prepare('INSERT INTO jelly_rooms (id,toy,pet_name,invite,giver_name,giver_key,created_at) VALUES (?,?,?,?,?,?,?) RETURNING *')
        .bind(id,toy.id,pet || toy.name,invite,name,keyHash,Date.now()).first();
      return response({key, room: await roomView(db,room,'giver')}, 201);
    }
    const invite = clean(data.code).toUpperCase().replace(/[\s-]/g,'');
    if (!/^[A-F0-9]{20}$/.test(invite)) return error('Enter the full activation code from your gift card.', 400);
    const room = await db.prepare('UPDATE jelly_rooms SET guest_name = ?, guest_key = ? WHERE invite = ? AND guest_key IS NULL RETURNING *')
      .bind(name,keyHash,invite).first();
    if (!room) return error('This code is invalid or has already been used.', 404);
    return response({key, room: await roomView(db,room,'guest')}, 201);
  }

  const path = pathname.match(/^\/api\/rooms\/([a-f0-9-]{36})(?:\/(care|notes))?$/);
  if (!path || get === Boolean(path[2])) return error('Page not found.', 404);
  const key = request.headers.get('authorization')?.match(/^Bearer ([a-f0-9]{32})$/)?.[1];
  if (!key) return error('Join a room first.', 401);
  const keyHash = await digest(key);
  const room = await db.prepare('SELECT * FROM jelly_rooms WHERE id = ? AND (giver_key = ? OR guest_key = ?)').bind(path[1],keyHash,keyHash).first();
  if (!room) return error('This browser does not have access to the room.', 403);
  const role = room.giver_key === keyHash ? 'giver' : 'guest';
  if (path[2] === 'notes') {
    const message = clean(data.message);
    if (!message || message.length > 240 || !/^[a-f0-9-]{36}$/.test(clean(data.eventId))) {
      return error('Write a note of up to 240 characters.', 400);
    }
    await db.prepare('INSERT INTO jelly_notes (id,room_id,actor,message,created_at) VALUES (?,?,?,?,?) ON CONFLICT(id) DO NOTHING')
      .bind(data.eventId,room.id,role,message,Date.now()).run();
  }
  if (path[2] === 'care') {
    if (!actions.has(data.kind) || !/^[a-f0-9-]{36}$/.test(clean(data.eventId))) return error('Choose a valid care action.', 400);
    await db.prepare('INSERT INTO jelly_care (id,room_id,actor,kind,created_at) VALUES (?,?,?,?,?) ON CONFLICT(id) DO NOTHING')
      .bind(data.eventId,room.id,role,data.kind,Date.now()).run();
  }
  return response({room: await roomView(db,room,role)});
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      try { return await handle(request,url,env.DB); } catch (cause) {
        console.error('Jelly room request failed', cause);
        return error('We could not reach the shared room. Please try again shortly.', 503);
      }
    }
    if (/^\/photos\/[a-z0-9-]+\.(?:jpg|webp)$/.test(url.pathname) && env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    const asset = assets[url.pathname === '/' ? '/index.html' : url.pathname];
    if (!asset || !Object.hasOwn(assets, url.pathname === '/' ? '/index.html' : url.pathname)) return new Response('Page not found.', {status:404});
    return new Response(request.method === 'HEAD' ? null : asset[1], {headers: {
      'Content-Type': asset[0], 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'self'; img-src 'self' https://cdn11.bigcommerce.com; style-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    }});
  }
};
