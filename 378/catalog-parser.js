'use strict';
function parseProductList(text) {
  const normalized = String(text).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
  const result = Object.create(null);
  const errors = [];
  let count = 0;
  const lines=normalized.split('\n');
  for(let i=0;i<lines.length;i++){
    if(!lines[i].trim())continue;
    const cols=lines[i].split('\t').map(s=>s.trim());
    if(cols.length===3 && count===0 && i===lines.findIndex(s=>s.trim()) && /^(POS(?:コード)?|品番)$/i.test(cols[0]) && cols[1]==='商品名' && /^(価格|税込価格)$/.test(cols[2]))continue;
    if(cols.length!==3){errors.push(`${i+1}行目: POSコード・商品名・価格の3列が必要です`);continue;}
    const pos=cols[0].normalize('NFKC'),name=cols[1],p=cols[2].normalize('NFKC').replace(/^¥\s*/,'').replace(/\s*円$/,'').trim();
    if(!/^\d{13}$/.test(pos)||!name||!(/^\d+$/.test(p)||/^\d{1,3}(,\d{3})+$/.test(p))||!Number.isSafeInteger(Number(p.replace(/,/g,'')))||Number(p.replace(/,/g,''))>99999999){errors.push(`${i+1}行目: POS・商品名・価格を確認してください`);continue;}
    if(Object.hasOwn(result,pos)){errors.push(`${i+1}行目: POS ${pos} が重複しています`);continue;}
    result[pos]={name,price:Number(p.replace(/,/g,''))};count++;
  }
  return {products:result,count,errors};
}
