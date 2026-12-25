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
const zlib = require('zlib');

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

const COUNTRIES=['Bangladesh','India','Pakistan','Nepal','Sri Lanka','UAE','Saudi Arabia','Qatar','Kuwait','Oman','Malaysia','Singapore','Indonesia','Thailand','China','Japan','South Korea','United Kingdom','USA','Canada','Australia','Germany','France','Italy','Spain','Netherlands','Sweden','Turkey','Egypt','South Africa','Brazil','Other'];
// Scope: 'BD' = Bangladesh, 'GLOBAL' = everywhere, otherwise a country name from COUNTRIES.
function normScope(v){const x=String(v||'').trim();if(!x||x==='BD'||x.toLowerCase()==='bangladesh')return 'BD';if(x==='GLOBAL'||x.toLowerCase()==='global')return 'GLOBAL';const c=COUNTRIES.find(k=>k.toLowerCase()===x.toLowerCase());return c||'GLOBAL'}
function scopeMatch(u,scope){const sc=normScope(scope);if(sc==='GLOBAL')return true;if(sc==='BD')return u.scope==='BD'||u.country==='Bangladesh';return u.country===sc||u.scope===sc}
// Sample images: verified free-stock Unsplash photos (HEAD-checked 25 Dec 2026).
const SAMPLE_IMGS={"people": ["photo-1529156069898-49953e39b3ac", "photo-1511632765486-a01980e01a18", "photo-1543269865-cbf427effbad", "photo-1522202176988-66273c2fd55f", "photo-1573497019940-1c28c88b4f3e", "photo-1560250097-0b93528c311a", "photo-1507003211169-0a1dd7228f2d", "photo-1494790108377-be9c29b29330", "photo-1438761681033-6461ffad8d80", "photo-1472099645785-5658abf4ff4e", "photo-1600880292203-757bb62b4baf", "photo-1544027993-37dbfe43562a"], "business": ["photo-1552664730-d307ca884978", "photo-1519389950473-47ba0277781c", "photo-1553877522-43269d4ea984", "photo-1460925895917-afdab827c52f", "photo-1454165804606-c3d57bc86b40", "photo-1488190211105-8b0e65b80b4e", "photo-1517245386807-bb43f82c33c4", "photo-1556742049-0cfed4f6a45d", "photo-1497366216548-37526070297c", "photo-1522071901873-411886a10004"], "product": ["photo-1441986300917-64674bd600d8", "photo-1521572163474-6864f9cf17ab", "photo-1505740420928-5e560c06d30e", "photo-1615485290382-441e4d049cb5", "photo-1596591606975-97ee5cef3a1e", "photo-1549007994-cb92caebd54b", "photo-1508061253366-f7da158b6d46", "photo-1511381939415-e44015466834", "photo-1495474472287-4d71bcdd2085", "photo-1587049352846-4a222e784d38", "photo-1596040033229-a9821ebd058d", "photo-1445205170230-053b83016050", "photo-1434389677669-e08b4cac3105", "photo-1523275335684-37898b6baf30", "photo-1542291026-7eec264c27ff", "photo-1553062407-98eeb64c6a62", "photo-1512496015851-a90fb38ba796", "photo-1571781926291-c477ebfd024b", "photo-1567401893414-76b7b1e5a7a5", "photo-1550009158-9ebf69173e03"], "session": ["photo-1524178232363-1fb2b075b655", "photo-1523240795612-9a054b0db644", "photo-1503676260728-1c00da094a0b", "photo-1456513080510-7bf3a84b82f8", "photo-1481627834876-b7833e8f5570", "photo-1513475382585-d06e58bcb0e0", "photo-1543269865-cbf427effbad", "photo-1517245386807-bb43f82c33c4"], "story": ["photo-1529156069898-49953e39b3ac", "photo-1511632765486-a01980e01a18", "photo-1544027993-37dbfe43562a", "photo-1600880292203-757bb62b4baf", "photo-1552664730-d307ca884978", "photo-1522202176988-66273c2fd55f"], "category": ["photo-1552664730-d307ca884978", "photo-1523240795612-9a054b0db644", "photo-1529156069898-49953e39b3ac", "photo-1454165804606-c3d57bc86b40", "photo-1495474472287-4d71bcdd2085", "photo-1519389950473-47ba0277781c"]};
const PRODUCT_IMG=[[/coffee/i,'photo-1495474472287-4d71bcdd2085'],[/headphone/i,'photo-1505740420928-5e560c06d30e'],[/almond/i,'photo-1508061253366-f7da158b6d46'],[/chocolate/i,'photo-1549007994-cb92caebd54b'],[/dates/i,'photo-1596591606975-97ee5cef3a1e'],[/honey/i,'photo-1587049352846-4a222e784d38'],[/t-shirt|shirt|clothing/i,'photo-1521572163474-6864f9cf17ab'],[/shoe/i,'photo-1542291026-7eec264c27ff'],[/watch/i,'photo-1523275335684-37898b6baf30'],[/wallet|leather/i,'photo-1553062407-98eeb64c6a62'],[/skincare|beauty/i,'photo-1571781926291-c477ebfd024b'],[/kantha|handmade|craft/i,'photo-1445205170230-053b83016050']];
function productImg(title){const m=PRODUCT_IMG.find(([re])=>re.test(title||''));return m?'https://images.unsplash.com/'+m[1]+'?q=80&w=1080&auto=format&fit=crop':null}
function sampleImg(kind,n){const pool=SAMPLE_IMGS[kind]||SAMPLE_IMGS.business;const idx=Math.abs(typeof n==='number'?n:String(n||'').split('').reduce((a,c)=>a+c.charCodeAt(0),0))%pool.length;return 'https://images.unsplash.com/'+pool[idx]+'?q=80&w=1080&auto=format&fit=crop'}
const DEFAULT_EMAIL_TEMPLATES = {
  verification: {
    subject: 'Verify your email — Meet the People',
    body: 'Hello {{name}},\n\nWelcome to Meet the People. Please verify your email to start talking with people.\n\nVerify link: {{link}}\nYour verification code: {{code}}\n\nThe link and code expire in 24 hours. If you did not create this account, ignore this email.\n\n— Meet the People',
  },
  welcome: {
    subject: 'Welcome to Meet the People, {{name}}!',
    body: 'Hello {{name}},\n\nYour email is verified. You can now Talk Now, create a Pitch Card and meet people by purpose — Business, Startup and Product Ideas first.\n\nOpen Meet the People: {{link}}\n\n— Meet the People',
  },
  order: { subject:'Your Meet the People order update', body:'Hello {{name}},\n\nYour order update is ready. Open your account: {{link}}\n\n— Meet the People' },
  session: { subject:'Your Meet the People session update', body:'Hello {{name}},\n\nYour session update is ready: {{link}}\n\n— Meet the People' },
  payout: { subject:'Your Meet the People payout update', body:'Hello {{name}},\n\nYour payout update is ready: {{link}}\n\n— Meet the People' },
  collaboration: { subject:'Meet the People collaboration update', body:'Hello {{name}},\n\nYour collaboration request update: {{link}}\n\n— Meet the People' },
  support: { subject:'Meet the People support reply', body:'Hello {{name}},\n\nSupport replied to your ticket: {{link}}\n\n— Meet the People' },
  passwordReset: {
    subject: 'Your Meet the People password was reset',
    body: 'Hello {{name}},\n\nYour Meet the People password has been reset. If this was you, login here: {{link}}\nIf this was not you, contact admin from the Contact page right away.\n\n— Meet the People',
  },
};
let db = { users: [], chats: [], pitches: [], reports: [], categories: [], sessions: [], announcements: [], contact: [], waitlist: [], visits: [], calls: [], emailTemplates: null, seq: 1, categoryRequests: [], stories: [], battles: [], collaborations: [], settings: null, admins: [], adminRoles: [], adminModules: null, membershipPlans: [], payments: [], products: [], orders: [], auditLogs:[], loginLogs:[], securityLogs:[], verifications:[], matchRequests:[], tickets:[], ledger:[], payouts:[], invoices:[], disputes:[], reviews:[], coupons:[], articles:[], emailLogs:[], campaigns:[], files:[], courses:[], enrollments:[], companies:[], deals:[], segments:[], stockMovements:[], commissionRules:[], notificationTemplates:[], availability:[], inquiries:[] };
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
  db.emailLogs=db.emailLogs||[]; db.emailLogs.unshift({id:'em_'+Date.now().toString(36),kind,to:user.email,subject,sent:!!r.sent,smtpConfigured:!!r.smtpConfigured,reason:r.reason||'',at:Date.now()}); db.emailLogs=db.emailLogs.slice(0,500);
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
  ['categoryRequests','stories','battles','collaborations','admins','adminRoles','membershipPlans','payments','products','orders','auditLogs','loginLogs','securityLogs','verifications','matchRequests','tickets','ledger','payouts','invoices','disputes','reviews','coupons','articles','emailLogs','campaigns','files','courses','enrollments','companies','deals','segments','stockMovements','commissionRules','notificationTemplates','availability','inquiries'].forEach(k=>{if(!Array.isArray(db[k]))db[k]=[]}); seedAdminData(); seedMarketplace(); seedDashboard();
  if(!db.settings)db.settings={}; const _ds={commissionPercent:10,sessionCommissionPercent:10,photoUpload:true,registrationFields:['name','phone','email','password','accountType','intent','categories','photo','district','gender','role','skills','bio'],loginFields:['who','password'],siteName:'Meet the People',defaultScope:'BD',language:'English',timezone:'Asia/Dhaka',currency:'BDT',maintenance:false,announcement:'',hiddenMode:true,chatLoginRequired:true,emailVerifiedForChat:true,callDefaultOff:true,listingApproval:true,sellerVerificationThreshold:10000,couponsEnabled:true,minPayout:500,payoutSchedule:'weekly',referralInviterPoints:50,referralInviteePoints:30,matchingWeights:{skills:30,relevance:20,budget:15,location:10,availability:10,rating:10,verification:5},trustText:'No MLM/crypto, no advance-fee, no fake investor/expert claims. Hidden mode is not an NDA.',seoTitle:'Meet the People — Business, Startup & Product Idea People',seoDescription:'Meet people by purpose. Business, startup, product ideas, education and adda.',demoData:true}; for(const k in _ds)if(db.settings[k]===undefined)db.settings[k]=_ds[k];
  // Legacy registered users (created before email verification existed) stay verified.
  db.users.forEach(u => { if (!u.guest && u.emailVerified === undefined) u.emailVerified = true; });
  seedCategories(); seedDemo(); seedSampleRich(); seedCategoryTen(); db.products.forEach(x=>{if(x.sample||x.demo){const im=productImg(x.title);if(im)x.image=im}}); seedAdminData();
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
    source: 'Direct', referrer: '', utmSource: '', utmMedium: '', utmCampaign: '', accountType:'seeker', intent:'learn', suspended:false, archived:false, adminNotes:'', verifications:{email:false,phone:false,identity:false,business:false,credential:false,address:false}, featured:false, photo:'', district:'', points:0, streak:0, lastActiveDay:'', referralCode:'MTP'+Math.random().toString(36).slice(2,8).toUpperCase(), referredBy:'', quickQuestions:['What are you working on?','How can I help you?','What is your biggest challenge?'], demo:false, sample:false, image:'', organization:null, country:'',
  }, fields);
}
const byId = uid => db.users.find(u => u.id === uid);
const online = u => u && now() - u.lastSeen < 60000;
function publicUser(u, viewer) {
  if (!u) return null;
  return { id: u.id, name: u.guest ? 'Guest' : u.name, guest: u.guest, bio: u.bio, role: u.role,
    skills: u.skills, categories: u.categories, scope: u.scope, helper: u.helper, badge: u.badge,
    acceptHidden: u.acceptHidden, online: online(u), emailVerified: u.guest ? true : !!u.emailVerified,
    accountType:u.accountType||'seeker', intent:u.intent||'learn', photo:u.photo||'', image:u.image||u.photo||'', sample:!!(u.sample||u.demo), organization:u.organization||null, district:u.district||'', points:u.points||0, streak:u.streak||0, demo:!!u.demo, callOn:!!u.callOn,
    membership:membershipOf(u),country:u.country||'',verifications:u.verifications||{},featured:!!u.featured,suspended:!!u.suspended,rating: u.ratingCount ? Math.round(u.ratingSum / u.ratingCount * 10) / 10 : null, ratingCount: u.ratingCount,
    favorite: viewer ? viewer.favorites.includes(u.id) : false };
}
function notify(u, text, kind) { if (u) { u.notifications.unshift({ id: id('n'), text, kind: kind || 'info', at: now(), read: false }); u.notifications = u.notifications.slice(0, 50); } }

const ADMIN_PERMISSIONS=['overview','analytics','traffic','users','members','payments','finance','chats','reports','categories','content','store','projects','crm','travel','stock','social','email','events','kanban','gallery','files','calendar','contact','settings','roles','verification','matching','support','collaboration','notifications','system','personal'];
const PRESET_ROLES=[
 {id:'super-admin',name:'Super Admin',permissions:ADMIN_PERMISSIONS,preset:true},
 {id:'store-manager',name:'Store Manager',permissions:['overview','store','stock','events','personal'],preset:true},
 {id:'chat-manager',name:'Chat Manager',permissions:['overview','chats','reports','matching','personal'],preset:true},
 {id:'user-manager',name:'User Manager',permissions:['overview','users','members','personal'],preset:true},
 {id:'verification-manager',name:'Verification Manager',permissions:['overview','verification','users','files','personal'],preset:true},
 {id:'moderator',name:'Moderator',permissions:['overview','reports','chats','content','social','store','personal'],preset:true},
 {id:'finance',name:'Finance',permissions:['overview','finance','payments','members','analytics','personal'],preset:true},
 {id:'content-manager',name:'Content Manager',permissions:['overview','content','categories','social','gallery','events','email','notifications','personal'],preset:true},
 {id:'events-manager',name:'Events Manager',permissions:['overview','events','calendar','travel','personal'],preset:true},
 {id:'collaboration-manager',name:'Collaboration Manager',permissions:['overview','collaboration','crm','projects','kanban','personal'],preset:true},
 {id:'operations',name:'Operations',permissions:['overview','projects','kanban','calendar','events','travel','crm','files','stock','personal'],preset:true},
 {id:'analyst',name:'Analyst',permissions:['overview','analytics','traffic','personal'],preset:true},
 {id:'support',name:'Support',permissions:['overview','support','contact','email','reports','personal'],preset:true}];
const MODULES=['store','projects','crm','travel','stock','social','kanban','gallery','files','calendar'];
function allRoles(){return [...PRESET_ROLES,...(db.adminRoles||[])]}
function roleById(id){return allRoles().find(r=>r.id===id)}
function seedAdminData(){
 if(!db.membershipPlans.length)db.membershipPlans=[
  {id:'free',name:'Free Member',price:0,currency:'BDT',days:0,features:'Browse, Talk Now after verification, pitch cards'},
  {id:'premium-monthly',name:'Premium Monthly',price:499,currency:'BDT',days:30,features:'Priority matching, paid-session discounts, premium badge'},
  {id:'premium-yearly',name:'Premium Yearly',price:3999,currency:'BDT',days:365,features:'All Premium benefits for one year'}];
 if(!db.adminModules){db.adminModules={};const seed={
  store:[['Demo: Mentor Session Voucher','Paid session voucher product',500,20],['Demo: Premium Monthly','Membership product',499,999],['Demo: Pitch Review Pack','Expert pitch review',999,10]],
  projects:[['Demo: Launch Business Category','Grow startup community',0,70],['Demo: University Outreach','Education partners',0,40],['Demo: Company Collaboration Drive','People/skill hunt partners',0,55]],
  crm:[['Demo Lead: Acme BD','Company collaboration lead',0,0],['Demo Lead: Startup Hub','Mentor partner',0,0],['Demo Lead: University Club','Education partner',0,0]],
  travel:[['Demo: Dhaka Founders Meet Trip','Dhanmondi meetup travel',0,0],['Demo: Chattogram Mentor Visit','Partner visit',0,0]],
  stock:[['Demo: Session Vouchers','Digital stock',500,20],['Demo: Event Seats','Pitch night seats',0,50],['Demo: Premium Slots','Monthly premium capacity',499,100]],
  social:[['Demo: Facebook Pitch Night Post','Scheduled social content',0,0],['Demo: YouTube Mentor Clip','Video content plan',0,0],['Demo: TikTok Adda Hook','Short video plan',0,0]],
  kanban:[['Demo: Approve company logos','To do',0,0],['Demo: Review reports','Doing',0,0],['Demo: Publish success story','Done',0,0]],
  gallery:[['Meet the People Logo','Brand logo','/logo.png',0],['Social Share Image','OG image','/og-image.png',0],['Favicon','App icon','/favicon.png',0]],
  files:[['logo.png','Brand file',0,0],['og-image.png','Share image',0,0],['robots.txt','SEO file',0,0]],
  calendar:[['Demo: Pitch Night','Weekly session',0,0],['Demo: Mentor Office Hour','Weekly',0,0],['Demo: Company Review','Collaboration approvals',0,0]]};
  for(const m of MODULES)db.adminModules[m]=(seed[m]||[]).map((x,i)=>({id:'demo_'+m+'_'+(i+1),title:x[0],detail:x[1],value:x[2]||0,qty:x[3]||0,url:m==='gallery'?x[2]:'',status:m==='kanban'?x[1].split(':')[0]&&['To do','Doing','Done'][i%3]:'active',date:new Date(Date.now()+(i+1)*86400000).toISOString().slice(0,10),demo:true,at:Date.now()}));}
 db.sessions.forEach(x=>{if(x.price===undefined)x.price=x.id==='demo_s2'?500:0;if(!x.currency)x.currency='BDT';if(!x.bookings)x.bookings=[];if(!x.capacity)x.capacity=50});
}
function countryFrom(body,req){
 const h=(req&&req.headers)||{};const code=String(h['cf-ipcountry']||h['x-country-code']||'').toUpperCase();
 const codes={BD:'Bangladesh',IN:'India',US:'USA',GB:'United Kingdom',AE:'UAE',SA:'Saudi Arabia',MY:'Malaysia',SG:'Singapore',AU:'Australia',CA:'Canada',DE:'Germany',JP:'Japan',CN:'China',PK:'Pakistan',NP:'Nepal'};
 if(codes[code])return codes[code];
 const b=body||{};const si=b.sourceInfo||{};
 if(b.country||si.country)return clean(b.country||si.country,60);
 const tz=String(b.timezone||si.timezone||'');
 const zones={'Asia/Dhaka':'Bangladesh','Asia/Kolkata':'India','Asia/Karachi':'Pakistan','Asia/Kathmandu':'Nepal','Asia/Dubai':'UAE','Asia/Riyadh':'Saudi Arabia','Asia/Kuala_Lumpur':'Malaysia','Asia/Singapore':'Singapore','Europe/London':'United Kingdom','America/New_York':'USA','America/Chicago':'USA','America/Los_Angeles':'USA','Australia/Sydney':'Australia','Asia/Tokyo':'Japan'};
 return zones[tz]||(tz?tz.split('/')[1]?.replace(/_/g,' ')||'Unknown':'Unknown');
}
function countryViews(){
 const by={};const row=c=>by[c]||(by[c]={country:c,views:0,visits:0,users:0,registered:0,guests:0,online:0,chats:0,revenue:0,transactions:0});
 (db.visits||[]).forEach(v=>{const r=row(v.country||'Unknown');r.views++;r.visits++});
 db.users.forEach(u=>{const r=row(u.country||'Unknown');r.users++;u.guest?r.guests++:r.registered++;if(online(u))r.online++;r.chats+=db.chats.filter(c=>c.a===u.id||c.b===u.id).length});
 (db.payments||[]).filter(p=>p.status==='approved').forEach(p=>{const u=byId(p.uid);const r=row((u&&u.country)||p.country||'Unknown');r.revenue+=Number(p.amount)||0;r.transactions++});
 const total=Math.max(1,(db.visits||[]).length);
 return Object.values(by).map(r=>({...r,viewPct:round1(r.views/total*100),convRate:r.users?round1(r.transactions/r.users*100):0})).sort((a,b)=>b.views-a.views||b.users-a.users);
}
function membershipOf(u){const m=(u&&u.membership)||{plan:'free',expiresAt:0};const active=m.plan==='free'||!m.expiresAt||m.expiresAt>now();return{plan:active?m.plan:'free',expiresAt:m.expiresAt||0,premium:active&&m.plan!=='free'}}
function seedMarketplace(){if(db.products.length)return;db.products.push(
 {id:'demo_prod1',sellerId:'demo_1',sellerName:'Demo — Arif Rahman',title:'Demo: 1-hour Startup Mentoring',detail:'Demo service product for marketplace testing.',price:1000,stock:10,status:'approved',demo:true,at:Date.now()},
 {id:'demo_prod2',sellerId:'demo_6',sellerName:'Demo — Sharmin Akter',title:'Demo: Marketing Plan Review',detail:'Demo consultancy product.',price:1500,stock:5,status:'approved',demo:true,at:Date.now()},
 {id:'demo_prod3',sellerId:'demo_2',sellerName:'Demo — Nusrat Jahan',title:'Demo: Product UI Feedback',detail:'Demo design feedback service.',price:800,stock:8,status:'approved',demo:true,at:Date.now()});}
