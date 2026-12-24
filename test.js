// Local end-to-end test: two users, matching, chat, hidden, pitch, admin
const { spawn } = require('child_process');
const fs = require('fs');
const net = require('net');
// Fake SMTP server to capture real verification emails
const mailBox = [];
const smtpServer = net.createServer(sock => {
  sock.on('error', () => {});
  sock.write('220 fake ESMTP\r\n');
  let dataMode = false, cur = '';
  sock.on('data', d => {
    const text = d.toString();
    if (dataMode) {
      cur += text;
      if (cur.includes('\r\n.\r\n')) { mailBox.push(cur); cur = ''; dataMode = false; sock.write('250 queued\r\n'); }
      return;
    }
    for (const line of text.split('\r\n').filter(Boolean)) {
      if (line.startsWith('EHLO')) sock.write('250-fake\r\n250 AUTH LOGIN\r\n');
      else if (line.startsWith('AUTH LOGIN')) sock.write('334 VXNlcm5hbWU6\r\n');
      else if (line.startsWith('MAIL FROM') || line.startsWith('RCPT TO')) sock.write('250 ok\r\n');
      else if (line === 'DATA') { dataMode = true; sock.write('354 go\r\n'); }
      else if (line === 'QUIT') sock.write('221 bye\r\n');
      else sock.write('235 ok\r\n'); // base64 user/pass
    }
  });
});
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
  await new Promise(r => smtpServer.listen(0, '127.0.0.1', r));
  const smtpPort = smtpServer.address().port;
  const srv = spawn('node', ['server.js'], { cwd: __dirname, env: { ...process.env, PORT,
    DATA_FILE: __dirname + '/test-data.json', VERIFY_RESEND_COOLDOWN_MS: '0',
    SMTP_HOST: '127.0.0.1', SMTP_PORT: String(smtpPort), SMTP_USER: 'smtp@test.bd',
    SMTP_PASS: 'fake-pass', SMTP_FROM: 'no-reply@test.bd', APP_URL: BASE } });
  await new Promise(r => setTimeout(r, 800));
  try {
    let r = await api('/api/health'); ok('health', r.j.ok && r.j.categories >= 40);
    r = await fetch(BASE + '/'); ok('landing html', (await r.text()).includes('Meet the People'));
    const a = await api('/api/register', { name: 'Rahim Uddin', phone: '01711111111', email: 'rahim@test.bd', password: 'secret1', categories: ['business'], role: 'Idea Giver', scope: 'BD' });
    ok('register A unverified', !!a.j.token && a.j.emailVerified === false && a.j.verification.sent === true);
    await new Promise(r => setTimeout(r, 300));
    ok('verification email sent via SMTP', mailBox.some(m => m.includes('rahim@test.bd') && /code: \d{6}/.test(m) && m.includes('/#/verify?token=')));
    const b = await api('/api/register', { name: 'Karim Islam', phone: '01822222222', email: 'karim@test.bd', password: 'secret2', categories: ['business'], role: 'Mentor', helper: true, scope: 'BD' });
    ok('register B unverified', !!b.j.token && b.j.emailVerified === false);
    r = await api('/api/register', { name: 'Dup', phone: '01711111111', email: 'x@test.bd', password: 'secret1' });
    ok('duplicate phone rejected', r.status === 409);
    r = await api('/api/login', { who: 'rahim@test.bd', password: 'secret1' }); ok('login A', !!r.j.token);
    r = await api('/api/talk-now', { category: 'business', scope: 'BD' }, a.j.token);
    ok('unverified cannot Talk Now', r.status === 403 && r.j.error === 'email_not_verified');
    r = await api('/api/admin/login', { user: 'meetboss', password: 'meetboss123' });
    const earlyAdmin = r.j.token;
    r = await api('/api/admin/email-settings', null, earlyAdmin);
    ok('admin email settings + pending list', r.j.smtp.configured === true && r.j.smtp.passMasked.includes('•')
      && !JSON.stringify(r.j).includes('fake-pass') && r.j.pending.length === 2
      && r.j.pending.every(u => /^\d{6}$/.test(u.code) && u.link.includes('/#/verify?token=')));
    const pendA = r.j.pending.find(u => u.email === 'rahim@test.bd');
    const pendB = r.j.pending.find(u => u.email === 'karim@test.bd');
    r = await api('/api/verify-email', { email: 'rahim@test.bd', code: '000000' }, a.j.token);
    ok('wrong code rejected', r.status === 404);
    r = await api('/api/verify-email', { email: 'rahim@test.bd', code: pendA.code }, a.j.token);
    ok('verify A by code', r.j.emailVerified === true);
    r = await api('/api/verify-email', { token: pendB.link.split('token=')[1] });
    ok('verify B by link token', r.j.emailVerified === true);
    await new Promise(r2 => setTimeout(r2, 300));
    ok('welcome email sent after verify', mailBox.some(m => m.includes('Welcome to Meet the People')));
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
    r = await api('/api/pitches'); ok('pitch listed public + demo pitches', r.j.pitches.length >= 4 && r.j.pitches.some(x=>x.demo));
    // hidden talk: guest C requests hidden from B
    const g = await api('/api/guest', { scope: 'BD' }); ok('guest entry browse only', !!g.j.token);
    r = await api('/api/request-talk', { to: b.j.me.id, hidden: true, category: 'business' }, g.j.token);
    ok('guest cannot chat login required', r.status === 403);
    const c = await api('/api/register', { name:'Chotu', phone:'01922222222', email:'chotu@test.bd', password:'secret9', categories:['business'], accountType:'seeker', intent:'learn', district:'Dhaka' });
    await api('/api/admin/action', { action:'verify-user', userId:c.j.me.id }, (await api('/api/admin/login',{user:'meetboss',password:'meetboss123'})).j.token);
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
    r = await api('/api/chat-hidden', { chatId, hidden: true }, a.j.token);
    ok('go hidden toggle in chat', r.j.chat.hidden === true);
    r = await api('/api/preferences', { acceptHidden: false }, a.j.token);
    ok('hidden preference toggle', r.j.me.acceptHidden === false);
    await api('/api/preferences', { acceptHidden: true }, a.j.token);
    r = await api('/api/notify-when', { category: 'adda', scope: 'BD' }, a.j.token);
    ok('notify-me waitlist', r.j.ok === true);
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
    const adminChat = r.j.chats.find(x => x.id === chatId);
    ok('admin chat who/category/mode/scope/duration/history',
      adminChat && adminChat.a && adminChat.b && adminChat.aUser.type && adminChat.bUser.type
      && adminChat.category === 'Business / Startup / Product Idea' && adminChat.categoryId === 'business'
      && adminChat.mode === 'Hidden' && adminChat.scopeLabel === 'Bangladesh'
      && adminChat.startedAt && adminChat.endedAt && typeof adminChat.durationMinutes === 'number'
      && adminChat.messageCount >= 1 && adminChat.messages[0].senderName);
    r = await api('/api/admin/chat?id=' + chatId, null, at);
    ok('admin single chat full history', r.j.chat && r.j.chat.id === chatId && r.j.chat.messages.length >= 1);
    r = await api('/api/admin/users', null, at);
    const adminA = r.j.users.find(u => u.email === 'rahim@test.bd');
    const adminGuest = r.j.users.find(u => u.guest);
    ok('admin users type/category/verified/joined/scope/chat totals',
      adminA && adminA.type === 'Registered' && adminA.categoryNames.includes('Business / Startup / Product Idea')
      && adminA.role === 'Idea Giver' && adminA.verifiedStatus === 'Verified' && !!adminA.joinedAt
      && adminA.scopeLabel === 'Bangladesh' && adminA.chatCount >= 1
      && typeof adminA.totalChatMinutes === 'number' && adminGuest && adminGuest.type === 'Guest');
    r = await api('/api/admin/overview', null, at);
    ok('admin overview totals + top topics',
      r.j.guests >= 1 && r.j.verified >= 2 && r.j.totalMessages >= 1
      && typeof r.j.totalChatMinutes === 'number' && Array.isArray(r.j.topTopics)
      && r.j.topTopics[0].categoryId === 'business' && r.j.topTopics[0].chats >= 2
      && r.j.topTopics[0].users >= 2);
    r = await api('/api/admin/top-topics', null, at);
    ok('admin top topics endpoint', r.j.topTopics.length >= 1 && r.j.topTopics[0].score > 0);
    r = await api('/api/admin/reset-password', { userId: b.j.me.id }, at);
    ok('admin reset password generates temporary', r.j.ok === true && !!r.j.temporaryPassword
      && r.j.temporaryPassword.length >= 6);
    const tempPw = r.j.temporaryPassword;
    r = await api('/api/login', { who: 'karim@test.bd', password: 'secret2' });
    ok('old password rejected after admin reset', r.status === 401);
    r = await api('/api/login', { who: 'karim@test.bd', password: tempPw });
    ok('temporary password logs in', !!r.j.token);
    r = await api('/api/admin/action', { action: 'reset-password', userId: b.j.me.id, newPassword: 'newpass123' }, at);
    ok('admin reset password via action', r.j.ok === true && r.j.temporaryPassword === 'newpass123');
    r = await api('/api/login', { who: 'karim@test.bd', password: 'newpass123' });
    ok('admin-set password logs in', !!r.j.token);
    r = await api('/api/admin/reset-password', { userId: g.j.me.id }, at);
    ok('guest password reset rejected', r.status === 400);
    r = await api('/api/visit', { path: '#/', scope: 'BD', referrer: '' }, a.j.token);
    ok('visit tracking', r.j.ok === true);
    r = await api('/api/admin/overview', null, at);
    ok('admin overview visits + 14-day series',
      r.j.visits >= 1 && r.j.visitsToday >= 1 && Array.isArray(r.j.series14)
      && r.j.series14.length === 14 && r.j.series14[13].users >= 3
      && typeof r.j.series14[13].visits === 'number');
    r = await api('/api/admin/user?id=' + a.j.me.id, null, at);
    ok('admin user detail drawer data', r.j.user && r.j.user.email === 'rahim@test.bd'
      && Array.isArray(r.j.chats) && r.j.chats.length >= 1 && Array.isArray(r.j.pitches));
    r = await fetch(BASE + '/');
    const homeHtml = await r.text();
    ok('phoenix dark admin dashboard UI present',
      homeHtml.includes('adminshell') && homeHtml.includes('Top topics')
      && homeHtml.includes('Total activity') && homeHtml.includes('Traffic sources') && homeHtml.includes('Meet the People Dashboard') && homeHtml.includes('#0f172a')
      && homeHtml.includes('adminOpenUser') && homeHtml.includes('adminOpenChat'));
    // email templates editable + test send
    r = await api('/api/admin/email-templates', { templates: { verification:
      { subject: 'CUSTOM verify {{name}}', body: 'Hi {{name}} link {{link}} code {{code}}' } } }, at);
    ok('admin edits verification template', r.j.ok && r.j.templates.verification.subject.includes('CUSTOM'));
    const beforeMail = mailBox.length;
    r = await api('/api/admin/email-test', { to: 'owner@test.bd', template: 'verification' }, at);
    await new Promise(r2 => setTimeout(r2, 300));
    ok('admin test-send uses edited template', r.j.sent === true && r.j.preview.subject.includes('CUSTOM')
      && mailBox.length > beforeMail);
    // new user gets custom template; resend + manual verify
    const d = await api('/api/register', { name: 'Dina', phone: '01933333333', email: 'dina@test.bd', password: 'secret3', categories: ['business'] });
    await new Promise(r2 => setTimeout(r2, 300));
    ok('new user email uses custom template', mailBox.some(m => m.includes('dina@test.bd') && m.includes('Hi Dina')));
    r = await api('/api/resend-verification', {}, d.j.token);
    ok('resend verification', r.j.ok === true && r.j.sent === true);
    r = await api('/api/admin/email-settings', null, at);
    ok('pending shows Dina with code/link', r.j.pending.some(u => u.email === 'dina@test.bd' && u.code && u.link));
    r = await api('/api/admin/action', { action: 'verify-user', userId: d.j.me.id }, at);
    ok('admin manual verify', r.j.ok === true);
    r = await api('/api/talk-now', { category: 'business', scope: 'BD' }, d.j.token);
    ok('manually verified can Talk Now', r.j.waiting === true || !!r.j.chat);
    // gender + call tracking + category analytics
    await api('/api/profile', { name: 'Rahim', gender: 'male', role: 'Idea Giver', categories: ['business'], scope: 'BD' }, a.j.token);
    const bLogin = await api('/api/login', { who: 'karim@test.bd', password: 'newpass123' });
    await api('/api/profile', { gender: 'female', categories: ['business'], scope: 'BD' }, bLogin.j.token);
    await api('/api/preferences',{callOn:true},a.j.token); await api('/api/preferences',{callOn:true},bLogin.j.token);
    r = await api('/api/call', { chatId, action: 'start', type: 'voice', offer: null }, a.j.token);
    ok('audio call start tracked', r.j.call && r.j.call.type === 'voice');
    await api('/api/call', { chatId, action: 'accept', answer: null }, bLogin.j.token);
    await api('/api/call', { chatId, action: 'end' }, a.j.token);
    await api('/api/call', { chatId, action: 'start', type: 'video', offer: null }, a.j.token);
    await api('/api/call', { chatId, action: 'decline' }, bLogin.j.token);
    r = await api('/api/admin/analytics?category=business', null, at);
    ok('business analytics talks/gender/calls/contributors',
      r.j.selected.chats >= 1 && r.j.selected.gender.male >= 1 && r.j.selected.gender.female >= 1
      && r.j.selected.audioCalls.count === 1 && r.j.selected.audioCalls.accepted === 1
      && r.j.selected.videoCalls.count === 1 && r.j.selected.topContributors.length >= 2
      && r.j.selected.recentTalks.length >= 1 && r.j.categories.length >= 10
      && r.j.selected.series14.length === 14);
    r = await api('/api/admin/overview', null, at);
    ok('overview gender + call counts', r.j.maleUsers >= 1 && r.j.femaleUsers >= 1 && r.j.audioCalls === 1 && r.j.videoCalls === 1);
    // traffic sources: referrer + UTM classification, user source detail
    await api('/api/visit', { path: '#/', scope: 'BD', sourceInfo: { referrer: 'https://l.facebook.com/l.php?u=x' } });
    await api('/api/visit', { path: '#/', scope: 'BD', sourceInfo: { referrer: '', utmSource: 'youtube', utmCampaign: 'launch' } });
    const gsrc = await api('/api/guest', { scope: 'BD', sourceInfo: { referrer: 'https://www.google.com/search?q=x' } });
    r = await api('/api/admin/traffic', null, at);
    ok('admin traffic sources facebook/youtube/google/direct',
      ['Facebook','YouTube','Google','Direct'].every(n => r.j.trafficSources.some(t => t.source === n))
      && r.j.trafficSources.find(t => t.source === 'Facebook').visits >= 1);
    r = await api('/api/admin/user?id=' + gsrc.j.me.id, null, at);
    ok('admin user detail shows source', r.j.user.source === 'Google' && /google/.test(r.j.user.referrer));
    r = await api('/api/admin/overview', null, at);
    ok('overview includes trafficSources', Array.isArray(r.j.trafficSources) && r.j.trafficSources.length >= 4);
    r = await api('/api/admin/overview', null, at);
    ok('admin overview smtp+pending counts', r.j.smtpConfigured === true && r.j.pendingVerification === 0);

    // FEATURE-IDEAS: discover/demo/seeker-provider/category request/art/next/settings
    r = await api('/api/discover'); ok('discover demo feed leaderboard sessions', r.j.activity.some(x=>x.demo) && r.j.leaderboard.length>=3 && r.j.sessions.length>=3 && !!r.j.bestPitch);
    r = await api('/api/people?scope=BD&type=provider'); ok('provider filter demo labelled', r.j.people.length>=1 && r.j.people.every(x=>x.accountType==='provider'));
    r = await api('/api/category-request',{name:'Short',detail:'too short'},a.j.token); ok('category detail required',r.status===400);
    r = await api('/api/category-request',{name:'Home Chefs',skill:'Cooking',group:'Life',detail:'Home chefs and food lovers meet to exchange recipes, tiffin ideas, hygiene tips and small food business feedback in every district.'},a.j.token);
    ok('category request pending',r.j.ok&&r.j.request.status==='pending');
    const reqId=r.j.request.id;
    r = await api('/api/admin/action',{action:'category-request-approve',requestId:reqId},at); ok('admin approves category',r.j.ok);
    r = await api('/api/categories'); ok('approved category listed whole-page data',r.j.categories.some(x=>x.name==='Home Chefs')&&r.j.categories[0].description);
    r = await api('/api/art',{chatId:hid,stroke:[[1,1],[20,20]],color:'#111111',size:3},c.j.token); ok('art shared in chat',r.j.chat.art.length>=1);
    r = await api('/api/typing',{chatId:hid},c.j.token); ok('typing ping',r.j.ok);
    r = await api('/api/pitch-vote',{id:'demo_p1'},a.j.token); ok('pitch vote',r.j.votes>=19);
    r = await api('/api/battle-vote',{id:'demo_b1',side:'a'},a.j.token); ok('idea battle vote',r.j.ok);
    r = await api('/api/session-join',{id:'demo_s1'},a.j.token); ok('session join points',r.j.ok);
    r = await api('/api/admin/settings',null,at); ok('admin site settings',r.j.settings.photoUpload===true&&r.j.categoryRequests.length>=1);
    r = await api('/api/collaboration',{company:'Bad',contactName:'X',email:'bad',type:'skill-hunt',detail:'short'});
    ok('collaboration validation',r.status===400);
    r = await api('/api/collaboration',{company:'Acme BD',contactName:'Nabil',email:'nabil@acme.test',type:'skill-hunt',website:'https://acme.test',logoUrl:'https://acme.test/logo.png',detail:'We want to hunt skilled video editors and share production skills through monthly sessions.'});
    ok('collaboration request pending',r.j.ok&&r.j.request.status==='pending');
    const coId=r.j.request.id;
    r = await api('/api/collaborations'); ok('pending partner not public',!r.j.partners.some(x=>x.company==='Acme BD'));
    r = await api('/api/admin/collaborations',null,at); ok('admin sees collaboration',r.j.collaborations.some(x=>x.id===coId&&x.email==='nabil@acme.test'));
    r = await api('/api/admin/action',{action:'collaboration-approve',requestId:coId},at); ok('admin approves collaboration',r.j.ok);
    r = await api('/api/collaborations'); ok('approved partner public no email',r.j.partners.some(x=>x.company==='Acme BD'&&x.logoUrl.includes('logo.png'))&&!JSON.stringify(r.j).includes('nabil@acme.test'));
    r = await fetch(BASE+'/'); const collabHtml=await r.text();
    ok('collaborate page + demo logo carousel above footer',collabHtml.includes('Company Collaboration')&&collabHtml.includes('DEMO LOGO')&&collabHtml.indexOf('partnerbox')<collabHtml.indexOf('<footer'));
    r = await api('/api/next',{chatId,category:'business',scope:'BD'},a.j.token); ok('next ends and searches',r.j.waiting===true||!!r.j.chat);
  } finally { srv.kill(); smtpServer.close(); }
  // No-SMTP instance: register still works, admin sees link/code, note shown
  try { fs.unlinkSync(__dirname + '/test-data2.json'); } catch {}
  const srv2 = spawn('node', ['server.js'], { cwd: __dirname, env: { ...process.env, PORT: 3457,
    DATA_FILE: __dirname + '/test-data2.json', SMTP_HOST: '', SMTP_USER: '', SMTP_PASS: '', SMTP_FROM: '' } });
  await new Promise(r => setTimeout(r, 800));
  try {
    const api2 = async (path, body, token) => {
      const r = await fetch('http://localhost:3457' + path, { method: body ? 'POST' : 'GET',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (token || '') },
        body: body ? JSON.stringify(body) : undefined });
      return { status: r.status, j: await r.json().catch(() => ({})) };
    };
    let r = await api2('/api/register', { name: 'NoMail', phone: '01544444444', email: 'nomail@test.bd', password: 'secret4' });
    ok('no-SMTP register note', r.j.verification.sent === false && r.j.verification.smtpConfigured === false
      && /SMTP/.test(r.j.verification.message));
    r = await api2('/api/admin/login', { user: 'meetboss', password: 'meetboss123' });
    r = await api2('/api/admin/email-settings', null, r.j.token);
    ok('no-SMTP admin pending link/code + note', r.j.smtp.configured === false && /NOT configured/.test(r.j.note)
      && r.j.pending.length === 1 && !!r.j.pending[0].code && !!r.j.pending[0].link);
    r = await api2('/api/admin/email-test', { to: 'owner@test.bd', template: 'welcome' },
      (await api2('/api/admin/login', { user: 'meetboss', password: 'meetboss123' })).j.token);
    ok('no-SMTP test-send preview', r.j.sent === false && !!r.j.preview && /Welcome/.test(r.j.preview.subject));
  } finally { srv2.kill(); try { fs.unlinkSync(__dirname + '/test-data2.json'); } catch {} }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
