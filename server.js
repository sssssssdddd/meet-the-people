// Meet the People — backend stays with us. Static preview server (no deps).
// Logo: replace assets/logo.png only — every page references that one file.
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = __dirname, PORT = process.env.PORT || 8793;
const MIME = {'.html':'text/html','.png':'image/png','.jpg':'image/jpeg','.css':'text/css','.js':'text/javascript','.md':'text/plain'};
http.createServer((req,res)=>{
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
    res.writeHead(404); return res.end('404');
  }
  res.writeHead(200, {'Content-Type': MIME[path.extname(f)] || 'application/octet-stream'});
  fs.createReadStream(f).pipe(res);
}).listen(PORT, ()=>console.log('Meet the People preview http://localhost:'+PORT+'/'));