function applyPayment(p,status){
 const was=p.status; p.status=status;p.reviewedAt=now();
 if(status==='approved'&&was!=='approved'&&!p.ledgerDone){p.ledgerDone=true;
   if(p.type==='order'){const o=db.orders.find(x=>x.id===p.orderId);if(o){ledgerEntry('gmv',p.uid,o.total,'Marketplace order '+o.title,o.id);ledgerEntry('commission','platform',o.commission,'Marketplace commission '+o.commissionPercent+'%',o.id);ledgerEntry('seller-payable',o.sellerId,o.sellerEarning,'Seller earning: '+o.title,o.id);makeInvoice(p.uid,'Order: '+o.title,o.total,o.commission,o.id);db.stockMovements.unshift({id:id('stk'),productId:o.productId,title:o.title,qty:-o.qty,reason:'order confirmed',at:now()})}}
   else if(p.type==='session'){const sess=db.sessions.find(x=>x.id===p.sessionId);const pct=commissionFor('session',sess&&sess.category,sess&&sess.providerId);const comm=Math.round(p.amount*pct)/100;p.commissionPercent=pct;p.commission=comm;p.providerEarning=p.amount-comm;ledgerEntry('gmv',p.uid,p.amount,'Paid session '+p.title,p.sessionId);ledgerEntry('commission','platform',comm,'Session commission '+pct+'%',p.sessionId);if(sess&&sess.providerId)ledgerEntry('provider-payable',sess.providerId,p.providerEarning,'Session earning: '+p.title,p.sessionId);makeInvoice(p.uid,'Session: '+p.title,p.amount,comm,p.sessionId)}
   else if(p.type==='membership'){ledgerEntry('revenue',p.uid,p.amount,'Membership '+p.title,p.planId);makeInvoice(p.uid,'Membership: '+p.title,p.amount,0,p.planId)}
   else if(p.type==='course'){ledgerEntry('gmv',p.uid,p.amount,'Course '+p.title,p.courseId);const comm=Math.round(p.amount*commissionFor('session','education',''))/100;ledgerEntry('commission','platform',comm,'Course commission',p.courseId);makeInvoice(p.uid,'Course: '+p.title,p.amount,comm,p.courseId)}
 }
 if(status==='approved'){
  if(p.type==='membership'){const u=byId(p.uid),plan=db.membershipPlans.find(x=>x.id===p.planId);if(u&&plan){u.membership={plan:plan.id,expiresAt:plan.days?now()+plan.days*86400000:0,paidAt:now()};notify(u,'Your '+plan.name+' membership is active.','payment')}}
  if(p.type==='session'){const sess=db.sessions.find(x=>x.id===p.sessionId),u=byId(p.uid);if(sess){sess.bookings=sess.bookings||[];const bk=sess.bookings.find(x=>x.uid===p.uid);if(bk)bk.status='confirmed';sess.joined=sess.joined||[];if(!sess.joined.includes(p.uid))sess.joined.push(p.uid)}if(u)notify(u,'Paid session booking confirmed: '+(sess?sess.title:''),'payment')}
 }
 if(p.type==='order'){const o=db.orders.find(x=>x.id===p.orderId);if(o){o.status=status==='approved'?'confirmed':'rejected';if(status==='approved'){const prod=db.products.find(x=>x.id===o.productId);if(prod)prod.stock=Math.max(0,prod.stock-o.qty);const seller=byId(o.sellerId);if(seller)notify(seller,'Order confirmed: '+o.title+' · you earn '+o.sellerEarning+' BDT after commission.','payment')}}}
 if(status==='rejected'&&p.type==='session'){const sess=db.sessions.find(x=>x.id===p.sessionId);const bk=sess&&(sess.bookings||[]).find(x=>x.uid===p.uid);if(bk)bk.status='rejected'}
}

function publicProduct(x){const {sellerId,sellerName,sellerContact,sellerEmail,sellerPhone,sellerAddress,company,...rest}=x;return {...rest,sellerLabel:'Seller via Meet the People',contactMode:'platform-mediated',tradeAssurance:!!x.tradeAssurance}}
function auditLog(actor,action,target,detail){db.auditLogs=db.auditLogs||[];db.auditLogs.unshift({id:id('aud'),actor:actor?(actor.username||actor.name||actor.id):'system',action,target:String(target||''),detail:clean(detail,500),at:now()});db.auditLogs=db.auditLogs.slice(0,1000)}
function ledgerEntry(type,uid,amount,detail,ref){const e={id:id('led'),type,uid:uid||'',amount:Math.round(Number(amount||0)*100)/100,currency:'BDT',detail:clean(detail,300),ref:String(ref||''),at:now()};db.ledger.unshift(e);return e}
function makeInvoice(uid,title,amount,commission,ref){const inv={id:id('inv'),number:'MTP-'+new Date().getFullYear()+'-'+String((db.invoices.length+1)).padStart(5,'0'),uid,title,amount,currency:'BDT',commission:commission||0,ref:String(ref||''),status:'issued',at:now()};db.invoices.unshift(inv);return inv}
function walletOf(uid){const entries=(db.ledger||[]).filter(x=>x.uid===uid);const payable=entries.filter(x=>['seller-payable','provider-payable','adjustment'].includes(x.type)).reduce((n,x)=>n+x.amount,0);const paid=(db.payouts||[]).filter(x=>x.uid===uid&&x.status==='paid').reduce((n,x)=>n+x.amount,0);const pending=(db.payouts||[]).filter(x=>x.uid===uid&&['requested','under-review','approved','processing'].includes(x.status)).reduce((n,x)=>n+x.amount,0);return{payable:Math.round(payable*100)/100,paidOut:paid,pendingPayout:pending,available:Math.round((payable-paid-pending)*100)/100,entries:entries.slice(0,100)}}
function commissionFor(kind,category,providerId){const rules=(db.commissionRules||[]).filter(r=>r.active!==false&&r.kind===kind);const pick=rules.find(r=>providerId&&r.providerId===providerId)||rules.find(r=>category&&r.category===category)||rules.find(r=>!r.category&&!r.providerId);if(pick)return Number(pick.percent)||0;return kind==='session'?(Number(db.settings.sessionCommissionPercent)||0):(Number(db.settings.commissionPercent)||0)}
function seedDashboard(){
 const seedOnce=(key,rows)=>{if(!db[key].length)db[key]=rows};
 seedOnce('commissionRules',[{id:'cr_market',kind:'marketplace',category:'',providerId:'',percent:10,active:true,demo:false,at:now()},{id:'cr_session',kind:'session',category:'',providerId:'',percent:10,active:true,demo:false,at:now()}]);
 seedOnce('coupons',[{id:'demo_coupon',code:'DEMO10',percent:10,active:true,demo:true,at:now()}]);
 seedOnce('articles',[
  {id:'demo_art1',slug:'validate-startup-idea',title:'Demo: Validate your startup idea with real people',category:'business',author:'Meet the People Studio',body:'Demo article. Talk to seekers and providers, test the problem, then build.',status:'published',demo:true,at:now()-86400000},
  {id:'demo_art2',slug:'find-cofounder',title:'Demo: How to find a co-founder',category:'cofounder',author:'Meet the People Studio',body:'Demo article. Look for complementary skills and clear roles.',status:'published',demo:true,at:now()-2*86400000},
  {id:'demo_art3',slug:'mentor-session-guide',title:'Demo: Get the best from a mentor session',category:'mentorship',author:'Meet the People Studio',body:'Demo article. Prepare questions and one clear decision.',status:'published',demo:true,at:now()-3*86400000}]);
 seedOnce('courses',[{id:'demo_course1',title:'Demo: Startup Basics Course',providerId:'demo_1',providerName:'Demo — Arif Rahman',category:'education',price:999,currency:'BDT',lessons:8,status:'published',demo:true,at:now()}]);
 seedOnce('companies',[{id:'demo_company1',name:'Demo: DemoTech BD',industry:'Technology',country:'Bangladesh',district:'Dhaka',verified:true,status:'approved',demo:true,at:now()}]);
 seedOnce('deals',[{id:'demo_deal1',company:'Demo: DemoTech BD',title:'Demo: Skill hunt partnership',value:50000,commissionPercent:10,status:'negotiating',demo:true,at:now()}]);
 seedOnce('tickets',[{id:'demo_ticket1',uid:'demo_1',name:'Demo — Arif Rahman',email:'',subject:'Demo: How do paid sessions work?',category:'sessions',priority:'normal',status:'open',messages:[{from:'user',text:'Demo ticket for admin testing.',at:now()}],demo:true,at:now()}]);
 seedOnce('verifications',[{id:'demo_ver1',uid:'demo_1',name:'Demo — Arif Rahman',type:'credential',detail:'Demo credential application for admin testing.',docName:'demo-credential.pdf',status:'pending',demo:true,at:now()}]);
 seedOnce('reviews',[{id:'demo_rev1',uid:'demo_2',name:'Demo — Nusrat Jahan',targetType:'product',targetId:'demo_prod1',title:'Demo: 1-hour Startup Mentoring',rating:5,text:'Demo review — clear and practical.',status:'published',demo:true,at:now()}]);
 seedOnce('files',[{id:'demo_file1',name:'logo.png',folder:'Product Media',url:'/logo.png',owner:'system',restricted:false,demo:false,at:now()},{id:'demo_file2',name:'demo-credential.pdf',folder:'Verification Documents',url:'',owner:'demo_1',restricted:true,demo:true,at:now()}]);
 seedOnce('notificationTemplates',[{id:'nt_match',event:'match',channel:'in-app',text:'You matched with someone in {{category}}',active:true},{id:'nt_order',event:'order',channel:'email',text:'Your order update is ready',active:true},{id:'nt_session',event:'session',channel:'in-app',text:'Session reminder: {{title}}',active:true}]);
 seedOnce('segments',[{id:'seg_business_dhaka',name:'Business providers in Dhaka',filter:{type:'provider',category:'business',district:'Dhaka'},at:now()}]);
 if(!db.products.find(x=>x.id==='demo_wholesale1'))db.products.push({id:'demo_wholesale1',sellerId:'demo_seller',sellerName:'Demo Seller (admin only)',sellerContact:'demo-seller@example.com',title:'Demo: Almonds 1kg — Retail & Wholesale',detail:'Demo product. Retail single pack or wholesale bulk tiers. Seller identity is platform-mediated.',price:850,retailPrice:850,saleMode:'both',moq:20,tiers:[{minQty:20,unitPrice:720},{minQty:50,unitPrice:650},{minQty:100,unitPrice:590}],sampleAvailable:true,samplePrice:200,leadTimeDays:5,tradeAssurance:true,stock:500,type:'product',category:'business',sku:'DEMO-ALMOND-1KG',variants:'1kg pack',delivery:'Dhaka 2 days, nationwide courier',status:'approved',demo:true,at:now()});
 db.products.forEach(x=>{if(!x.saleMode)x.saleMode='retail';if(x.retailPrice===undefined)x.retailPrice=x.price;if(!x.tiers)x.tiers=[];if(x.moq===undefined)x.moq=0;if(x.leadTimeDays===undefined)x.leadTimeDays=3;if(x.tradeAssurance===undefined)x.tradeAssurance=true;if(!x.type)x.type='service';if(!x.category)x.category='business';if(!x.sku)x.sku=x.id.toUpperCase();if(!x.fulfillment)x.fulfillment='digital'});
 db.orders.forEach(o=>{if(!o.fulfillmentStatus)o.fulfillmentStatus=o.status==='confirmed'?'processing':'pending';if(!o.paymentStatus)o.paymentStatus=o.status==='confirmed'?'paid-manual':'pending'});
 db.sessions.forEach(x=>{if(!x.providerId)x.providerId='';if(!x.status)x.status='scheduled'});
}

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

