// Local end-to-end test: two users, matching, chat, hidden, pitch, admin
const { spawn } = require('child_process');
const fs = require('fs');
const PORT = 3456, BASE = 'http://localhost:' + PORT;
let pass = 0, fail = 0;
const ok = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); cond ? pass++ : fail++; };
async function api(path, body, token) {
  const r = await fetch(BASE + path, { method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (token || '') },
    body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, j: await r.json().catch(() => ({})) };
}
(async () => {
  try { fs.unlinkSync(__dirname + '/test-data.json'); } catch {}
  const srv = spawn('node', ['server.js'], { cwd: __dirname, env: { ...process.env, PORT, DATA_FILE: __dirname + '/test-data.json' } });
  await new Promise(r => setTimeout(r, 800));
  try {
    let r = await api('/api/health'); ok('health', r.j.ok && r.j.categories >= 40);
    r = await fetch(BASE + '/'); ok('landing html', (await r.text()).includes('Meet the People'));
    const a = await api('/api/register', { name: 'Rahim Uddin', phone: '01711111111', email: 'rahim@test.bd', password: 'secret1', categories: ['business'], role: 'Idea Giver', scope: 'BD' });
    ok('register A', !!a.j.token);
    const b = await api('/api/register', { name: 'Karim Islam', phone: '01822222222', email: 'karim@test.bd', password: 'secret2', categories: ['business'], role: 'Mentor', helper: true, scope: 'BD' });
    ok('register B', !!b.j.token);
    r = await api('/api/register', { name: 'Dup', phone: '01711111111', email: 'x@test.bd', password: 'secret1' });
    ok('duplicate phone rejected', r.status === 409);
    r = await api('/api/login', { who: 'rahim@test.bd', password: 'secret1' }); ok('login A', !!r.j.token);
    // privacy: people list must not contain phone/email
    r = await api('/api/people?scope=BD', null, a.j.token);
    ok('people list no phone/email', !JSON.stringify(r.j).includes('01711111111') && !JSON.stringify(r.j).includes('rahim@test.bd'));
    // matching: A waits, B matches
    r = await api('/api/talk-now', { category: 'business', scope: 'BD' }, a.j.token);
    ok('A waiting in queue', r.j.waiting === true);
    r = await api('/api/talk-now', { category: 'business', scope: 'BD' }, b.j.token);
    ok('B matched with A', !!r.j.chat);
    const chatId = r.j.chat.id;
    ok('public identity shown', r.j.chat.partner.name === 'Rahim Uddin');
    r = await api('/api/message', { chatId, text: 'আমার ব্যবসার আইডিয়া শুনবেন?' }, a.j.token);
    ok('A sends Bengali message', r.j.chat.messages.length === 1);
    r = await api('/api/chat?id=' + chatId, null, b.j.token);
    ok('B sees message', r.j.chat.messages[0].text.includes('আইডিয়া'));
    // pitch card
    r = await api('/api/pitch', { title: 'Dry food online', subcategory: 'ecommerce', problem: 'Pure dry food hard to find', solution: 'Online shop', market: 'Dhaka families', revenue: 'Product margin', need: 'Feedback' }, a.j.token);
    ok('pitch card created', !!r.j.pitch);
    r = await api('/api/pitches'); ok('pitch listed public', r.j.pitches.length === 1);
    // hidden talk: guest C requests hidden from B
    const c = await api('/api/guest', { scope: 'BD' }); ok('guest entry', !!c.j.token);
    r = await api('/api/request-talk', { to: b.j.me.id, hidden: true, category: 'business' }, c.j.token);
    ok('hidden chat created', !!r.j.chat && r.j.chat.hidden === true);
    const hid = r.j.chat.id;
    r = await api('/api/chat?id=' + hid, null, b.j.token);
    ok('partner hidden alias for B', r.j.chat.partnerHidden === true && r.j.chat.partner.name.startsWith('Person#'));
    r = await api('/api/message', { chatId: hid, text: 'call me 01712345678 please' }, c.j.token);
    ok('phone redacted in hidden chat', r.j.chat.messages[0].text.includes('[phone hidden]'));
    r = await api('/api/reveal', { chatId: hid, action: 'request' }, c.j.token);
    ok('reveal requested', r.j.chat.reveal.status === 'pending');
    r = await api('/api/reveal', { chatId: hid, action: 'accept' }, b.j.token);
    ok('reveal accepted, identity visible', r.j.chat.partnerHidden === false);
    // report + favorite + rate + end
    r = await api('/api/report', { chatId, against: b.j.me.id, reason: 'test' }, a.j.token); ok('report', r.j.ok);
    r = await api('/api/favorite', { userId: b.j.me.id }, a.j.token); ok('favorite', r.j.favorites.length === 1);
    r = await api('/api/chat-end', { chatId }, a.j.token); ok('chat end', r.j.ok);
    r = await api('/api/rate', { chatId, stars: 5 }, a.j.token); ok('rate partner', r.j.ok);
    // AI consultant placeholder (no key)
    r = await api('/api/ai', { message: 'business idea help' });
    ok('AI consultant labelled placeholder', r.j.ai === true && r.j.configured === false);
    // admin
    r = await api('/api/admin/login', { user: 'meetboss', password: 'meetboss123' }); ok('admin login', !!r.j.token);
    const at = r.j.token;
    r = await api('/api/admin/overview', null, at); ok('admin overview', r.j.users >= 3 && r.j.reportsOpen >= 1);
    r = await api('/api/admin/users', null, at); ok('admin sees phone/email', JSON.stringify(r.j).includes('rahim@test.bd'));
    r = await api('/api/admin/action', { action: 'category-add', name: 'Test Category XYZ', icon: '🧪', group: 'More' }, at);
    ok('admin add category (unlimited)', r.j.ok);
    r = await api('/api/categories'); ok('new category listed', r.j.categories.some(x => x.name === 'Test Category XYZ'));
    r = await api('/api/admin/action', { action: 'badge', userId: b.j.me.id, badge: 'Verified Mentor' }, at); ok('admin badge', r.j.ok);
    r = await api('/api/admin/chats', null, at); ok('admin chats history', r.j.chats.length >= 2);
  } finally { srv.kill(); }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
