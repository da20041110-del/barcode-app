// Price-search API. Public reads, store-specific admin bearer tokens.
const MAX=1500000;
const ORIGIN='https://da20041110-del.github.io';
const headers={'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type','Cache-Control':'no-store','Content-Type':'application/json; charset=utf-8','Vary':'Origin'};
const send=(body,status=200)=>new Response(JSON.stringify(body),{status,headers});
const fail=(message,status=400)=>send({error:message},status);
const bytes=s=>new TextEncoder().encode(s).byteLength;
async function authorized(req,env,store){
  let keys;try{keys=JSON.parse(env.STORE_ADMIN_KEYS||'{}');}catch{return false;}
  const key=Object.hasOwn(keys,store)?keys[store]:null;
  const token=req.headers.get('Authorization')||'';
  if(typeof key!=='string'||key.length<32||token.length>512||!token.startsWith('Bearer '))return false;
  const digest=async s=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
  const [a,b]=await Promise.all([digest(token.slice(7)),digest(key)]);let d=0;for(let i=0;i<a.length;i++)d|=a[i]^b[i];return d===0;
}
export function validateRows(rows){
  if(!Array.isArray(rows)||!rows.length||rows.length>20000)throw Error('商品件数は1〜20000件で指定してください');
  const out=Object.create(null);
  for(let i=0;i<rows.length;i++){
    const r=rows[i],pos=r?.pos,name=typeof r?.name==='string'?r.name.trim():'',price=r?.price;
    if(typeof pos!=='string'||!/^\d{13}$/.test(pos)||!name||name.length>300||!Number.isSafeInteger(price)||price<0||price>99999999)throw Error((i+1)+'行目のPOS・商品名・価格を確認してください');
    if(Object.hasOwn(out,pos))throw Error((i+1)+'行目: POSが重複しています');
    out[pos]={name,price};
  }
  const data=JSON.stringify(out);if(bytes(data)>MAX)throw Error('商品リストの容量上限を超えています');
  return data;
}
const latest=(db,store)=>db.prepare('SELECT revision, created_at, item_count FROM catalog_versions WHERE store=? ORDER BY revision DESC LIMIT 1').bind(store).first();
export default {async fetch(req,env){
  const origin=req.headers.get('Origin');if(origin&&origin!==ORIGIN)return fail('許可されていないオリジン',403);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  const m=new URL(req.url).pathname.match(/^\/stores\/(\d{3})\/(catalog|history|replace|restore)$/);
  if(!m)return fail('指定されたURLはありません',404);
  const [,store,action]=m,db=env.PRICE_DB;
  try{
    if(req.method==='GET'&&action==='catalog'){
      const r=await db.prepare('SELECT revision, created_at, payload FROM catalog_versions WHERE store=? ORDER BY revision DESC LIMIT 1').bind(store).first();
      if(!r)return fail('店舗リスト未登録',404);
      return new Response('{"revision":'+r.revision+',"updatedAt":'+JSON.stringify(r.created_at)+',"products":'+r.payload+'}',{headers});
    }
    if(!await authorized(req,env,store))return fail('管理者認証が必要です',401);
    if(req.method==='GET'&&action==='history'){
      const r=await db.prepare('SELECT revision,created_at,item_count FROM catalog_versions WHERE store=? ORDER BY revision DESC LIMIT 6').bind(store).all();
      return send({history:r.results});
    }
    if(req.method!=='POST'||!['replace','restore'].includes(action))return fail('不正な操作',405);
    if(Number(req.headers.get('Content-Length'))>MAX*2)return fail('データが大きすぎます',413);
    let body;try{const raw=await req.text();if(bytes(raw)>MAX*2)return fail('データが大きすぎます',413);body=JSON.parse(raw);}catch{return fail('データ形式が不正です');}
    if(!Number.isSafeInteger(body?.expectedRevision)||body.expectedRevision<0)return fail('更新前の履歴を確認してください');
    const current=await latest(db,store), expected=current?.revision||0;
    if(body.expectedRevision!==expected)return fail('別の更新があります。履歴を再取得してください',409);
    let payload,count;
    if(action==='replace'){try{payload=validateRows(body.rows);count=body.rows.length;}catch(e){return fail(e.message);}}
    else{
      if(!Number.isSafeInteger(body.revision))return fail('復元番号が不正です');
      const old=await db.prepare('SELECT payload,item_count FROM catalog_versions WHERE store=? AND revision=?').bind(store,body.revision).first();
      if(!old)return fail('復元データがありません',404);payload=old.payload;count=old.item_count;
    }
    // UNIQUE(store,revision) prevents two concurrent writers replacing the same revision.
    const revision=expected+1;
    try{await db.batch([
      db.prepare('INSERT INTO catalog_versions (store,revision,created_at,item_count,payload) VALUES (?,?,?,?,?)').bind(store,revision,new Date().toISOString(),count,payload),
      db.prepare('DELETE FROM catalog_versions WHERE store=? AND revision < ?').bind(store,Math.max(1,revision-5))
    ]);}catch(e){const now=await latest(db,store);if(now?.revision!==expected)return fail('別の更新があります。履歴を再取得してください',409);throw e;}
    return send({revision,count});
  }catch(e){return fail('サーバー処理に失敗しました。再試行してください',503);}
}};