// Rich sample interiors (25 Dec 2026): clearly sample-labelled in UI (sample:true),
// placeholder images via sampleImg() for parent to swap with licensed free stock.
function seedSampleRich(){
  const strip=v=>String(v||'').replace(/^Demo\s*[—:-]\s*/i,'').replace(/^Demo\s+/i,'');
  // Normalise legacy demo rows: no "Demo" wording in visible titles/names, small Sample label instead.
  db.users.forEach((u,i)=>{if(u.demo){u.sample=true;u.name=strip(u.name);u.bio=strip(u.bio);if(!u.image||String(u.image).includes('placehold.co'))u.image=sampleImg('people',i+1);if(!u.country)u.country='Bangladesh'}});
  const fix=(rows,kind)=>rows.forEach((x,i)=>{if(x.demo){x.sample=true;if(x.title)x.title=strip(x.title);if(x.name)x.name=strip(x.name);if(x.mentor)x.mentor=strip(x.mentor);if(x.providerName)x.providerName=strip(x.providerName);if(x.detail)x.detail=strip(x.detail);if(x.body)x.body=strip(x.body);if(x.text)x.text=strip(x.text);if(x.venue)x.venue=strip(x.venue);if(!x.image||String(x.image).includes('placehold.co'))x.image=sampleImg(kind,i+1)}});
  fix(db.products,'product');fix(db.pitches,'business');fix(db.sessions,'session');fix(db.stories,'story');fix(db.courses,'session');fix(db.articles,'business');fix(db.battles,'business');
  const P=[
   ['sample_p1','Ayesha Siddiqua','provider','teach','F-commerce Coach',['ecommerce','marketing'],['Facebook Ads','Live Selling'],'Dhaka','Bangladesh','BD',390,'Helps small sellers set up f-commerce pages, pricing and live-selling routines.'],
   ['sample_p2','Imran Chowdhury','seeker','learn','Agro Startup Founder',['startup-validation','local-business'],['Agro','Supply Chain'],'Rangpur','Bangladesh','BD',240,'Building a farmer-to-city fresh box; looking for a logistics co-founder.'],
   ['sample_p3','Priya Nair','provider','teach','Product Manager',['product-feedback','business-planning'],['Roadmaps','User Research'],'Bengaluru','India','GLOBAL',410,'Gives structured product feedback and MVP scope reviews for early founders.'],
   ['sample_p4','Sarah Mitchell','provider','both','Pitch Coach',['startup-validation','funding'],['Pitch Deck','Storytelling'],'London','United Kingdom','GLOBAL',365,'Coaches founders on clear 1-minute pitches and investor-readiness basics.'],
   ['sample_p5','Khalid Al Mansoori','provider','teach','Import/Export Advisor',['import-export','business'],['Sourcing','Logistics'],'Dubai','UAE','GLOBAL',330,'Advises on Gulf import routes, documentation and wholesale sourcing.'],
   ['sample_p6','Mehedi Hasan','seeker','learn','BCS Aspirant',['bcs','education'],['Bangla','General Knowledge'],'Barishal','Bangladesh','BD',150,'Preparing for BCS written; wants a study partner for daily answer practice.'],
   ['sample_p7','Tania Rahman','provider','teach','English Speaking Trainer',['english','education'],['Spoken English','IELTS'],'Dhaka','Bangladesh','BD',355,'Runs friendly spoken-English practice for job seekers and students.'],
   ['sample_p8','Arman Hossain','seeker','both','Full-stack Developer',['coding','cofounder'],['JavaScript','Node.js'],'Chattogram','Bangladesh','BD',285,'Developer looking for a business-minded co-founder for a services marketplace.'],
   ['sample_p9','Farida Yasmin','provider','teach','Nutrition Coach',['nutrition','health'],['Meal Planning'],'Sylhet','Bangladesh','BD',260,'Shares practical Bangladeshi meal-planning habits; peer support, not medical advice.'],
   ['sample_p10','Daniel Osei','seeker','learn','EdTech Founder',['education','product-feedback'],['EdTech'],'Accra','Other','GLOBAL',205,'Testing an affordable tutoring idea; wants feedback from teachers and parents.'],
   ['sample_p11','Ruma Akter','provider','both','Handicraft Seller',['local-business','ecommerce'],['Nakshi Kantha','Wholesale'],'Jashore','Bangladesh','BD',230,'Sells handmade nakshi products retail and wholesale; open to reseller partners.'],
   ['sample_p12','Vikram Singh','provider','teach','Finance Mentor',['finance','consultancy'],['Bookkeeping','Tax Basics'],'Mumbai','India','GLOBAL',345,'Explains small-business bookkeeping and cash-flow basics in plain language.']];
  P.forEach(([id,name,accountType,intent,role,categories,skills,district,country,scope,points,bio],i)=>{
    if(!db.users.find(u=>u.id===id))db.users.push(makeUser({id,name,accountType,intent,role,categories,skills,district,country,scope,points,bio,helper:accountType==='provider',badge:points>350?'Top Contributor':'',demo:true,sample:true,image:sampleImg('people',i+7),emailVerified:true,lastSeen:now()-(i+1)*900000,ratingSum:44,ratingCount:10,referralCode:'SAMPLE'+(i+1)}));});
  const ORGS=[
   ['sample_org1','Dhaka Startup Circle','organization','both','Startup Community',['business','cofounder','startup-validation'],['Community','Events'],'Dhaka','Bangladesh','BD',480,'A founder community running pitch nights, co-founder matching and mentor office hours.',{name:'Dhaka Startup Circle',type:'Community',website:'https://example.org/dhaka-startup-circle',industry:'Startup & Entrepreneurship',size:'11-50',about:'Founder community for pitch nights, co-founder matching and mentor sessions.'}],
   ['sample_org2','SkillBridge Institute','organization','both','Training Institute',['education','coding','english'],['Courses','Mentoring'],'Dhaka','Bangladesh','BD',440,'Practical skill courses and mentoring for students and job seekers.',{name:'SkillBridge Institute',type:'Education Institute',website:'https://example.org/skillbridge',industry:'Education',size:'11-50',about:'Practical courses in coding, English and career skills with mentor support.'}]];
  ORGS.forEach(([id,name,accountType,intent,role,categories,skills,district,country,scope,points,bio,organization],i)=>{
    if(!db.users.find(u=>u.id===id))db.users.push(makeUser({id,name,accountType,intent,role,categories,skills,district,country,scope,points,bio,organization,helper:true,badge:'Top Contributor',demo:true,sample:true,image:sampleImg('business',i+3),emailVerified:true,lastSeen:now()-(i+2)*1200000,ratingSum:46,ratingCount:10,referralCode:'SAMPLEORG'+(i+1)}));});
  const PROD=[
   ['sample_prod1','Startup Pitch Deck Review','A structured review of your pitch deck: story, market, numbers and the ask. Written feedback plus a 30-minute call.',1200,'service','business'],
   ['sample_prod2','F-commerce Page Setup Package','Page setup, product catalogue, pricing sheet and first live-selling plan for small sellers.',2500,'service','ecommerce'],
   ['sample_prod3','Organic Honey 500g — Retail & Wholesale','Raw honey in 500g jars. Retail single jar or wholesale cartons for resellers.',650,'product','local-business'],
   ['sample_prod4','Nakshi Kantha Cushion Cover','Hand-stitched cushion cover by rural artisans. Retail and wholesale available.',900,'product','local-business'],
   ['sample_prod5','Spoken English Practice — 8 Sessions','Eight friendly speaking-practice sessions with feedback notes after each class.',1800,'service','english'],
   ['sample_prod6','Business Plan Writing Support','Turn your idea into a simple business plan: market, costs, revenue and first 90 days.',3500,'service','business-planning'],
   ['sample_prod7','Dry Dates 1kg — Retail & Wholesale','Premium dry dates, 1kg pack. Wholesale tiers for shops and online sellers.',780,'product','import-export'],
   ['sample_prod8','Logo & Brand Starter Kit','Logo options, colour palette and social-media templates for a new small business.',2200,'service','marketing']];
  PROD.forEach(([id,title,detail,price,type,category],i)=>{
    if(!db.products.find(x=>x.id===id))db.products.push({id,sellerId:'sample_seller_'+(i+1),sellerName:'Sample Seller (admin only)',sellerContact:'sample-seller@example.com',title,detail,price,retailPrice:price,saleMode:type==='product'?'both':'retail',moq:type==='product'?20:0,tiers:type==='product'?[{minQty:20,unitPrice:Math.round(price*.85)},{minQty:50,unitPrice:Math.round(price*.75)},{minQty:100,unitPrice:Math.round(price*.68)}]:[],sampleAvailable:type==='product',samplePrice:type==='product'?Math.round(price*.3):0,leadTimeDays:4,tradeAssurance:true,stock:120,type,category,sku:'SAMPLE-'+id.toUpperCase(),variants:'Standard',delivery:'Dhaka 2 days, nationwide courier',status:'approved',demo:true,sample:true,image:sampleImg('product',i+4),at:now()-i*3600000});});
  const PITCH=[
   ['sample_pitch1','sample_p2','Farmer Fresh Box for City Families','startup-validation','City families distrust vegetable quality and prices change daily.','Weekly subscription box sourced from verified village farmers with fixed pricing.','Urban families in Dhaka','Monthly subscription margin','Logistics co-founder + first 50 subscribers',26],
   ['sample_pitch2','sample_p8','Home Services Marketplace','product-feedback','Finding a trusted electrician or plumber takes many phone calls.','Book verified local service providers with fixed price ranges and reviews.','Urban households','Commission per completed job','Business co-founder and provider onboarding help',21],
   ['sample_pitch3','sample_p10','Affordable Tutor Matching','education','Parents cannot judge tutor quality before paying.','Trial class first, then match by subject, budget and student feedback.','School students and parents','Monthly matching fee','Teacher feedback and pilot families',17],
   ['sample_pitch4','sample_p11','Artisan Wholesale Network','local-business','Rural artisans sell cheaply to middlemen and cannot reach city shops.','Collective wholesale catalogue with fair artisan pricing and courier delivery.','Gift shops and online sellers','Wholesale margin','Reseller partners',19],
   ['sample_pitch5','sample_p1','Live Selling for Small Brands','ecommerce','Small sellers fear going live and waste ad budget.','Weekly live-selling slots with a trained host and ready product scripts.','F-commerce sellers','Per-session fee plus sales commission','First 10 seller brands',15],
   ['sample_pitch6','sample_p3','Idea Validation Sprint','startup-validation','Founders build for months before talking to customers.','A 7-day sprint: 20 customer interviews, landing page test and a clear go/no-go report.','Early-stage founders','Fixed sprint fee','Pilot founders',23]];
  PITCH.forEach(([id,uid,title,subcategory,problem,solution,market,revenue,need,votes],i)=>{
    if(!db.pitches.find(x=>x.id===id))db.pitches.push({id,uid,title,subcategory,problem,solution,market,revenue,need,public:true,at:now()-i*7200000,demo:true,sample:true,image:sampleImg('business',i+5),votes,voters:[],anonymous:false,challenge:i%2===0});});
  const base=now(),day=86400000;
  const SESS=[
   ['sample_s1','Co-founder Matching Evening','Meet potential co-founders by skill and idea stage','Dhaka Startup Circle',1,'20:00','virtual','','cofounder',0],
   ['sample_s2','Pitch Feedback Circle','Bring a 1-minute pitch, get kind and honest feedback','Sarah Mitchell',2,'21:00','virtual','','startup-validation',0],
   ['sample_s3','F-commerce Sales Clinic','Page, pricing and live-selling questions answered live','Ayesha Siddiqua',3,'20:30','virtual','','ecommerce',300],
   ['sample_s4','English Speaking Adda','Relaxed speaking practice for learners of every level','Tania Rahman',4,'19:00','virtual','','english',0],
   ['sample_s5','Dhaka Founders Breakfast','In-person founder meetup and idea sharing','Dhaka Startup Circle',6,'09:00','physical','Dhanmondi, Dhaka','business',0],
   ['sample_s6','Small Business Money Basics','Bookkeeping, cash flow and pricing without jargon','Vikram Singh',7,'20:00','virtual','','finance',400]];
  SESS.forEach(([id,title,topic,mentor,d,time,mode,venue,category,price],i)=>{
    if(!db.sessions.find(x=>x.id===id))db.sessions.push({id,title,topic,mentor,date:new Date(base+d*day).toISOString().slice(0,10),time,mode,venue,category,price,currency:'BDT',capacity:50,joined:[],bookings:[],status:'scheduled',demo:true,sample:true,image:sampleImg('session',i+4)});});
  const STORY=[
   ['sample_st1','From idea card to first co-founder','Imran Chowdhury','A sample story: an agro idea was pitched, feedback sharpened the pricing, and a logistics partner joined for a pilot.'],
   ['sample_st2','English practice that built confidence','Mehedi Hasan','A sample story: weekly speaking adda turned hesitant English into confident job-interview answers.'],
   ['sample_st3','A small page that learned to sell live','Ruma Akter','A sample story: product photos, fixed prices and a weekly live slot grew repeat orders for handmade goods.'],
   ['sample_st4','Validation before building','Arman Hossain','A sample story: twenty customer interviews killed two weak features and saved months of building.']];
  STORY.forEach(([id,title,name,text],i)=>{if(!db.stories.find(x=>x.id===id))db.stories.push({id,title,name,text,demo:true,sample:true,image:sampleImg('story',i+2),at:now()-i*86400000});});
  const COURSE=[
   ['sample_course1','Startup Validation Basics','Dhaka Startup Circle','business',999,10],
   ['sample_course2','Spoken English Foundation','SkillBridge Institute','english',1499,16],
   ['sample_course3','F-commerce Selling Start','Ayesha Siddiqua','ecommerce',799,8]];
  COURSE.forEach(([id,title,providerName,category,price,lessons],i)=>{if(!db.courses.find(x=>x.id===id))db.courses.push({id,title,providerId:'sample_org1',providerName,category,price,currency:'BDT',lessons,status:'published',demo:true,sample:true,image:sampleImg('session',i+11),at:now()});});
  // 25 Dec owner request: every content type 15-20 sample items with proper images.
  const PROD2=[
   ['sample_prod9','Almonds 500g — Retail & Wholesale','Premium almonds in 500g packs. Retail single pack or wholesale cartons for resellers.',850,'product','local-business'],
   ['sample_prod10','Chocolate Gift Box 12 pcs','Assorted chocolate gift box for occasions and corporate gifting. Wholesale available.',990,'product','ecommerce'],
   ['sample_prod11','Premium Dates 1kg','Soft premium dates, 1kg family pack. Retail and wholesale tiers.',780,'product','import-export'],
   ['sample_prod12','Cotton T-shirt — Wholesale Pack','Plain cotton t-shirts, mixed colours. Wholesale packs for shops and resellers.',350,'product','ecommerce'],
   ['sample_prod13','Wireless Headphones','Bluetooth over-ear headphones with long battery life. Retail and bulk pricing.',2400,'product','ecommerce'],
   ['sample_prod14','Skincare Starter Set','Gentle cleanser, moisturiser and sunscreen set for daily care.',1350,'product','local-business'],
   ['sample_prod15','Running Shoes','Lightweight everyday running shoes, sizes 40-45. Wholesale available.',2900,'product','ecommerce'],
   ['sample_prod16','Leather Wallet','Handmade leather bifold wallet with card slots. Retail and wholesale.',1100,'product','local-business'],
   ['sample_prod17','Smart Watch','Fitness and notification smart watch with heart-rate tracking.',3200,'product','ecommerce'],
   ['sample_prod18','Coffee Beans 250g','Fresh roasted coffee beans, 250g bag. Cafe wholesale pricing available.',720,'product','local-business'],
   ['sample_prod19','Mentor Session — 60 Minutes','One focused hour with an experienced startup mentor: problem, options, next steps.',1500,'service','mentorship'],
   ['sample_prod20','CV & LinkedIn Review','Practical review of your CV and LinkedIn profile for job applications.',600,'service','job-career']];
  PROD2.forEach(([id,title,detail,price,type,category],i)=>{
    if(!db.products.find(x=>x.id===id))db.products.push({id,sellerId:'sample_seller_'+(i+9),sellerName:'Sample Seller (admin only)',sellerContact:'sample-seller@example.com',title,detail,price,retailPrice:price,saleMode:type==='product'?'both':'retail',moq:type==='product'?20:0,tiers:type==='product'?[{minQty:20,unitPrice:Math.round(price*.85)},{minQty:50,unitPrice:Math.round(price*.75)},{minQty:100,unitPrice:Math.round(price*.68)}]:[],sampleAvailable:type==='product',samplePrice:type==='product'?Math.round(price*.3):0,leadTimeDays:4,tradeAssurance:true,stock:150,type,category,sku:'SAMPLE-'+id.toUpperCase(),variants:'Standard',delivery:'Dhaka 2 days, nationwide courier',status:'approved',demo:true,sample:true,image:sampleImg('product',i+13),at:now()-(i+9)*3600000});});
  const PITCH2=[
   ['sample_pitch7','sample_p1','Subscription Tiffin for Bachelors','business','Bachelors in Dhaka struggle for healthy daily food.','Monthly home-style tiffin subscription by area with fixed menu.','Students and job holders','Monthly subscription','Kitchen partners and first subscribers',18],
   ['sample_pitch8','sample_p8','Local Shop Inventory App','product-feedback','Small shops track stock in notebooks and lose sales.','Simple Bangla inventory and due-book app for small shops.','Retail shops','Monthly app fee','Shop owner feedback',20],
   ['sample_pitch9','sample_p11','Handmade Gift Corporate Packs','local-business','Companies want meaningful local gifts, artisans need buyers.','Curated handmade corporate gift packs with artisan stories.','Offices and events','Per-pack margin','Corporate clients',14],
   ['sample_pitch10','sample_p2','Village Cold Storage Sharing','startup-validation','Farmers lose produce for lack of cold storage.','Shared cold-storage slots booked by phone, pay per crate per day.','Farmers and traders','Per-crate daily fee','Storage owner partner',16],
   ['sample_pitch11','sample_p7','English for Shopkeepers','education','Shopkeepers lose foreign customers for weak English.','Short spoken-English practice built around shop conversations.','Retail sellers','Course fee','Pilot learners',12],
   ['sample_pitch12','sample_p3','Freelancer Portfolio Reviews','product-feedback','Good freelancers get rejected for weak portfolios.','Structured portfolio review with pricing and proposal feedback.','Freelancers','Review fee','Reviewer partners',15],
   ['sample_pitch13','sample_p5','Export Ready Packaging Help','import-export','Small producers cannot meet export packaging standards.','Packaging design, labelling and compliance checklist service.','Food and craft producers','Service fee','First producer clients',13],
   ['sample_pitch14','sample_p6','BCS Answer Writing Circle','education','BCS candidates write alone without feedback.','Weekly answer-writing circle with peer and mentor review.','BCS candidates','Monthly circle fee','Mentor reviewers',17],
   ['sample_pitch15','sample_p10','Parent-Teacher Weekly Update','education','Parents do not know weekly progress until exams.','Simple weekly progress update from tutors to parents.','Parents and tutors','Monthly fee','Pilot tutors',11],
   ['sample_pitch16','sample_p4','Founder Story Video Service','marketing','Founders cannot explain their story in 60 seconds.','Script and shoot a clear 1-minute founder story video.','Startups and SMEs','Per-video fee','First founder clients',19],
   ['sample_pitch17','sample_p12','Cash-flow Clinic for SMEs','finance','SMEs confuse profit with cash and run dry.','Monthly cash-flow clinic with simple templates.','Small businesses','Clinic fee','SME participants',14],
   ['sample_pitch18','sample_p9','Healthy Office Lunch Plan','nutrition','Office teams eat heavy lunch and feel sleepy.','Balanced weekly lunch plans for office teams.','Office teams','Per-person weekly fee','Office pilot',10]];
  PITCH2.forEach(([id,uid,title,subcategory,problem,solution,market,revenue,need,votes],i)=>{
    if(!db.pitches.find(x=>x.id===id))db.pitches.push({id,uid,title,subcategory,problem,solution,market,revenue,need,public:true,at:now()-(i+7)*7200000,demo:true,sample:true,image:sampleImg('business',i+12),votes,voters:[],anonymous:false,challenge:i%3===0});});
  const SESS2=[
   ['sample_s7','Idea Validation Workshop','Test your idea with 20 real conversations','Dhaka Startup Circle',2,'19:00','virtual','','startup-validation',500],
   ['sample_s8','Marketing Basics for Small Sellers','Pricing, photos and first ads without waste','Ayesha Siddiqua',3,'20:00','virtual','','marketing',300],
   ['sample_s9','Coding Career Roadmap','What to learn first for a developer job','Arman Hossain',4,'21:00','virtual','','coding',0],
   ['sample_s10','BCS Written Practice Session','Timed answer writing with review','Mehedi Hasan',5,'18:00','virtual','','bcs',0],
   ['sample_s11','Import Business Q&A','Sourcing, shipping and customs basics','Khalid Al Mansoori',6,'20:00','virtual','','import-export',600],
   ['sample_s12','Product Feedback Night','Show your product, get honest user feedback','Priya Nair',7,'20:30','virtual','','product-feedback',0],
   ['sample_s13','Women Founders Circle','Peer support and business sharing for women founders','Farida Yasmin',8,'19:30','virtual','','women-only',0],
   ['sample_s14','Freelancing First Client','Profile, proposal and pricing for beginners','Vikram Singh',9,'21:00','virtual','','freelancing',400],
   ['sample_s15','Adda & New Friends Evening','Relaxed conversation, no agenda','Tania Rahman',10,'20:00','virtual','','adda',0],
   ['sample_s16','Chattogram Founders Meet','In-person founder and freelancer meetup','Dhaka Startup Circle',12,'17:00','physical','Agrabad, Chattogram','business',0],
   ['sample_s17','Study Abroad Guidance','Applications, scholarships and visa basics','Sarah Mitchell',13,'19:00','virtual','','study-abroad',0],
   ['sample_s18','Healthy Habits Check-in','Fitness and food habits peer session','Farida Yasmin',14,'07:00','virtual','','fitness',0]];
  SESS2.forEach(([id,title,topic,mentor,d,time,mode,venue,category,price],i)=>{
    if(!db.sessions.find(x=>x.id===id))db.sessions.push({id,title,topic,mentor,date:new Date(base+d*day).toISOString().slice(0,10),time,mode,venue,category,price,currency:'BDT',capacity:60,joined:[],bookings:[],status:'scheduled',demo:true,sample:true,image:sampleImg('session',i+13)});});
  const STORY2=[
   ['sample_st5','A co-founder found in one evening','Arman Hossain','A sample story: a developer pitched at matching evening and found a business partner the same week.'],
   ['sample_st6','First wholesale order for handmade goods','Ruma Akter','A sample story: a reseller discovered the artisan catalogue and placed a first wholesale order.'],
   ['sample_st7','Mentor session that fixed pricing','Imran Chowdhury','A sample story: one mentor hour exposed underpricing and doubled the subscription margin.'],
   ['sample_st8','Study partner for BCS written','Mehedi Hasan','A sample story: two candidates now review each other answers every Friday.'],
   ['sample_st9','Live selling without fear','Ayesha Siddiqua','A sample story: a shy seller hosted her first live with a ready script and sold out.'],
   ['sample_st10','Feedback that saved a launch','Priya Nair','A sample story: user feedback cut a confusing feature before launch day.'],
   ['sample_st11','English adda to job offer','Tania Rahman','A sample story: weekly speaking practice prepared a learner for an English interview.'],
   ['sample_st12','Import route explained simply','Khalid Al Mansoori','A sample story: a first-time importer understood documents before paying any supplier.'],
   ['sample_st13','Cash-flow clarity for a small shop','Vikram Singh','A sample story: a shop owner separated profit from cash and planned stock calmly.'],
   ['sample_st14','Healthy routine with a buddy','Farida Yasmin','A sample story: two members check in daily on food and walking habits.'],
   ['sample_st15','Pitch night to pilot customers','Sarah Mitchell','A sample story: a 1-minute pitch won five pilot customers from the audience.'],
   ['sample_st16','Tutor matching that worked','Daniel Osei','A sample story: a trial class matched a student with the right tutor in one day.']];
  STORY2.forEach(([id,title,name,text],i)=>{if(!db.stories.find(x=>x.id===id))db.stories.push({id,title,name,text,demo:true,sample:true,image:sampleImg('story',i+7),at:now()-(i+5)*86400000});});
  const COURSE2=[
   ['sample_course4','Business Planning Step by Step','Dhaka Startup Circle','business-planning',1299,12],
   ['sample_course5','Facebook Marketing for Sellers','Ayesha Siddiqua','marketing',899,10],
   ['sample_course6','Web Development Foundation','SkillBridge Institute','coding',2499,24],
   ['sample_course7','BCS Written Answer Writing','Mehedi Hasan','bcs',999,14],
   ['sample_course8','Import Export Basics','Khalid Al Mansoori','import-export',1799,10],
   ['sample_course9','Pitch Deck Storytelling','Sarah Mitchell','startup-validation',1199,8],
   ['sample_course10','Freelancing Career Start','SkillBridge Institute','freelancing',1099,12],
   ['sample_course11','Small Business Bookkeeping','Vikram Singh','finance',999,10],
   ['sample_course12','Healthy Meal Planning','Farida Yasmin','nutrition',699,8],
   ['sample_course13','IELTS Speaking Practice','Tania Rahman','english',1599,16],
   ['sample_course14','Product Management Basics','Priya Nair','product-feedback',1999,14],
   ['sample_course15','E-commerce Store Setup','Ayesha Siddiqua','ecommerce',1299,12],
   ['sample_course16','Co-founder Communication','Dhaka Startup Circle','cofounder',799,6],
   ['sample_course17','Admission Test Preparation','SkillBridge Institute','admission',1199,18],
   ['sample_course18','Local Business Growth','Ruma Akter','local-business',899,9]];
  COURSE2.forEach(([id,title,providerName,category,price,lessons],i)=>{if(!db.courses.find(x=>x.id===id))db.courses.push({id,title,providerId:'sample_org2',providerName,category,price,currency:'BDT',lessons,status:'published',demo:true,sample:true,image:sampleImg('session',i+21),at:now()-(i+2)*86400000});});
  const ART2=[
   ['sample_art4','talk-before-building','Talk to 20 people before you build','business','Before writing code or renting a shop, talk to twenty people who have the problem. Ask what they do today, what it costs them, and what they tried. Patterns in those answers are worth more than opinions from friends.'],
   ['sample_art5','cofounder-roles','Co-founder roles: write them down early','cofounder','List who owns product, sales, money and hiring. Agree how decisions are made when you disagree, and review the list every month while the team is small.'],
   ['sample_art6','pricing-basics','Pricing basics for small sellers','ecommerce','Price from cost plus margin, not from fear. Include delivery, packaging, returns and your time. Test one price change at a time and watch repeat orders.'],
   ['sample_art7','hidden-mode-safety','Using hidden mode safely','mind','Hidden mode protects identity, not secrets. Share the main idea, keep formulas and supplier names private, and reveal identity only when trust is built.'],
   ['sample_art8','mentor-session-prep','Prepare for a mentor session','mentorship','Bring one decision, your numbers, and what you already tried. A focused question gets a useful answer; a life story gets general advice.'],
   ['sample_art9','english-daily-practice','English speaking: 15 minutes daily','english','Speak aloud every day about your real day. Record once a week, note repeated mistakes, and practice with a partner who corrects kindly.'],
   ['sample_art10','wholesale-first-order','Your first wholesale order, step by step','local-business','Start with a small carton, check quality and delivery time, then scale. Agree price tiers, sample policy and return rules in writing before paying.'],
   ['sample_art11','pitch-one-minute','The 1-minute pitch structure','startup-validation','Problem in one line, solution in one line, who pays, why now, and what you need. Practice until a stranger can repeat it back.'],
   ['sample_art12','bcs-answer-writing','BCS answer writing that scores','bcs','Answer the exact question first, then evidence, then a short conclusion. Practice with a timer and get one answer reviewed every week.'],
   ['sample_art13','import-documents','Import documents beginners must know','import-export','Invoice, packing list, bill of lading and customs declaration decide your cost. Confirm HS code and duty before ordering, never after shipping.'],
   ['sample_art14','cashflow-simple','Cash flow in one page','finance','Write money in and money out by week for the next two months. Profit on paper does not pay suppliers; timing does.'],
   ['sample_art15','product-feedback-questions','Questions that get honest product feedback','product-feedback','Ask what users did last time, not what they would do. Watch them use the product silently, then ask what confused them.'],
   ['sample_art16','freelance-first-client','Getting your first freelance client','freelancing','Show two relevant samples, write proposals about the client problem, and price the first job to learn fast without working free.'],
   ['sample_art17','adda-respect','Good adda, respectful conversation','adda','Listen more than you speak, ask open questions, and leave space for quieter people. Respect is what brings people back.'],
   ['sample_art18','session-hosting','Hosting a session people return to','business','Start on time, state the topic, give everyone a turn, and end with one clear next step. Consistency beats production value.']];
  ART2.forEach(([id,slug,title,category,body],i)=>{if(!db.articles.find(x=>x.id===id))db.articles.push({id,slug,title,category,author:'Meet the People Studio',body,status:'published',demo:true,sample:true,image:sampleImg('business',i+25),at:now()-(i+4)*86400000});});

}

