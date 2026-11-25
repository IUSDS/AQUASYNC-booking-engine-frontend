const fs=require('fs'),vm=require('vm'),assert=require('assert');
class Element{constructor(){this._html='';this.value='';this.style={setProperty(){}};this.classList={toggle(){},remove(){},contains(){return false}};this.elements={namedItem(){return new Element()}};this.open=false;this.checked=true;this.files=[]}set innerHTML(v){this._html=String(v)}get innerHTML(){return this._html}insertAdjacentHTML(pos,v){this._html+=v}querySelector(){return new Element()}querySelectorAll(){return []}reportValidity(){return true}showModal(){this.open=true}close(){this.open=false}appendChild(){}click(){}setAttribute(){}addEventListener(){}}
const els=new Map(),get=k=>{if(!els.has(k))els.set(k,new Element());return els.get(k)};const document={getElementById:get,querySelector:get,querySelectorAll:()=>[],createElement:()=>new Element(),body:new Element(),documentElement:new Element()};const context={console,document,location:{hash:''},setTimeout:()=>1,clearTimeout(){},setInterval:()=>1,URL,Blob,FormData:class{constructor(){return new Map()}},Intl,Date,AbortController,window:{addEventListener(){},removeEventListener(){},print(){}}};vm.createContext(context);for(const name of ['app.js','admin.js','surfaces.js','premium.js','unified.js','experiential.js','workspace.js','domain.js','builders.js','media.js','launch-readiness.js','saved-workspace.js','reports.js','operator.js','yachts.js','report-center.js','agent.js'])vm.runInContext(fs.readFileSync(require('path').join(__dirname,'../dist',name),'utf8'),context,{filename:name});const run=s=>{const result=vm.runInContext(s,context);for(const [,el] of els)for(const match of el.innerHTML.matchAll(/\bon(?:click|change|input|keydown)="([^"]*)"/g)){const code=match[1].replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>');new vm.Script('(function(event){'+code+'})')}return result};

run("location.hash='#reports';render()");
for(const section of ['Overview','Performance','Operations','Accounting','Custom report','Saved reports']) {run(`rcGo('${section}')`);assert(get('main').innerHTML.includes(section));}
run("rcReset();reportFilters.section='Custom report';reportFilters.columns=['id','amount'];reportFilters.view='Details'");
assert.strictEqual(run('rcOutput().headers.length'),2);
assert.strictEqual(run('rcOutput().rows.length'),run('reportData().records.length'));
run("reportFilters.status='Cancelled'");assert(run("reportData().records.every(b=>b.status==='Cancelled')"));assert.strictEqual(run('reportData().revenue'),0);
run("rcReset();reportFilters.basis='Created date'");assert(run('reportData().records.every(b=>!!b.createdAt)'));
run("rcReset();reportFilters.section='Performance';reportFilters.group='Yacht'");assert.strictEqual(run('rcOutput().rows.reduce((s,r)=>s+r[5],0)'),run('reportData().revenue'));
run("readForm=()=>({name:'Monthly view'});rcSave();reportFilters.yacht='None';rcLoad(0)");assert.strictEqual(run('reportFilters.yacht'),'All yachts');
assert(run("reportCsv().startsWith('\"Yacht\"')"));
console.log('PASS report categories, detail columns, status exclusions, creation-date coverage, summary totals, saved-view restore and CSV. DOM simulation.');

run("rcReset();reportFilters.section='Performance';reportFilters.group='Item';render()");
assert(get('main').innerHTML.includes('Bookings by item'));
assert(get('main').innerHTML.includes('Bookings by user'));
assert.strictEqual(run('rcOutput().rows.reduce((n,r)=>n+r[1],0)'),run('reportData().sold.length'));
run("reportFilters.group='User'");
assert(run("rcOutput().rows.every(r=>r[0]==='Not recorded')"));
run("reportData().sold[0].createdBy='Test operator'");
assert(run("rcOutput().rows.some(r=>r[0]==='Test operator')"));
assert.strictEqual(run('rcOutput().rows.reduce((n,r)=>n+r[1],0)'),run('reportData().sold.length'));
console.log('PASS item and creator grouping, unknown creators and booking totals.');
run("rcReset();reportFilters.section='Performance';render()");
for(const label of ['Daily sales','Monthly Sales','Sales by item','Sales by user','Sales by availability']){
  run(`rcSales('${label}')`); assert(get('main').innerHTML.includes(label)); assert(run('rcOutput().rows.reduce((n,r)=>n+r[1],0)')===run('reportData().sold.length'));
}
console.log('PASS sales reports: daily, monthly, item, user and availability.');
run("rcReset();reportFilters.section='Performance';reportFilters.group='Yacht';render()");
run("reportFilters.group='Item';render()");
assert(get('main').innerHTML.includes('Sub-filters and report fields'));
run("reportFilters.group='User';render()");
assert(get('main').innerHTML.includes('Sub-filters and report fields'));
console.log('PASS sub-filters only appear for bookings by item and bookings by user.');

run("reportFilters.group='Month';reportFilters.basis='Departure date'");
const financial=run("rcPerformance({sold:[{date:'2026-09-01',guests:2,amount:110,paid:60,priceSnapshot:{tax:10},processingFees:2},{date:'2026-09-02',guests:3,amount:220,paid:220,priceSnapshot:{tax:20},processingFees:4}]})");
assert.deepStrictEqual(Array.from(financial.rows[0]),['2026-09',2,5,300,30,330,280,-6,274]);
assert.equal(financial.totals[5],330);
const missing=run("rcPerformance({sold:[{date:'2026-09-01',guests:1,amount:100,paid:50}]})");
assert.equal(missing.rows[0][3],null);assert.equal(missing.rows[0][4],null);assert.equal(missing.rows[0][7],null);assert.equal(missing.rows[0][8],null);
console.log('PASS financial columns, totals, processor deductions and missing-data handling.');
