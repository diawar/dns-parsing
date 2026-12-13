'use strict';
const fs=require('node:fs'), path=require('node:path'), http=require('node:http');
const {execFileSync}=require('node:child_process');
process.chdir(path.resolve(__dirname,'../..'));
const origin='https://www.dns-shop.kz', root='/catalog/';
const now=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Qyzylorda',hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit'}).format(new Date());
const slot=process.env.DNS_SLOT||now.slice(0,10)+'-'+(Number(now.slice(-2))>=18?'18':'06');
if(!/^\d{4}-\d{2}-\d{2}-(06|18)$/.test(slot)) throw Error('Invalid DNS_SLOT');
const mode=process.argv[2]||'serve',test=mode==='test'||mode==='demo';
const key=test?mode:slot;
const dir='work/auto/'+key, out=test?dir+'/result':'outputs/DNS-Almaty-'+slot;
fs.mkdirSync(dir,{recursive:true});
const log=dir+'/data.jsonl',valid=s=>typeof s==='string'&&/^\/catalog\/(?:recipe\/)?[a-f0-9]{16}\/[a-z0-9_-]+\/$/.test(s);
const pages=new Map(), failures=new Map(), expected=new Set([root]);
function check(b){
 if(!(b.url===root||valid(b.url))||b.city!=='Алматы')throw Error('Неверный адрес или город');
 if(b.links){if(!Array.isArray(b.links)||!b.links.length||b.links.some(x=>!valid(x)))throw Error('Недопустимый раздел');return}
 if(!Array.isArray(b.rows)||!b.rows.length||b.rows.length!==Number(b.n)||new Set(b.rows.map(r=>r[0])).size!==b.rows.length)throw Error('Счётчик DNS не совпал');
 for(const [id,name,p] of b.rows)if(!/^[a-f0-9]{16}$/.test(id)||typeof name!=='string'||!name.trim()||!/^[1-9]\d{0,9}$/.test(p))throw Error('Ошибка цены или идентификатора');
}
function add(b,write=true){
 if(!expected.has(b.url))throw Error('Раздел вне каталога');
 if(b.error){failures.set(b.url,(failures.get(b.url)||0)+1)}
 else{check(b);pages.set(b.url,b);for(const link of b.links||[])expected.add(link);failures.delete(b.url)}
 if(write)fs.appendFileSync(log,JSON.stringify(b)+'\n');
}
if(mode!=='test' && fs.existsSync(log))for(const l of fs.readFileSync(log,'utf8').trim().split('\n').filter(Boolean))add(JSON.parse(l),false);
const left=()=>[...expected].filter(x=>!pages.has(x)).sort((a,b)=>(failures.get(a)||0)-(failures.get(b)||0));
function status(){
 const q=left(),lists=[...pages.values()].filter(b=>b.rows);
 return {key,done:pages.size,remaining:q.length,lists:lists.length,unresolved:[...failures].length,queue:q.filter(x=>(failures.get(x)||0)<3).slice(0,140)};
}
function finish(){
 if(left().length)throw Error('Остались необработанные разделы: '+left().length);
 const items=new Map(), audit=[];
 for(const b of pages.values())if(b.rows){
 audit.push([origin+b.url,Number(b.n),b.rows.length]);
 for(const [id,name,p] of b.rows){if(items.has(id)&&items.get(id)[2]!==Number(p))throw Error('Цены расходятся: '+id);
 items.set(id,[id,name.replace(/\s+/g,' ').trim(),Number(p),'Алматы',b.date||key.slice(0,10)])}
 }
 if(items.size<40000||audit.length<900)throw Error('Заметное уменьшение каталога, проверьте полноту перед публикацией');
 if(fs.existsSync(out)&&fs.existsSync(out+'.zip')){console.log('Уже готово',out);return}
 fs.mkdirSync(out,{recursive:true});
 const quote=x=>typeof x==='number'?x:'"'+String(x).replace(/^[=+@-]/,c=>"'"+c).replaceAll('"','""')+'"';
 const save=(name,head,rows)=>fs.writeFileSync(out+'/'+name+'.csv','\uFEFF'+head+'\r\n'+rows.map(r=>r.map(quote).join(';')).join('\r\n')+'\r\n');
 save('Алматы','uid;name;price_kzt;city;date',[...items.values()].sort((a,b)=>a[1].localeCompare(b[1],'ru')));
 save('Проверка','url;dns_count;valid_prices',audit);
 execFileSync('powershell.exe',['-NoProfile','-Command','$ErrorActionPreference="Stop"; Add-Type -AssemblyName System.IO.Compression.FileSystem; [IO.Compression.ZipFile]::CreateFromDirectory("'+out+'","'+out+'.zip")']);
 console.log(JSON.stringify({out,products:items.size,lists:audit.length}));
}
if(mode==='test'){
 const assert=require('node:assert/strict');
 const url='/catalog/0123456789abcdef/example/';
 const city='Алматы';
 const row=['1234567890abcdef','Пример','12500'];
 const page={url,city,n:1,rows:[row]};
 assert.throws(()=>check({...page,url:'/catalog/markdown/'}));
 assert.throws(()=>check({...page,city:'Астана'}));
 assert.throws(()=>check({...page,n:2}));
 assert.throws(()=>check({...page,n:2,rows:[row,row]}));
 assert.throws(()=>check({...page,rows:[[row[0],row[1],'0']]}));
 assert.throws(()=>add(page,false));
 add({url:root,city,links:[url]},false);
 assert.throws(finish);
 add({url,error:true},false);
 assert.equal(status().unresolved,1);
 add(page,false);
 assert.equal(status().remaining,0);
 assert.equal(status().unresolved,0);
 assert.throws(finish,/уменьшение/);
 console.log('Проверки пройдены');
}else if(mode==='finish')finish();
else if(mode==='status')console.log(status());
else if(mode==='retry'){for(const x of failures.keys())if(!pages.has(x))console.log(x)}
else{
const addr='127.0.0.1:8791';
const server=http.createServer((req,res)=>{
 const send=(code,text)=>{res.writeHead(code,{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; form-action 'self'; frame-ancestors 'none'"});res.end(text)};
 if(req.headers.host!==addr||req.url!=='/')return send(404,'');
 const render=()=>send(200,'<pre>'+JSON.stringify(status())+'</pre><form method="post"><textarea name="rows"></textarea><button>Сохранить</button></form>');
 if(req.method==='GET')return render();
 if(req.method!=='POST'||req.headers.origin!=='http://'+addr)return send(403,'');
 let s='';req.setEncoding('utf8');req.on('data',d=>{s+=d;if(s.length>16e6)req.destroy()});
 req.on('end',()=>{try{let list=JSON.parse(new URLSearchParams(s).get('rows'));if(!Array.isArray(list))throw Error();
 for(const b of list)if(!pages.has(b.url))add({...b,date:key.slice(0,10)});
 render()}catch(e){send(400,'Ошибка ввода. Проверьте контрольную точку.')}})
});
server.listen(8791,'127.0.0.1',()=>{console.log(key,'http://'+addr);fs.writeFileSync(dir+'/pid',String(process.pid))});
setInterval(()=>{if(fs.existsSync(dir+'/stop')){fs.unlinkSync(dir+'/stop');server.close();process.exit()}},1200);
setTimeout(()=>process.exit(),4*3600000)
}