// 25 Dec owner request: every category has at least 10 Sample items visible on its page
// (3 people + 3 products/services + 2 sessions + 1 pitch + 1 course per category).
function seedCategoryTen(){
  const FIRST=['Arif','Nusrat','Tanvir','Farhana','Rakib','Sharmin','Mehedi','Tania','Arman','Farida','Imran','Ruma','Sakib','Priya','Hasan','Mim','Rifat','Shanta','Nabil','Rumana','Kamal','Sumaiya','Fahim','Anika','Rasel','Nabila','Shakil','Tasnim','Mahmud','Sharmin'];
  const LAST=['Rahman','Akter','Hasan','Islam','Chowdhury','Begum','Hossain','Ahmed','Khan','Sarker','Das','Barua','Miah','Sultana','Karim','Rahim','Uddin','Chakma','Roy','Talukder'];
  const DIST=['Dhaka','Chattogram','Khulna','Rajshahi','Sylhet','Barishal','Rangpur','Mymensingh','Cumilla','Narayanganj'];
  const short=c=>String(c.name||c.id).split('/')[0].trim();
  const base=Date.now(), day=86400000;
  db.categories.forEach((c,ci)=>{
    const nm=short(c), pre='cat10_'+c.id+'_';
    // 3 people (BD scope so they show in default Bangladesh view)
    for(let i=0;i<3;i++){
      const id=pre+'u'+(i+1); if(db.users.find(u=>u.id===id))continue;
      const name=FIRST[(ci*3+i)%FIRST.length]+' '+LAST[(ci+i*7)%LAST.length];
      const provider=i<2;
      db.users.push(makeUser({id,name,accountType:provider?'provider':'seeker',intent:provider?'teach':'learn',
        role:nm+(provider?' Helper':' Seeker'),categories:[c.id],skills:[nm,'Peer Support'],district:DIST[(ci+i)%DIST.length],
        country:'Bangladesh',scope:'BD',points:120+((ci*13+i*37)%320),
        bio:(provider?'Shares practical experience in ':'Looking for guidance and partners in ')+nm+'. Sample profile for preview.',
        helper:provider,demo:true,sample:true,image:sampleImg('people',ci*3+i+2),emailVerified:true,
        lastSeen:now()-((ci+i)%20+1)*900000,ratingSum:42,ratingCount:10,referralCode:'CAT10'+ci+'U'+i}));
    }
    // 3 products/services
    const svcTitles=[nm+' Consultation — 60 Minutes',nm+' Starter Package',nm+' Practice & Feedback Session'];
    const prodTitles=[nm+' Starter Kit',nm+' Essentials Pack',nm+' Gift & Wholesale Pack'];
    const isMarket=['ecommerce','local-business','import-export','business','marketing'].includes(c.id);
    for(let i=0;i<3;i++){
      const id=pre+'prod'+(i+1); if(db.products.find(x=>x.id===id))continue;
      const type=(isMarket&&i<2)?'product':'service';
      const title=type==='product'?prodTitles[i]:svcTitles[i];
      const price=400+((ci*97+i*263)%2600);
      db.products.push({id,sellerId:pre+'u1',sellerName:'Sample Seller (admin only)',sellerContact:'sample-seller@example.com',
        title,detail:'Sample '+(type==='product'?'product':'service')+' for '+nm+': clear scope, honest pricing and talk before you buy. Preview listing.',
        price,retailPrice:price,saleMode:type==='product'?'both':'retail',moq:type==='product'?20:0,
        tiers:type==='product'?[{minQty:20,unitPrice:Math.round(price*.85)},{minQty:50,unitPrice:Math.round(price*.75)},{minQty:100,unitPrice:Math.round(price*.68)}]:[],
        sampleAvailable:type==='product',samplePrice:type==='product'?Math.round(price*.3):0,leadTimeDays:4,tradeAssurance:true,
        stock:100,type,category:c.id,sku:'SAMPLE-'+id.toUpperCase(),variants:'Standard',delivery:'Dhaka 2 days, nationwide courier',
        status:'approved',demo:true,sample:true,image:sampleImg(type==='product'?'product':'business',ci*3+i+5),at:now()-(ci*3+i)*1800000});
    }
    // 2 sessions
    for(let i=0;i<2;i++){
      const id=pre+'s'+(i+1); if(db.sessions.find(x=>x.id===id))continue;
      db.sessions.push({id,title:nm+(i?' Q&A and Peer Sharing':' Intro Session'),
        topic:i?'Bring your questions on '+nm+' and learn from peers':'Start here: basics, common mistakes and next steps in '+nm,
        mentor:FIRST[(ci*3)%FIRST.length]+' '+LAST[ci%LAST.length],
        date:new Date(base+((ci+i*3)%21+1)*day).toISOString().slice(0,10),time:i?'20:00':'19:00',
        mode:'virtual',venue:'',category:c.id,price:i?0:300,currency:'BDT',capacity:60,joined:[],bookings:[],
        status:'scheduled',demo:true,sample:true,image:sampleImg('session',ci*2+i+3)});
    }
    // 1 pitch
    const pid=pre+'pitch1';
    if(!db.pitches.find(x=>x.id===pid))db.pitches.push({id:pid,uid:pre+'u3',
      title:nm+' Community Idea',subcategory:c.id,
      problem:'People interested in '+nm+' struggle to find trusted guidance and partners.',
      solution:'A friendly '+nm+' circle with weekly sessions, peer feedback and clear next steps.',
      market:'Beginners and practitioners in Bangladesh',revenue:'Free first, premium sessions later',
      need:'Feedback and first members',public:true,at:now()-ci*3600000,demo:true,sample:true,
      image:sampleImg('business',ci+9),votes:5+(ci%17),voters:[],anonymous:false,challenge:ci%2===0});
    // 1 course
    const cid2=pre+'course1';
    if(!db.courses.find(x=>x.id===cid2))db.courses.push({id:cid2,title:nm+' Basics Course',
      providerId:pre+'u1',providerName:FIRST[(ci*3)%FIRST.length]+' '+LAST[ci%LAST.length],
      category:c.id,price:499+(ci%10)*100,currency:'BDT',lessons:8+(ci%9),status:'published',
      demo:true,sample:true,image:sampleImg('session',ci+15),at:now()-ci*43200000});
  });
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
  if (uid === 'admin') return { admin: true, superAdmin:true, id: 'admin', name: 'Super Admin', username:ADMIN_USER, roleId:'super-admin', roleName:'Super Admin', permissions:ADMIN_PERMISSIONS };
  if (String(uid).startsWith('admin:')) { const a=(db.admins||[]).find(x=>x.id===String(uid).slice(6)); if(!a||a.active===false)return null; const role=roleById(a.roleId); return {admin:true,superAdmin:false,id:a.id,name:a.name,username:a.username,email:a.email,roleId:a.roleId,roleName:role?role.name:a.roleId,permissions:a.permissions&&a.permissions.length?a.permissions:(role?role.permissions:[])}; }
  const u = byId(uid);
  if (u) u.lastSeen = now();
  return u || null;
}
function send(res, code, obj) {
  const body = JSON.stringify(obj);
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
  if (body.length > 1024 && /gzip/.test(res._acceptEncoding || '')) {
    headers['Content-Encoding'] = 'gzip'; headers['Vary'] = 'Accept-Encoding';
    res.writeHead(code, headers); return res.end(zlib.gzipSync(body));
  }
  res.writeHead(code, headers); res.end(body);
}
const staticCache = new Map();
function serveStatic(req, res, fp, ct) {
  const st = fs.statSync(fp);
  const etag = '"' + st.size + '-' + Math.floor(st.mtimeMs) + '"';
  const maxAge = ct === 'text/html' ? 60 : ct.startsWith('image/') ? 86400 : 3600;
  const headers = { 'Content-Type': ct.startsWith('image/') ? ct : ct + '; charset=utf-8',
    'Cache-Control': 'public, max-age=' + maxAge + ', stale-while-revalidate=600', ETag: etag };
  if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); return res.end(); }
  let entry = staticCache.get(fp);
  if (!entry || entry.mtimeMs !== st.mtimeMs) { entry = { mtimeMs: st.mtimeMs, buf: fs.readFileSync(fp), gz: null }; staticCache.set(fp, entry); }
  if ((ct === 'text/html' || ct === 'text/plain' || ct === 'application/xml') && /gzip/.test(req.headers['accept-encoding'] || '')) {
    if (!entry.gz) entry.gz = zlib.gzipSync(entry.buf, { level: 9 });
    headers['Content-Encoding'] = 'gzip'; headers['Vary'] = 'Accept-Encoding';
    res.writeHead(200, headers); return res.end(entry.gz);
  }
  res.writeHead(200, headers); res.end(entry.buf);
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

function financeSummary(){const L=db.ledger||[];const sum=t=>Math.round(L.filter(x=>x.type===t).reduce((n,x)=>n+x.amount,0)*100)/100;
 const confirmed=db.orders.filter(o=>o.status==='confirmed');
 return{gmv:sum('gmv'),commission:sum('commission'),revenue:Math.round((sum('commission')+sum('revenue'))*100)/100,membershipRevenue:sum('revenue'),
 sellerPayable:sum('seller-payable'),providerPayable:sum('provider-payable'),refunds:Math.abs(sum('refund')),
 pendingPayouts:db.payouts.filter(x=>['requested','under-review','approved','processing'].includes(x.status)).length,
 pendingPayoutAmount:db.payouts.filter(x=>['requested','under-review','approved','processing'].includes(x.status)).reduce((n,x)=>n+x.amount,0),
 paidOut:db.payouts.filter(x=>x.status==='paid').reduce((n,x)=>n+x.amount,0),
 orders:db.orders.length,confirmedOrders:confirmed.length,pendingPayments:db.payments.filter(x=>x.status==='pending').length,
 paymentNote:'Manual payment records only until a payment provider is connected with owner keys and a live test succeeds.'}}
function actionCenter(){const oldest=list=>list.length?Math.min(...list.map(x=>x.at||now())):null;
 const rows=[
  ['verification','Pending verifications',db.verifications.filter(x=>x.status==='pending')],
  ['store','Pending listings',db.products.filter(x=>x.status==='pending')],
  ['categories','Pending category requests',db.categoryRequests.filter(x=>x.status==='pending')],
  ['collaboration','Pending collaborations',db.collaborations.filter(x=>x.status==='pending')],
  ['finance','Pending payouts',db.payouts.filter(x=>['requested','under-review'].includes(x.status))],
  ['payments','Pending payments',db.payments.filter(x=>x.status==='pending')],
  ['reports','Open reports',db.reports.filter(x=>x.status==='open')],
  ['store','Open disputes',db.disputes.filter(x=>x.status==='open')],
  ['support','Open support tickets',db.tickets.filter(x=>['open','assigned','waiting'].includes(x.status))],
  ['email','Pending email verification',db.users.filter(u=>isUnverified(u)).map(u=>({at:u.createdAt}))]];
 return rows.map(([section,label,list])=>({section,label,count:list.length,oldestAt:oldest(list)}))}
