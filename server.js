// Meet the People — production backend. Postgres (DATABASE_URL) required in production.
// Tables are prefixed mtp_ so this can share a Supabase project without touching other apps.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = __dirname, PORT = process.env.PORT || 8793;
const ADMIN_ID = process.env.ADMIN_ID || '';
const ADMIN_PW = process.env.ADMIN_PASSWORD || ''; // no default password: set in server env
const SESSION_MS = 30 * 24 * 3600 * 1000;

const uid = () => crypto.randomBytes(12).toString('hex');
const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
function hashPw(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  return 'scrypt:' + salt + ':' + crypto.scryptSync(String(pw), salt, 64).toString('hex');
}
function verifyPw(pw, stored) {
  if (!stored) return false;
  if (stored.startsWith('scrypt:')) {
    const [, salt, h] = stored.split(':');
    const calc = crypto.scryptSync(String(pw), salt, 64);
    return crypto.timingSafeEqual(calc, Buffer.from(h, 'hex'));
  }
  return stored === sha(pw); // legacy hashes from data.json era
}
const pub = u => u && ({ id: u.id, name: u.name, email: u.email, role: u.role, company: u.company || '' });

const SEED_PRODUCTS = [
  { id: 'p1', name: 'Premium Almonds', category: 'Food', price: 850, moq: 10, supplier: 'Sample Supplier', sample: true, skus: [{ code: 'ALM-500', variant: '500g', price: 450, moq: 20 }, { code: 'ALM-1K', variant: '1kg', price: 850, moq: 10 }, { code: 'ALM-25K', variant: '25kg Carton', price: 19000, moq: 1 }] },
  { id: 'p2', name: 'Cotton T-Shirt', category: 'Fashion', price: 350, moq: 50, supplier: 'Sample Supplier', sample: true, skus: [{ code: 'TS-W', variant: 'White', price: 350, moq: 50 }, { code: 'TS-B', variant: 'Black', price: 350, moq: 50 }] }
];

