import fs from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const actual=fs.readFileSync(new URL('./products.tsv',import.meta.url),'utf8');
// A stable offline fixture: it must keep testing the UI after future list replacements.
const text='POSコード\t商品名\t元上代\tセール価格\tOFF率\n1101010047098\t例A\t800\t560\t30\n1101020052174\t例B\t4980\t3980\t20\n1101040041738\t例C\t2400\t2400\t0\n1102010065716\t例D\t未確認\t3150\t30\n';
const parser=fs.readFileSync(new URL('./catalog-parser.js',import.meta.url),'utf8');
const html=fs.readFileSync(new URL('./index.html',import.meta.url),'utf8');
const d=vm.runInNewContext(parser+';parseProductList')(text);
assert.equal(d.count,4);assert.equal(d.errors.length,0);
const current=vm.runInNewContext(parser+';parseProductList')(actual);assert(current.count>0);assert.equal(current.errors.length,0);
assert.equal(d.products['1101010047098'].original,800);
assert.equal(d.products['1101010047098'].sale,560);
assert.equal(d.products['1101010047098'].offRate,30);
assert.equal(Object.values(d.products).filter(x=>x.offRate===0).length,1);
const parse=vm.runInNewContext(parser+';parseProductList');
assert(parse(text+'1101010047098\t重複\t800\t560\t30\n').errors.length);
assert(parse('POSコード\t商品名\t税込価格\n1101010047098\t商品\t560').errors.length);
assert(parse('POSコード\t商品名\t元上代\tセール価格\tOFF率\n1101010047098\t無効\t800\t850\t30\n').errors.length);
assert.equal(d.products['1102010065716'].original,null);
assert(parse(text+'1102010065717\t無効\t未確認\t3150\t0\n').errors.length);
assert(parse(text+'1102010065717\t無効\t\t3150\t30\n').errors.length);
class El {
 constructor(){this.children=[];this._text='';this.className='';this.events={};this.classList={add(){},remove(){},toggle(){},contains:()=>false};this.style={setProperty(){}};this.value=''}
 set textContent(t){this.children=[];this._text=String(t)}
 get textContent(){return this._text+this.children.map(x=>x.textContent).join('')}
 set innerHTML(t){this.textContent=t.replace(/<[^>]*>/g,'')}
 append(...x){this.children.push(...x)}
 replaceChildren(...x){this.textContent='';this.append(...x)}
 addEventListener(n,fn){this.events[n]=fn}
 pause(){} focus(){} scrollIntoView(){}
}
const elements=new Map(),id=x=>{if(!elements.has(x))elements.set(x,new El);return elements.get(x)};
let fail=false,online=true;
const doc={getElementById:id,createElement:()=>new El,body:new El,querySelectorAll:()=>[],addEventListener(){},hidden:false};
const ctx=vm.createContext({document:doc,navigator:{get onLine(){return online}},window:{addEventListener(){}},addEventListener(){},requestAnimationFrame:fn=>fn(),setTimeout,clearTimeout,AbortController,console,fetch:async()=>({ok:!fail,text:async()=>text})});
vm.runInContext(parser,ctx);
for(const m of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g))if(m[1].trim())vm.runInContext(m[1],ctx);
await vm.runInContext('loadCatalog()',ctx);
assert.match(id('catalogNotice').textContent,/4件/);
const lookup=(pos)=>{id('manualBarcode').value=pos;id('manualSearchBtn').events.click();return id('manualResult').textContent};
for(const token of ['元上代（税込）','800円','セール価格（税込）','560円','OFF率','30%'])assert(lookup('1101010047098').includes(token),token);
assert.match(lookup('1101020052174'),/3,980円/);
assert.match(lookup('1101020052174'),/20%/);
assert.match(lookup('1101040041738'),/セール除外品（OFF率0%）/);
for(const token of ['元上代（税込）','未確認','3,150円','30%'])assert(lookup('1102010065716').includes(token),token);
assert.doesNotMatch(lookup('1102010065716'),/セール除外品/);
assert.match(lookup('9999999999999'),/セール除外品/);
assert.doesNotMatch(lookup('123'),/セール除外品/);
assert.match(lookup('123'),/13桁/);
id('clearBtn').events.click();assert.equal(id('manualBarcode').value,'');
vm.runInContext('displayProduct("1101010047098",scanResult)',ctx);assert.match(id('scanResult').textContent,/560円/);
vm.runInContext('displayProduct("9999999999999",scanResult)',ctx);assert.match(id('scanResult').textContent,/セール除外品/);
fail=true;await vm.runInContext('loadCatalog()',ctx);
assert.doesNotMatch(lookup('9999999999999'),/セール除外品/);
assert.match(lookup('9999999999999'),/最新価格を確認できません/);
fail=false;online=false;await vm.runInContext('loadCatalog()',ctx);
assert.doesNotMatch(lookup('9999999999999'),/セール除外品/);
online=true;await vm.runInContext('loadCatalog()',ctx);
assert.match(lookup('1101010047098'),/560円/);
assert.match(html,/grid-template-columns:minmax\(0,1fr\) minmax\(0,1fr\)/);
console.log('PASS: '+current.count+' current records, 0 errors, exact original/sale/declared rate, 0%, missing POS, invalid input, duplicate/schema rejection, clear, both result panels, no false exclusion on failed/offline fetch, reload.');