function platformHealth(){return{site:'up',database:'file data.json (ephemeral on free hosting — move to Postgres/Supabase before real money)',smtpConfigured:smtpConfig().configured,aiConfigured:!!process.env.AI_API_KEY,paymentProvider:'manual records only — not connected',pendingVerification:db.users.filter(u=>isUnverified(u)).length,users:db.users.length,chats:db.chats.length,visits:(db.visits||[]).length,storage:{users:db.users.length,messages:db.chats.reduce((n,c)=>n+c.messages.length,0),files:(db.files||[]).length},maintenance:!!db.settings.maintenance,keepAlive:'external cron (owner setup)',errors:(db.securityLogs||[]).slice(0,10)}}
function adminOverviewData(){
const totalChatSeconds = db.chats.reduce((sum, c) => sum + chatDurationSeconds(c), 0);
const topics = topTopics(10);
const series14 = activitySeries(14);
const todayRow = series14[series14.length - 1] || {};
return {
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
  topTopics: topics, topCategories: topics, countryViews:countryViews(), payments:{pending:db.payments.filter(x=>x.status==='pending').length,revenue:db.payments.filter(x=>x.status==='approved').reduce((n,x)=>n+(Number(x.amount)||0),0)},members:{premium:db.users.filter(u=>membershipOf(u).premium).length,free:db.users.filter(u=>!u.guest&&!membershipOf(u).premium).length},store:{products:(db.adminModules.store||[]).length,outOfStock:(db.adminModules.stock||[]).filter(x=>!(x.qty>0)).length},
  seekers:db.users.filter(u=>!u.guest&&u.accountType==='seeker').length,providers:db.users.filter(u=>!u.guest&&u.accountType==='provider').length,
  both:db.users.filter(u=>u.intent==='both').length,companies:db.companies.length,verifiedProviders:db.users.filter(u=>u.accountType==='provider'&&u.verifications&&(u.verifications.credential||u.verifications.business)).length,
  ordersToday:db.orders.filter(o=>dayKey(o.at)===dayKey(now())).length,gmv:financeSummary().gmv,commission:financeSummary().commission,revenue:financeSummary().revenue,
  sessionsBooked:db.sessions.reduce((n,x)=>n+(x.bookings||[]).length,0),sessionsCompleted:db.sessions.reduce((n,x)=>n+(x.bookings||[]).filter(b=>b.status==='completed').length,0),
  pendingPayouts:financeSummary().pendingPayouts,pendingPayoutAmount:financeSummary().pendingPayoutAmount,
  actionCenter:actionCenter(),health:platformHealth(),finance:financeSummary(),
  funnel:{searches:(db.visits||[]).length,requests:db.matchRequests.length,accepted:db.matchRequests.filter(x=>x.status==='connected'||x.status==='accepted').length,connected:db.chats.length,transactions:db.orders.filter(o=>o.status==='confirmed').length+db.payments.filter(x=>x.type==='session'&&x.status==='approved').length},
  liveActivity:db.chats.slice(-10).reverse().map(c=>({text:(byId(c.a)||{}).name+' ↔ '+(byId(c.b)||{}).name+' · '+categoryName(c.category),at:c.createdAt,active:c.active})),
  recentReviews:db.reviews.slice(0,10),recentUsers:db.users.slice(-10).reverse().map(u=>adminUserView(u)),
  topProviders:db.users.filter(u=>u.accountType==='provider').sort((a,b)=>(b.points||0)-(a.points||0)).slice(0,10).map(u=>adminUserView(u)),
  rangeNote:'Counts are all-time unless labelled today; demo content is labelled DEMO in lists.',
};
}
function dashboardData(me){const has=perm=>me.permissions&&me.permissions.includes(perm);const out={};
 if(has('verification'))out.verifications=db.verifications.slice(0,200);
 if(has('matching'))out.matching={requests:db.matchRequests.slice(0,200),weights:db.settings.matchingWeights,featured:db.users.filter(u=>u.featured).map(u=>adminUserView(u)),queue:queue.length,waitlist:db.waitlist.slice().reverse()};
 if(has('finance')||has('payments'))out.finance={summary:financeSummary(),ledger:db.ledger.slice(0,300),payouts:db.payouts.slice(0,200),invoices:db.invoices.slice(0,200),commissionRules:db.commissionRules,coupons:db.coupons};
 if(has('support')||has('contact'))out.tickets=db.tickets.slice(0,200);
 if(has('store'))out.marketExtra={disputes:db.disputes.slice(0,200),reviews:db.reviews.slice(0,200),coupons:db.coupons,stockMovements:db.stockMovements.slice(0,200),inquiries:db.inquiries.slice(0,200),lowStock:db.products.filter(x=>x.stock<=(x.lowStock||3)),outOfStock:db.products.filter(x=>x.stock<=0)};
 if(has('collaboration')||has('crm'))out.collabExtra={companies:db.companies,deals:db.deals,requests:db.collaborations.slice().reverse()};
 if(has('content'))out.contentExtra={articles:db.articles.slice().reverse(),courses:db.courses,enrollments:db.enrollments.slice(0,200),segments:db.segments,referrals:db.users.filter(u=>u.referredBy).map(u=>({name:u.name,referredBy:u.referredBy,joinedAt:u.createdAt}))};
 if(has('events'))out.eventsExtra={bookings:db.sessions.flatMap(x=>(x.bookings||[]).map(b=>({...b,sessionId:x.id,title:x.title,date:x.date,time:x.time,price:x.price,mentor:x.mentor}))),courses:db.courses,enrollments:db.enrollments.slice(0,200),availability:db.availability.slice(0,100)};
 if(has('notifications')||has('email'))out.notifyExtra={templates:db.notificationTemplates,emailLogs:db.emailLogs.slice(0,200),campaigns:db.campaigns.slice(0,100)};
 if(has('files'))out.files=db.files.slice(0,300);
 if(has('system')||me.superAdmin)out.system={health:platformHealth(),auditLogs:db.auditLogs.slice(0,300),loginLogs:db.loginLogs.slice(0,200),securityLogs:db.securityLogs.slice(0,200)};
 out.actionCenter=actionCenter().filter(x=>has(x.section)||me.superAdmin);
 out.health=platformHealth();
 out.personal={admin:{name:me.name,username:me.username,email:me.email||'',roleName:me.roleName},myTasks:(db.adminModules.kanban||[]).filter(x=>x.assignee===me.username),notifications:actionCenter().filter(x=>x.count>0)};
 return out}

