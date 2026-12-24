// Meet the People — zero-dependency Node server (Render free friendly)
// Main target: Business / Startup / Product Idea. All categories present, unlimited via admin.
// Public identity by default; hidden mode per conversation with helper consent.
// Registration name+phone+email are admin-only, never shown to other users.
// AI Consultant: set AI_API_KEY (+ optional AI_API_URL, AI_MODEL) in server env. Owner pastes key himself.
const http = require('http');
const net = require('net');
const tls = require('tls');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, 'data.json');
const ADMIN_USER = process.env.ADMIN_USER || 'meetboss';
const ADMIN_PASS = process.env.ADMIN_PASS || 'meetboss123'; // owner: change via Render env ADMIN_PASS

const CATEGORY_SEED = [
  // [id, name, icon, group, disclaimer, focus]
  ['business','Business / Startup / Product Idea','💼','Work & Business',0,1],
  ['startup-validation','Startup Idea Validation','🚀','Work & Business',0,1],
  ['cofounder','Co-founder Finding','🤝','Work & Business',0,1],
  ['product-feedback','Product Idea Feedback','💡','Work & Business',0,1],
  ['business-planning','Business Planning','📋','Work & Business',0,0],
  ['marketing','Marketing & Sales','📣','Work & Business',0,0],
  ['funding','Funding / Investor Readiness','💰','Work & Business',1,0],
  ['freelancing','Freelancer / Agency','🧑‍💻','Work & Business',0,0],
  ['ecommerce','E-commerce / F-commerce','🛒','Work & Business',0,0],
  ['import-export','Import / Export','🌍','Work & Business',0,0],
  ['local-business','Local Business','🏪','Work & Business',0,0],
  ['job-career','Job / Career','🧭','Work & Business',0,0],
  ['education','Education Help','📚','Education',0,1],
  ['admission','Admission','🎓','Education',0,0],
  ['bcs','BCS / Govt Job Prep','🏛️','Education',0,0],
  ['english','English Speaking','🗣️','Education',0,0],
  ['coding','Coding / IT','💻','Education',0,0],
  ['study-abroad','Study Abroad','✈️','Education',1,0],
  ['thesis','Thesis / Research','🔬','Education',0,0],
  ['health','Health Sharing','❤️','Health & Mind',1,0],
  ['mind','Mind / Mental Support','🧠','Health & Mind',1,0],
  ['fitness','Fitness','🏃','Health & Mind',1,0],
  ['nutrition','Nutrition','🥗','Health & Mind',1,0],
  ['grief','Grief / Loss','🕊️','Health & Mind',1,0],
  ['friends','Friends','🤗','Life',0,0],
  ['adda','Lonely / Adda','🌙','Life',0,1],
  ['family','Marriage / Family','🏠','Life',1,0],
  ['parenting','Parenting','👶','Life',0,0],
  ['women-only','Women Only','🌸','Life',0,0],
  ['probashi','Probashi Life','🧳','Life',0,0],
  ['music','Music','🎵','Interests',0,0],
  ['film','Film / Drama','🎬','Interests',0,0],
  ['books','Books','📖','Interests',0,0],
  ['cricket','Sports / Cricket','🏏','Interests',0,0],
  ['travel','Travel','🧭','Interests',0,0],
  ['gaming','Gaming','🎮','Interests',0,0],
  ['cooking','Cooking','🍳','Interests',0,0],
  ['consultancy','Consultancy','🎯','Services',1,0],
  ['mentorship','Mentorship','🌱','Services',0,0],
  ['legal','Legal Help','⚖️','Services',1,0],
  ['finance','Finance / Tax','🧾','Services',1,0],
  ['visa','Visa / Immigration','🛂','Services',1,0],
  ['flatmate','House Rent / Flatmate','🔑','Services',0,0],
];

