const headers={"Content-Type":"application/json; charset=utf-8","Access-Control-Allow-Origin":"*"};
export default {async fetch(request){
const u=new URL(request.url), isbn=(u.searchParams.get("isbn")||"").replace(/[- ]/g,"");
if(!isbn)return new Response(JSON.stringify({estado:"ok",uso:"?isbn=9788448824549"}),{headers});
if(!/^(?:\d{9}[\dX]|\d{13})$/.test(isbn))return new Response(JSON.stringify({error:"ISBN inválido"}),{status:400,headers});
const get=async(url)=>{const r=await fetch(url,{signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error(String(r.status));return r.json()};
const results=await Promise.allSettled([
(async()=>{const j=await get("https://www.googleapis.com/books/v1/volumes?q=isbn:"+isbn);for(const x of j.items||[]){const v=x.volumeInfo;if(v?.industryIdentifiers?.some(i=>i.identifier===isbn)&&v.description)return {sinopsis:v.description,fuente:"Google Books",url:v.infoLink}}})(),
(async()=>{const e=await get("https://openlibrary.org/isbn/"+isbn+".json");let d=e.description;if(!d&&e.works?.[0]?.key){const w=await get("https://openlibrary.org"+e.works[0].key+".json");d=w.description}if(d)return {sinopsis:typeof d==="string"?d:d.value,fuente:"Open Library",url:"https://openlibrary.org/isbn/"+isbn}})()
]);
const found=results.find(r=>r.status==="fulfilled"&&r.value?.sinopsis)?.value;
return new Response(JSON.stringify({isbn,...(found||{sinopsis:null}),consultas:results.map((r,i)=>({fuente:["Google Books","Open Library"][i],estado:r.status==="rejected"?"error":r.value?"encontrada":"sin datos"}))}),{headers});
}};