const server = http.createServer(async (req, res) => {
  res._acceptEncoding = req.headers['accept-encoding'] || '';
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
        return serveStatic(req, res, fp, ct);
      }
      return serveStatic(req, res, path.join(__dirname, 'public', 'index.html'), 'text/html');
    }

    const body = req.method === 'POST' ? await readBody(req) : {};
    const me = auth(req);
    const need = () => { if (!me || me.admin) { send(res, 401, { error: 'login_required' }); return true; } if (me.banned) { send(res, 403, { error: 'banned' }); return true; } return false; };
    const needRegistered = () => { if (need()) return true; if (me.guest) { send(res,403,{error:'login_required',message:'Please login or create an account to chat.'}); return true;} return false; };
    const needVerified = () => { if (needRegistered()) return true;
      if (isUnverified(me)) { send(res, 403, { error: 'email_not_verified', message: 'Please verify your email first. Check your inbox or resend the verification email.' }); return true; } return false; };

    if(db.settings&&db.settings.maintenance&&!p.startsWith('/api/admin')&&p!=='/api/health'&&p!=='/api/settings')return send(res,503,{error:'maintenance',message:'Meet the People is under maintenance. Please come back soon.'});
    if (p === '/api/health') return send(res, 200, { ok: true, users: db.users.length, chats: db.chats.length, categories: db.categories.length, aiConfigured: !!process.env.AI_API_KEY, smtpConfigured: smtpConfig().configured });
    if (p === '/api/visit' && req.method === 'POST') {
      const visitPath = clean(body.path, 120) || '/';
      if (!visitPath.includes('admin')) {
        const sf = sourceFields(body);
        db.visits.push({ id: id('v'), at: now(), path: visitPath,
          scope: normScope(body.scope),
          ...sf, country:countryFrom(body,req), uid: me && !me.admin ? me.id : '',
          guest: !!(me && me.guest) });
        if(me&&!me.admin&&!me.country)me.country=countryFrom(body,req); if (me && !me.admin && (!me.source || me.source === 'Direct') && sf.source !== 'Direct') Object.assign(me, sf);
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
      const accountType=['provider','organization'].includes(body.accountType)?body.accountType:'seeker';
      const orgIn=(body.organization&&typeof body.organization==='object')?body.organization:{};
      const organization=accountType==='organization'?{name:clean(orgIn.name||body.orgName,100),type:clean(orgIn.type||body.orgType,60)||'Company',website:clean(orgIn.website||body.orgWebsite,200),industry:clean(orgIn.industry||body.orgIndustry,80),size:clean(orgIn.size||body.orgSize,40),about:clean(orgIn.about||body.orgAbout,500)}:null;
      if(accountType==='organization'&&!organization.name)return send(res,400,{error:'Organization name is required for an organization account.'});
      const u = makeUser({ name, phone, email, scope: normScope(body.scope),
        categories: Array.isArray(body.categories) ? body.categories.slice(0, 50) : [], accountType, organization, intent:['learn','teach','both'].includes(body.intent)?body.intent:(accountType==='organization'?'both':'learn'), district:clean(body.district,60), photo:(db.settings&&db.settings.photoUpload&&typeof body.photo==='string'&&body.photo.startsWith('data:image/')&&body.photo.length<1500000)?body.photo:'',
        role: clean(body.role, 60)||(organization?organization.type:''), skills: Array.isArray(body.skills) ? body.skills.slice(0, 10).map(s => clean(s, 30)) : [],
        bio: clean(body.bio, 300)||(organization?organization.about.slice(0,300):''), helper: !!body.helper||accountType==='organization', acceptHidden: body.acceptHidden !== false, gender: cleanGender(body.gender), country:countryFrom(body,req), ...sourceFields(body) });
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
      if (!u || hash(body.password || '', u.salt) !== u.passHash) {db.securityLogs.unshift({id:id('sec'),kind:'member-login-failed',who,at:now()});save();return send(res, 401, { error: 'Wrong login or password.' });}
      if (u.banned) return send(res, 403, { error: 'banned' });
      u.lastSeen = now(); award(u,5); db.loginLogs.unshift({id:id('log'),kind:'member',uid:u.id,name:u.name,country:u.country||'',source:u.source||'',at:now()}); save();
      const t = id('t'); tokens.set(t, u.id);
      return send(res, 200, { token: t, me: publicUser(u, u), emailVerified: !!u.emailVerified });
    }
    if (p === '/api/guest' && req.method === 'POST') {
      const u = makeUser({ guest: true, emailVerified: true, name: 'Guest', scope: normScope(body.scope),
        categories: Array.isArray(body.categories) ? body.categories.slice(0, 5) : [], gender: cleanGender(body.gender), country:countryFrom(body,req), ...sourceFields(body) });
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
    if (p === '/api/me') { if (need()) return; return send(res, 200, { me: { ...publicUser(me, me), email: me.guest ? '' : me.email, emailVerified: me.guest ? true : !!me.emailVerified, favorites: me.favorites, acceptHidden: me.acceptHidden, callOn: me.callOn, gender: me.gender || '', notifications: me.notifications, blocked: me.blocked, accountType:me.accountType,organization:me.organization||null,intent:me.intent,photo:me.photo,district:me.district,points:me.points,streak:me.streak,referralCode:me.referralCode,quickQuestions:me.quickQuestions||[] } }); }
    if (p === '/api/profile' && req.method === 'POST') {
      if (need()) return;
      if (body.name !== undefined && !me.guest) me.name = clean(body.name, 60) || me.name;
      me.bio = clean(body.bio, 300); me.role = clean(body.role, 60);
      me.skills = Array.isArray(body.skills) ? body.skills.slice(0, 10).map(s => clean(s, 30)) : me.skills;
      me.categories = Array.isArray(body.categories) ? body.categories.slice(0, 50) : me.categories;
      me.helper = !!body.helper; me.acceptHidden = body.acceptHidden !== false;
      me.scope = normScope(body.scope); me.callOn = !!body.callOn;
      if (body.gender !== undefined) me.gender = cleanGender(body.gender);
      if(body.accountType)me.accountType=['provider','organization'].includes(body.accountType)?body.accountType:'seeker';
      if(body.organization&&typeof body.organization==='object')me.organization={name:clean(body.organization.name,100),type:clean(body.organization.type,60),website:clean(body.organization.website,200),industry:clean(body.organization.industry,80),size:clean(body.organization.size,40),about:clean(body.organization.about,500)};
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
      if (body.scope !== undefined) me.scope = normScope(body.scope);
      save(); return send(res, 200, { me: { ...publicUser(me, me), favorites: me.favorites } });
    }
    if (p === '/api/notify-when' && req.method === 'POST') {
      if (needVerified()) return;
      const category = clean(body.category, 40) || 'business', scope = normScope(body.scope);
      if (!db.waitlist.find(w => w.uid === me.id && w.category === category && w.scope === scope))
        db.waitlist.push({ uid: me.id, category, scope, at: now() });
      save(); return send(res, 200, { ok: true, message: 'We will notify you here when someone joins this category.' });
    }
    if (p === '/api/countries') return send(res,200,{countries:COUNTRIES,scopes:['BD','GLOBAL',...COUNTRIES.filter(c=>c!=='Bangladesh')]});
    if (p === '/api/search') {
      const q=(url.searchParams.get('q')||'').trim().toLowerCase(), scope=url.searchParams.get('scope')||'GLOBAL', mode=(url.searchParams.get('mode')||'').toLowerCase();
      const hit=(...vals)=>!q||vals.join(' ').toLowerCase().includes(q);
      const people=db.users.filter(u=>!u.banned&&!u.guest&&scopeMatch(u,scope)&&hit(u.name,u.role,u.bio,(u.skills||[]).join(' '),u.district,u.country,u.accountType,u.organization?u.organization.name+' '+u.organization.type+' '+u.organization.industry:'',(u.categories||[]).map(categoryName).join(' ')))
        .sort((a,b)=>(online(b)-online(a))||((b.points||0)-(a.points||0))).slice(0,30).map(u=>publicUser(u,me&&!me.admin?me:null));
      const categories=db.categories.filter(c=>!c.hidden&&hit(c.name,c.group,c.description)).slice(0,30);
      const products=db.products.filter(x=>x.status==='approved'&&hit(x.title,x.detail,x.category,x.type,x.sku)).slice(0,30).map(publicProduct);
      const pitches=db.pitches.filter(x=>x.public&&hit(x.title,x.problem,x.solution,x.market,x.need,x.subcategory)).slice(0,20).map(x=>({...x,owner:x.anonymous?{name:'Anonymous'}:publicUser(byId(x.uid),null)}));
      const sessions=db.sessions.filter(x=>hit(x.title,x.topic,x.mentor,x.category,x.venue)).slice(0,20);
      const stories=db.stories.filter(x=>hit(x.title,x.name,x.text)).slice(0,20);
      const courses=db.courses.filter(x=>x.status==='published'&&hit(x.title,x.providerName,x.category)).slice(0,20);
      const articles=db.articles.filter(x=>x.status==='published'&&hit(x.title,x.body,x.category,x.author)).slice(0,20);
      const keep={people:mode===''||mode==='people',categories:mode==='',products:mode===''||mode==='products'||mode==='services',pitches:mode==='',sessions:mode===''||mode==='events',stories:mode==='',courses:mode===''||mode==='courses',articles:mode===''};
      const out={q,scope:normScope(scope),mode,people:keep.people?people:[],categories:keep.categories?categories:[],products:(keep.products?products.filter(x=>mode==='services'?x.type==='service':mode==='products'?x.type==='product':true):[]),pitches:keep.pitches?pitches:[],sessions:keep.sessions?sessions:[],stories:keep.stories?stories:[],courses:keep.courses?courses:[],articles:keep.articles?articles:[]};
      out.total=out.people.length+out.categories.length+out.products.length+out.pitches.length+out.sessions.length+out.stories.length+out.courses.length+out.articles.length;
      return send(res,200,out);
    }
    if (p === '/api/people') {
      const cat = url.searchParams.get('category') || '', scope = url.searchParams.get('scope') || '';
      const type=url.searchParams.get('type')||'', district=(url.searchParams.get('district')||'').toLowerCase(), skill=(url.searchParams.get('skill')||'').toLowerCase(), country=url.searchParams.get('country')||'';
      let list = db.users.filter(u => !u.banned && !u.guest && (!cat || u.categories.includes(cat)) && (!scope || scopeMatch(u,scope)) && (!country||u.country===country) && (!type||u.accountType===type) && (!district||(u.district||'').toLowerCase().includes(district)) && (!skill||(u.skills||[]).join(' ').toLowerCase().includes(skill)));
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
      const category = clean(body.category, 40) || 'business', scope = normScope(body.scope);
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
      db.matchRequests.unshift({id:id('mr'),from:me.id,to:other.id,fromName:me.name,toName:other.name,category:clean(body.category,40)||'business',intent:clean(body.intent,60),mode:hidden?'hidden':'public',status:'connected',chatId:c.id,at:now()});notify(other, (hidden ? me.alias : me.name) + ' wants to talk with you', 'request'); save();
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
      return send(res, 200, { pitches: db.pitches.filter(x => x.public).slice(-1000).reverse().map(x => ({ ...x, owner: x.anonymous?{id:'anonymous',name:'Anonymous (idea test)'}:publicUser(byId(x.uid), me && !me.admin ? me : null) })) });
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
      const ct={ id: id('ct'), name: clean(body.name, 60), email: clean(body.email, 80), message: clean(body.message, 1000), at: now() };db.contact.push(ct);db.tickets.unshift({id:id('tk'),uid:me&&!me.admin?me.id:'',name:ct.name,email:ct.email,subject:clean(body.subject,120)||'Contact message',category:clean(body.category,40)||'general',priority:'normal',status:'open',messages:[{from:'user',text:ct.message,at:now()}],demo:false,at:now()});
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
      const demoActivity=[{text:'A founder pitched in Business',at:now()-3600000,demo:true,sample:true},{text:'A mentor joined Mentor Office Hour',at:now()-7200000,demo:true,sample:true},{text:'A co-founder match started in Dhaka',at:now()-10800000,demo:true,sample:true},{text:'An education helper joined English Speaking',at:now()-14400000,demo:true,sample:true}];
      const leaderboard=db.users.filter(u=>!u.guest).sort((a,b)=>(b.points||0)-(a.points||0)).slice(0,10).map(u=>publicUser(u,me&&!me.admin?me:null));
      const best=db.pitches.filter(x=>x.public).sort((a,b)=>(b.votes||0)-(a.votes||0))[0]||null;
      return send(res,200,{activity:[...realActivity,...demoActivity].slice(0,12),trending:topTopics(8),bestPitch:best?{...best,owner:best.anonymous?{name:'Anonymous'}:publicUser(byId(best.uid),null)}:null,
        leaderboard,stories:db.stories.slice().reverse(),battles:db.battles.slice().reverse(),sessions:db.sessions.slice().sort((a,b)=>String(a.date).localeCompare(String(b.date))),
        live:{online:db.users.filter(u=>online(u)&&!u.demo).length,liveChats:db.chats.filter(c=>c.active).length}});
    }
    if (p === '/api/sessions') return send(res,200,{sessions:db.sessions.slice().sort((a,b)=>String(a.date).localeCompare(String(b.date)))});
if (p === '/api/products') return send(res,200,{products:db.products.filter(x=>x.status==='approved').slice().reverse().map(publicProduct),commissionPercent:db.settings.commissionPercent});
    if (p === '/api/product-create' && req.method==='POST'){if(needVerified())return;const title=clean(body.title,100),price=Math.max(0,Number(body.price)||0);if(!title||!price)return send(res,400,{error:'title and price required'});
      const prod={id:id('prod'),sellerId:me.id,sellerName:me.name,title,detail:clean(body.detail,500),price,stock:Math.max(0,Number(body.stock)||0),status:db.settings.listingApproval?'pending':'approved',demo:false,at:now(),type:body.type==='product'?'product':'service',category:clean(body.category,40)||'business',sku:clean(body.sku,40)||id('sku').toUpperCase(),variants:clean(body.variants,200),delivery:clean(body.delivery,200),duration:clean(body.duration,60),packages:clean(body.packages,300),image:clean(body.image,500),lowStock:Math.max(0,Number(body.lowStock)||3),saleMode:['retail','wholesale','both'].includes(body.saleMode)?body.saleMode:'retail',retailPrice:price,
 moq:Math.max(0,Number(body.moq)||0),tiers:(Array.isArray(body.tiers)?body.tiers:[]).slice(0,6).map(t=>({minQty:Math.max(1,Number(t.minQty)||1),unitPrice:Math.max(0,Number(t.unitPrice)||0)})).filter(t=>t.unitPrice>0).sort((a,b)=>a.minQty-b.minQty),
 sampleAvailable:!!body.sampleAvailable,samplePrice:Math.max(0,Number(body.samplePrice)||0),leadTimeDays:Math.max(0,Number(body.leadTimeDays)||3),tradeAssurance:body.tradeAssurance!==false,
 sellerContact:me.email||'',sellerPhone:me.phone||''};db.products.push(prod);save();return send(res,200,{ok:true,product:prod,message:(prod.status==='approved'?'Listing published. ':'Listing submitted for admin approval. ')+'Commission '+commissionFor('marketplace',prod.category,me.id)+'% on each sale.'})}
    if (p === '/api/order' && req.method==='POST'){if(needVerified())return;const prod=db.products.find(x=>x.id===body.productId&&x.status==='approved');if(!prod)return send(res,404,{error:'product not found'});const qty=Math.max(1,Math.min(100,Number(body.qty)||1));if(prod.stock<qty)return send(res,409,{error:'out of stock'});
      let unitPrice=prod.retailPrice??prod.price,orderMode='retail';
 if(body.sample){if(!prod.sampleAvailable)return send(res,400,{error:'Sample not available'});unitPrice=prod.samplePrice||prod.price;orderMode='sample'}
 else if(prod.saleMode!=='retail'&&prod.moq&&qty>=prod.moq){const tier=(prod.tiers||[]).filter(t=>qty>=t.minQty).sort((a,b)=>b.minQty-a.minQty)[0];if(tier){unitPrice=tier.unitPrice;orderMode='wholesale'}}
 else if(prod.saleMode==='wholesale')return send(res,400,{error:'Wholesale only — minimum order quantity (MOQ) is '+prod.moq});
 const subtotal=unitPrice*qty;const coupon=db.settings.couponsEnabled?(db.coupons||[]).find(c=>c.active&&c.code===clean(body.coupon,30).toUpperCase()):null;const discount=coupon?Math.round(subtotal*coupon.percent)/100:0;const total=subtotal-discount,commissionPercent=commissionFor('marketplace',prod.category,prod.sellerId),commission=Math.round(total*commissionPercent)/100;
      const order={id:id('ord'),productId:prod.id,title:prod.title,qty,price:prod.price,total,commissionPercent,commission,sellerEarning:total-commission,buyerId:me.id,buyerName:me.name,sellerId:prod.sellerId,sellerName:prod.sellerName,status:'pending-payment',paymentStatus:'pending',fulfillmentStatus:'pending',subtotal,discount,coupon:coupon?coupon.code:'',address:clean(body.address,300),category:prod.category,orderMode,unitPrice,leadTimeDays:prod.leadTimeDays,tradeAssurance:!!prod.tradeAssurance,at:now()};
      const pay={id:id('pay'),uid:me.id,type:'order',orderId:order.id,title:prod.title,amount:total,currency:'BDT',method:clean(body.method,30)||'manual',transactionId:clean(body.transactionId,80),status:'pending',country:me.country||countryFrom(body,req),at:now()};
      order.paymentId=pay.id;db.orders.push(order);db.payments.push(pay);save();return send(res,200,{ok:true,order:{...order,sellerName:'Seller via Meet the People',sellerId:''},payment:pay,message:'Order placed. Payment approval confirms it.'})}
    if (p === '/api/my-orders'){if(needRegistered())return;return send(res,200,{orders:db.orders.filter(o=>o.buyerId===me.id||o.sellerId===me.id).slice().reverse().map(o=>o.sellerId===me.id?o:({...o,sellerName:'Seller via Meet the People',sellerId:''})),commissionPercent:db.settings.commissionPercent})}
    if (p === '/api/membership-plans') return send(res,200,{plans:db.membershipPlans});
    if (p === '/api/membership-buy' && req.method==='POST'){if(needVerified())return;const plan=db.membershipPlans.find(x=>x.id===body.planId);if(!plan)return send(res,404,{error:'plan not found'});
      if(!plan.price){me.membership={plan:plan.id,expiresAt:0};save();return send(res,200,{ok:true,membership:membershipOf(me)})}
      const pay={id:id('pay'),uid:me.id,type:'membership',planId:plan.id,title:plan.name,amount:plan.price,currency:plan.currency,method:clean(body.method,30)||'manual',transactionId:clean(body.transactionId,80),status:'pending',country:me.country||countryFrom(body,req),at:now()};db.payments.push(pay);save();return send(res,200,{ok:true,payment:pay,message:'Payment submitted for admin approval.'})}
    if (p === '/api/my-payments'){if(needRegistered())return;return send(res,200,{payments:db.payments.filter(x=>x.uid===me.id).slice().reverse(),membership:membershipOf(me),bookings:db.sessions.flatMap(x=>(x.bookings||[]).filter(b=>b.uid===me.id).map(b=>({...b,sessionId:x.id,title:x.title,date:x.date,time:x.time,price:x.price})))})}
    if (p === '/api/session-book' && req.method==='POST'){if(needVerified())return;const sess=db.sessions.find(x=>x.id===body.sessionId||x.id===body.id);if(!sess)return send(res,404,{error:'session not found'});
      sess.bookings=sess.bookings||[];sess.joined=sess.joined||[];
      if(sess.capacity&&sess.joined.length>=sess.capacity)return send(res,409,{error:'Session full'});
      if(!sess.price){if(!sess.joined.includes(me.id))sess.joined.push(me.id);if(!sess.bookings.find(b=>b.uid===me.id))sess.bookings.push({uid:me.id,status:'confirmed',at:now()});save();return send(res,200,{ok:true,session:sess})}
      let bk=sess.bookings.find(b=>b.uid===me.id);if(!bk){bk={uid:me.id,status:'pending-payment',at:now()};sess.bookings.push(bk)}
      const pay={id:id('pay'),uid:me.id,type:'session',sessionId:sess.id,title:sess.title,amount:sess.price,currency:sess.currency||'BDT',method:clean(body.method,30)||'manual',transactionId:clean(body.transactionId,80),status:'pending',country:me.country||countryFrom(body,req),at:now()};db.payments.push(pay);save();return send(res,200,{ok:true,payment:pay,booking:bk,message:'Paid session booking submitted for payment approval.'})}
    if (p === '/api/session-join' && req.method==='POST'){if(needRegistered())return;const s=db.sessions.find(x=>x.id===body.id);if(!s)return send(res,404,{error:'session not found'});if(s.price&&!s.joined?.includes(me.id))return send(res,402,{error:'paid_session',message:'This is a paid session. Please book and pay first.',price:s.price,currency:s.currency});s.joined=s.joined||[];if(!s.joined.includes(me.id)){s.joined.push(me.id);award(me,10);notify(me,'Joined session: '+s.title,'session')}save();return send(res,200,{ok:true,session:s})}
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
      const category=clean(body.category,40)||(c?c.category:'business'),scope=normScope(body.scope);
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

    if(p==='/api/bulk-inquiry'&&req.method==='POST'){if(needVerified())return;const prod=db.products.find(x=>x.id===body.productId&&x.status==='approved');if(!prod)return send(res,404,{error:'product not found'});
      const inq={id:id('inq'),buyerId:me.id,buyerName:me.name,productId:prod.id,title:prod.title,sellerId:prod.sellerId,qty:Math.max(1,Number(body.qty)||prod.moq||1),message:clean(body.message,1000),targetPrice:Number(body.targetPrice)||0,status:'open',demo:false,at:now()};
      db.inquiries.unshift(inq);notify(byId(prod.sellerId),'New wholesale bulk inquiry for '+prod.title+' ('+inq.qty+' pcs) via Meet the People.','inquiry');save();
      return send(res,200,{ok:true,inquiry:{id:inq.id,title:inq.title,qty:inq.qty,status:inq.status},message:'Bulk inquiry sent through Meet the People. Seller contact stays platform-mediated.'})}
    if(p==='/api/my-inquiries'){if(needRegistered())return;return send(res,200,{inquiries:db.inquiries.filter(i=>i.buyerId===me.id||i.sellerId===me.id).map(i=>({id:i.id,title:i.title,qty:i.qty,message:i.message,targetPrice:i.targetPrice,status:i.status,at:i.at,role:i.buyerId===me.id?'buyer':'seller'}))})}
    if(p==='/api/articles'){return send(res,200,{articles:db.articles.filter(a=>a.status==='published').slice().reverse()})}
    if(p==='/api/article'){const a=db.articles.find(x=>x.id===url.searchParams.get('id')||x.slug===url.searchParams.get('id'));if(!a)return send(res,404,{error:'article not found'});return send(res,200,{article:a})}
    if(p==='/api/courses'){return send(res,200,{courses:db.courses.filter(c=>c.status==='published').slice().reverse()})}
    if(p==='/api/course-enroll'&&req.method==='POST'){if(needVerified())return;const c=db.courses.find(x=>x.id===body.courseId&&x.status==='published');if(!c)return send(res,404,{error:'course not found'});
      if(db.enrollments.find(e=>e.uid===me.id&&e.courseId===c.id&&e.status==='active'))return send(res,200,{ok:true,message:'Already enrolled'});
      const en={id:id('en'),uid:me.id,courseId:c.id,title:c.title,status:c.price?'pending-payment':'active',at:now()};db.enrollments.unshift(en);
      if(c.price){const pay={id:id('pay'),uid:me.id,type:'course',courseId:c.id,title:c.title,amount:c.price,currency:c.currency||'BDT',method:clean(body.method,30)||'manual',transactionId:clean(body.transactionId,80),status:'pending',country:me.country||'',at:now()};db.payments.push(pay);save();return send(res,200,{ok:true,enrollment:en,payment:pay,message:'Enrollment submitted for payment approval.'})}
      save();return send(res,200,{ok:true,enrollment:en,message:'Enrolled'})}
    if(p==='/api/verification-apply'&&req.method==='POST'){if(needRegistered())return;const type=['phone','identity','business','credential','address'].includes(body.type)?body.type:'identity';
      const v={id:id('ver'),uid:me.id,name:me.name,type,detail:clean(body.detail,1000),docName:clean(body.docName,120),status:'pending',demo:false,at:now()};db.verifications.unshift(v);
      if(v.docName)db.files.unshift({id:id('file'),name:v.docName,folder:'Verification Documents',url:'',owner:me.id,restricted:true,demo:false,at:now()});
      save();return send(res,200,{ok:true,verification:v,message:'Verification application sent for admin review.'})}
    if(p==='/api/support-ticket'&&req.method==='POST'){if(needRegistered())return;const t={id:id('tk'),uid:me.id,name:me.name,email:me.email,subject:clean(body.subject,120)||'Support request',category:clean(body.category,40)||'general',priority:['low','normal','high','urgent'].includes(body.priority)?body.priority:'normal',status:'open',messages:[{from:'user',text:clean(body.message,2000),at:now()}],demo:false,at:now()};if(!t.messages[0].text)return send(res,400,{error:'message required'});db.tickets.unshift(t);save();return send(res,200,{ok:true,ticket:t})}
    if(p==='/api/my-tickets'){if(needRegistered())return;return send(res,200,{tickets:db.tickets.filter(t=>t.uid===me.id)})}
    if(p==='/api/review'&&req.method==='POST'){if(needVerified())return;const r={id:id('rev'),uid:me.id,name:me.name,targetType:clean(body.targetType,30)||'product',targetId:clean(body.targetId,60),title:clean(body.title,120),rating:Math.max(1,Math.min(5,Number(body.rating)||5)),text:clean(body.text,1000),status:'published',demo:false,at:now()};db.reviews.unshift(r);save();return send(res,200,{ok:true,review:r})}
    if(p==='/api/reviews'){const tid=url.searchParams.get('targetId')||'';return send(res,200,{reviews:db.reviews.filter(r=>r.status==='published'&&(!tid||r.targetId===tid)).slice(0,100)})}
    if(p==='/api/dispute'&&req.method==='POST'){if(needVerified())return;const d={id:id('dis'),uid:me.id,name:me.name,targetType:clean(body.targetType,30)||'order',targetId:clean(body.targetId,60),reason:clean(body.reason,120),detail:clean(body.detail,1000),status:'open',demo:false,at:now()};if(!d.targetId||!d.reason)return send(res,400,{error:'target and reason required'});db.disputes.unshift(d);save();return send(res,200,{ok:true,dispute:d,message:'Dispute opened for admin review.'})}
    if(p==='/api/payout-request'&&req.method==='POST'){if(needVerified())return;const amount=Math.max(0,Number(body.amount)||0);const w=walletOf(me.id);
      if(amount<(db.settings.minPayout||0))return send(res,400,{error:'Minimum payout is '+(db.settings.minPayout||0)+' BDT'});
      if(amount>w.available)return send(res,400,{error:'Amount exceeds available balance '+w.available+' BDT'});
      const po={id:id('po'),uid:me.id,name:me.name,amount,currency:'BDT',method:clean(body.method,30)||'bKash',details:clean(body.details,200),status:'requested',demo:false,at:now()};db.payouts.unshift(po);save();return send(res,200,{ok:true,payout:po,wallet:walletOf(me.id)})}
    if(p==='/api/session-availability'&&req.method==='POST'){if(needVerified())return;const title=clean(body.title,100);if(!title)return send(res,400,{error:'title required'});
      const sess={id:id('s'),title,topic:clean(body.topic,200),mentor:me.name,providerId:me.id,date:clean(body.date,20),time:clean(body.time,20),mode:body.mode==='physical'?'physical':'virtual',venue:clean(body.venue,200),category:clean(body.category,40)||'business',price:Math.max(0,Number(body.price)||0),currency:'BDT',capacity:Math.max(1,Number(body.capacity)||20),joined:[],bookings:[],status:'scheduled',demo:false};db.sessions.push(sess);db.availability.unshift({id:id('av'),uid:me.id,sessionId:sess.id,date:sess.date,time:sess.time,at:now()});save();return send(res,200,{ok:true,session:sess})}
    if(p==='/api/change-password'&&req.method==='POST'){if(needRegistered())return;if(hash(body.current||'',me.salt)!==me.passHash)return send(res,401,{error:'Current password is wrong'});const pw=String(body.password||'');if(pw.length<6)return send(res,400,{error:'New password 6+ characters'});me.salt=crypto.randomBytes(8).toString('hex');me.passHash=hash(pw,me.salt);save();return send(res,200,{ok:true})}
    if(p==='/api/delete-account'&&req.method==='POST'){if(needRegistered())return;me.archived=true;me.banned=true;me.name='Deleted user';me.email='deleted-'+me.id+'@deleted.local';me.phone='';for(const[t,uid]of tokens)if(uid===me.id)tokens.delete(t);save();return send(res,200,{ok:true,message:'Account archived. Financial records are kept for audit.'})}
    if(p==='/api/my-account'){if(needRegistered())return;return send(res,200,{me:{...publicUser(me,me),email:me.email,phone:me.phone,referralCode:me.referralCode,points:me.points,streak:me.streak},wallet:walletOf(me.id),
      invoices:db.invoices.filter(x=>x.uid===me.id),payments:db.payments.filter(x=>x.uid===me.id).slice().reverse(),payouts:db.payouts.filter(x=>x.uid===me.id),
      orders:db.orders.filter(o=>o.buyerId===me.id||o.sellerId===me.id).slice().reverse().map(o=>o.sellerId===me.id?o:({...o,sellerName:'Seller via Meet the People',sellerId:''})),listings:db.products.filter(x=>x.sellerId===me.id).slice().reverse(),
      bookings:db.sessions.flatMap(x=>(x.bookings||[]).filter(b=>b.uid===me.id).map(b=>({...b,sessionId:x.id,title:x.title,date:x.date,time:x.time,price:x.price,mentor:x.mentor,mode:x.mode,venue:x.venue}))),
      mySessions:db.sessions.filter(x=>x.providerId===me.id),enrollments:db.enrollments.filter(e=>e.uid===me.id),
      pitches:db.pitches.filter(x=>x.uid===me.id).reverse(),favorites:me.favorites.map(x=>publicUser(byId(x),me)).filter(Boolean),
      notifications:me.notifications,verifications:db.verifications.filter(v=>v.uid===me.id),tickets:db.tickets.filter(t=>t.uid===me.id),
      disputes:db.disputes.filter(d=>d.uid===me.id),reviews:db.reviews.filter(r=>r.uid===me.id),
      referrals:db.users.filter(u=>u.referredBy&&me.referralCode&&u.referredBy===me.referralCode).map(u=>({name:u.name,joinedAt:u.createdAt})),
      categoryRequests:db.categoryRequests.filter(x=>x.uid===me.id).reverse()})}
    // ---- Admin ----
    if (p === '/api/admin/login' && req.method === 'POST') {
      if (body.user === ADMIN_USER && body.password === ADMIN_PASS) {
        const t = id('t'); tokens.set(t, 'admin'); db.loginLogs.unshift({id:id('log'),kind:'admin',name:'Super Admin',at:now()}); auditLog({username:ADMIN_USER},'admin-login','admin','Super Admin login'); save(); return send(res, 200, { token: t, admin:{name:'Super Admin',roleName:'Super Admin',permissions:ADMIN_PERMISSIONS,superAdmin:true} });
      }
      const adm=(db.admins||[]).find(a=>a.active!==false&&(a.username===clean(body.user,60)||a.email===clean(body.user,80).toLowerCase()));
      if(adm&&hash(body.password||'',adm.salt)===adm.passHash){adm.lastLogin=now();save();const t=id('t');tokens.set(t,'admin:'+adm.id);const role=roleById(adm.roleId);return send(res,200,{token:t,admin:{name:adm.name,username:adm.username,roleName:role?role.name:adm.roleId,permissions:adm.permissions?.length?adm.permissions:(role?role.permissions:[]),superAdmin:false}})}
      db.securityLogs.unshift({id:id('sec'),kind:'admin-login-failed',who:clean(body.user,60),at:now()});save();return send(res, 401, { error: 'Wrong admin login.' });
    }
    if (p.startsWith('/api/admin/')) {
      if (!me || !me.admin) return send(res, 401, { error: 'admin login required' });
      const permMap={'/api/admin/overview':'overview','/api/admin/analytics':'analytics','/api/admin/traffic':'traffic','/api/admin/top-topics':'analytics','/api/admin/users':'users','/api/admin/user':'users','/api/admin/chats':'chats','/api/admin/chat':'chats','/api/admin/settings':'settings','/api/admin/reports':'reports','/api/admin/categories':'categories','/api/admin/contact':'contact','/api/admin/collaborations':'crm','/api/admin/email-settings':'email','/api/admin/email-templates':'email','/api/admin/email-test':'email','/api/admin/reset-password':'users','/api/admin/members':'members','/api/admin/payments':'payments','/api/admin/content':'content','/api/admin/marketplace':'store','/api/admin/events':'events','/api/admin/roles':'roles','/api/admin/admins':'roles','/api/admin/dashboard-data':'overview','/api/admin/section-action':'overview','/api/admin/export':'analytics'};
      const needPerm=perm=>{if(perm&&!me.permissions?.includes(perm)){send(res,403,{error:'permission_denied',permission:perm,message:'Your admin role does not have '+perm+' permission.'});return true}return false};
      if(p==='/api/admin/me')return send(res,200,{admin:{id:me.id,name:me.name,username:me.username,email:me.email||'',roleId:me.roleId,roleName:me.roleName,permissions:me.permissions,superAdmin:!!me.superAdmin},allPermissions:ADMIN_PERMISSIONS});
      if(p==='/api/admin/bootstrap'){
        const has=perm=>me.permissions&&me.permissions.includes(perm);
        const sortedUsers=db.users.slice().sort((a,b)=>(online(b)-online(a))||((b.createdAt||0)-(a.createdAt||0)));
        const sortedChats=db.chats.slice().sort((a,b)=>((b.active?1:0)-(a.active?1:0))||((b.createdAt||0)-(a.createdAt||0)));
        const payList=db.payments.slice().reverse().map(x=>({...x,userName:(byId(x.uid)||{}).name||'Deleted',userEmail:(byId(x.uid)||{}).email||''}));
        const confirmed=db.orders.filter(o=>o.status==='confirmed');
        const cfg=smtpConfig();
        const modules={};for(const m of MODULES)modules[m]=has(m)?(db.adminModules[m]||[]):[];
        return send(res,200,{
          admin:{id:me.id,name:me.name,username:me.username,email:me.email||'',roleId:me.roleId,roleName:me.roleName,permissions:me.permissions,superAdmin:!!me.superAdmin},
          ov:has('overview')?adminOverviewData():null,
          users:has('users')?{users:sortedUsers.map(adminUserView),total:sortedUsers.length}:{users:[]},
          chats:has('chats')?{chats:sortedChats.slice(0,200).map(adminChatView),total:sortedChats.length}:{chats:[],total:0},
          reports:has('reports')?{reports:db.reports.slice().reverse()}:{reports:[]},
          contact:has('contact')?{contact:db.contact.slice().reverse()}:{contact:[]},
          collaborations:has('crm')?{collaborations:(db.collaborations||[]).slice().reverse()}:{collaborations:[]},
          em:has('email')?{smtp:{host:cfg.host,port:cfg.port,user:cfg.user,from:cfg.from,secure:cfg.secure,configured:cfg.configured,passSet:!!cfg.pass,passMasked:cfg.pass?'••••••••':''},note:cfg.configured?'SMTP is configured via Render env vars (SMTP_HOST/PORT/USER/PASS/FROM). Password is never shown.':'SMTP is NOT configured yet. Real verification emails cannot be sent until the owner sets SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM in Render env. Until then, pending users and their verification link/code are shown below for testing.',templates:emailTemplates(),placeholders:['{{name}}','{{link}}','{{code}}'],pending:db.users.filter(u=>isUnverified(u)).map(u=>({id:u.id,name:u.name,email:u.email,phone:u.phone,createdAt:u.createdAt,code:u.verifyCode,link:verifyLink(u,req),expires:u.verifyExpires}))}:{smtp:{configured:false},note:'No email permission',templates:{verification:{subject:'',body:''},welcome:{subject:'',body:''},passwordReset:{subject:'',body:''}},pending:[]},
          categories:has('categories')?{categories:db.categories}:{categories:[]},
          siteSettings:has('settings')?{settings:db.settings,categoryRequests:db.categoryRequests.slice().reverse()}:{settings:{},categoryRequests:[]},
          topics:has('analytics')?{topTopics:topTopics(20),topics:topTopics()}:{topics:[]},
          analytics:{selected:null,categories:[],all:null,lazy:true},
          members:has('members')?{plans:db.membershipPlans,members:db.users.filter(u=>!u.guest).map(u=>({...adminUserView(u),membership:membershipOf(u)})),counts:{total:db.users.filter(u=>!u.guest).length,premium:db.users.filter(u=>membershipOf(u).premium).length,free:db.users.filter(u=>!u.guest&&!membershipOf(u).premium).length}}:{plans:[],members:[],counts:{}},
          payments:has('payments')?{payments:payList,summary:{pending:payList.filter(x=>x.status==='pending').length,approved:payList.filter(x=>x.status==='approved').length,rejected:payList.filter(x=>x.status==='rejected').length,revenue:payList.filter(x=>x.status==='approved').reduce((n,x)=>n+(Number(x.amount)||0),0),pendingAmount:payList.filter(x=>x.status==='pending').reduce((n,x)=>n+(Number(x.amount)||0),0)}}:{payments:[],summary:{}},
          content:has('content')?{pitches:db.pitches.slice().reverse(),stories:db.stories.slice().reverse(),battles:db.battles.slice().reverse(),sessions:db.sessions}:{pitches:[],stories:[],battles:[],sessions:[]},
          events:has('events')?{events:db.sessions.slice().sort((a,b)=>String(a.date).localeCompare(String(b.date)))}:{events:[]},
          rolesData:has('roles')?{roles:allRoles(),permissions:ADMIN_PERMISSIONS,admins:(db.admins||[]).map(a=>({id:a.id,username:a.username,name:a.name,email:a.email,roleId:a.roleId,roleName:(roleById(a.roleId)||{}).name||a.roleId,permissions:a.permissions?.length?a.permissions:((roleById(a.roleId)||{}).permissions||[]),active:a.active!==false,createdAt:a.createdAt,lastLogin:a.lastLogin||null}))}:{roles:[],permissions:[],admins:[]},
          market:has('store')?{products:db.products.slice().reverse(),orders:db.orders.slice().reverse(),commissionPercent:db.settings.commissionPercent,summary:{orders:db.orders.length,pending:db.orders.filter(o=>o.status==='pending-payment').length,gross:confirmed.reduce((n,o)=>n+o.total,0),commission:Math.round(confirmed.reduce((n,o)=>n+o.commission,0)*100)/100,sellerEarnings:Math.round(confirmed.reduce((n,o)=>n+o.sellerEarning,0)*100)/100}}:{products:[],orders:[],commissionPercent:10,summary:{}},
          dash:dashboardData(me),modules});
      }
      if(p==='/api/admin/module'){
        const mod=clean(url.searchParams.get('module')||body.module,30);if(!MODULES.includes(mod))return send(res,400,{error:'unknown module'});
        if(needPerm(mod))return;
        if(req.method==='GET')return send(res,200,{module:mod,items:db.adminModules[mod]||[]});
        if(req.method==='POST'){const list=db.adminModules[mod]=db.adminModules[mod]||[];
          if(body.action==='delete'){db.adminModules[mod]=list.filter(x=>x.id!==body.id)}
          else if(body.action==='status'){const it=list.find(x=>x.id===body.id);if(it)it.status=clean(body.status,30)||it.status}
          else{const title=clean(body.title,100);if(!title)return send(res,400,{error:'title required'});list.unshift({id:id('mod'),title,detail:clean(body.detail,500),value:Number(body.value)||0,qty:Number(body.qty)||0,url:clean(body.url,500),status:clean(body.status,30)||'active',date:clean(body.date,20),demo:false,at:now(),createdBy:me.username})}
          save();return send(res,200,{ok:true,module:mod,items:db.adminModules[mod]})}
      }

      if(p==='/api/admin/dashboard-data'){return send(res,200,dashboardData(me))}
      if(p==='/api/admin/export'){
        const kind=url.searchParams.get('kind')||'users';
        const moneyKinds=['ledger','payments','payouts','invoices','orders'];
        if(moneyKinds.includes(kind)&&needPerm('finance'))return;
        if(kind==='chats'&&needPerm('chats'))return;
        let rows=[];
        if(kind==='users')rows=db.users.map(u=>({name:u.name,type:u.guest?'guest':u.accountType,country:u.country||'Unknown',source:u.source||'Direct',joined:new Date(u.createdAt).toISOString(),email:me.superAdmin?u.email:'',phone:me.superAdmin?u.phone:''}));
        else if(kind==='ledger')rows=db.ledger; else if(kind==='payments')rows=db.payments; else if(kind==='payouts')rows=db.payouts;
        else if(kind==='invoices')rows=db.invoices; else if(kind==='orders')rows=db.orders;
        else if(kind==='chats')rows=db.chats.map(c=>({id:c.id,category:c.category,mode:c.hidden?'hidden':'public',messages:c.messages.length,started:new Date(c.createdAt).toISOString(),status:c.active?'live':'ended'}));
        else if(kind==='country')rows=countryViews(); else if(kind==='traffic')rows=trafficSources();
        else if(kind==='categories')rows=topTopics();
        const keys=rows.length?Object.keys(rows[0]).filter(k=>typeof rows[0][k]!=='object'):[];
        const csv=[keys.join(','),...rows.map(r=>keys.map(k=>'"'+String(r[k]??'').replace(/"/g,'""')+'"').join(','))].join('\n');
        auditLog(me,'export',kind,rows.length+' rows');save();
        res.writeHead(200,{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="meet-'+kind+'.csv"'});return res.end(csv);
      }
      if(p==='/api/admin/section-action'&&req.method==='POST'){
        const section=clean(body.section,30),action=clean(body.action,40);
        const secPerm={verification:'verification',matching:'matching',finance:'finance',support:'support',collaboration:'collaboration',content:'content',events:'events',notifications:'notifications',email:'email',files:'files',system:'system',store:'store',users:'users',chats:'chats',categories:'categories',settings:'settings'}[section];
        if(secPerm&&needPerm(secPerm))return;
        const find=(arr)=>arr.find(x=>x.id===body.id);
        if(section==='verification'){const v=find(db.verifications);if(v){if(action==='approve'){v.status='approved';const u=byId(v.uid);if(u){u.verifications=u.verifications||{};u.verifications[v.type]=true;u.badge=(v.type==='credential'?'Credential Verified':v.type==='business'?'Business Verified':v.type==='identity'?'Identity Verified':u.badge);notify(u,'Your '+v.type+' verification was approved.','verification')}}
          else if(action==='reject'){v.status='rejected';v.reason=clean(body.reason,300)}else if(action==='resubmit'){v.status='resubmission-required'}else if(action==='revoke'){v.status='revoked';const u=byId(v.uid);if(u&&u.verifications)u.verifications[v.type]=false}else v.status=clean(body.status,30)||v.status;v.reviewedBy=me.username;v.reviewedAt=now()}}
        else if(section==='matching'){if(action==='weights'&&body.weights)db.settings.matchingWeights={...db.settings.matchingWeights,...body.weights};
          if(action==='featured'){const u=byId(body.userId);if(u)u.featured=!u.featured}
          const r=find(db.matchRequests);if(r&&action==='status')r.status=clean(body.status,30)||r.status}
        else if(section==='finance'){
          if(action==='commission-rule'){const kind=body.kind==='session'?'session':'marketplace';let r=db.commissionRules.find(x=>x.kind===kind&&x.category===clean(body.category,40)&&x.providerId===clean(body.providerId,60));
            if(!r){r={id:id('cr'),kind,category:clean(body.category,40),providerId:clean(body.providerId,60),active:true,at:now()};db.commissionRules.push(r)}r.percent=Math.max(0,Math.min(90,Number(body.percent)||0));r.effectiveAt=now();
            if(kind==='marketplace'&&!r.category&&!r.providerId)db.settings.commissionPercent=r.percent;if(kind==='session'&&!r.category&&!r.providerId)db.settings.sessionCommissionPercent=r.percent}
          if(action==='payout-status'){const po=find(db.payouts);if(po){po.status=clean(body.status,30)||po.status;po.reviewedBy=me.username;if(po.status==='paid'&&!po.ledgerDone){po.ledgerDone=true;ledgerEntry('payout',po.uid,-po.amount,'Payout paid via '+po.method,po.id);makeInvoice(po.uid,'Payout',po.amount,0,po.id)}notify(byId(po.uid),'Payout update: '+po.status,'payment')}}
          if(action==='adjustment'){ledgerEntry('adjustment',clean(body.userId,60),Number(body.amount)||0,clean(body.detail,300)||'Admin adjustment',me.username)}
          if(action==='coupon'){db.coupons.unshift({id:id('cp'),code:clean(body.code,30).toUpperCase(),percent:Math.max(0,Math.min(90,Number(body.percent)||0)),active:true,demo:false,at:now()})}
        }
        else if(section==='support'){const t=find(db.tickets);if(t){if(action==='reply'){t.messages.push({from:'admin',text:clean(body.text,2000),at:now(),by:me.username});t.status='waiting';notify(byId(t.uid),'Support replied to your ticket: '+t.subject,'support')}
          else if(action==='note'){t.messages.push({from:'internal-note',text:clean(body.text,2000),at:now(),by:me.username})}
          else if(action==='assign'){t.assignee=clean(body.assignee,60)||me.username;t.status='assigned'}else t.status=clean(body.status,30)||t.status}}
        else if(section==='collaboration'){
          if(action==='deal-create')db.deals.unshift({id:id('deal'),company:clean(body.company,80),title:clean(body.title,120),value:Number(body.value)||0,commissionPercent:Number(body.commissionPercent)||0,status:clean(body.status,30)||'pending',demo:false,at:now()});
          const d=find(db.deals);if(d&&action==='deal-status')d.status=clean(body.status,30)||d.status;
          const c=find(db.companies);if(c&&action==='company-status'){c.status=clean(body.status,30)||c.status;c.verified=c.status==='approved'}
        }
        else if(section==='content'){
          if(action==='article-save'){let a=find(db.articles);if(!a){a={id:id('art'),slug:clean(body.title,80).toLowerCase().replace(/[^a-z0-9]+/g,'-'),demo:false,at:now()};db.articles.unshift(a)}
            Object.assign(a,{title:clean(body.title,140)||a.title,category:clean(body.category,40)||'business',author:clean(body.author,60)||'Meet the People Studio',body:clean(body.body,5000),status:body.status==='published'?'published':'draft'})}
          if(action==='article-delete')db.articles=db.articles.filter(x=>x.id!==body.id);
          if(action==='course-save'){let c=find(db.courses);if(!c){c={id:id('course'),demo:false,at:now()};db.courses.unshift(c)}
            Object.assign(c,{title:clean(body.title,140)||c.title,category:clean(body.category,40)||'education',price:Math.max(0,Number(body.price)||0),lessons:Number(body.lessons)||0,status:body.status==='published'?'published':'draft',providerName:clean(body.providerName,80)||c.providerName||'Meet Provider'})}
          if(action==='segment-save')db.segments.unshift({id:id('seg'),name:clean(body.name,80),filter:body.filter||{},at:now()});
        }
        else if(section==='events'){const sess=db.sessions.find(x=>x.id===body.sessionId);
          if(sess&&action==='booking-status'){const bk=(sess.bookings||[]).find(b=>b.uid===body.userId);if(bk)bk.status=clean(body.status,30)||bk.status}
          if(sess&&action==='session-status')sess.status=clean(body.status,30)||sess.status;
          if(action==='course-status'){const c=find(db.courses);if(c)c.status=clean(body.status,30)||c.status}
        }
        else if(section==='notifications'){
          if(action==='template-save'){let t=find(db.notificationTemplates);if(!t){t={id:id('nt')};db.notificationTemplates.unshift(t)}Object.assign(t,{event:clean(body.event,40),channel:clean(body.channel,20)||'in-app',text:clean(body.text,500),active:body.active!==false})}
          if(action==='broadcast'){const targets=db.users.filter(u=>!u.guest&&!u.banned);targets.forEach(u=>notify(u,clean(body.text,500),'announcement'));db.campaigns.unshift({id:id('camp'),title:clean(body.title,120),text:clean(body.text,500),channel:'in-app',recipients:targets.length,status:'sent-in-app',demo:false,at:now(),by:me.username})}
        }
        else if(section==='files'){
          if(action==='file-add')db.files.unshift({id:id('file'),name:clean(body.name,120),folder:clean(body.folder,60)||'System',url:clean(body.url,500),owner:me.username,restricted:!!body.restricted,demo:false,at:now()});
          if(action==='file-delete'){if(!me.superAdmin)return send(res,403,{error:'Super Admin only'});db.files=db.files.filter(x=>x.id!==body.id)}
          if(action==='file-open'){const f=find(db.files);if(f&&f.restricted&&!me.superAdmin&&!me.permissions.includes('verification'))return send(res,403,{error:'Restricted document'});auditLog(me,'file-open',body.id,f?f.name:'')}
        }
        else if(section==='store'){
          const d=find(db.disputes);if(d){if(action==='dispute-refund'){d.status='refunded';ledgerEntry('refund',d.uid,-(Number(body.amount)||0),'Dispute refund: '+d.reason,d.id);const o=db.orders.find(x=>x.id===d.targetId);if(o){o.status='refunded';o.fulfillmentStatus='returned';o.paymentStatus='refunded'}}
            else if(action==='dispute-release'){d.status='seller-paid'}else if(action==='dispute-status')d.status=clean(body.status,30)||d.status}
          const r=find(db.reviews);if(r&&action==='review-status')r.status=clean(body.status,30)||r.status;
          const o=db.orders.find(x=>x.id===body.id);if(o&&action==='order-fulfillment')o.fulfillmentStatus=clean(body.status,30)||o.fulfillmentStatus;
          if(action==='coupon')db.coupons.unshift({id:id('cp'),code:clean(body.code,30).toUpperCase(),percent:Number(body.percent)||0,active:true,demo:false,at:now()});
          const inq=db.inquiries.find(x=>x.id===body.id);if(inq&&action==='inquiry-status')inq.status=clean(body.status,30)||inq.status;
        }
        else if(section==='chats'){
          const c=db.chats.find(x=>x.id===body.chatId);
          if(action==='warn'){notify(byId(body.userId),'Admin warning: please follow community guidelines.','moderation')}
          if(action==='restrict'){const u=byId(body.userId);if(u)u.suspended=true}
          if(c&&action==='remove-message'){c.messages=c.messages.filter(m=>m.id!==body.messageId)}
          if(action==='chat-settings'&&body.settings)Object.assign(db.settings,body.settings);
        }
        else if(section==='system'){if(action==='maintenance')db.settings.maintenance=!!body.value;
          if(action==='announcement')db.settings.announcement=clean(body.text,300);
          if(action==='remove-demo'){db.users=db.users.filter(u=>!u.demo);db.products=db.products.filter(x=>!x.demo);db.pitches=db.pitches.filter(x=>!x.demo);db.stories=db.stories.filter(x=>!x.demo);db.articles=db.articles.filter(x=>!x.demo);db.settings.demoData=false}}
        auditLog(me,section+':'+action,body.id||body.userId||'',JSON.stringify(body).slice(0,300));
        save();return send(res,200,{ok:true,data:dashboardData(me)});
      }
      if(needPerm(permMap[p]))return;
      if(p==='/api/admin/roles'){
        if(req.method==='GET')return send(res,200,{roles:allRoles(),permissions:ADMIN_PERMISSIONS,admins:(db.admins||[]).map(a=>({id:a.id,username:a.username,name:a.name,email:a.email,roleId:a.roleId,roleName:(roleById(a.roleId)||{}).name||a.roleId,permissions:a.permissions?.length?a.permissions:((roleById(a.roleId)||{}).permissions||[]),active:a.active!==false,createdAt:a.createdAt,lastLogin:a.lastLogin||null}))});
        if(req.method==='POST'){
          if(body.action==='role-create'){const name=clean(body.name,60);if(!name)return send(res,400,{error:'role name required'});const perms=(Array.isArray(body.permissions)?body.permissions:[]).filter(x=>ADMIN_PERMISSIONS.includes(x));const role={id:name.toLowerCase().replace(/[^a-z0-9]+/g,'-')+'-'+Math.random().toString(36).slice(2,5),name,permissions:perms,preset:false};db.adminRoles.push(role);save();return send(res,200,{ok:true,role})}
          if(body.action==='role-delete'){db.adminRoles=db.adminRoles.filter(r=>r.id!==body.roleId);save();return send(res,200,{ok:true})}
          if(body.action==='admin-create'){const username=clean(body.username,40).toLowerCase(),name=clean(body.name,60),email=clean(body.email,80).toLowerCase(),pw=String(body.password||'');if(!username||!name||pw.length<6)return send(res,400,{error:'username, name and 6+ password required'});if(username===ADMIN_USER||db.admins.find(a=>a.username===username))return send(res,409,{error:'username already exists'});const role=roleById(body.roleId);if(!role)return send(res,400,{error:'choose a role'});const salt=crypto.randomBytes(8).toString('hex');const adm={id:id('adm'),username,name,email,roleId:role.id,permissions:(Array.isArray(body.permissions)&&body.permissions.length)?body.permissions.filter(x=>ADMIN_PERMISSIONS.includes(x)):[],salt,passHash:hash(pw,salt),active:true,createdAt:now(),createdBy:me.username};db.admins.push(adm);save();return send(res,200,{ok:true,admin:{id:adm.id,username,name,email,roleId:role.id}})}
          const adm=db.admins.find(a=>a.id===body.adminId);
          if(body.action==='admin-toggle'&&adm){adm.active=adm.active===false;for(const[t,uid]of tokens)if(uid==='admin:'+adm.id)tokens.delete(t)}
          if(body.action==='admin-role'&&adm&&roleById(body.roleId)){adm.roleId=body.roleId;adm.permissions=[]}
          if(body.action==='admin-reset'&&adm){const pw=String(body.password||('Meet-'+crypto.randomBytes(4).toString('hex')));if(pw.length<6)return send(res,400,{error:'password 6+'});adm.salt=crypto.randomBytes(8).toString('hex');adm.passHash=hash(pw,adm.salt);for(const[t,uid]of tokens)if(uid==='admin:'+adm.id)tokens.delete(t);save();return send(res,200,{ok:true,temporaryPassword:pw})}
          if(body.action==='admin-delete'){db.admins=db.admins.filter(a=>a.id!==body.adminId);for(const[t,uid]of tokens)if(uid==='admin:'+body.adminId)tokens.delete(t)}
          save();return send(res,200,{ok:true});
        }
      }
      if(p==='/api/admin/members'){
        if(req.method==='GET')return send(res,200,{plans:db.membershipPlans,members:db.users.filter(u=>!u.guest).map(u=>({...adminUserView(u),membership:membershipOf(u)})),counts:{total:db.users.filter(u=>!u.guest).length,premium:db.users.filter(u=>membershipOf(u).premium).length,free:db.users.filter(u=>!u.guest&&!membershipOf(u).premium).length}});
        if(req.method==='POST'){if(body.action==='plan-save'){const plan=db.membershipPlans.find(x=>x.id===body.planId);if(plan){plan.price=Math.max(0,Number(body.price)||0);plan.days=Math.max(0,Number(body.days)||0);plan.features=clean(body.features,300)||plan.features}save();return send(res,200,{ok:true,plans:db.membershipPlans})}
          const u=byId(body.userId),plan=db.membershipPlans.find(x=>x.id===body.planId);if(!u||!plan)return send(res,404,{error:'member/plan not found'});u.membership={plan:plan.id,expiresAt:plan.days?now()+plan.days*86400000:0,assignedBy:me.username};save();return send(res,200,{ok:true,membership:membershipOf(u)})}
      }
      if(p==='/api/admin/payments'){
        const list=db.payments.slice().reverse().map(x=>({...x,userName:(byId(x.uid)||{}).name||'Deleted',userEmail:(byId(x.uid)||{}).email||''}));
        if(req.method==='GET')return send(res,200,{payments:list,summary:{pending:list.filter(x=>x.status==='pending').length,approved:list.filter(x=>x.status==='approved').length,rejected:list.filter(x=>x.status==='rejected').length,revenue:list.filter(x=>x.status==='approved').reduce((n,x)=>n+(Number(x.amount)||0),0),pendingAmount:list.filter(x=>x.status==='pending').reduce((n,x)=>n+(Number(x.amount)||0),0)}});
        if(req.method==='POST'){const pay=db.payments.find(x=>x.id===body.paymentId);if(!pay)return send(res,404,{error:'payment not found'});if(body.action==='approve')applyPayment(pay,'approved');else if(body.action==='reject')applyPayment(pay,'rejected');pay.reviewedBy=me.username;save();return send(res,200,{ok:true,payment:pay})}
      }
      if(p==='/api/admin/marketplace'){
        if(req.method==='GET'){const confirmed=db.orders.filter(o=>o.status==='confirmed');return send(res,200,{products:db.products.slice().reverse(),orders:db.orders.slice().reverse(),commissionPercent:db.settings.commissionPercent,summary:{orders:db.orders.length,pending:db.orders.filter(o=>o.status==='pending-payment').length,gross:confirmed.reduce((n,o)=>n+o.total,0),commission:Math.round(confirmed.reduce((n,o)=>n+o.commission,0)*100)/100,sellerEarnings:Math.round(confirmed.reduce((n,o)=>n+o.sellerEarning,0)*100)/100}})}
        if(req.method==='POST'){if(body.action==='commission')db.settings.commissionPercent=Math.max(0,Math.min(90,Number(body.commissionPercent)||0));
          if(body.action==='product-status'){const prod=db.products.find(x=>x.id===body.id);if(prod)prod.status=['approved','hidden','pending'].includes(body.status)?body.status:prod.status}
          if(body.action==='order-status'){const o=db.orders.find(x=>x.id===body.id);if(o)o.status=clean(body.status,30)}
          save();return send(res,200,{ok:true,commissionPercent:db.settings.commissionPercent})}
      }
      if(p==='/api/admin/content')return send(res,200,{pitches:db.pitches.slice().reverse(),stories:db.stories.slice().reverse(),battles:db.battles.slice().reverse(),sessions:db.sessions});
      if(p==='/api/admin/events'){
        if(req.method==='GET')return send(res,200,{events:db.sessions.slice().sort((a,b)=>String(a.date).localeCompare(String(b.date)))});
        if(req.method==='POST'){if(body.action==='delete')db.sessions=db.sessions.filter(x=>x.id!==body.id);else{const title=clean(body.title,100);if(!title)return send(res,400,{error:'title required'});db.sessions.push({id:id('s'),title,topic:clean(body.topic,200),mentor:clean(body.mentor,80),date:clean(body.date,20),time:clean(body.time,20),mode:body.mode==='physical'?'physical':'virtual',venue:clean(body.venue,200),category:clean(body.category,40)||'business',price:Math.max(0,Number(body.price)||0),currency:'BDT',capacity:Math.max(1,Number(body.capacity)||50),joined:[],bookings:[],demo:false})}save();return send(res,200,{ok:true,events:db.sessions})}
      }
      if (p === '/api/admin/overview') return send(res,200,adminOverviewData());
      if (p === '/api/admin/analytics') {
        const cid = url.searchParams.get('category') || 'all';
        return send(res, 200, { selected: categoryAnalytics(cid),
          categories: db.categories.map(c => categoryAnalytics(c.id)),
          all: categoryAnalytics('all') });
      }
      if (p === '/api/admin/traffic') return send(res, 200, { trafficSources: trafficSources(), countryViews:countryViews(), visits: (db.visits || []).length, series14: activitySeries(14) });
      if (p === '/api/admin/top-topics') return send(res, 200, { topTopics: topTopics(20), topics: topTopics() });
      if (p === '/api/admin/users') {
        const q = (url.searchParams.get('q') || '').toLowerCase();
        const type = url.searchParams.get('type') || '';
        let list = db.users.slice().sort((a, b) =>
          (online(b) - online(a)) || ((b.createdAt || 0) - (a.createdAt || 0)));
        if (type === 'registered') list = list.filter(u => !u.guest);
        if (type === 'guest') list = list.filter(u => u.guest);
        if(['seeker','provider','organization','both','company'].includes(type))list=list.filter(u=>type==='both'?u.intent==='both':u.accountType===(type==='company'?'organization':type));
        if(type==='suspended')list=list.filter(u=>u.suspended||u.banned);
        if(type==='archived')list=list.filter(u=>u.archived);
        const catF=url.searchParams.get('category')||'',genderF=url.searchParams.get('gender')||'',countryF=url.searchParams.get('country')||'',sourceF=url.searchParams.get('source')||'';
        if(catF)list=list.filter(u=>(u.categories||[]).includes(catF));
        if(genderF)list=list.filter(u=>cleanGender(u.gender)===genderF);
        if(countryF)list=list.filter(u=>(u.country||'Unknown')===countryF);
        if(sourceF)list=list.filter(u=>(u.source||'Direct')===sourceF);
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
        auditLog(me,'chat-history-view',c.id,categoryName(c.category));save();return send(res, 200, { chat: adminChatView(c) });
      }
      if (p === '/api/admin/user') {
        const u = byId(url.searchParams.get('id'));
        if (!u) return send(res, 404, { error: 'user not found' });
        const chats = db.chats.filter(c => c.a === u.id || c.b === u.id)
          .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 50).map(adminChatView);
        auditLog(me,'user-view',u.id,u.name);save();
        return send(res, 200, { user: adminUserView(u), chats, pitches: db.pitches.filter(x => x.uid === u.id).reverse(),
          wallet:walletOf(u.id),invoices:db.invoices.filter(x=>x.uid===u.id),orders:db.orders.filter(o=>o.buyerId===u.id||o.sellerId===u.id),
          listings:db.products.filter(x=>x.sellerId===u.id),bookings:db.sessions.flatMap(x=>(x.bookings||[]).filter(b=>b.uid===u.id).map(b=>({...b,title:x.title}))),
          verifications:db.verifications.filter(v=>v.uid===u.id),reports:db.reports.filter(r=>r.against===u.id||r.from===u.id),
          tickets:db.tickets.filter(t=>t.uid===u.id),matchRequests:db.matchRequests.filter(m=>m.from===u.id||m.to===u.id),
          favorites:(u.favorites||[]),blocked:(u.blocked||[]),notifications:u.notifications||[],adminNotes:u.adminNotes||'',
          loginHistory:db.loginLogs.filter(l=>l.uid===u.id).slice(0,50) });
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
        for (const k of Object.keys(DEFAULT_EMAIL_TEMPLATES)) {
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
        const actionPerm={'ban':'users','unban':'users','badge':'users','verify-user':'users','resend-verification':'email','report-close':'reports','category-add':'categories','category-hide':'categories','category-request-approve':'categories','category-request-reject':'categories','collaboration-approve':'crm','collaboration-reject':'crm','settings':'settings','content-delete':'content','user-edit':'users','user-type':'users','user-suspend':'users','user-archive':'users','user-note':'users','user-featured':'matching','category-edit':'categories','category-focus':'categories','contact-close':'contact','report-status':'reports'}[body.action];
        if(actionPerm&&needPerm(actionPerm))return;
        if(body.action==='content-delete'){db.pitches=db.pitches.filter(x=>x.id!==body.id);db.stories=db.stories.filter(x=>x.id!==body.id);db.battles=db.battles.filter(x=>x.id!==body.id)}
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
        if(body.action==='user-edit'){const u=byId(body.userId);if(u){if(body.name)u.name=clean(body.name,60);if(body.role!==undefined)u.role=clean(body.role,60);if(body.bio!==undefined)u.bio=clean(body.bio,500);if(body.district!==undefined)u.district=clean(body.district,60)}}
        if(body.action==='user-type'){const u=byId(body.userId);if(u&&['seeker','provider','company'].includes(body.accountType))u.accountType=body.accountType;if(u&&['learn','teach','both'].includes(body.intent))u.intent=body.intent}
        if(body.action==='user-suspend'){const u=byId(body.userId);if(u)u.suspended=body.value!==false}
        if(body.action==='user-archive'){const u=byId(body.userId);if(u)u.archived=body.value!==false}
        if(body.action==='user-note'){const u=byId(body.userId);if(u)u.adminNotes=clean(body.note,1000)}
        if(body.action==='user-featured'){const u=byId(body.userId);if(u)u.featured=!u.featured}
        if(body.action==='category-edit'){const c=db.categories.find(x=>x.id===body.categoryId);if(c){if(body.name)c.name=clean(body.name,60);if(body.description!==undefined)c.description=clean(body.description,500);if(body.group)c.group=clean(body.group,40);if(body.parent!==undefined)c.parent=clean(body.parent,40);if(body.icon)c.icon=clean(body.icon,4)}}
        if(body.action==='category-focus'){const c=db.categories.find(x=>x.id===body.categoryId);if(c)c.focus=!c.focus}
        if(body.action==='contact-close'){const c=db.contact.find(x=>x.id===body.id);if(c)c.status='closed'}
        if(body.action==='report-status'){const r=db.reports.find(x=>x.id===body.reportId);if(r)r.status=clean(body.status,30)||r.status}
        if(body.action==='settings'&&body.settings&&typeof body.settings==='object'){const allowed=['commissionPercent','sessionCommissionPercent','photoUpload','registrationFields','loginFields','siteName','defaultScope','language','timezone','currency','maintenance','announcement','hiddenMode','chatLoginRequired','emailVerifiedForChat','listingApproval','sellerVerificationThreshold','couponsEnabled','minPayout','payoutSchedule','referralInviterPoints','referralInviteePoints','trustText','seoTitle','seoDescription'];allowed.forEach(k=>{if(body.settings[k]!==undefined)db.settings[k]=body.settings[k]});
          if(body.settings.commissionPercent!==undefined){const r=db.commissionRules.find(x=>x.kind==='marketplace'&&!x.category&&!x.providerId);if(r)r.percent=Number(body.settings.commissionPercent)||0}
          if(body.settings.sessionCommissionPercent!==undefined){const r=db.commissionRules.find(x=>x.kind==='session'&&!x.category&&!x.providerId);if(r)r.percent=Number(body.settings.sessionCommissionPercent)||0}}
        auditLog(me,'action:'+body.action,body.userId||body.id||body.categoryId||'',JSON.stringify(body).slice(0,250));
        save(); return send(res, 200, { ok: true });
      }
    }
    return send(res, 404, { error: 'not found' });
  } catch (e) {
    console.error(e); return send(res, 500, { error: 'server error' });
  }
});
server.listen(PORT, () => console.log('Meet the People on :' + PORT));