const DEFAULT_EMAIL_TEMPLATES = {
  verification: {
    subject: 'Verify your email — Meet the People',
    body: 'Hello {{name}},\n\nWelcome to Meet the People. Please verify your email to start talking with people.\n\nVerify link: {{link}}\nYour verification code: {{code}}\n\nThe link and code expire in 24 hours. If you did not create this account, ignore this email.\n\n— Meet the People',
  },
  welcome: {
    subject: 'Welcome to Meet the People, {{name}}!',
    body: 'Hello {{name}},\n\nYour email is verified. You can now Talk Now, create a Pitch Card and meet people by purpose — Business, Startup and Product Ideas first.\n\nOpen Meet the People: {{link}}\n\n— Meet the People',
  },
  passwordReset: {
    subject: 'Your Meet the People password was reset',
    body: 'Hello {{name}},\n\nYour Meet the People password has been reset. If this was you, login here: {{link}}\nIf this was not you, contact admin from the Contact page right away.\n\n— Meet the People',
  },
};
let db = { users: [], chats: [], pitches: [], reports: [], categories: [], sessions: [], announcements: [], contact: [], waitlist: [], emailTemplates: null, seq: 1 };
function emailTemplates() {
  if (!db.emailTemplates) db.emailTemplates = JSON.parse(JSON.stringify(DEFAULT_EMAIL_TEMPLATES));
  for (const k of Object.keys(DEFAULT_EMAIL_TEMPLATES)) {
    if (!db.emailTemplates[k]) db.emailTemplates[k] = { ...DEFAULT_EMAIL_TEMPLATES[k] };
  }
  return db.emailTemplates;
}
function renderTemplate(tpl, vars) {
  const fill = str => String(str || '').replace(/\{\{(name|link|code)\}\}/g, (_, k) => vars[k] || '');
  return { subject: fill(tpl.subject), body: fill(tpl.body) };
}
function smtpConfig() {
  const host = process.env.SMTP_HOST || '', port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER || '', pass = process.env.SMTP_PASS || '';
  const from = process.env.SMTP_FROM || user;
  return { host, port, user, pass, from, secure: process.env.SMTP_SECURE === 'true' || port === 465,
    configured: !!(host && from) };
}
// Minimal zero-dependency SMTP client (plain / STARTTLS / implicit TLS, AUTH LOGIN).
function smtpSend({ to, subject, body }) {
  const cfg = smtpConfig();
  if (!cfg.configured) return Promise.resolve({ sent: false, smtpConfigured: false, reason: 'SMTP not configured' });
  return new Promise(resolve => {
    let sock, buf = '', stage = 0, done = false;
    const finish = r => { if (!done) { done = true; try { sock && sock.destroy(); } catch {} resolve(r); } };
    const timer = setTimeout(() => finish({ sent: false, smtpConfigured: true, reason: 'SMTP timeout' }), 15000);
    const clear = r => { clearTimeout(timer); finish(r); };
    const sendLine = l => sock.write(l + '\r\n');
    const helo = () => sendLine('EHLO meet-the-people');
    function onData(d) {
      buf += d.toString();
      let idx;
      while ((idx = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, idx).trim(); buf = buf.slice(idx + 1);
        if (/^\d{3}-/.test(line)) { if (line.includes('STARTTLS')) sock._starttls = true; continue; }
        const code = Number(line.slice(0, 3));
        try {
          if (stage === 0) { if (code !== 220) return clear({ sent: false, smtpConfigured: true, reason: line }); stage = 1; helo(); }
          else if (stage === 1) {
            if (code >= 400) return clear({ sent: false, smtpConfigured: true, reason: line });
            if (sock._starttls && !cfg.secure && !sock._tlsUpgraded) {
              stage = 2; sendLine('STARTTLS');
            } else { stage = cfg.user ? 3 : 6; cfg.user ? sendLine('AUTH LOGIN') : sendLine('MAIL FROM:<' + cfg.from + '>'); }
          }
          else if (stage === 2) {
            if (code !== 220) return clear({ sent: false, smtpConfigured: true, reason: line });
            const plain = sock; plain.removeAllListeners('data');
            sock = tls.connect({ socket: plain, servername: cfg.host }, () => { sock._tlsUpgraded = true; stage = 1; buf = ''; helo(); });
            sock.on('data', onData); sock.on('error', e => clear({ sent: false, smtpConfigured: true, reason: e.message }));
          }
          else if (stage === 3) { stage = 4; sendLine(Buffer.from(cfg.user).toString('base64')); }
          else if (stage === 4) { stage = 5; sendLine(Buffer.from(cfg.pass).toString('base64')); }
          else if (stage === 5) { if (code >= 400) return clear({ sent: false, smtpConfigured: true, reason: 'SMTP auth failed: ' + line }); stage = 6; sendLine('MAIL FROM:<' + cfg.from + '>'); }
          else if (stage === 6) { if (code >= 400) return clear({ sent: false, smtpConfigured: true, reason: line }); stage = 7; sendLine('RCPT TO:<' + to + '>'); }
          else if (stage === 7) { if (code >= 400) return clear({ sent: false, smtpConfigured: true, reason: line }); stage = 8; sendLine('DATA'); }
          else if (stage === 8) {
            if (code !== 354) return clear({ sent: false, smtpConfigured: true, reason: line });
            stage = 9;
            const msg = 'From: Meet the People <' + cfg.from + '>\r\nTo: <' + to + '>\r\nSubject: ' +
              '=?UTF-8?B?' + Buffer.from(subject).toString('base64') + '?=\r\nMIME-Version: 1.0\r\n' +
              'Content-Type: text/plain; charset=utf-8\r\n\r\n' +
              body.replace(/\r?\n/g, '\r\n').replace(/^\./gm, '..') + '\r\n.\r\n';
            sock.write(msg);
          }
          else if (stage === 9) {
            if (code >= 400) return clear({ sent: false, smtpConfigured: true, reason: line });
            try { sendLine('QUIT'); } catch {}
            return clear({ sent: true, smtpConfigured: true });
          }
        } catch (e) { return clear({ sent: false, smtpConfigured: true, reason: e.message }); }
      }
    }
    sock = cfg.secure
      ? tls.connect({ host: cfg.host, port: cfg.port, servername: cfg.host })
      : net.connect({ host: cfg.host, port: cfg.port });
    sock.on('data', onData);
    sock.on('error', e => clear({ sent: false, smtpConfigured: true, reason: e.message }));
  });
}
async function sendTemplatedEmail(kind, user, vars) {
  const tpl = emailTemplates()[kind] || DEFAULT_EMAIL_TEMPLATES[kind];
  const { subject, body } = renderTemplate(tpl, { name: user.name || '', link: '', code: '', ...vars });
  const r = await smtpSend({ to: user.email, subject, body });
  return { ...r, preview: { subject, body } };
}
function appBase(req) {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, '');
  const host = req && req.headers && req.headers.host;
  if (host && !/localhost|127\.0\.0\.1/.test(host)) return 'https://' + host;
  return host ? 'http://' + host : 'https://meet-the-people.onrender.com';
}
function issueVerification(u) {
  u.emailVerified = false;
  u.verifyCode = String(Math.floor(100000 + Math.random() * 900000));
  u.verifyToken = crypto.randomBytes(24).toString('hex');
  u.verifyExpires = now() + 24 * 3600 * 1000;
  u.verifySentAt = now();
}
function verifyLink(u, req) { return appBase(req) + '/#/verify?token=' + u.verifyToken; }
async function sendVerification(u, req) {
  return sendTemplatedEmail('verification', u, { link: verifyLink(u, req), code: u.verifyCode });
}
const isUnverified = u => u && !u.guest && u.emailVerified === false;
function seedCategories() {
  if (!db.categories.length) db.categories = CATEGORY_SEED.map(([id,name,icon,group,disclaimer,focus]) =>
    ({ id, name, icon, group, disclaimer: !!disclaimer, focus: !!focus, hidden: false }));
}
function load() {
  try { if (fs.existsSync(DATA_FILE)) db = Object.assign(db, JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'))); } catch (e) { console.error('data load', e.message); }
  if (!Array.isArray(db.waitlist)) db.waitlist = [];
  emailTemplates();
  // Legacy registered users (created before email verification existed) stay verified.
  db.users.forEach(u => { if (!u.guest && u.emailVerified === undefined) u.emailVerified = true; });
  seedCategories();
}
let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { try { fs.writeFileSync(DATA_FILE, JSON.stringify(db)); } catch (e) { console.error('save', e.message); } }, 200);
}
load();

