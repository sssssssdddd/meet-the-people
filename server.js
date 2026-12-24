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
let db = { users: [], chats: [], pitches: [], reports: [], categories: [], sessions: [], announcements: [], contact: [], waitlist: [], visits: [], calls: [], emailTemplates: null, seq: 1, categoryRequests: [], stories: [], battles: [], collaborations: [], settings: null };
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
    ({ id, name, icon, group, disclaimer: !!disclaimer, focus: !!focus, hidden: false, parent: id==='business'?'':(group==='Work & Business'?'business':group==='Education'?'education':group==='Services'?'consultancy':group==='Health & Mind'?'health':group==='Life'?'friends':''), description: name+' — meet seekers and providers, talk live after login, join sessions and share experience.' }));
}
function load() {
  try { if (fs.existsSync(DATA_FILE)) db = Object.assign(db, JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'))); } catch (e) { console.error('data load', e.message); }
  if (!Array.isArray(db.waitlist)) db.waitlist = [];
  if (!Array.isArray(db.visits)) db.visits = [];
  if (!Array.isArray(db.calls)) db.calls = [];
  emailTemplates();
  ['categoryRequests','stories','battles','collaborations'].forEach(k=>{if(!Array.isArray(db[k]))db[k]=[]});
  if(!db.settings)db.settings={photoUpload:true,registrationFields:['name','phone','email','password','accountType','intent','categories','photo','district'],loginFields:['who','password']};
  // Legacy registered users (created before email verification existed) stay verified.
  db.users.forEach(u => { if (!u.guest && u.emailVerified === undefined) u.emailVerified = true; });
  seedCategories(); seedDemo();
}
let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { try { fs.writeFileSync(DATA_FILE, JSON.stringify(db)); } catch (e) { console.error('save', e.message); } }, 200);
}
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
    callOn: false, gender: '', emailVerified: false, verifyCode: '', verifyToken: '', verifyExpires: 0, verifySentAt: 0,
    alias: 'Person#' + Math.floor(1000 + Math.random() * 9000),
    source: 'Direct', referrer: '', utmSource: '', utmMedium: '', utmCampaign: '', accountType:'seeker', intent:'learn', photo:'', district:'', points:0, streak:0, lastActiveDay:'', referralCode:'MTP'+Math.random().toString(36).slice(2,8).toUpperCase(), referredBy:'', quickQuestions:['What are you working on?','How can I help you?','What is your biggest challenge?'], demo:false,
  }, fields);
}
const byId = uid => db.users.find(u => u.id === uid);
const online = u => u && now() - u.lastSeen < 60000;
function publicUser(u, viewer) {
  if (!u) return null;
  return { id: u.id, name: u.guest ? 'Guest' : u.name, guest: u.guest, bio: u.bio, role: u.role,
    skills: u.skills, categories: u.categories, scope: u.scope, helper: u.helper, badge: u.badge,
    acceptHidden: u.acceptHidden, online: online(u), emailVerified: u.guest ? true : !!u.emailVerified,
    accountType:u.accountType||'seeker', intent:u.intent||'learn', photo:u.photo||'', district:u.district||'', points:u.points||0, streak:u.streak||0, demo:!!u.demo, callOn:!!u.callOn,
    rating: u.ratingCount ? Math.round(u.ratingSum / u.ratingCount * 10) / 10 : null, ratingCount: u.ratingCount,
    favorite: viewer ? viewer.favorites.includes(u.id) : false };
}
function notify(u, text, kind) { if (u) { u.notifications.unshift({ id: id('n'), text, kind: kind || 'info', at: now(), read: false }); u.notifications = u.notifications.slice(0, 50); } }
load();
// ---- Admin analytics helpers (English dashboard data) ----
const scopeLabel = s => s === 'GLOBAL' ? 'Global' : 'Bangladesh';
// Traffic source: where a visitor/user came from (Facebook, YouTube, Google, Direct...)
function classifySource(referrer, utmSource) {
  const utm = String(utmSource || '').trim().toLowerCase();
  const utmMap = { facebook: 'Facebook', fb: 'Facebook', meta: 'Facebook', youtube: 'YouTube', yt: 'YouTube',
    google: 'Google', tiktok: 'TikTok', instagram: 'Instagram', ig: 'Instagram', twitter: 'X (Twitter)', x: 'X (Twitter)',
    whatsapp: 'WhatsApp', telegram: 'Telegram', linkedin: 'LinkedIn', bing: 'Bing' };
  if (utm) return utmMap[utm] || (utm.charAt(0).toUpperCase() + utm.slice(1, 30));
  const ref = String(referrer || '').trim().toLowerCase();
  if (!ref) return 'Direct';
  let host = ref; try { host = new URL(ref).hostname; } catch { /* keep raw */ }
  if (host.includes('meet-the-people') || host.includes('localhost')) return 'Direct';
  if (/(^|\.)facebook\.com$|(^|\.)fb\.com$|l\.facebook|m\.facebook/.test(host)) return 'Facebook';
  if (host.includes('youtube') || host.includes('youtu.be')) return 'YouTube';
  if (host.includes('google.')) return 'Google';
  if (host.includes('tiktok')) return 'TikTok';
  if (host.includes('instagram')) return 'Instagram';
  if (host.includes('twitter') || host === 'x.com' || host.endsWith('.x.com')) return 'X (Twitter)';
  if (host.includes('whatsapp')) return 'WhatsApp';
  if (host.includes('telegram') || host === 't.me') return 'Telegram';
  if (host.includes('linkedin')) return 'LinkedIn';
  if (host.includes('bing.')) return 'Bing';
  if (host.includes('duckduckgo')) return 'DuckDuckGo';
  return 'Other (' + host.replace(/^www\./, '').slice(0, 40) + ')';
}
function sourceFields(body) {
  const b = (body && body.sourceInfo && typeof body.sourceInfo === 'object') ? body.sourceInfo : (body || {});
  const referrer = clean(b.referrer, 200), utmSource = clean(b.utmSource || b.utm_source, 60);
  return { source: classifySource(referrer, utmSource), referrer, utmSource,
    utmMedium: clean(b.utmMedium || b.utm_medium, 60), utmCampaign: clean(b.utmCampaign || b.utm_campaign, 80) };
}
function trafficSources() {
  const by = {};
  const row = name => by[name] || (by[name] = { source: name, visits: 0, users: 0, registered: 0, guests: 0, online: 0, chats: 0 });
  (db.visits || []).forEach(v => { row(v.source || classifySource(v.referrer, v.utmSource)).visits++; });
  db.users.forEach(u => { const r = row(u.source || 'Direct'); r.users++; if (u.guest) r.guests++; else r.registered++; if (online(u)) r.online++;
    r.chats += db.chats.filter(c => c.a === u.id || c.b === u.id).length; });
  const totalVisits = (db.visits || []).length, totalUsers = db.users.length;
  return Object.values(by).map(r => ({ ...r,
    visitPct: totalVisits ? round1(r.visits / totalVisits * 100) : 0,
    userPct: totalUsers ? round1(r.users / totalUsers * 100) : 0 }))
    .sort((a, b) => (b.visits + b.users) - (a.visits + a.users));
}
const categoryById = cid => db.categories.find(c => c.id === cid) || null;
const categoryName = cid => { const c = categoryById(cid); return c ? c.name : (cid || 'General'); };
const round1 = n => Math.round(n * 10) / 10;
function chatDurationSeconds(c, at) {
  const end = c.endedAt || at || now();
  return Math.max(0, Math.round((end - (c.createdAt || end)) / 1000));
}
const cleanGender = g => ['male','female','other'].includes(String(g||'').toLowerCase()) ? String(g).toLowerCase() : '';
const genderLabel = g => g==='male'?'Male':g==='female'?'Female':g==='other'?'Other':'Not set';
function categoryAnalytics(cid) {
  const all = !cid || cid === 'all';
  const chats = db.chats.filter(c => all || c.category === cid);
  const calls = (db.calls||[]).filter(c => all || c.category === cid);
  const interested = db.users.filter(u => all || (u.categories||[]).includes(cid));
  const participants = new Map();
  chats.forEach(c => [c.a,c.b].forEach(uid => { const u=byId(uid); if(u) participants.set(uid,u); }));
  const people = all ? db.users : [...participants.values()];
  const g = { male:0, female:0, other:0, notSet:0 };
  people.forEach(u => { const k = cleanGender(u.gender); g[k||'notSet']++; });
  const totalSec = chats.reduce((n,c)=>n+chatDurationSeconds(c),0);
  const callStat = type => { const list=calls.filter(c=>c.type===type);
    return { count:list.length, accepted:list.filter(c=>c.acceptedAt).length,
      minutes: round1(list.reduce((n,c)=>n+(c.durationSeconds||0),0)/60) }; };
  // top contributors in this category: messages + chats + pitch cards
  const contrib = new Map();
  const crow = uid => { if(!contrib.has(uid)){ const u=byId(uid); contrib.set(uid,{ userId:uid,
    name:u?(u.guest?(u.name||'Guest'):u.name):'Deleted user', type:u?(u.guest?'Guest':'Registered'):'Unknown',
    gender:genderLabel(u&&u.gender), role:(u&&u.role)||'', source:(u&&u.source)||'Direct',
    messages:0, chats:0, pitches:0, chatMinutes:0, score:0 }); } return contrib.get(uid); };
  chats.forEach(c => { [c.a,c.b].forEach(uid=>{ const r=crow(uid); r.chats++; r.chatMinutes=round1(r.chatMinutes+chatDurationSeconds(c)/60); });
    c.messages.forEach(m=>{ crow(m.from).messages++; }); });
  db.pitches.filter(x=>all||x.category===cid).forEach(x=>{ crow(x.uid).pitches++; });
  const topContributors=[...contrib.values()].map(r=>({...r,score:r.messages+r.chats*5+r.pitches*10}))
    .sort((a,b)=>b.score-a.score).slice(0,10);
  // role/type breakdown of talks (what type of business talk etc.)
  const roleCounts={};
  chats.forEach(c=>[c.a,c.b].forEach(uid=>{ const u=byId(uid); const r=(u&&u.role)||'No role'; roleCounts[r]=(roleCounts[r]||0)+1; }));
  const series14 = activitySeries(14).map(row=>({ date:row.date, label:row.label,
    chats: chats.filter(c=>dayKey(c.createdAt)===row.date).length,
    messages: chats.reduce((n,c)=>n+c.messages.filter(m=>dayKey(m.at||c.createdAt)===row.date).length,0),
    calls: calls.filter(c=>dayKey(c.startedAt)===row.date).length }));
  return {
    categoryId: all?'all':cid, category: all?'All categories':categoryName(cid),
    icon: all?'🌐':((categoryById(cid)||{}).icon||''),
    interestedUsers: interested.length, participants: people.length,
    registered: people.filter(u=>!u.guest).length, guests: people.filter(u=>u.guest).length,
    online: people.filter(online).length, gender: g,
    chats: chats.length, liveChats: chats.filter(c=>c.active).length, endedChats: chats.filter(c=>!c.active).length,
    publicChats: chats.filter(c=>!c.hidden).length, hiddenChats: chats.filter(c=>c.hidden).length,
    messages: chats.reduce((n,c)=>n+c.messages.length,0),
    totalChatMinutes: round1(totalSec/60), averageChatMinutes: chats.length?round1(totalSec/60/chats.length):0,
    audioCalls: callStat('audio'), videoCalls: callStat('video'),
    pitches: db.pitches.filter(x=>all||x.category===cid).length,
    waitlist: (db.waitlist||[]).filter(w=>all||w.category===cid).length,
    roles: Object.entries(roleCounts).map(([role,count])=>({role,count})).sort((a,b)=>b.count-a.count).slice(0,10),
    topContributors, series14,
    recentTalks: chats.slice().sort((a,b)=>(b.createdAt||0)-(a.createdAt||0)).slice(0,20).map(c=>{ const v=adminChatView(c);
      return { id:c.id, a:v.a, b:v.b, aType:v.aUser.type, bType:v.bUser.type, aRole:v.aUser.role, bRole:v.bUser.role,
        category:v.category, mode:v.mode, scopeLabel:v.scopeLabel, status:v.status,
        startedAt:v.startedAt, endedAt:v.endedAt, durationMinutes:v.durationMinutes, messageCount:v.messageCount,
        lastMessages: c.messages.slice(-3).map(m=>({ sender:(byId(m.from)||{}).name||'User', text:String(m.text||'').slice(0,160), at:m.at })) }; }),
  };
}
function adminUserSummary(u) {
  if (!u) return { id: '', name: 'Deleted user', type: 'Unknown', guest: false, online: false };
  return {
    id: u.id, name: u.guest ? (u.name || 'Guest') : u.name, alias: u.alias,
    type: u.guest ? 'Guest' : 'Registered', guest: !!u.guest,
    role: u.role || '', helper: !!u.helper, badge: u.badge || '',
    categories: u.categories || [], categoryNames: (u.categories || []).map(categoryName),
    scope: u.scope || 'BD', scopeLabel: scopeLabel(u.scope), country: scopeLabel(u.scope),
    online: online(u), banned: !!u.banned,
    emailVerified: u.guest ? true : !!u.emailVerified,
    verifiedStatus: u.guest ? 'Guest (no email)' : (u.emailVerified ? 'Verified' : 'Unverified'),
    gender: cleanGender(u.gender), genderLabel: genderLabel(u.gender), source: u.source || 'Direct', referrer: u.referrer || '', utmSource: u.utmSource || '', utmMedium: u.utmMedium || '', utmCampaign: u.utmCampaign || '',
  };
}
function adminUserView(u) {
  const chats = db.chats.filter(c => c.a === u.id || c.b === u.id);
  const totalSeconds = chats.reduce((sum, c) => sum + chatDurationSeconds(c), 0);
  return {
    ...publicUser(u, null), ...adminUserSummary(u),
    phone: u.phone || '', email: u.email || '',
    joinedAt: u.createdAt, createdAt: u.createdAt, lastSeen: u.lastSeen,
    chatCount: chats.length,
    liveChatCount: chats.filter(c => c.active).length,
    endedChatCount: chats.filter(c => !c.active).length,
    totalChatSeconds: totalSeconds,
    totalChatMinutes: round1(totalSeconds / 60),
    messagesSent: chats.reduce((sum, c) => sum + c.messages.filter(m => m.from === u.id).length, 0),
    pitchCount: db.pitches.filter(p => p.uid === u.id).length,
    favoritesCount: (u.favorites || []).length,
    blockedCount: (u.blocked || []).length,
  };
}
function adminChatView(c) {
  const aUser = adminUserSummary(byId(c.a));
  const bUser = adminUserSummary(byId(c.b));
  const durationSeconds = chatDurationSeconds(c);
  const lastMessage = c.messages.length ? c.messages[c.messages.length - 1] : null;
  return {
    id: c.id,
    a: aUser.name, b: bUser.name, aUser, bUser,
    category: categoryName(c.category), categoryId: c.category,
    categoryIcon: (categoryById(c.category) || {}).icon || '',
    scope: c.scope || 'BD', scopeLabel: scopeLabel(c.scope),
    hidden: !!c.hidden, mode: c.hidden ? 'Hidden' : 'Public',
    revealed: Array.isArray(c.revealed) && c.revealed.length > 0,
    active: !!c.active, status: c.active ? 'Live' : 'Ended',
    startedAt: c.createdAt, createdAt: c.createdAt, endedAt: c.endedAt || null,
    lastMessageAt: lastMessage ? lastMessage.at : null,
    durationSeconds, durationMinutes: round1(durationSeconds / 60),
    messageCount: c.messages.length,
    messages: c.messages.map(m => {
      const sender = m.from === c.a ? aUser : (m.from === c.b ? bUser : adminUserSummary(byId(m.from)));
      return { ...m, senderName: sender.name, senderType: sender.type };
    }),
  };
}
function topTopics(limit) {
  const rows = new Map();
  const rowFor = cid => {
    if (!rows.has(cid)) {
      const cat = categoryById(cid);
      rows.set(cid, { categoryId: cid, category: categoryName(cid), name: categoryName(cid),
        icon: cat ? cat.icon : '', group: cat ? cat.group : '',
        users: 0, onlineUsers: 0, registeredUsers: 0, guestUsers: 0,
        chats: 0, liveChats: 0, messages: 0, totalChatMinutes: 0, waitlist: 0, score: 0 });
    }
    return rows.get(cid);
  };
  db.categories.forEach(c => rowFor(c.id));
  db.users.forEach(u => (u.categories || []).forEach(cid => {
    const r = rowFor(cid); r.users++;
    if (online(u)) r.onlineUsers++;
    if (u.guest) r.guestUsers++; else r.registeredUsers++;
  }));
  db.chats.forEach(c => {
    const r = rowFor(c.category); r.chats++;
    if (c.active) r.liveChats++;
    r.messages += c.messages.length;
    r.totalChatMinutes = round1(r.totalChatMinutes + chatDurationSeconds(c) / 60);
  });
  (db.waitlist || []).forEach(w => { rowFor(w.category).waitlist++; });
  const list = [...rows.values()].map(r => ({
    ...r, score: r.chats * 10 + r.messages + r.users * 2 + r.onlineUsers * 3 + r.waitlist * 5,
  })).sort((x, y) => y.score - x.score || y.chats - x.chats || y.users - x.users || x.category.localeCompare(y.category));
  return limit ? list.slice(0, limit) : list;
}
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
    call: c.call || null, art:c.art||[], typing:c.typing||null,
  };
}
function newChat(a, b, category, scope, hidden) {
  const c = { id: id('c'), a, b, category, scope, hidden: !!hidden, revealed: [], reveal: null,
    messages: [], active: true, createdAt: now(), endedAt: null, call: null, ratedBy: [], art: [], typing:null };
  db.chats.push(c); save(); return c;
}
const dayKey = ts => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ts));
function activitySeries(days) {
  const out = [];
  const today = new Date(dayKey(now()) + 'T00:00:00+06:00').getTime();
  for (let i = days - 1; i >= 0; i--) {
    const start = today - i * 86400000, key = dayKey(start);
    out.push({ date: key, label: key.slice(5), visits: 0, users: 0, registered: 0, guests: 0, chats: 0, messages: 0 });
  }
  const byKey = Object.fromEntries(out.map(x => [x.date, x]));
  (db.visits || []).forEach(v => { const r = byKey[dayKey(v.at)]; if (r) r.visits++; });
  db.users.forEach(u => { const r = byKey[dayKey(u.createdAt || now())]; if (r) { r.users++; if (u.guest) r.guests++; else r.registered++; } });
  db.chats.forEach(c => { const r = byKey[dayKey(c.createdAt || now())]; if (r) r.chats++;
    c.messages.forEach(m => { const mr = byKey[dayKey(m.at || c.createdAt || now())]; if (mr) mr.messages++; }); });
  return out;
}