async function initDb(pool) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS mtp_users (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, data JSONB NOT NULL, created_at TIMESTAMPTZ DEFAULT now());
    CREATE TABLE IF NOT EXISTS mtp_products (id TEXT PRIMARY KEY, data JSONB NOT NULL, created_at TIMESTAMPTZ DEFAULT now());
    CREATE TABLE IF NOT EXISTS mtp_orders (id TEXT PRIMARY KEY, user_id TEXT, data JSONB NOT NULL, created_at TIMESTAMPTZ DEFAULT now());
    CREATE TABLE IF NOT EXISTS mtp_rfqs (id TEXT PRIMARY KEY, data JSONB NOT NULL, created_at TIMESTAMPTZ DEFAULT now());
    CREATE TABLE IF NOT EXISTS mtp_inquiries (id TEXT PRIMARY KEY, data JSONB NOT NULL, created_at TIMESTAMPTZ DEFAULT now());
    CREATE TABLE IF NOT EXISTS mtp_messages (id TEXT PRIMARY KEY, data JSONB NOT NULL, created_at TIMESTAMPTZ DEFAULT now());
    CREATE TABLE IF NOT EXISTS mtp_sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires_at TIMESTAMPTZ NOT NULL);
    CREATE INDEX IF NOT EXISTS mtp_orders_user_idx ON mtp_orders(user_id);
  `);
  const { rows } = await pool.query('SELECT COUNT(*)::int AS c FROM mtp_products');
  if (!rows[0].c) for (const p of SEED_PRODUCTS)
    await pool.query('INSERT INTO mtp_products(id,data) VALUES($1,$2) ON CONFLICT(id) DO NOTHING', [p.id, JSON.stringify(p)]);
}

function createServer(pool) {
  const q = (sql, args) => pool.query(sql, args);
  const list = async table => (await q(`SELECT data FROM ${table} ORDER BY created_at DESC`)).rows.map(r => r.data);
  async function getUserByEmail(email) {
    const { rows } = await q('SELECT data FROM mtp_users WHERE email=$1', [email]);
    return rows[0] ? rows[0].data : null;
  }
  async function getUserById(id) {
    const { rows } = await q('SELECT data FROM mtp_users WHERE id=$1', [id]);
    return rows[0] ? rows[0].data : null;
  }
  async function makeSession(userId) {
    const t = crypto.randomBytes(32).toString('hex');
    await q('INSERT INTO mtp_sessions(token_hash,user_id,expires_at) VALUES($1,$2,$3)',
      [sha(t), userId, new Date(Date.now() + SESSION_MS).toISOString()]);
    return t;
  }
  function sessionToken(req) {
    const bearer = (req.headers.authorization || '').replace('Bearer ', '');
    if (bearer) return bearer;
    const m = /(?:^|;\s*)mtp_session=([^;]+)/.exec(req.headers.cookie || '');
    return m ? decodeURIComponent(m[1]) : '';
  }
  const sessionCookie = t => 'mtp_session=' + encodeURIComponent(t) + '; HttpOnly; Path=/; SameSite=Lax; Max-Age=' + Math.floor(SESSION_MS / 1000);
  async function auth(req) {
    const t = sessionToken(req);
    if (!t) return null;
    const { rows } = await q('SELECT user_id FROM mtp_sessions WHERE token_hash=$1 AND expires_at>now()', [sha(t)]);
    if (!rows[0]) return null;
    if (rows[0].user_id === 'admin') return { id: 'admin', role: 'admin', name: 'Admin' };
    return getUserById(rows[0].user_id);
  }
  // simple per-IP rate limit for auth endpoints
  const hits = new Map();
  function rateLimited(req) {
    const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '?';
    const now = Date.now(), arr = (hits.get(ip) || []).filter(x => now - x < 60000);
    arr.push(now); hits.set(ip, arr);
    return arr.length > 20;
  }
  function send(res, c, o, extra) {
    res.writeHead(c, Object.assign({ 'Content-Type': 'application/json', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'SAMEORIGIN', 'Referrer-Policy': 'same-origin' }, extra || {}));
    res.end(JSON.stringify(o));
  }
  function body(req) {
    return new Promise(resolve => {
      let d = '', size = 0;
      req.on('data', c => { size += c.length; if (size > 1024 * 1024) req.destroy(); else d += c; });
      req.on('end', () => { try { resolve(JSON.parse(d || '{}')); } catch (e) { resolve({}); } });
      req.on('error', () => resolve({}));
    });
  }
  const clean = (v, n = 500) => String(v == null ? '' : v).slice(0, n);

  async function api(req, res, p) {
    const b = req.method === 'POST' ? await body(req) : {};
    const me = await auth(req);
    if (p === '/api/health') { await q('SELECT 1'); return send(res, 200, { ok: true, db: 'postgres' }); }
    if (p === '/api/register' && req.method === 'POST') {
      if (rateLimited(req)) return send(res, 429, { error: 'too many attempts' });
      const email = clean(b.email, 200).trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !b.password || String(b.password).length < 6)
        return send(res, 400, { error: 'valid email + password (6+) required' });
      if (await getUserByEmail(email)) return send(res, 409, { error: 'email exists' });
      const u = { id: uid(), name: clean(b.name, 100) || email.split('@')[0], email, pass: hashPw(b.password), role: b.role === 'supplier' ? 'supplier' : 'customer', company: clean(b.company, 150), wishlist: [], created: Date.now() };
      await q('INSERT INTO mtp_users(id,email,data) VALUES($1,$2,$3)', [u.id, email, JSON.stringify(u)]);
      const token = await makeSession(u.id);
      return send(res, 201, { token, user: pub(u) }, { 'Set-Cookie': sessionCookie(token) });
    }
    if (p === '/api/login' && req.method === 'POST') {
      if (rateLimited(req)) return send(res, 429, { error: 'too many attempts' });
      const loginId = clean(b.email || b.id || b.username, 200).trim();
      if (ADMIN_ID && ADMIN_PW && loginId.toLowerCase() === ADMIN_ID.trim().toLowerCase() &&
          crypto.timingSafeEqual(Buffer.from(sha(b.password || '')), Buffer.from(sha(ADMIN_PW)))) {
        const token = await makeSession('admin');
        return send(res, 200, { token, user: { id: 'admin', role: 'admin', name: 'Admin' } }, { 'Set-Cookie': sessionCookie(token) });
      }
      const u = await getUserByEmail(loginId.toLowerCase());
      if (!u || !verifyPw(b.password || '', u.pass)) return send(res, 401, { error: 'invalid login' });
      const token = await makeSession(u.id);
      return send(res, 200, { token, user: pub(u) }, { 'Set-Cookie': sessionCookie(token) });
    }
    if (p === '/api/logout' && req.method === 'POST') {
      const t = sessionToken(req);
      if (t) await q('DELETE FROM mtp_sessions WHERE token_hash=$1', [sha(t)]);
      return send(res, 200, { ok: true }, { 'Set-Cookie': 'mtp_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0' });
    }
    if (p === '/api/me') {
      if (!me) return send(res, 401, { error: 'login required' });
      // Older sessions live only in localStorage: hand back the cookie so the
      // page guard lets them through instead of bouncing login<->dashboard.
      const bearer = (req.headers.authorization || '').replace('Bearer ', '');
      const hasCookie = /(?:^|;\s*)mtp_session=/.test(req.headers.cookie || '');
      return send(res, 200, { user: pub(me) }, bearer && !hasCookie ? { 'Set-Cookie': sessionCookie(bearer) } : null);
    }
    if (p === '/api/products' && req.method === 'GET') return send(res, 200, { products: await list('mtp_products') });
    if (p.startsWith('/api/products/')) {
      const { rows } = await q('SELECT data FROM mtp_products WHERE id=$1', [p.split('/')[3]]);
      return rows[0] ? send(res, 200, { product: rows[0].data }) : send(res, 404, { error: 'not found' });
    }
    if (p === '/api/products' && req.method === 'POST') {
      if (!me || (me.role !== 'supplier' && me.role !== 'admin')) return send(res, 403, { error: 'supplier login required' });
      const pr = { id: uid(), name: clean(b.name, 200) || 'Untitled', category: clean(b.category, 80) || 'General', price: +b.price || 0, moq: +b.moq || 1, supplier: me.company || me.name, supplierId: me.id, description: clean(b.description, 2000), skus: Array.isArray(b.skus) && b.skus.length ? b.skus.slice(0, 50) : [{ code: 'SKU-1', variant: 'Default', price: +b.price || 0, moq: +b.moq || 1 }] };
      await q('INSERT INTO mtp_products(id,data) VALUES($1,$2)', [pr.id, JSON.stringify(pr)]);
      return send(res, 201, { product: pr });
    }
    if (p === '/api/orders' && req.method === 'POST') {
      if (!me) return send(res, 401, { error: 'login required' });
      const o = { id: uid(), userId: me.id, items: Array.isArray(b.items) ? b.items.slice(0, 100) : [], total: +b.total || 0, status: 'pending', created: Date.now() };
      await q('INSERT INTO mtp_orders(id,user_id,data) VALUES($1,$2,$3)', [o.id, me.id, JSON.stringify(o)]);
      return send(res, 201, { order: o });
    }
    if (p === '/api/orders') {
      const orders = await list('mtp_orders');
      return send(res, 200, { orders: me && me.role === 'admin' ? orders : orders.filter(o => me && o.userId === me.id) });
    }
    if (p === '/api/rfq' && req.method === 'POST') {
      const r = { id: uid(), userId: me ? me.id : 'guest', text: clean(b.text, 2000), created: Date.now() };
      await q('INSERT INTO mtp_rfqs(id,data) VALUES($1,$2)', [r.id, JSON.stringify(r)]);
      return send(res, 201, { rfq: r });
    }
    if (p === '/api/inquiry' && req.method === 'POST') {
      const r = { id: uid(), userId: me ? me.id : 'guest', text: clean(b.text, 2000), created: Date.now() };
      await q('INSERT INTO mtp_inquiries(id,data) VALUES($1,$2)', [r.id, JSON.stringify(r)]);
      return send(res, 201, { inquiry: r });
    }
    if (p === '/api/messages' && req.method === 'POST') {
      if (!me) return send(res, 401, { error: 'login required' });
      const m = { id: uid(), from: me.id, fromName: me.name, to: clean(b.to, 100) || 'supplier', text: clean(b.text, 2000), created: Date.now() };
      await q('INSERT INTO mtp_messages(id,data) VALUES($1,$2)', [m.id, JSON.stringify(m)]);
      return send(res, 201, { message: m });
    }
    if (p === '/api/messages') {
      const msgs = (await list('mtp_messages')).reverse();
      return send(res, 200, { messages: me ? msgs.filter(m => me.role === 'admin' || m.from === me.id || m.to === me.id) : [] });
    }
    if (p === '/api/wishlist' && req.method === 'POST') {
      if (!me || me.id === 'admin') return send(res, 401, { error: 'login required' });
      const u = await getUserById(me.id);
      u.wishlist = u.wishlist || [];
      if (b.productId && !u.wishlist.includes(b.productId)) u.wishlist.push(clean(b.productId, 100));
      await q('UPDATE mtp_users SET data=$2 WHERE id=$1', [u.id, JSON.stringify(u)]);
      return send(res, 200, { wishlist: u.wishlist });
    }
    if (p.startsWith('/api/admin/')) {
      if (!me || me.role !== 'admin') return send(res, 403, { error: 'admin only' });
      const k = p.split('/')[3];
      const tables = { users: 'mtp_users', products: 'mtp_products', orders: 'mtp_orders', rfqs: 'mtp_rfqs', inquiries: 'mtp_inquiries', messages: 'mtp_messages' };
      if (k === 'overview') {
        const counts = {};
        for (const [name, t] of Object.entries(tables))
          counts[name] = (await q(`SELECT COUNT(*)::int AS c FROM ${t}`)).rows[0].c;
        return send(res, 200, { overview: counts });
      }
      if (!tables[k]) return send(res, 404, { error: 'unknown admin section' });
      const rows = await list(tables[k]);
      return send(res, 200, { [k]: k === 'users' ? rows.map(pub) : rows });
    }
    return send(res, 404, { error: 'unknown api' });
  }

  const MIME = { '.html': 'text/html', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.css': 'text/css', '.js': 'text/javascript', '.md': 'text/plain', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
  return http.createServer(async (req, res) => {
    try {
      let p = decodeURIComponent(req.url.split('?')[0]);
      if (p.startsWith('/api/')) return await api(req, res, p);
      // Profile/dashboard/admin pages need a real session: no demo profile entry.
      const guard = /^\/pages\/(06-customer-dashboard|07-supplier-dashboard|08-admin-dashboard|21-wishlist[^/]*|25-chat[^/]*|26-notifications[^/]*|27-order-tracking[^/]*|29-supplier-verification[^/]*|30-buyer-tools[^/]*|31-add-product[^/]*|3[2-9]-admin[^/]*|4[0-3]-admin[^/]*)\//.exec(p);
      if (guard) {
        const me = await auth(req);
        if (!me) { res.writeHead(302, { Location: '/pages/12-login-pc/?next=' + encodeURIComponent(p) }); return res.end(); }
        const seg = guard[1];
        const adminOnly = seg.startsWith('08-') || /^(3[2-9]|4[0-3])-admin/.test(seg);
        const supplierOnly = seg.startsWith('07-') || seg.startsWith('31-');
        const home = me.role === 'admin' ? '/pages/08-admin-dashboard/' : me.role === 'supplier' ? '/pages/07-supplier-dashboard/' : '/pages/06-customer-dashboard/';
        if ((adminOnly && me.role !== 'admin') || (supplierOnly && me.role !== 'supplier' && me.role !== 'admin')) {
          res.writeHead(302, { Location: home }); return res.end();
        }
      }
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-Frame-Options', 'SAMEORIGIN');
      if (p === '/app.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' }); return res.end(fs.readFileSync(path.join(ROOT, 'app.js'))); }
      if (p === '/' || p === '/index.html') {
        const homeFile = path.join(ROOT, 'pages/01-homepage/index.html');
        if (!fs.existsSync(homeFile)) { res.writeHead(404); return res.end('404'); }
        let html = fs.readFileSync(homeFile, 'utf8');
        html = html.replaceAll('../../assets/', '/assets/').replaceAll('"../', '"/pages/').replaceAll('"images/', '"/pages/01-homepage/images/');
        res.writeHead(200, { 'Content-Type': 'text/html' });
        return res.end(html.replace('</body>', '<script src="/app.js"></script></body>'));
      }
      if (p === '/all-screens' || p === '/all-screens/') p = '/index.html';
      if (p.endsWith('/')) p += 'index.html';
      const f = path.normalize(path.join(ROOT, p));
      if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('404'); }
      if (f.endsWith('.html')) {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        return res.end(fs.readFileSync(f, 'utf8').replace('</body>', '<script src="/app.js"></script></body>'));
      }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'public, max-age=86400' });
      fs.createReadStream(f).pipe(res);
    } catch (e) {
      console.error(e);
      if (!res.headersSent) send(res, 500, { error: 'server error' });
    }
  });
}

if (require.main === module) {
  if (!process.env.DATABASE_URL) { console.error('DATABASE_URL is required (Postgres). Refusing to start with file storage.'); process.exit(1); }
  const { Pool } = require('pg');
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL) ? false : { rejectUnauthorized: false },
    max: 5
  });
  initDb(pool)
    .then(() => createServer(pool).listen(PORT, () => console.log('Meet the People http://localhost:' + PORT + '/ (Postgres)')))
    .catch(e => { console.error('DB init failed', e); process.exit(1); });
}
module.exports = { createServer, initDb };
