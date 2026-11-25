const fs=require('fs'),vm=require('vm'),assert=require('assert');
class Element{constructor(){this._html='';this.value='';this.style={setProperty(){}};this.classList={toggle(){},remove(){},contains(){return false}};this.elements={namedItem(){return new Element()}};this.open=false;this.checked=true;this.files=[]}set innerHTML(v){this._html=String(v)}get innerHTML(){return this._html}insertAdjacentHTML(pos,v){this._html+=v}querySelector(){return new Element()}querySelectorAll(){return []}reportValidity(){return true}showModal(){this.open=true}close(){this.open=false}appendChild(){}click(){}setAttribute(){}addEventListener(){}}
const els=new Map(),get=k=>{if(!els.has(k))els.set(k,new Element());return els.get(k)};const document={getElementById:get,querySelector:get,querySelectorAll:()=>[],createElement:()=>new Element(),body:new Element(),documentElement:new Element()};const context={console,document,location:{hash:''},setTimeout:()=>1,clearTimeout(){},setInterval:()=>1,URL,Blob,FormData:class{constructor(){return new Map()}},Intl,Date,AbortController,window:{addEventListener(){},removeEventListener(){},print(){}}};vm.createContext(context);for(const name of ['app.js','admin.js','surfaces.js','premium.js','unified.js','experiential.js','workspace.js','domain.js','builders.js','media.js','launch-readiness.js','saved-workspace.js','reports.js','operator.js','yachts.js','widget-details.js','agent.js'])vm.runInContext(fs.readFileSync(require('path').join(__dirname,'../dist',name),'utf8'),context,{filename:name});const run=s=>{const result=vm.runInContext(s,context);for(const [,el] of els)for(const match of el.innerHTML.matchAll(/\bon(?:click|change|input|keydown)="([^"]*)"/g)){const code=match[1].replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>');new vm.Script('(function(event){'+code+'})')}return result};

run("checkout.yacht=0;checkout.experience=0");
assert(run("checkoutSummary().includes('View yacht photos &amp; details')"));
const before=run('JSON.stringify(checkout)');
run("product.media[0]=[{src:'first.jpg',alt:'First'},{src:'second.jpg',alt:'Second',hero:true}];demo.edits['yacht-0-Specifications']={description:'Unique yacht description',guidelines:'Bring a jacket',pets:'By approval'};yachts[0].amenities=[{name:'Swim platform',quantity:1,note:'Ask crew'}]");
assert.equal(run('widgetYachtPhotos(0)[0].src'),'second.jpg');
run('openWidgetYacht(0)');
assert(get('widget-yacht-dialog').innerHTML.includes('Unique yacht description'));
assert(get('widget-yacht-dialog').innerHTML.includes('Bring a jacket'));
assert(get('widget-yacht-dialog').innerHTML.includes('Swim platform'));
run('widgetYachtPhoto(1)');assert.equal(get('widget-yacht-dialog')._index,1);
run('widgetYachtPhoto(1)');assert.equal(get('widget-yacht-dialog')._index,0);
assert.equal(run('JSON.stringify(checkout)'),before);
run('product.media[1]=[]');assert(run('widgetYachtPhotos(1).every(p=>p.representative)'));
assert(run("yachtSpecFields(0).includes('Guest guidelines')"));
console.log('PASS: selected yacht data, gallery order/navigation, sample labels and checkout preservation (DOM simulation).');