function award(u,pts){if(!u||u.demo)return;u.points=(u.points||0)+pts;const d=dayKey(now());if(u.lastActiveDay!==d){const y=dayKey(now()-86400000);u.streak=u.lastActiveDay===y?(u.streak||0)+1:1;u.lastActiveDay=d}}
function seedDemo(){
 if(db.users.some(u=>u.id==='demo_1'))return;
 const demoUsers=[
  ['demo_1','Demo — Arif Rahman','provider','teach','Startup Mentor',['business','cofounder'],['Pitching','F-commerce'],'Dhaka',420,'Demo profile for owner testing. Helps validate startup ideas.'],
  ['demo_2','Demo — Nusrat Jahan','provider','teach','Product Designer',['product-feedback','business'],['UI/UX','Branding'],'Chattogram',380,'Demo profile. Gives product feedback.'],
  ['demo_3','Demo — Tanvir Hasan','seeker','learn','Idea Giver',['startup-validation','funding'],['Food business'],'Sylhet',210,'Demo profile. Looking for co-founder.'],
  ['demo_4','Demo — Farhana Islam','provider','teach','Education Helper',['education','english'],['English','Admission'],'Khulna',340,'Demo profile. Teaches English speaking.'],
  ['demo_5','Demo — Rakibul Islam','seeker','learn','Student',['coding','education'],['JavaScript'],'Rajshahi',160,'Demo profile. Learning coding.'],
  ['demo_6','Demo — Sharmin Akter','provider','teach','Business Consultant',['consultancy','marketing'],['Marketing','Sales'],'Dhaka',455,'Demo profile. Marketing consultancy.']];
 demoUsers.forEach(([id,name,accountType,intent,role,categories,skills,district,points,bio],i)=>{
  db.users.push(makeUser({id,name,accountType,intent,role,categories,skills,district,points,bio,helper:accountType==='provider',badge:points>350?'Top Contributor':'',demo:true,emailVerified:true,scope:'BD',lastSeen:now()-i*600000,ratingSum:45,ratingCount:10,referralCode:'DEMO'+(i+1)}));});
 const pitches=[
  ['demo_p1','demo_1','Demo Pitch: Village Fresh Box','startup-validation','Dhaka families cannot get trusted village vegetables weekly.','Subscription box from verified village farmers.','Urban families','Monthly subscription','Co-founder + feedback',18],
  ['demo_p2','demo_3','Demo Pitch: Tiffin for Office','business','Office workers waste time finding healthy lunch.','Pre-order home tiffin by area.','Office workers','Per-meal margin','Mentor',12],
  ['demo_p3','demo_2','Demo Pitch: Skill Swap BD','product-feedback','People want to learn but cannot pay course fees.','Exchange one skill for another.','Students/freelancers','Premium later','Product feedback',9]];
 pitches.forEach(([id,uid,title,subcategory,problem,solution,market,revenue,need,votes])=>db.pitches.push({id,uid,title,subcategory,problem,solution,market,revenue,need,public:true,at:now(),demo:true,votes,voters:[],anonymous:false,challenge:true}));
 const base=now(); const day=86400000;
 db.sessions.push(
  {id:'demo_s1',title:'Demo: Daily Idea Pitch Night',topic:'1-minute pitch + feedback',mentor:'Demo — Arif Rahman',date:new Date(base+day).toISOString().slice(0,10),time:'21:00',mode:'virtual',venue:'',category:'business',demo:true,joined:[]},
  {id:'demo_s2',title:'Demo: Mentor Office Hour',topic:'Startup validation questions',mentor:'Demo — Sharmin Akter',date:new Date(base+2*day).toISOString().slice(0,10),time:'20:00',mode:'virtual',venue:'',category:'consultancy',demo:true,joined:[]},
  {id:'demo_s3',title:'Demo: Dhaka Founders Meet',topic:'Co-founder finding',mentor:'Demo — Nusrat Jahan',date:new Date(base+4*day).toISOString().slice(0,10),time:'17:00',mode:'physical',venue:'Demo venue: Dhanmondi, Dhaka',category:'cofounder',demo:true,joined:[]});
 db.stories.push({id:'demo_st1',title:'Demo Success Story: First 100 customers',name:'Demo — Tanvir Hasan',text:'Demo story for testing: validated a tiffin idea, found a mentor, reached first customers.',demo:true,at:now()});
 db.battles.push({id:'demo_b1',title:'Demo Idea Battle',a:'Village Fresh Box',b:'Office Tiffin',votesA:14,votesB:11,voters:{},demo:true,at:now()});
}
const queue = []; // {uid, category, scope, hidden, at}
function tryMatch(me, category, scope, hidden, avoid) {
  for (let i = 0; i < queue.length; i++) {
    const q = queue[i];
    if (q.uid === me.id) continue;
    const other = byId(q.uid);
    if (!other || other.guest || other.demo || !online(other) || other.banned || isUnverified(other)) { queue.splice(i--, 1); continue; }
    if (q.category !== category || q.scope !== scope) continue;
    if (avoid && other.id===avoid) continue;
    if (me.blocked.includes(other.id) || other.blocked.includes(me.id)) continue;
    const wantHidden = hidden || q.hidden;
    if (wantHidden && !(me.acceptHidden && other.acceptHidden)) continue;
    queue.splice(i, 1);
    const c = newChat(me.id, other.id, category, scope, wantHidden);
    notify(other, 'You matched with someone in ' + category, 'match'); notify(me,'You matched with someone in '+category,'match'); award(me,5); award(other,5);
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
    let s = ''; req.on('data', d => { s += d; if (s.length > 3e6) req.destroy(); });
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
    const needRegistered = () => { if (need()) return true; if (me.guest) { send(res,403,{error:'login_required',message:'Please login or create an account to chat.'}); return true;} return false; };
    const needVerified = () => { if (needRegistered()) return true;
      if (isUnverified(me)) { send(res, 403, { error: 'email_not_verified', message: 'Please verify your email first. Check your inbox or resend the verification email.' }); return true; } return false; };

    if (p === '/api/health') return send(res, 200, { ok: true, users: db.users.length, chats: db.chats.length, categories: db.categories.length, aiConfigured: !!process.env.AI_API_KEY, smtpConfigured: smtpConfig().configured });
    if (p === '/api/visit' && req.method === 'POST') {
      const visitPath = clean(body.path, 120) || '/';
      if (!visitPath.includes('admin')) {
        const sf = sourceFields(body);
        db.visits.push({ id: id('v'), at: now(), path: visitPath,
          scope: body.scope === 'GLOBAL' ? 'GLOBAL' : 'BD',
          ...sf, uid: me && !me.admin ? me.id : '',
          guest: !!(me && me.guest) });
        if (me && !me.admin && (!me.source || me.source === 'Direct') && sf.source !== 'Direct') Object.assign(me, sf);
        if (db.visits.length > 10000) db.visits = db.visits.slice(-10000);
        save();
      }
      return send(res, 200, { ok: true });
    }
    if (p === '/api/categories') {
      const counts = {}, liveCounts={};
      db.users.forEach(u => { if (online(u)) u.categories.forEach(c => counts[c] = (counts[c] || 0) + 1); });
      db.chats.filter(c=>c.active).forEach(c=>liveCounts[c.category]=(liveCounts[c.category]||0)+1);
      return send(res, 200, { categories: db.categories.filter(c => !c.hidden).map(c => ({ ...c, online: counts[c.id] || 0, liveChats:liveCounts[c.id]||0, members:db.users.filter(u=>u.categories.includes(c.id)).length })) });
    }
    if (p === '/api/register' && req.method === 'POST') {
      const name = clean(body.name, 60), phone = clean(body.phone, 20), email = clean(body.email, 80).toLowerCase(), pw = String(body.password || '');
      if (!name || !phone || !email || pw.length < 6) return send(res, 400, { error: 'Name, phone, email and a 6+ character password are required.' });
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return send(res, 400, { error: 'Invalid email.' });
      if (db.users.find(u => !u.guest && (u.email === email || u.phone === phone))) return send(res, 409, { error: 'Phone or email already registered.' });
      const u = makeUser({ name, phone, email, scope: body.scope === 'GLOBAL' ? 'GLOBAL' : 'BD',
        categories: Array.isArray(body.categories) ? body.categories.slice(0, 50) : [], accountType:body.accountType==='provider'?'provider':'seeker', intent:['learn','teach','both'].includes(body.intent)?body.intent:'learn', district:clean(body.district,60), photo:(db.settings&&db.settings.photoUpload&&typeof body.photo==='string'&&body.photo.startsWith('data:image/')&&body.photo.length<1500000)?body.photo:'',
        role: clean(body.role, 60), skills: Array.isArray(body.skills) ? body.skills.slice(0, 10).map(s => clean(s, 30)) : [],
        bio: clean(body.bio, 300), helper: !!body.helper, acceptHidden: body.acceptHidden !== false, gender: cleanGender(body.gender), ...sourceFields(body) });
      u.passHash = hash(pw, u.salt); award(u,20);
      const ref=db.users.find(x=>x.referralCode&&x.referralCode===clean(body.referral,20).toUpperCase());
      if(ref&&ref.id!==u.id){u.referredBy=ref.id;award(ref,50);award(u,30);notify(ref,'Referral reward: +50 points','reward')}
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
      u.lastSeen = now(); award(u,5); save();
      const t = id('t'); tokens.set(t, u.id);
      return send(res, 200, { token: t, me: publicUser(u, u), emailVerified: !!u.emailVerified });
    }
    if (p === '/api/guest' && req.method === 'POST') {
      const u = makeUser({ guest: true, emailVerified: true, name: 'Guest', scope: body.scope === 'GLOBAL' ? 'GLOBAL' : 'BD',
        categories: Array.isArray(body.categories) ? body.categories.slice(0, 5) : [], gender: cleanGender(body.gender), ...sourceFields(body) });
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
    if (p === '/api/me') { if (need()) return; return send(res, 200, { me: { ...publicUser(me, me), email: me.guest ? '' : me.email, emailVerified: me.guest ? true : !!me.emailVerified, favorites: me.favorites, acceptHidden: me.acceptHidden, callOn: me.callOn, gender: me.gender || '', notifications: me.notifications, blocked: me.blocked, accountType:me.accountType,intent:me.intent,photo:me.photo,district:me.district,points:me.points,streak:me.streak,referralCode:me.referralCode,quickQuestions:me.quickQuestions||[] } }); }
    if (p === '/api/profile' && req.method === 'POST') {
      if (need()) return;
      if (body.name !== undefined && !me.guest) me.name = clean(body.name, 60) || me.name;
      me.bio = clean(body.bio, 300); me.role = clean(body.role, 60);
      me.skills = Array.isArray(body.skills) ? body.skills.slice(0, 10).map(s => clean(s, 30)) : me.skills;
      me.categories = Array.isArray(body.categories) ? body.categories.slice(0, 50) : me.categories;
      me.helper = !!body.helper; me.acceptHidden = body.acceptHidden !== false;
      me.scope = body.scope === 'GLOBAL' ? 'GLOBAL' : 'BD'; me.callOn = !!body.callOn;
      if (body.gender !== undefined) me.gender = cleanGender(body.gender);
      if(body.accountType)me.accountType=body.accountType==='provider'?'provider':'seeker';
      if(body.intent)me.intent=['learn','teach','both'].includes(body.intent)?body.intent:me.intent;
      if(body.district!==undefined)me.district=clean(body.district,60);
      if(body.photo!==undefined&&db.settings.photoUpload)me.photo=(typeof body.photo==='string'&&body.photo.startsWith('data:image/')&&body.photo.length<1500000)?body.photo:'';
      if(Array.isArray(body.quickQuestions))me.quickQuestions=body.quickQuestions.slice(0,4).map(x=>clean(x,120)).filter(Boolean);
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
      const type=url.searchParams.get('type')||'', district=(url.searchParams.get('district')||'').toLowerCase(), skill=(url.searchParams.get('skill')||'').toLowerCase();
      let list = db.users.filter(u => !u.banned && !u.guest && (!cat || u.categories.includes(cat)) && (!scope || u.scope === scope) && (!type||u.accountType===type) && (!district||(u.district||'').toLowerCase().includes(district)) && (!skill||(u.skills||[]).join(' ').toLowerCase().includes(skill)));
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
      const c = tryMatch(me, category, scope, !!body.hidden, clean(body.avoid,60));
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
      if (other.demo) return send(res, 403, { error: 'Demo profile for testing — real people will appear here.' });
      if (other.guest) return send(res, 403, { error: 'This person must login first.' });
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
      if (needRegistered()) return;
      const list = db.chats.filter(c => c.a === me.id || c.b === me.id).sort((a, b) => b.createdAt - a.createdAt);
      return send(res, 200, { chats: list.map(c => ({ ...chatView(c, me), messages: c.messages.slice(-1) })) });
    }
    if (p === '/api/chat') {
      if (needRegistered()) return;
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
      award(me,1); if(other&&!online(other))notify(other,'New message in '+c.category,'message'); save();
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
      if (needRegistered()) return;
      const i = me.favorites.indexOf(body.userId);
      if (i >= 0) me.favorites.splice(i, 1); else me.favorites.push(body.userId);
      save(); return send(res, 200, { favorites: me.favorites });
    }
    if (p === '/api/favorites') {
      if (needRegistered()) return;
      return send(res, 200, { people: me.favorites.map(x => publicUser(byId(x), me)).filter(Boolean) });
    }
    if (p === '/api/block' && req.method === 'POST') {
      if (needRegistered()) return;
      if (!me.blocked.includes(body.userId)) me.blocked.push(body.userId);
      db.chats.forEach(c => { if ((c.a === me.id && c.b === body.userId) || (c.b === me.id && c.a === body.userId)) { c.active = false; c.endedAt = now(); } });
      save(); return send(res, 200, { ok: true });
    }
    if (p === '/api/report' && req.method === 'POST') {
      if (needRegistered()) return;
      db.reports.push({ id: id('r'), chatId: body.chatId || '', from: me.id, against: body.against || '', reason: clean(body.reason, 80), detail: clean(body.detail, 500), at: now(), status: 'open' });
      save(); return send(res, 200, { ok: true });
    }
    if (p === '/api/pitches') {
      return send(res, 200, { pitches: db.pitches.filter(x => x.public).slice(-100).reverse().map(x => ({ ...x, owner: x.anonymous?{id:'anonymous',name:'Anonymous (idea test)'}:publicUser(byId(x.uid), me && !me.admin ? me : null) })) });
    }
    if (p === '/api/pitch' && req.method === 'POST') {
      if (need()) return;
      if (me.guest) return send(res, 403, { error: 'Register to create a pitch card.' });
      const pitch = { id: id('p'), uid: me.id, title: clean(body.title, 100), subcategory: clean(body.subcategory, 40),
        problem: clean(body.problem, 500), solution: clean(body.solution, 500), market: clean(body.market, 300),
        revenue: clean(body.revenue, 300), need: clean(body.need, 300), public: body.public !== false, at: now(), votes:0,voters:[],anonymous:!!body.anonymous,challenge:!!body.challenge,demo:false };
      if (!pitch.title || !pitch.problem || !pitch.solution) return send(res, 400, { error: 'Title, problem and solution are required.' });
      db.pitches.push(pitch); award(me,15); save();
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
    if (p === '/api/collaborations') {
      return send(res, 200, { partners: (db.collaborations||[]).filter(x=>x.status==='approved')
        .map(x=>({company:x.company,type:x.type,website:x.website,logoUrl:x.logoUrl,detail:x.detail,approvedAt:x.approvedAt})) });
    }
    if (p === '/api/collaboration' && req.method === 'POST') {
      const types=['people-hunt','skill-hunt','skill-sharing','other'];
      const item={id:id('co'),company:clean(body.company,80),contactName:clean(body.contactName,60),
        email:clean(body.email,80).toLowerCase(),phone:clean(body.phone,30),
        type:types.includes(body.type)?body.type:'other',website:clean(body.website,200),
        logoUrl:clean(body.logoUrl,300),detail:clean(body.detail,1500),status:'pending',at:now()};
      if(!item.company||!item.contactName||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(item.email)||item.detail.length<40)
        return send(res,400,{error:'Company, contact name, valid email and detail (40+ characters) are required.'});
      db.collaborations.push(item); save();
      return send(res,200,{ok:true,request:{id:item.id,status:item.status},
        message:'Collaboration request sent for admin approval. Your logo appears above the footer after approval.'});
    }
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
      if (needVerified()) return;
      const c = db.chats.find(x => x.id === body.chatId && (x.a === me.id || x.b === me.id));
      if (!c) return send(res, 404, { error: 'chat not found' });
      if (!Array.isArray(db.calls)) db.calls = [];
      if (body.action === 'start') {
        const other=byId(c.a===me.id?c.b:c.a);
        if(!me.callOn||!other||!other.callOn) return send(res,403,{error:'Both people must turn Calls ON in profile.'});
        const type = body.type === 'video' ? 'video' : 'audio';
        const ev = { id: id('call'), chatId: c.id, category: c.category, scope: c.scope, type,
          from: me.id, to: c.a === me.id ? c.b : c.a, status: 'ringing',
          startedAt: now(), acceptedAt: null, endedAt: null, durationSeconds: 0 };
        db.calls.push(ev);
        c.call = { from: me.id, type: type === 'video' ? 'video' : 'voice', status: 'ringing', offer: body.offer || null, answer: null, ice: [], at: now(), callId: ev.id };
      }
      else if (body.action === 'accept' && c.call) { c.call.status = 'active'; c.call.answer = body.answer || null;
        const ev = db.calls.find(x => x.id === c.call.callId); if (ev) { ev.status = 'active'; ev.acceptedAt = now(); } }
      else if (body.action === 'ice' && c.call) c.call.ice.push({ from: me.id, candidate: body.candidate });
      else if (body.action === 'end' || body.action === 'decline') {
        if (c.call) { const ev = db.calls.find(x => x.id === c.call.callId);
          if (ev && !ev.endedAt) { ev.endedAt = now(); ev.status = body.action === 'decline' && !ev.acceptedAt ? 'declined' : 'ended';
            ev.durationSeconds = ev.acceptedAt ? Math.max(0, Math.round((ev.endedAt - ev.acceptedAt) / 1000)) : 0; } }
        c.call = null;
      }
      save(); return send(res, 200, { call: c.call });
    }

    if (p === '/api/settings') return send(res,200,{settings:db.settings});
    if (p === '/api/discover') {
      const realActivity=db.chats.slice(-10).reverse().map(c=>({text:'A live talk in '+categoryName(c.category),at:c.createdAt,demo:false}));
      const demoActivity=[{text:'Demo: A founder pitched in Business',at:now()-3600000,demo:true},{text:'Demo: A mentor joined Mentor Office Hour',at:now()-7200000,demo:true}];
      const leaderboard=db.users.filter(u=>!u.guest).sort((a,b)=>(b.points||0)-(a.points||0)).slice(0,10).map(u=>publicUser(u,me&&!me.admin?me:null));
      const best=db.pitches.filter(x=>x.public).sort((a,b)=>(b.votes||0)-(a.votes||0))[0]||null;
      return send(res,200,{activity:[...realActivity,...demoActivity].slice(0,12),trending:topTopics(8),bestPitch:best?{...best,owner:best.anonymous?{name:'Anonymous'}:publicUser(byId(best.uid),null)}:null,
        leaderboard,stories:db.stories.slice().reverse(),battles:db.battles.slice().reverse(),sessions:db.sessions.slice().sort((a,b)=>String(a.date).localeCompare(String(b.date))),
        live:{online:db.users.filter(u=>online(u)&&!u.demo).length,liveChats:db.chats.filter(c=>c.active).length}});
    }
    if (p === '/api/sessions') return send(res,200,{sessions:db.sessions.slice().sort((a,b)=>String(a.date).localeCompare(String(b.date)))});
    if (p === '/api/session-join' && req.method==='POST'){if(needRegistered())return;const s=db.sessions.find(x=>x.id===body.id);if(!s)return send(res,404,{error:'session not found'});s.joined=s.joined||[];if(!s.joined.includes(me.id)){s.joined.push(me.id);award(me,10);notify(me,'Joined session: '+s.title,'session')}save();return send(res,200,{ok:true,session:s})}
    if (p === '/api/pitch-vote' && req.method==='POST'){if(needRegistered())return;const x=db.pitches.find(y=>y.id===body.id);if(!x)return send(res,404,{error:'pitch not found'});x.voters=x.voters||[];if(!x.voters.includes(me.id)){x.voters.push(me.id);x.votes=(x.votes||0)+1;award(me,2)}save();return send(res,200,{ok:true,votes:x.votes})}
    if (p === '/api/battle-vote' && req.method==='POST'){if(needRegistered())return;const x=db.battles.find(y=>y.id===body.id);if(!x)return send(res,404,{error:'battle not found'});x.voters=x.voters||{};if(!x.voters[me.id]){x.voters[me.id]=body.side;if(body.side==='a')x.votesA++;else x.votesB++;award(me,2)}save();return send(res,200,{ok:true,battle:x})}
    if (p === '/api/category-request' && req.method==='POST'){if(needRegistered())return;
      const name=clean(body.name,60),detail=clean(body.detail,2000);
      if(!name||detail.length<80)return send(res,400,{error:'Write the category in detail (at least 80 characters) before creating it.'});
      const r={id:id('cr'),uid:me.id,name,detail,skill:clean(body.skill,80),group:clean(body.group,40)||'More',status:'pending',at:now()};
      db.categoryRequests.push(r); if(r.skill&&!me.skills.includes(r.skill))me.skills.push(r.skill); save();return send(res,200,{ok:true,request:r,message:'Sent for admin approval.'})}
    if (p === '/api/my-category-requests'){if(needRegistered())return;return send(res,200,{requests:db.categoryRequests.filter(x=>x.uid===me.id).reverse()})}
    if (p === '/api/next' && req.method==='POST'){if(needVerified())return;const c=db.chats.find(x=>x.id===body.chatId&&(x.a===me.id||x.b===me.id));let avoid='';
      if(c){avoid=c.a===me.id?c.b:c.a;c.active=false;c.endedAt=now();notify(byId(avoid),'Your partner moved to Next. You are searching again.','match')}
      const category=clean(body.category,40)||(c?c.category:'business'),scope=body.scope==='GLOBAL'?'GLOBAL':'BD';
      const n=tryMatch(me,category,scope,!!body.hidden,avoid);save();
      return send(res,200,n?{chat:chatView(n,me)}:{waiting:true,avoid})}
    if (p === '/api/typing' && req.method==='POST'){if(needRegistered())return;const c=db.chats.find(x=>x.id===body.chatId&&(x.a===me.id||x.b===me.id));if(c)c.typing={uid:me.id,at:now()};return send(res,200,{ok:true})}
    if (p === '/api/art' && req.method==='POST'){if(needRegistered())return;const c=db.chats.find(x=>x.id===body.chatId&&(x.a===me.id||x.b===me.id));if(!c||!c.active)return send(res,404,{error:'chat ended'});
      c.art=c.art||[];if(body.clear)c.art=[];else if(Array.isArray(body.stroke))c.art.push({from:me.id,color:clean(body.color,20)||'#ffffff',size:Math.min(12,Math.max(1,Number(body.size)||3)),points:body.stroke.slice(0,200)});c.art=c.art.slice(-300);save();return send(res,200,{chat:chatView(c,me)})}
    if (p === '/api/suggestions'){const type=url.searchParams.get('type')||'cofounder';
      let list=db.users.filter(u=>!u.guest&&!u.banned&&(!me||me.admin||u.id!==me.id));
      if(type==='cofounder')list=list.filter(u=>u.categories.includes('cofounder')||u.categories.includes('business'));
      if(type==='skill')list=list.filter(u=>u.accountType==='provider');
      return send(res,200,{people:list.slice(0,50).map(u=>publicUser(u,me&&!me.admin?me:null))})}
    // ---- Admin ----
    if (p === '/api/admin/login' && req.method === 'POST') {
      if (body.user === ADMIN_USER && body.password === ADMIN_PASS) {
        const t = id('t'); tokens.set(t, 'admin'); return send(res, 200, { token: t });
      }
      return send(res, 401, { error: 'Wrong admin login.' });
    }
    if (p.startsWith('/api/admin/')) {
      if (!me || !me.admin) return send(res, 401, { error: 'admin login required' });
      if (p === '/api/admin/overview') {
        const totalChatSeconds = db.chats.reduce((sum, c) => sum + chatDurationSeconds(c), 0);
        const topics = topTopics(10);
        const series14 = activitySeries(14);
        const todayRow = series14[series14.length - 1] || {};
        return send(res, 200, {
          users: db.users.length,
          registered: db.users.filter(u => !u.guest).length,
          guests: db.users.filter(u => u.guest).length,
          verified: db.users.filter(u => !u.guest && u.emailVerified).length,
          unverified: db.users.filter(u => isUnverified(u)).length,
          online: db.users.filter(online).length,
          onlineRegistered: db.users.filter(u => !u.guest && online(u)).length,
          onlineGuests: db.users.filter(u => u.guest && online(u)).length,
          bangladeshUsers: db.users.filter(u => (u.scope || 'BD') === 'BD').length,
          globalUsers: db.users.filter(u => u.scope === 'GLOBAL').length,
          banned: db.users.filter(u => u.banned).length,
          chats: db.chats.length,
          liveChats: db.chats.filter(c => c.active).length,
          endedChats: db.chats.filter(c => !c.active).length,
          hiddenChats: db.chats.filter(c => c.hidden).length,
          publicChats: db.chats.filter(c => !c.hidden).length,
          totalMessages: db.chats.reduce((sum, c) => sum + c.messages.length, 0),
          totalChatMinutes: round1(totalChatSeconds / 60),
          averageChatMinutes: db.chats.length ? round1(totalChatSeconds / 60 / db.chats.length) : 0,
          pitches: db.pitches.length,
          reports: db.reports.length,
          reportsOpen: db.reports.filter(r => r.status === 'open').length,
          contactMessages: db.contact.length,
          waitlist: (db.waitlist || []).length,
          aiConfigured: !!process.env.AI_API_KEY, categories: db.categories.length,
          smtpConfigured: smtpConfig().configured,
          pendingVerification: db.users.filter(u => isUnverified(u)).length,
          visits: (db.visits || []).length,
          visitsToday: todayRow.visits || 0,
          newUsersToday: todayRow.users || 0,
          chatsToday: todayRow.chats || 0,
          messagesToday: todayRow.messages || 0,
          series14, activitySeries: series14, trafficSources: trafficSources(),
          maleUsers: db.users.filter(u=>cleanGender(u.gender)==='male').length,
          femaleUsers: db.users.filter(u=>cleanGender(u.gender)==='female').length,
          otherGenderUsers: db.users.filter(u=>cleanGender(u.gender)==='other').length,
          genderNotSet: db.users.filter(u=>!cleanGender(u.gender)).length,
          audioCalls: (db.calls||[]).filter(c=>c.type==='audio').length,
          videoCalls: (db.calls||[]).filter(c=>c.type==='video').length,
          callMinutes: round1((db.calls||[]).reduce((n,c)=>n+(c.durationSeconds||0),0)/60),
          topTopics: topics, topCategories: topics,
        });
      }
      if (p === '/api/admin/analytics') {
        const cid = url.searchParams.get('category') || 'all';
        return send(res, 200, { selected: categoryAnalytics(cid),
          categories: db.categories.map(c => categoryAnalytics(c.id)),
          all: categoryAnalytics('all') });
      }
      if (p === '/api/admin/traffic') return send(res, 200, { trafficSources: trafficSources(), visits: (db.visits || []).length, series14: activitySeries(14) });
      if (p === '/api/admin/top-topics') return send(res, 200, { topTopics: topTopics(20), topics: topTopics() });
      if (p === '/api/admin/users') {
        const q = (url.searchParams.get('q') || '').toLowerCase();
        const type = url.searchParams.get('type') || '';
        let list = db.users.slice().sort((a, b) =>
          (online(b) - online(a)) || ((b.createdAt || 0) - (a.createdAt || 0)));
        if (type === 'registered') list = list.filter(u => !u.guest);
        if (type === 'guest') list = list.filter(u => u.guest);
        if (q) list = list.filter(u => [u.name, u.email, u.phone, u.role, ...(u.categories || []).map(categoryName)]
          .join(' ').toLowerCase().includes(q));
        return send(res, 200, { users: list.map(adminUserView), total: list.length });
      }
      if (p === '/api/admin/chats') {
        const limit = Math.max(1, Math.min(500, Number(url.searchParams.get('limit')) || 100));
        const offset = Math.max(0, Number(url.searchParams.get('offset')) || 0);
        const sorted = db.chats.slice().sort((a, b) =>
          ((b.active ? 1 : 0) - (a.active ? 1 : 0)) || ((b.createdAt || 0) - (a.createdAt || 0)));
        return send(res, 200, { chats: sorted.slice(offset, offset + limit).map(adminChatView),
          total: sorted.length, limit, offset });
      }
      if (p === '/api/admin/chat') {
        const c = db.chats.find(x => x.id === url.searchParams.get('id'));
        if (!c) return send(res, 404, { error: 'chat not found' });
        return send(res, 200, { chat: adminChatView(c) });
      }
      if (p === '/api/admin/user') {
        const u = byId(url.searchParams.get('id'));
        if (!u) return send(res, 404, { error: 'user not found' });
        const chats = db.chats.filter(c => c.a === u.id || c.b === u.id)
          .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 50).map(adminChatView);
        return send(res, 200, { user: adminUserView(u), chats,
          pitches: db.pitches.filter(x => x.uid === u.id).reverse() });
      }
      if (p === '/api/admin/settings') return send(res,200,{settings:db.settings,categoryRequests:db.categoryRequests.slice().reverse()});
      if (p === '/api/admin/reports') return send(res, 200, { reports: db.reports.slice().reverse() });
      if (p === '/api/admin/categories') return send(res, 200, { categories: db.categories });
      if (p === '/api/admin/contact') return send(res, 200, { contact: db.contact.slice().reverse() });
      if (p === '/api/admin/collaborations') return send(res, 200, { collaborations: (db.collaborations||[]).slice().reverse() });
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
      const resetUserPassword = async () => {
        const u = byId(body.userId);
        if (!u) return send(res, 404, { error: 'User not found.' });
        if (u.guest) return send(res, 400, { error: 'Guests do not have a password to reset.' });
        let temporaryPassword = String(body.newPassword || body.password || '');
        const generated = !temporaryPassword;
        if (!temporaryPassword) {
          temporaryPassword = 'Meet-' + crypto.randomBytes(4).toString('hex') + '-' +
            Math.floor(100 + Math.random() * 900);
        }
        if (temporaryPassword.length < 6) return send(res, 400, { error: 'New password must be 6+ characters.' });
        u.salt = crypto.randomBytes(8).toString('hex');
        u.passHash = hash(temporaryPassword, u.salt);
        for (const [token, uid] of tokens.entries()) if (uid === u.id) tokens.delete(token);
        notify(u, 'Your password was reset by admin. Please login with the new password given by admin.', 'info');
        save();
        const mail = await sendTemplatedEmail('passwordReset', u, { link: appBase(req) + '/#/login' })
          .catch(e => ({ sent: false, smtpConfigured: smtpConfig().configured, reason: e.message }));
        return send(res, 200, { ok: true, userId: u.id, name: u.name, email: u.email,
          temporaryPassword, generated, emailSent: !!mail.sent,
          smtpConfigured: !!mail.smtpConfigured,
          message: 'Password reset for ' + u.name + '. Share the temporary password securely; old login sessions were signed out.' });
      };
      if (p === '/api/admin/reset-password' && req.method === 'POST') return resetUserPassword();
      if (p === '/api/admin/action' && req.method === 'POST') {
        if (body.action === 'reset-password') return resetUserPassword();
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
        if (body.action === 'settings') { db.settings.photoUpload=!!body.photoUpload;
          if(Array.isArray(body.registrationFields))db.settings.registrationFields=body.registrationFields.slice(0,20).map(x=>clean(x,40));
          if(Array.isArray(body.loginFields))db.settings.loginFields=body.loginFields.slice(0,10).map(x=>clean(x,40)); }
        if (body.action === 'category-request-approve') { const r=db.categoryRequests.find(x=>x.id===body.requestId);
          if(r&&r.status==='pending'){r.status='approved';db.categories.push({id:r.name.toLowerCase().replace(/[^a-z0-9]+/g,'-')+'-'+Math.random().toString(36).slice(2,5),name:r.name,icon:'✨',group:r.group||'More',disclaimer:false,focus:false,hidden:false,parent:'',description:r.detail});notify(byId(r.uid),'Your category was approved: '+r.name,'info')} }
        if (body.action === 'category-request-reject') { const r=db.categoryRequests.find(x=>x.id===body.requestId); if(r)r.status='rejected'; }
        if (body.action === 'collaboration-approve') { const r=(db.collaborations||[]).find(x=>x.id===body.requestId);
          if(r){r.status='approved';r.approvedAt=now();} }
        if (body.action === 'collaboration-reject') { const r=(db.collaborations||[]).find(x=>x.id===body.requestId); if(r)r.status='rejected'; }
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
