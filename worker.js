const headers={"Content-Type":"application/json; charset=utf-8","Access-Control-Allow-Origin":"*"};
const clean=s=>String(s||"").replace(/[^0-9X]/gi,"").toUpperCase();
const plain=v=>(typeof v==="string"?v:typeof v?.value==="string"?v.value:"").replace(/<[^>]*>/g," ").replace(/&nbsp;/g," ").replace(/&amp;/g,"&").replace(/\s+/g," ").trim();
async function get(url){const r=await fetch(url,{signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error("HTTP "+r.status);return r}
function* objects(x){if(x&&typeof x==="object"){yield x;for(const v of Object.values(x))yield* objects(v)}}
async function inspect(url,isbn,name){const r=await get(url),html=await r.text();for(const m of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){try{for(const o of objects(JSON.parse(m[1]))){if(![o.isbn,o.gtin13,o.gtin,o.sku].some(x=>clean(x)===isbn))continue;const d=plain(o.description);if(d.length>=60)return {sinopsis:d,fuente:name,url:r.url}}}catch{}}return null}
async function siteSearch(isbn,name,url,domain){const direct=await inspect(url,isbn,name);if(direct)return direct;const r=await get(url),html=await r.text();const links=new Set();for(const m of html.matchAll(/href=["']([^"'<>]+)["']/gi)){try{const u=new URL(m[1].replace(/&amp;/g,"&"),r.url);if(u.protocol==="https:"&&(u.hostname===domain||u.hostname.endsWith("."+domain))&&u.pathname.includes(isbn)&&u.href!==r.url)links.add(u.href)}catch{}}for(const link of [...links].slice(0,2)){try{const d=await inspect(link,isbn,name);if(d)return d}catch{}}return null}
export default {async fetch(request){
const isbn=clean(new URL(request.url).searchParams.get("isbn"));
if(!isbn)return new Response(JSON.stringify({estado:"ok",version:3}),{headers});
if(!/^(?:\d{9}[\dX]|\d{13})$/.test(isbn))return new Response(JSON.stringify({error:"ISBN inválido"}),{status:400,headers});
const sources=[
["Google Books",async()=>{const j=await (await get("https://www.googleapis.com/books/v1/volumes?q=isbn:"+isbn)).json();for(const x of j.items||[]){const v=x.volumeInfo;if(v?.industryIdentifiers?.some(i=>clean(i.identifier)===isbn)&&v.description)return {sinopsis:plain(v.description),fuente:"Google Books",url:v.infoLink}}}],
["Open Library",async()=>{const e=await (await get("https://openlibrary.org/isbn/"+isbn+".json")).json();let d=plain(e.description);if(!d&&/^\/works\/OL\d+W$/.test(e.works?.[0]?.key||""))d=plain((await (await get("https://openlibrary.org"+e.works[0].key+".json")).json()).description);if(d)return {sinopsis:d,fuente:"Open Library",url:"https://openlibrary.org/isbn/"+isbn}}],
["Penguin Random House",async()=>{const url="https://reststop.randomhouse.com/resources/titles/"+isbn;const xml=await (await get(url)).text();const m=xml.match(/<(?:flapcopy|description)(?:\s[^>]*)?>([\s\S]*?)<\/(?:flapcopy|description)>/i);if(m&&plain(m[1]))return {sinopsis:plain(m[1]),fuente:"Penguin Random House",url}}],
...[
["Casa del Libro","https://www.casadellibro.com/busqueda-generica?busqueda="+isbn,"casadellibro.com"],
["Todos tus libros","https://www.todostuslibros.com/busquedas/?keyword="+isbn,"todostuslibros.com"],
["Penguin Libros","https://www.penguinlibros.com/es/busqueda?controller=search&s="+isbn,"penguinlibros.com"],
["Bookish","https://www.bookish.org/buscar?q="+isbn,"bookish.org"],
["Leoteca","https://www.leoteca.es/buscar?isbn="+isbn,"leoteca.es"],
["Wook Portugal","https://www.wook.pt/pesquisa/"+isbn,"wook.pt"],
["Bertrand Portugal","https://www.bertrand.pt/pesquisa/"+isbn,"bertrand.pt"]
].map(([n,u,d])=>[n,()=>siteSearch(isbn,n,u,d)])
];
const results=[];for(let i=0;i<sources.length;i+=3){results.push(...await Promise.allSettled(sources.slice(i,i+3).map(s=>s[1]())));}
const found=results.find(r=>r.status==="fulfilled"&&r.value?.sinopsis)?.value;
return new Response(JSON.stringify({isbn,version:3,...(found||{sinopsis:null}),consultas:results.map((r,i)=>({fuente:sources[i][0],estado:r.status==="rejected"?"error":r.value?"encontrada":"sin datos",...(r.status==="rejected"?{detalle:String(r.reason?.message||r.reason)}:{})}))}),{headers});
}};