const id = p => p + '_' + crypto.randomBytes(6).toString('hex');
const now = () => Date.now();
const hash = (pw, salt) => crypto.scryptSync(String(pw), salt, 32).toString('hex');
function makeUser(fields) {
  const salt = crypto.randomBytes(8).toString('hex');
  return Object.assign({
    id: id('u'), guest: false, name: '', phone: '', email: '', salt, passHash: '',
    bio: '', role: '', skills: [], categories: [], scope: 'BD', acceptHidden: true,
    helper: false, badge: '', ratingSum: 0, ratingCount: 0, banned: false,
    favorites: [], blocked: [], notifications: [], lastSeen: now(), createdAt: now(),
    callOn: false, emailVerified: false, verifyCode: '', verifyToken: '', verifyExpires: 0, verifySentAt: 0,
    alias: 'Person#' + Math.floor(1000 + Math.random() * 9000),
  }, fields);
}
const byId = uid => db.users.find(u => u.id === uid);
const online = u => u && now() - u.lastSeen < 60000;
function publicUser(u, viewer) {
  if (!u) return null;
  return { id: u.id, name: u.guest ? 'Guest' : u.name, guest: u.guest, bio: u.bio, role: u.role,
    skills: u.skills, categories: u.categories, scope: u.scope, helper: u.helper, badge: u.badge,
    acceptHidden: u.acceptHidden, online: online(u), emailVerified: u.guest ? true : !!u.emailVerified,
    rating: u.ratingCount ? Math.round(u.ratingSum / u.ratingCount * 10) / 10 : null, ratingCount: u.ratingCount,
    favorite: viewer ? viewer.favorites.includes(u.id) : false };
}
function notify(u, text, kind) { if (u) { u.notifications.unshift({ id: id('n'), text, kind: kind || 'info', at: now(), read: false }); u.notifications = u.notifications.slice(0, 50); } }
function chatView(c, me) {
  const other = byId(c.a === me.id ? c.b : c.a);
  const hiddenForMe = c.hidden && !c.revealed.includes(me.id);
  const otherHidden = c.hidden && !c.revealed.includes(other ? other.id : '');
  return {
    id: c.id, category: c.category, scope: c.scope, hidden: c.hidden, active: c.active,
    createdAt: c.createdAt, endedAt: c.endedAt || null,
    partner: otherHidden
      ? { id: other.id, name: other.alias, hidden: true, online: online(other), guest: other.guest,
          favorite: me.favorites.includes(other.id), emailVerified: !!other.emailVerified }
      : publicUser(other, me),
    partnerHidden: otherHidden, iAmHidden: hiddenForMe,
    reveal: c.reveal, // {from, status}
    messages: c.messages.slice(-200),
    call: c.call || null,
  };
}
function newChat(a, b, category, scope, hidden) {
  const c = { id: id('c'), a, b, category, scope, hidden: !!hidden, revealed: [], reveal: null,
    messages: [], active: true, createdAt: now(), endedAt: null, call: null, ratedBy: [] };
  db.chats.push(c); save(); return c;
}
const queue = []; // {uid, category, scope, hidden, at}
function tryMatch(me, category, scope, hidden) {
  for (let i = 0; i < queue.length; i++) {
    const q = queue[i];
    if (q.uid === me.id) continue;
    const other = byId(q.uid);
    if (!other || !online(other) || other.banned || isUnverified(other)) { queue.splice(i--, 1); continue; }
    if (q.category !== category || q.scope !== scope) continue;
    if (me.blocked.includes(other.id) || other.blocked.includes(me.id)) continue;
    const wantHidden = hidden || q.hidden;
    if (wantHidden && !(me.acceptHidden && other.acceptHidden)) continue;
    queue.splice(i, 1);
    const c = newChat(me.id, other.id, category, scope, wantHidden);
    notify(other, 'You matched with someone in ' + category, 'match');
    return c;
  }
  if (!queue.find(q => q.uid === me.id)) queue.push({ uid: me.id, category, scope, hidden: !!hidden, at: now() });
  return null;
}

const tokens = new Map(); // token -> uid ('admin' for admin)
function auth(req) {
  const t = (req.headers.authorization || '').replace('Bearer ', '');
  const uid = tokens.get(t);
  if (!uid) return null;
  if (uid === 'admin') return { admin: true, id: 'admin', name: 'Admin' };
  const u = byId(uid);
  if (u) u.lastSeen = now();
  return u || null;
}
function send(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}
function readBody(req) {
  return new Promise(resolve => {
    let s = ''; req.on('data', d => { s += d; if (s.length > 1e6) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(s || '{}')); } catch { resolve({}); } });
  });
}
const clean = (s, n) => String(s || '').trim().slice(0, n || 500);
const badWords = ['mlm','crypto scheme','advance fee','send money first','টাকা পাঠান আগে'];
function redactHidden(text) {
  return text.replace(/(\+?880|0)1[3-9]\d{8}/g, '[phone hidden]').replace(/https?:\/\/\S+/g, '[link hidden]');
}

