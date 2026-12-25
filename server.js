// Meet the People — real backend (no deps). Stitch design served exactly; / = Homepage.
// Logo: replace assets/logo.png only. Data: data.json (persistent file; move to Postgres before scale).
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const ROOT=__dirname,PORT=process.env.PORT||8793,DB=path.join(ROOT,'data.json');
const ADMIN_ID=process.env.ADMIN_ID||'meetboss',ADMIN_PW=process.env.ADMIN_PASSWORD||'MeetBoss2026!';
let db={users:[],products:[],orders:[],rfqs:[],inquiries:[],messages:[],sessions:{}};
try{db={...db,...JSON.parse(fs.readFileSync(DB,'utf8'))}}catch(e){}
if(!db.products.length){db.products=[{id:'p1',name:'Premium Almonds',category:'Food',price:850,moq:10,supplier:'Sample Supplier',sample:true,skus:[{code:'ALM-500',variant:'500g',price:450,moq:20},{code:'ALM-1K',variant:'1kg',price:850,moq:10},{code:'ALM-25K',variant:'25kg Carton',price:19000,moq:1}]},{id:'p2',name:'Cotton T-Shirt',category:'Fashion',price:350,moq:50,supplier:'Sample Supplier',sample:true,skus:[{code:'TS-W',variant:'White',price:350,moq:50},{code:'TS-B',variant:'Black',price:350,moq:50}]}];save();}
function save(){fs.writeFileSync(DB,JSON.stringify(db,null,2))}
const hash=p=>crypto.createHash('sha256').update(p).digest('hex');
const uid=()=>crypto.randomBytes(8).toString('hex');
function send(res,c,o){res.writeHead(c,{'Content-Type':'application/json'});res.end(JSON.stringify(o))}
function body(req){return new Promise(r=>{let d='';req.on('data',c=>d+=c);req.on('end',()=>{try{r(JSON.parse(d||'{}'))}catch(e){r({})}})})}
function auth(req){const t=(req.headers.authorization||'').replace('Bearer ','');const id=db.sessions[t];return db.users.find(u=>u.id===id)||(id==='admin'?{id:'admin',role:'admin',name:'Admin'}:null)}
const pub=u=>u&&({id:u.id,name:u.name,email:u.email,role:u.role,company:u.company||''});
async function api(req,res,p){
 const b=req.method==='POST'?await body(req):{},me=auth(req);
 if(p==='/api/register'){if(!b.email||!b.password)return send(res,400,{error:'email+password required'});if(db.users.find(u=>u.email===b.email))return send(res,409,{error:'email exists'});const u={id:uid(),name:b.name||b.email.split('@')[0],email:b.email,pass:hash(b.password),role:b.role==='supplier'?'supplier':'customer',company:b.company||'',created:Date.now()};db.users.push(u);const t=uid()+uid();db.sessions[t]=u.id;save();return send(res,201,{token:t,user:pub(u)})}
 if(p==='/api/login'){if(b.email===ADMIN_ID&&b.password===ADMIN_PW){const t=uid()+uid();db.sessions[t]='admin';save();return send(res,200,{token:t,user:{id:'admin',role:'admin',name:'Admin'}})}const u=db.users.find(x=>x.email===b.email&&x.pass===hash(b.password||''));if(!u)return send(res,401,{error:'invalid login'});const t=uid()+uid();db.sessions[t]=u.id;save();return send(res,200,{token:t,user:pub(u)})}
 if(p==='/api/me')return me?send(res,200,{user:pub(me)}):send(res,401,{error:'login required'});
 if(p==='/api/products'&&req.method==='GET')return send(res,200,{products:db.products});
 if(p.startsWith('/api/products/')){const pr=db.products.find(x=>x.id===p.split('/')[3]);return pr?send(res,200,{product:pr}):send(res,404,{error:'not found'})}
 if(p==='/api/products'&&req.method==='POST'){if(!me||(me.role!=='supplier'&&me.role!=='admin'))return send(res,403,{error:'supplier login required'});const pr={id:uid(),name:b.name||'Untitled',category:b.category||'General',price:+b.price||0,moq:+b.moq||1,supplier:me.company||me.name,supplierId:me.id,description:b.description||'',skus:Array.isArray(b.skus)&&b.skus.length?b.skus:[{code:'SKU-1',variant:'Default',price:+b.price||0,moq:+b.moq||1}]};db.products.unshift(pr);save();return send(res,201,{product:pr})}
 if(p==='/api/orders'&&req.method==='POST'){if(!me)return send(res,401,{error:'login required'});const o={id:uid(),userId:me.id,items:b.items||[],total:+b.total||0,status:'pending',created:Date.now()};db.orders.unshift(o);save();return send(res,201,{order:o})}
 if(p==='/api/orders')return send(res,200,{orders:me&&me.role==='admin'?db.orders:db.orders.filter(o=>me&&o.userId===me.id)});
 if(p==='/api/rfq'&&req.method==='POST'){const r={id:uid(),userId:me?me.id:'guest',...b,created:Date.now()};db.rfqs.unshift(r);save();return send(res,201,{rfq:r})}
 if(p==='/api/inquiry'&&req.method==='POST'){const r={id:uid(),userId:me?me.id:'guest',...b,created:Date.now()};db.inquiries.unshift(r);save();return send(res,201,{inquiry:r})}
 if(p==='/api/messages'&&req.method==='POST'){if(!me)return send(res,401,{error:'login required'});const m={id:uid(),from:me.id,fromName:me.name,to:b.to||'supplier',text:b.text||'',created:Date.now()};db.messages.push(m);save();return send(res,201,{message:m})}
 if(p==='/api/messages')return send(res,200,{messages:me?db.messages.filter(m=>me.role==='admin'||m.from===me.id||m.to===me.id):[]});
 if(p==='/api/wishlist'&&req.method==='POST'){if(!me)return send(res,401,{error:'login required'});const u=db.users.find(x=>x.id===me.id);u.wishlist=u.wishlist||[];if(!u.wishlist.includes(b.productId))u.wishlist.push(b.productId);save();return send(res,200,{wishlist:u.wishlist})}
 if(p.startsWith('/api/admin/')){if(!me||me.role!=='admin')return send(res,403,{error:'admin only'});const k=p.split('/')[3];return send(res,200,{[k]:k==='users'?db.users.map(pub):db[k]||[]})}
 return send(res,404,{error:'unknown api'});
}
const MIME={'.html':'text/html','.png':'image/png','.jpg':'image/jpeg','.css':'text/css','.js':'text/javascript','.md':'text/plain'};
http.createServer(async(req,res)=>{
 let p=decodeURIComponent(req.url.split('?')[0]);
 if(p.startsWith('/api/'))return api(req,res,p);
 if(p==='/app.js'){res.writeHead(200,{'Content-Type':'text/javascript'});return res.end(fs.readFileSync(path.join(ROOT,'app.js')))}
 if(p==='/'||p==='/index.html'){let html=fs.readFileSync(path.join(ROOT,'pages/01-homepage/index.html'),'utf8');html=html.replaceAll('../../assets/','/assets/').replaceAll('"../','"/pages/').replaceAll('"images/','"/pages/01-homepage/images/');res.writeHead(200,{'Content-Type':'text/html'});return res.end(html.replace('</body>','<script src="/app.js"></script></body>'))}
 if(p==='/all-screens'||p==='/all-screens/')p='/index.html';
 if(p.endsWith('/'))p+='index.html';
 const f=path.join(ROOT,p);
 if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);return res.end('404')}
 if(f.endsWith('.html')){res.writeHead(200,{'Content-Type':'text/html'});return res.end(fs.readFileSync(f,'utf8').replace('</body>','<script src="/app.js"></script></body>'))}
 res.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);
}).listen(PORT,()=>console.log('Meet the People http://localhost:'+PORT+'/'));
