// Meet the People — backend stays with us. Static server (no deps).
// Logo: replace assets/logo.png only — every page references that one file.
// Root / = Stitch Homepage. /all-screens = 61-screen preview index.
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = __dirname, PORT = process.env.PORT || 8793;
const MIME = {'.html':'text/html','.png':'image/png','.jpg':'image/jpeg','.css':'text/css','.js':'text/javascript','.md':'text/plain'};
http.createServer((req,res)=>{
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/' || p === '/index.html') {
    // Serve Stitch Homepage at root, rewriting its relative paths to absolute.
    let html = fs.readFileSync(path.join(ROOT,'pages/01-homepage/index.html'),'utf8');
    html = html.replaceAll('../../assets/','/assets/')
               .replaceAll('"../','"/pages/')
               .replaceAll('"images/','"/pages/01-homepage/images/');
    res.writeHead(200, {'Content-Type':'text/html'});
    return res.end(html);
  }
  if (p === '/all-screens' || p === '/all-screens/') p = '/index.html';
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
    res.writeHead(404); return res.end('404');
  }
  res.writeHead(200, {'Content-Type': MIME[path.extname(f)] || 'application/octet-stream'});
  fs.createReadStream(f).pipe(res);
}).listen(PORT, ()=>console.log('Meet the People http://localhost:'+PORT+'/'));
