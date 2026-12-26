// Minimal wiring: Stitch design unchanged, forms/buttons talk to /api
(function(){const T=()=>localStorage.getItem('mtp_token')||'';
const api=(u,m,b)=>fetch(u,{method:m||'GET',headers:{'Content-Type':'application/json',Authorization:'Bearer '+T()},body:b?JSON.stringify(b):undefined}).then(async r=>{const j=await r.json();if(!r.ok)throw new Error(j.error||'error');return j});
const toast=m=>{let d=document.createElement('div');d.textContent=m;d.style.cssText='position:fixed;bottom:20px;left:50%;transform:translateX(-50%);background:#FF6B00;color:#fff;padding:12px 20px;border-radius:10px;z-index:9999;font-family:sans-serif';document.body.appendChild(d);setTimeout(()=>d.remove(),3500)};
const esc=x=>String(x==null?'':x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));const path=location.pathname,vals=()=>[...document.querySelectorAll('input,textarea,select')].map(i=>i.value.trim()).filter(Boolean);
document.addEventListener('submit',async e=>{e.preventDefault();const v=vals();
 try{
  if(path.includes('login')){const email=v.find(x=>x.includes('@'))||v[0],pw=v[v.length-1];const r=await api('/api/login','POST',{email,password:pw});localStorage.setItem('mtp_token',r.token);toast('Welcome '+r.user.name);location.href=r.user.role==='admin'?'/pages/08-admin-dashboard/':r.user.role==='supplier'?'/pages/07-supplier-dashboard/':'/pages/06-customer-dashboard/';}
  else if(path.includes('register')){const email=v.find(x=>x.includes('@')),pw=v.filter(x=>x.length>=6).pop();const r=await api('/api/register','POST',{name:v[0],email,password:pw,company:v[1],role:path.includes('supplier')?'supplier':'customer'});localStorage.setItem('mtp_token',r.token);toast('Account created');location.href='/';}
  else if(path.includes('add-product')){const r=await api('/api/products','POST',{name:v[0],category:v[1],price:parseFloat(v.find(x=>/^\d/.test(x)))||0,description:v.join(' ')});toast('Product added: '+r.product.name);}
  else if(path.includes('rfq')){await api('/api/rfq','POST',{text:v.join(' | ')});toast('RFQ posted');}
  else if(path.includes('inquiry')){await api('/api/inquiry','POST',{text:v.join(' | ')});toast('Inquiry sent');}
  else if(path.includes('chat')){await api('/api/messages','POST',{text:v[v.length-1]});toast('Message sent');location.reload();}
  else if(path.includes('cart')){const cart=JSON.parse(localStorage.getItem('mtp_cart')||'[]');const r=await api('/api/orders','POST',{items:cart,total:cart.reduce((s,i)=>s+i.price*i.qty,0)});localStorage.removeItem('mtp_cart');toast('Order placed '+r.order.id);}
  else toast('Saved');
 }catch(err){toast(err.message)}});
// Product listing / wishlist / admin: append live data panel (design above untouched)
async function panel(title,items){if(!items.length)return;let d=document.createElement('div');d.style.cssText='max-width:1100px;margin:24px auto;padding:20px;background:#1B1F2A;color:#F3F4F6;border-radius:14px;font-family:sans-serif';d.innerHTML='<h2 style="color:#FF6B00">'+title+'</h2>'+items.map(i=>'<div style="padding:10px 0;border-bottom:1px solid #333">'+i+'</div>').join('');document.body.appendChild(d)}
window.addEventListener('load',async()=>{try{
 if(path.includes('product-listing')||path==='/' ){const r=await api('/api/products');panel('Live Products',r.products.map(p=>'<b>'+esc(p.name)+'</b> — ৳'+p.price+' · MOQ '+p.moq+' · '+(p.skus||[]).map(s=>esc(s.variant)+' ৳'+s.price).join(', ')+' <button onclick="mtpCart(\''+p.id+'\',\''+p.name.replace(/'/g,'')+'\','+p.price+')">Add to cart</button> <button onclick="mtpWish(\''+p.id+'\')">♡ Wishlist</button>'));}
 if(path.includes('admin-users')){const r=await api('/api/admin/users');panel('Live Users',r.users.map(u=>esc(u.name)+' · '+esc(u.email)+' · '+esc(u.role)));}
 if(path.includes('admin-products')){const r=await api('/api/admin/products');panel('Live Products',r.products.map(p=>esc(p.name)+' · ৳'+p.price));}
 if(path.includes('admin-orders')){const r=await api('/api/admin/orders');panel('Live Orders',r.orders.map(o=>esc(o.id)+' · ৳'+o.total+' · '+esc(o.status)));}
 if(path.includes('chat')){const r=await api('/api/messages');panel('My Messages',r.messages.map(m=>esc(m.fromName)+': '+esc(m.text)));}
}catch(e){}});
window.mtpCart=(id,name,price)=>{let c=JSON.parse(localStorage.getItem('mtp_cart')||'[]');c.push({id,name,price,qty:1});localStorage.setItem('mtp_cart',JSON.stringify(c));toast(name+' added to cart')};
window.mtpWish=async id=>{try{await api('/api/wishlist','POST',{productId:id});toast('Added to wishlist')}catch(e){toast(e.message)}};
})();
