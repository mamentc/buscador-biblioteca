const headers={"Content-Type":"application/json; charset=utf-8","Access-Control-Allow-Origin":"*"};
const clean=s=>String(s||"").replace(/[^0-9X]/gi,"").toUpperCase();
async function get(url){const r=await fetch(url,{signal:AbortSignal.timeout(9000)});if(!r.ok)throw Error("HTTP "+r.status);return r}
function plain(v){return (typeof v==="string"?v:typeof v?.value==="string"?v.value:"").replace(/<[^>]*>/g," ").replace(/&nbsp;/g," ").replace(/&amp;/g,"&").replace(/\s+/g," ").trim()}
function objects(x){return x&&typeof x==="object"?[x,...Object.values(x).flatMap(objects)]:[]}
async function structured(isbn,url,name){const r=await get(url),html=await r.text();for(const m of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){try{for(const o of objects(JSON.parse(m[1]))){if(![o.isbn,o.gtin13,o.gtin,o.sku].some(x=>clean(x)===isbn))continue;const d=plain(o.description);if(d.length>=60)return {sinopsis:d,fuente:name,url:r.url}}}catch{}}}
export default {async fetch(request){
const isbn=clean(new URL(request.url).searchParams.get("isbn"));
if(!isbn)return new Response(JSON.stringify({estado:"ok",version:2}),{headers});
if(!/^(?:\d{9}[\dX]|\d{13})$/.test(isbn))return new Response(JSON.stringify({error:"ISBN inválido"}),{status:400,headers});
const sources=[
["Google Books",async()=>{const j=await (await get("https://www.googleapis.com/books/v1/volumes?q=isbn:"+isbn)).json();for(const x of j.items||[]){const v=x.volumeInfo;if(v?.industryIdentifiers?.some(i=>clean(i.identifier)===isbn)&&v.description)return {sinopsis:plain(v.description),fuente:"Google Books",url:v.infoLink}}}],
["Open Library",async()=>{const e=await (await get("https://openlibrary.org/isbn/"+isbn+".json")).json();let d=plain(e.description);if(!d&&/^\/works\/OL\d+W$/.test(e.works?.[0]?.key||""))d=plain((await (await get("https://openlibrary.org"+e.works[0].key+".json")).json()).description);if(d)return {sinopsis:d,fuente:"Open Library",url:"https://openlibrary.org/isbn/"+isbn}}],
["Penguin Random House",async()=>{const url="https://reststop.randomhouse.com/resources/titles/"+isbn;const xml=await (await get(url)).text();const m=xml.match(/<(?:flapcopy|description)(?:\s[^>]*)?>([\s\S]*?)<\/(?:flapcopy|description)>/i);if(m&&plain(m[1]))return {sinopsis:plain(m[1]),fuente:"Penguin Random House",url}}],
["Todos tus libros",()=>structured(isbn,"https://www.todostuslibros.com/busquedas/?keyword="+isbn,"Todos tus libros")],
["Wook Portugal",()=>structured(isbn,"https://www.wook.pt/pesquisa/"+isbn,"Wook Portugal")]
];
const results=await Promise.allSettled(sources.map(s=>s[1]()));
const found=results.find(r=>r.status==="fulfilled"&&r.value?.sinopsis)?.value;
return new Response(JSON.stringify({isbn,version:2,...(found||{sinopsis:null}),consultas:results.map((r,i)=>({fuente:sources[i][0],estado:r.status==="rejected"?"error":r.value?"encontrada":"sin datos",...(r.status==="rejected"?{detalle:String(r.reason?.message||r.reason)}:{})}))}),{headers});
}};
