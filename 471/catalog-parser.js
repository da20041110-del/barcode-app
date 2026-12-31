'use strict';
function parseProductList(text) {
  const normalized=String(text).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
  const result=Object.create(null), errors=[];
  const lines=normalized.split('\n');
  if(lines[0]!=='POSコード\t商品名\t元上代\tセール価格\tOFF率')return {products:result,count:0,errors:['セールリストの形式を確認してください']};
  let count=0;
  const int=(x)=>/^\d+$/.test(x)&&Number.isSafeInteger(Number(x))?Number(x):NaN;
  for(let i=1;i<lines.length;i++){
    if(!lines[i].trim())continue;
    const c=lines[i].split('\t').map(x=>x.trim());
    if(c.length!==5){errors.push(i+1+'行目: 5列が必要です');continue}
    const [pos,name,o,s,r]=c;
    const original=o==="未確認"?null:int(o),sale=int(s),offRate=int(r);
    if(!/^\d{13}$/.test(pos)||!name||![sale,offRate].every(Number.isSafeInteger)||sale<1||sale>99999999||offRate<0||offRate>=100||
      (original===null?offRate===0:(!Number.isSafeInteger(original)||original>99999999||sale>original||(sale===original)!==(offRate===0)))){
      errors.push(i+1+'行目: POS・商品名・価格・OFF率を確認してください');continue;
    }
    if(Object.hasOwn(result,pos)){errors.push(i+1+'行目: POS重複');continue}
    result[pos]={name,original,sale,offRate};count++;
  }
  return {products:result,count,errors};
}
