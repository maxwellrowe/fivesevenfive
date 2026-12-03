const vm=require('node:vm');
const {readFileSync}=require('node:fs');
const assert=require('node:assert/strict');
function boot(saved,matches){
 const storage=new Map(saved?[['haiku-theme',saved]]:[]);
 const select={addEventListener(type,fn){this[type]=fn}};
 const media={matches,addEventListener(type,fn){this[type]=fn}};
 const meta={};const document={documentElement:{dataset:{}},querySelector:s=>s==='#theme-select'?select:meta,addEventListener(type,fn){this[type]=fn}};
 vm.runInNewContext(readFileSync('theme.js','utf8'),{window:{matchMedia:()=>media},document,localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}});
 document.DOMContentLoaded();return {document,select,media,storage,meta};
}
let app=boot(null,true);
assert.equal(app.document.documentElement.dataset.bsTheme,'dark');
app.media.matches=false;app.media.change();
assert.equal(app.document.documentElement.dataset.bsTheme,'light');
app.select.change({target:{value:'dark'}});
assert.equal(app.storage.get('haiku-theme'),'dark');
assert.equal(app.meta.content,'#14251c');
app.media.change();assert.equal(app.document.documentElement.dataset.bsTheme,'dark');
app=boot('light',true);assert.equal(app.select.value,'light');
assert.equal(app.document.documentElement.dataset.bsTheme,'light');
app.select.change({target:{value:'system'}});assert.equal(app.document.documentElement.dataset.bsTheme,'dark');
assert.equal(app.storage.get('haiku-theme'),'system');
app=boot('unknown',false);assert.equal(app.select.value,'system');
console.log('Passed: system theme, live system changes, manual overrides, saved preferences, metadata, invalid-value fallback.');