async function aiConsultant(message, category) {
  const key = process.env.AI_API_KEY;
  if (!key) return null;
  const url = process.env.AI_API_URL || 'https://api.deepseek.com/chat/completions';
  const model = process.env.AI_MODEL || 'deepseek-chat';
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
    body: JSON.stringify({ model, messages: [
      { role: 'system', content: 'You are the AI Consultant of Meet the People, a purpose-based people meeting platform (main target Business/Startup/Product Idea). You are clearly an AI, never claim to be human or a verified expert. Give practical general guidance, suggest the right category/helper on the platform. For health/mental topics: no diagnosis/treatment/therapy, encourage professional help and crisis helpline if needed. Reply in the user language (English/Bengali/Banglish). Category: ' + (category || 'general') },
      { role: 'user', content: message } ] }) });
  const j = await r.json();
  return j.choices && j.choices[0] && j.choices[0].message.content;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  try {
    if (!p.startsWith('/api/')) {
      // static SPA + SEO info routes all serve index.html
      const file = p === '/' ? 'index.html' : p.slice(1);
      const fp = path.join(__dirname, 'public', file);
      if (file && !file.includes('..') && fs.existsSync(fp) && fs.statSync(fp).isFile()) {
        const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.ico': 'image/x-icon', '.svg': 'image/svg+xml', '.txt': 'text/plain', '.xml': 'application/xml' };
        const ct = types[path.extname(fp)] || 'application/octet-stream';
        res.writeHead(200, { 'Content-Type': ct.startsWith('image/') ? ct : ct + '; charset=utf-8' });
        return res.end(fs.readFileSync(fp));
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(fs.readFileSync(path.join(__dirname, 'public', 'index.html')));
    }

    const body = req.method === 'POST' ? await readBody(req) : {};
    const me = auth(req);
    const need = () => { if (!me || me.admin) { send(res, 401, { error: 'login_required' }); return true; } if (me.banned) { send(res, 403, { error: 'banned' }); return true; } return false; };
    const needVerified = () => { if (need()) return true;
      if (isUnverified(me)) { send(res, 403, { error: 'email_not_verified', message: 'Please verify your email first. Check your inbox or resend the verification email.' }); return true; } return false; };

    if (p === '/api/health') return send(res, 200, { ok: true, users: db.users.length, chats: db.chats.length, categories: db.categories.length, aiConfigured: !!process.env.AI_API_KEY, smtpConfigured: smtpConfig().configured });
    if (p === '/api/categories') {
      const counts = {};
      db.users.forEach(u => { if (online(u)) u.categories.forEach(c => counts[c] = (counts[c] || 0) + 1); });
      return send(res, 200, { categories: db.categories.filter(c => !c.hidden).map(c => ({ ...c, online: counts[c.id] || 0 })) });
    }
    if (p === '/api/register' && req.method === 'POST') {
      const name = clean(body.name, 60), phone = clean(body.phone, 20), email = clean(body.email, 80).toLowerCase(), pw = String(body.password || '');
      if (!name || !phone || !email || pw.length < 6) return send(res, 400, { error: 'Name, phone, email and a 6+ character password are required.' });
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return send(res, 400, { error: 'Invalid email.' });
      if (db.users.find(u => !u.guest && (u.email === email || u.phone === phone))) return send(res, 409, { error: 'Phone or email already registered.' });
      const u = makeUser({ name, phone, email, scope: body.scope === 'GLOBAL' ? 'GLOBAL' : 'BD',
        categories: Array.isArray(body.categories) ? body.categories.slice(0, 10) : [],
        role: clean(body.role, 60), skills: Array.isArray(body.skills) ? body.skills.slice(0, 10).map(s => clean(s, 30)) : [],
        bio: clean(body.bio, 300), helper: !!body.helper, acceptHidden: body.acceptHidden !== false });
      u.passHash = hash(pw, u.salt);
      issueVerification(u);
      db.users.push(u); save();
      const mail = await sendVerification(u, req).catch(e => ({ sent: false, smtpConfigured: smtpConfig().configured, reason: e.message }));
      const t = id('t'); tokens.set(t, u.id);
      return send(res, 200, { token: t, me: publicUser(u, u), emailVerified: false,
        verification: { sent: !!mail.sent, smtpConfigured: !!mail.smtpConfigured,
          message: mail.sent ? 'Verification email sent. Open the link or enter the 6-digit code.'
            : 'Account created. Email sending (SMTP) is not configured yet — admin can see your verification link/code in Admin → Email settings.' } });
    }
    if (p === '/api/verify-email' && req.method === 'POST') {
      const tokenIn = clean(body.token, 100), codeIn = clean(body.code, 10), emailIn = clean(body.email, 80).toLowerCase();
      let u = null;
      if (tokenIn) u = db.users.find(x => !x.guest && x.verifyToken && x.verifyToken === tokenIn);
      else if (codeIn) u = db.users.find(x => !x.guest && x.verifyCode === codeIn && (!emailIn || x.email === emailIn) && (!me || me.admin || x.id === me.id));
      if (!u) return send(res, 404, { error: 'Invalid verification link or code.' });
      if (u.emailVerified) return send(res, 200, { ok: true, alreadyVerified: true });
      if (u.verifyExpires && u.verifyExpires < now()) return send(res, 410, { error: 'Verification link/code expired. Please resend.' });
      u.emailVerified = true; u.verifyCode = ''; u.verifyToken = ''; u.verifyExpires = 0; save();
      sendTemplatedEmail('welcome', u, { link: appBase(req) + '/' }).catch(() => {});
      return send(res, 200, { ok: true, emailVerified: true });
    }
    if (p === '/api/resend-verification' && req.method === 'POST') {
      if (need()) return;
      if (me.guest) return send(res, 400, { error: 'Guests do not need email verification.' });
      if (me.emailVerified) return send(res, 200, { ok: true, alreadyVerified: true });
      const cooldown = Number(process.env.VERIFY_RESEND_COOLDOWN_MS ?? 60000);
      if (me.verifySentAt && now() - me.verifySentAt < cooldown)
        return send(res, 429, { error: 'Please wait a minute before resending.' });
      issueVerification(me); save();
      const mail = await sendVerification(me, req).catch(e => ({ sent: false, smtpConfigured: smtpConfig().configured, reason: e.message }));
      return send(res, 200, { ok: true, sent: !!mail.sent, smtpConfigured: !!mail.smtpConfigured,
        message: mail.sent ? 'Verification email resent.' : 'SMTP is not configured yet — admin can see your new link/code in Admin → Email settings.' });
    }
    if (p === '/api/login' && req.method === 'POST') {
      const who = clean(body.who, 80).toLowerCase();
      const u = db.users.find(x => !x.guest && (x.email === who || x.phone === body.who || x.name.toLowerCase() === who));
      if (!u || hash(body.password || '', u.salt) !== u.passHash) return send(res, 401, { error: 'Wrong login or password.' });
      if (u.banned) return send(res, 403, { error: 'banned' });
      u.lastSeen = now(); save();
      const t = id('t'); tokens.set(t, u.id);
      return send(res, 200, { token: t, me: publicUser(u, u), emailVerified: !!u.emailVerified });
    }
    if (p === '/api/guest' && req.method === 'POST') {
      const u = makeUser({ guest: true, emailVerified: true, name: 'Guest', scope: body.scope === 'GLOBAL' ? 'GLOBAL' : 'BD',
        categories: Array.isArray(body.categories) ? body.categories.slice(0, 5) : [] });
      db.users.push(u); save();
      const t = id('t'); tokens.set(t, u.id);
      return send(res, 200, { token: t, me: publicUser(u, u) });
    }
    if (p === '/api/forgot' && req.method === 'POST') {
      const u = db.users.find(x => !x.guest && x.email === clean(body.email, 80).toLowerCase() && x.phone === clean(body.phone, 20));
      if (!u) return send(res, 404, { error: 'No account with that email + phone.' });
      if (String(body.password || '').length < 6) return send(res, 400, { error: 'Password must be 6+ characters.' });
      u.salt = crypto.randomBytes(8).toString('hex'); u.passHash = hash(body.password, u.salt); save();
      sendTemplatedEmail('passwordReset', u, { link: appBase(req) + '/#/login' }).catch(() => {});
      return send(res, 200, { ok: true });
    }
    if (p === '/api/me') { if (need()) return; return send(res, 200, { me: { ...publicUser(me, me), email: me.guest ? '' : me.email, emailVerified: me.guest ? true : !!me.emailVerified, favorites: me.favorites, acceptHidden: me.acceptHidden, callOn: me.callOn, notifications: me.notifications, blocked: me.blocked } }); }
    if (p === '/api/profile' && req.method === 'POST') {
      if (need()) return;
      if (body.name !== undefined && !me.guest) me.name = clean(body.name, 60) || me.name;
      me.bio = clean(body.bio, 300); me.role = clean(body.role, 60);
      me.skills = Array.isArray(body.skills) ? body.skills.slice(0, 10).map(s => clean(s, 30)) : me.skills;
      me.categories = Array.isArray(body.categories) ? body.categories.slice(0, 10) : me.categories;
      me.helper = !!body.helper; me.acceptHidden = body.acceptHidden !== false;
      me.scope = body.scope === 'GLOBAL' ? 'GLOBAL' : 'BD'; me.callOn = !!body.callOn;
      save(); return send(res, 200, { me: publicUser(me, me) });
    }
    if (p === '/api/preferences' && req.method === 'POST') {
      if (need()) return;
      if (body.acceptHidden !== undefined) me.acceptHidden = !!body.acceptHidden;
      if (body.callOn !== undefined) me.callOn = !!body.callOn;
      if (body.scope !== undefined) me.scope = body.scope === 'GLOBAL' ? 'GLOBAL' : 'BD';
      save(); return send(res, 200, { me: { ...publicUser(me, me), favorites: me.favorites } });
    }
    if (p === '/api/notify-when' && req.method === 'POST') {
      if (needVerified()) return;
      const category = clean(body.category, 40) || 'business', scope = body.scope === 'GLOBAL' ? 'GLOBAL' : 'BD';
      if (!db.waitlist.find(w => w.uid === me.id && w.category === category && w.scope === scope))
        db.waitlist.push({ uid: me.id, category, scope, at: now() });
      save(); return send(res, 200, { ok: true, message: 'We will notify you here when someone joins this category.' });
    }
    if (p === '/api/people') {
      const cat = url.searchParams.get('category') || '', scope = url.searchParams.get('scope') || '';
      let list = db.users.filter(u => !u.banned && (!cat || u.categories.includes(cat)) && (!scope || u.scope === scope));
      list.sort((a, b) => (online(b) - online(a)) || (b.helper - a.helper));
      return send(res, 200, { people: list.slice(0, 100).map(u => publicUser(u, me && !me.admin ? me : null)) });
    }
    if (p === '/api/user') {
      const u = byId(url.searchParams.get('id'));
      if (!u) return send(res, 404, { error: 'not found' });
      const pitches = db.pitches.filter(x => x.uid === u.id && x.public);
      return send(res, 200, { user: publicUser(u, me && !me.admin ? me : null), pitches });
    }
    if (p === '/api/talk-now' && req.method === 'POST') {
      if (needVerified()) return;
      const category = clean(body.category, 40) || 'business', scope = body.scope === 'GLOBAL' ? 'GLOBAL' : 'BD';
      const existing = db.chats.find(c => c.active && (c.a === me.id || c.b === me.id) && c.category === category);
      if (existing) return send(res, 200, { chat: chatView(existing, me) });
      // notify waitlisted users that someone is looking in this category/scope
      db.waitlist = db.waitlist.filter(w => {
        if (w.category === category && w.scope === scope && w.uid !== me.id) {
          notify(byId(w.uid), 'Someone is now looking to talk in ' + category + ' (' + scope + '). Open Talk Now!', 'match');
          return false;
        }
        return now() - w.at < 7 * 24 * 3600 * 1000;
      });
      const c = tryMatch(me, category, scope, !!body.hidden);
      if (c) return send(res, 200, { chat: chatView(c, me) });
      return send(res, 200, { waiting: true, queue: queue.filter(q => q.category === category && q.scope === scope).length });
    }
    if (p === '/api/talk-cancel' && req.method === 'POST') {
      if (need()) return;
      const i = queue.findIndex(q => q.uid === me.id); if (i >= 0) queue.splice(i, 1);
      return send(res, 200, { ok: true });
    }
    if (p === '/api/request-talk' && req.method === 'POST') {
      if (needVerified()) return;
      const other = byId(body.to);
      if (!other || other.id === me.id) return send(res, 404, { error: 'User not found.' });
      if (isUnverified(other)) return send(res, 403, { error: 'This person has not verified their email yet.' });
      if (me.blocked.includes(other.id) || other.blocked.includes(me.id)) return send(res, 403, { error: 'Blocked.' });
      const hidden = !!body.hidden;
      if (hidden && !other.acceptHidden) return send(res, 403, { error: 'This person does not accept hidden requests.' });
      let c = db.chats.find(x => x.active && ((x.a === me.id && x.b === other.id) || (x.a === other.id && x.b === me.id)));
      if (!c) c = newChat(me.id, other.id, clean(body.category, 40) || 'business', me.scope, hidden);
      notify(other, (hidden ? me.alias : me.name) + ' wants to talk with you', 'request'); save();
      return send(res, 200, { chat: chatView(c, me) });
    }
    if (p === '/api/my-chats') {
      if (need()) return;
      const list = db.chats.filter(c => c.a === me.id || c.b === me.id).sort((a, b) => b.createdAt - a.createdAt);
      return send(res, 200, { chats: list.map(c => ({ ...chatView(c, me), messages: c.messages.slice(-1) })) });
    }
    if (p === '/api/chat') {
      if (need()) return;
      const c = db.chats.find(x => x.id === url.searchParams.get('id') && (x.a === me.id || x.b === me.id));
      if (!c) return send(res, 404, { error: 'chat not found' });
      return send(res, 200, { chat: chatView(c, me) });
    }
    if (p === '/api/message' && req.method === 'POST') {
      if (needVerified()) return;
      const c = db.chats.find(x => x.id === body.chatId && (x.a === me.id || x.b === me.id));
      if (!c || !c.active) return send(res, 404, { error: 'chat ended' });
      let text = clean(body.text, 2000); if (!text) return send(res, 400, { error: 'empty' });
      if (c.hidden) text = redactHidden(text);
      const flag = badWords.some(w => text.toLowerCase().includes(w));
      c.messages.push({ id: id('m'), from: me.id, text, at: now(), flag });
      const other = byId(c.a === me.id ? c.b : c.a);
      if (flag) db.reports.push({ id: id('r'), chatId: c.id, from: 'auto', against: me.id, reason: 'Possible scam keyword', detail: text.slice(0, 200), at: now(), status: 'open' });
      save();
      return send(res, 200, { chat: chatView(c, me) });
    }
    if (p === '/api/chat-end' && req.method === 'POST') {
      if (need()) return;
      const c = db.chats.find(x => x.id === body.chatId && (x.a === me.id || x.b === me.id));
      if (c) { c.active = false; c.endedAt = now(); save(); }
      return send(res, 200, { ok: true });
    }
    if (p === '/api/chat-hidden' && req.method === 'POST') {
      if (needVerified()) return;
      const c = db.chats.find(x => x.id === body.chatId && (x.a === me.id || x.b === me.id));
      if (!c) return send(res, 404, { error: 'chat not found' });
      if (body.hidden) {
        const other = byId(c.a === me.id ? c.b : c.a);
        if (other && !other.acceptHidden) return send(res, 403, { error: 'Your partner does not accept hidden mode.' });
        c.hidden = true; c.revealed = [];
        notify(other, 'Your chat partner switched this chat to hidden mode', 'info');
      }
      save(); return send(res, 200, { chat: chatView(c, me) });
    }
    if (p === '/api/reveal' && req.method === 'POST') {
      if (need()) return;
      const c = db.chats.find(x => x.id === body.chatId && (x.a === me.id || x.b === me.id));
      if (!c) return send(res, 404, { error: 'chat not found' });
      if (body.action === 'request') {
        c.reveal = { from: me.id, status: 'pending' };
        notify(byId(c.a === me.id ? c.b : c.a), 'Your chat partner wants to reveal identity', 'reveal');
      } else if (body.action === 'accept' && c.reveal && c.reveal.from !== me.id) {
        c.revealed = [c.a, c.b]; c.reveal.status = 'accepted';
      } else if (body.action === 'decline') { c.reveal = { from: c.reveal ? c.reveal.from : '', status: 'declined' }; }
      save(); return send(res, 200, { chat: chatView(c, me) });
    }
    if (p === '/api/favorite' && req.method === 'POST') {
      if (need()) return;
      const i = me.favorites.indexOf(body.userId);
      if (i >= 0) me.favorites.splice(i, 1); else me.favorites.push(body.userId);
      save(); return send(res, 200, { favorites: me.favorites });
    }
    if (p === '/api/favorites') {
      if (need()) return;
      return send(res, 200, { people: me.favorites.map(x => publicUser(byId(x), me)).filter(Boolean) });
    }
    if (p === '/api/block' && req.method === 'POST') {
      if (need()) return;
      if (!me.blocked.includes(body.userId)) me.blocked.push(body.userId);
      db.chats.forEach(c => { if ((c.a === me.id && c.b === body.userId) || (c.b === me.id && c.a === body.userId)) { c.active = false; c.endedAt = now(); } });
      save(); return send(res, 200, { ok: true });
    }
    if (p === '/api/report' && req.method === 'POST') {
      if (need()) return;
      db.reports.push({ id: id('r'), chatId: body.chatId || '', from: me.id, against: body.against || '', reason: clean(body.reason, 80), detail: clean(body.detail, 500), at: now(), status: 'open' });
      save(); return send(res, 200, { ok: true });
    }
    if (p === '/api/pitches') {
      return send(res, 200, { pitches: db.pitches.filter(x => x.public).slice(-100).reverse().map(x => ({ ...x, owner: publicUser(byId(x.uid), me && !me.admin ? me : null) })) });
    }
    if (p === '/api/pitch' && req.method === 'POST') {
      if (need()) return;
      if (me.guest) return send(res, 403, { error: 'Register to create a pitch card.' });
      const pitch = { id: id('p'), uid: me.id, title: clean(body.title, 100), subcategory: clean(body.subcategory, 40),
        problem: clean(body.problem, 500), solution: clean(body.solution, 500), market: clean(body.market, 300),
        revenue: clean(body.revenue, 300), need: clean(body.need, 300), public: body.public !== false, at: now() };
      if (!pitch.title || !pitch.problem || !pitch.solution) return send(res, 400, { error: 'Title, problem and solution are required.' });
      db.pitches.push(pitch); save();
      return send(res, 200, { pitch });
    }
    if (p === '/api/my-pitches') { if (need()) return; return send(res, 200, { pitches: db.pitches.filter(x => x.uid === me.id).reverse() }); }
    if (p === '/api/pitch-delete' && req.method === 'POST') {
      if (need()) return;
      db.pitches = db.pitches.filter(x => !(x.id === body.id && x.uid === me.id)); save();
      return send(res, 200, { ok: true });
    }
    if (p === '/api/rate' && req.method === 'POST') {
      if (need()) return;
      const c = db.chats.find(x => x.id === body.chatId && (x.a === me.id || x.b === me.id));
      const other = c && byId(c.a === me.id ? c.b : c.a);
      if (!other || c.ratedBy.includes(me.id)) return send(res, 400, { error: 'Already rated.' });
      const stars = Math.max(1, Math.min(5, Number(body.stars) || 5));
      other.ratingSum += stars; other.ratingCount++; c.ratedBy.push(me.id); save();
      return send(res, 200, { ok: true });
    }
    if (p === '/api/notifications') { if (need()) return; return send(res, 200, { notifications: me.notifications }); }
    if (p === '/api/notifications-read' && req.method === 'POST') { if (need()) return; me.notifications.forEach(n => n.read = true); save(); return send(res, 200, { ok: true }); }
    if (p === '/api/contact' && req.method === 'POST') {
      db.contact.push({ id: id('ct'), name: clean(body.name, 60), email: clean(body.email, 80), message: clean(body.message, 1000), at: now() });
      save(); return send(res, 200, { ok: true });
    }
    if (p === '/api/ai' && req.method === 'POST') {
      const msg = clean(body.message, 1000);
      if (!msg) return send(res, 400, { error: 'empty' });
      try {
        const reply = await aiConsultant(msg, clean(body.category, 40));
        if (reply) return send(res, 200, { reply, ai: true, configured: true });
      } catch (e) { console.error('ai', e.message); }
      return send(res, 200, { ai: true, configured: false,
        reply: '🤖 AI Consultant is not switched on yet — the owner will add the API key in server settings. Meanwhile, pick a category above and Talk Now to meet a real person. For business ideas, create a Pitch Card (Problem → Solution → Market → Revenue → Need) and ask for feedback in Business / Startup.' });
    }
    // WebRTC signaling (poll-based, STUN only — same known limit as BD Stranger)
    if (p === '/api/call' && req.method === 'POST') {
      if (need()) return;
      const c = db.chats.find(x => x.id === body.chatId && (x.a === me.id || x.b === me.id));
      if (!c) return send(res, 404, { error: 'chat not found' });
      if (body.action === 'start') c.call = { from: me.id, type: body.type === 'video' ? 'video' : 'voice', status: 'ringing', offer: body.offer || null, answer: null, ice: [], at: now() };
      else if (body.action === 'accept' && c.call) { c.call.status = 'active'; c.call.answer = body.answer || null; }
      else if (body.action === 'ice' && c.call) c.call.ice.push({ from: me.id, candidate: body.candidate });
      else if (body.action === 'end' || body.action === 'decline') c.call = null;
      save(); return send(res, 200, { call: c.call });
    }
    // ---- Admin ----
    if (p === '/api/admin/login' && req.method === 'POST') {
      if (body.user === ADMIN_USER && body.password === ADMIN_PASS) {
        const t = id('t'); tokens.set(t, 'admin'); return send(res, 200, { token: t });
      }
      return send(res, 401, { error: 'Wrong admin login.' });
    }
    if (p.startsWith('/api/admin/')) {
      if (!me || !me.admin) return send(res, 401, { error: 'admin login required' });
      if (p === '/api/admin/overview') return send(res, 200, {
        users: db.users.length, registered: db.users.filter(u => !u.guest).length,
        online: db.users.filter(online).length, chats: db.chats.length,
        liveChats: db.chats.filter(c => c.active).length, pitches: db.pitches.length,
        reportsOpen: db.reports.filter(r => r.status === 'open').length,
        aiConfigured: !!process.env.AI_API_KEY, categories: db.categories.length,
        smtpConfigured: smtpConfig().configured,
        pendingVerification: db.users.filter(u => isUnverified(u)).length });
      if (p === '/api/admin/users') return send(res, 200, { users: db.users.slice().reverse().map(u => ({
        ...publicUser(u, null), phone: u.phone, email: u.email, banned: u.banned, createdAt: u.createdAt,
        emailVerified: u.guest ? true : !!u.emailVerified })) });
      if (p === '/api/admin/chats') return send(res, 200, { chats: db.chats.slice().reverse().slice(0, 100).map(c => ({
        id: c.id, category: c.category, hidden: c.hidden, active: c.active, createdAt: c.createdAt, endedAt: c.endedAt,
        a: byId(c.a) ? byId(c.a).name : '?', b: byId(c.b) ? byId(c.b).name : '?', messages: c.messages })) });
      if (p === '/api/admin/reports') return send(res, 200, { reports: db.reports.slice().reverse() });
      if (p === '/api/admin/categories') return send(res, 200, { categories: db.categories });
      if (p === '/api/admin/contact') return send(res, 200, { contact: db.contact.slice().reverse() });
      if (p === '/api/admin/email-settings') {
        const cfg = smtpConfig();
        return send(res, 200, {
          smtp: { host: cfg.host, port: cfg.port, user: cfg.user, from: cfg.from, secure: cfg.secure,
            configured: cfg.configured, passSet: !!cfg.pass, passMasked: cfg.pass ? '••••••••' : '' },
          note: cfg.configured ? 'SMTP is configured via Render env vars (SMTP_HOST/PORT/USER/PASS/FROM). Password is never shown.'
            : 'SMTP is NOT configured yet. Real verification emails cannot be sent until the owner sets SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM in Render env. Until then, pending users and their verification link/code are shown below for testing.',
          templates: emailTemplates(),
          placeholders: ['{{name}}', '{{link}}', '{{code}}'],
          pending: db.users.filter(u => isUnverified(u)).map(u => ({
            id: u.id, name: u.name, email: u.email, phone: u.phone, createdAt: u.createdAt,
            code: u.verifyCode, link: verifyLink(u, req), expires: u.verifyExpires })),
        });
      }
      if (p === '/api/admin/email-templates' && req.method === 'POST') {
        const incoming = body.templates || {};
        for (const k of ['verification', 'welcome', 'passwordReset']) {
          if (incoming[k]) {
            const subject = clean(incoming[k].subject, 200), bodyText = String(incoming[k].body || '').slice(0, 5000);
            if (!subject || !bodyText) return send(res, 400, { error: k + ' template needs subject and body.' });
            emailTemplates()[k] = { subject, body: bodyText };
          }
        }
        save(); return send(res, 200, { ok: true, templates: emailTemplates() });
      }
      if (p === '/api/admin/email-test' && req.method === 'POST') {
        const to = clean(body.to, 80).toLowerCase();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return send(res, 400, { error: 'Enter a valid test email address.' });
        const kind = ['verification', 'welcome', 'passwordReset'].includes(body.template) ? body.template : 'verification';
        const sample = { name: 'Test User', email: to };
        const r = await sendTemplatedEmail(kind, sample,
          { link: appBase(req) + '/#/verify?token=TESTTOKEN', code: '123456' })
          .catch(e => ({ sent: false, smtpConfigured: smtpConfig().configured, reason: e.message, preview: null }));
        return send(res, 200, { ok: true, sent: !!r.sent, smtpConfigured: !!r.smtpConfigured,
          reason: r.reason || '', preview: r.preview,
          message: r.sent ? 'Test email sent to ' + to
            : 'SMTP not configured / send failed — preview below shows exactly what would be sent.' });
      }
      if (p === '/api/admin/action' && req.method === 'POST') {
        if (body.action === 'ban') { const u = byId(body.userId); if (u) u.banned = true; }
        if (body.action === 'unban') { const u = byId(body.userId); if (u) u.banned = false; }
        if (body.action === 'badge') { const u = byId(body.userId); if (u) u.badge = clean(body.badge, 80); }
        if (body.action === 'report-close') { const r = db.reports.find(x => x.id === body.reportId); if (r) r.status = 'closed'; }
        if (body.action === 'category-add') {
          const name = clean(body.name, 60); if (!name) return send(res, 400, { error: 'name required' });
          db.categories.push({ id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name, icon: clean(body.icon, 4) || '✨',
            group: clean(body.group, 40) || 'More', disclaimer: !!body.disclaimer, focus: false, hidden: false });
        }
        if (body.action === 'verify-user') { const u = byId(body.userId);
          if (u) { u.emailVerified = true; u.verifyCode = ''; u.verifyToken = ''; u.verifyExpires = 0;
            notify(u, 'Your email has been verified by admin. You can now Talk Now!', 'info'); } }
        if (body.action === 'resend-verification') { const u = byId(body.userId);
          if (u && isUnverified(u)) { issueVerification(u); save();
            const mail = await sendVerification(u, req).catch(e => ({ sent: false, reason: e.message }));
            return send(res, 200, { ok: true, sent: !!mail.sent, smtpConfigured: smtpConfig().configured,
              code: u.verifyCode, link: verifyLink(u, req) }); } }
        if (body.action === 'category-hide') { const c = db.categories.find(x => x.id === body.categoryId); if (c) c.hidden = !c.hidden; }
        save(); return send(res, 200, { ok: true });
      }
    }
    return send(res, 404, { error: 'not found' });
  } catch (e) {
    console.error(e); return send(res, 500, { error: 'server error' });
  }
});
server.listen(PORT, () => console.log('Meet the People on :' + PORT));
