const fs=require('fs'),vm=require('vm'),assert=require('assert');
class Element{constructor(){this._html='';this.value='';this.style={setProperty(){}};this.classList={toggle(){},remove(){},contains(){return false}};this.elements={namedItem(){return new Element()}};this.open=false;this.checked=true;this.files=[]}set innerHTML(v){this._html=String(v)}get innerHTML(){return this._html}insertAdjacentHTML(pos,v){this._html+=v}querySelector(){return new Element()}querySelectorAll(){return []}reportValidity(){return true}showModal(){this.open=true}close(){this.open=false}appendChild(){}click(){}}
const els=new Map(),get=k=>{if(!els.has(k))els.set(k,new Element());return els.get(k)};const document={getElementById:get,querySelector:get,querySelectorAll:()=>[],createElement:()=>new Element(),body:new Element(),documentElement:new Element()};const context={console,document,location:{hash:''},setTimeout:()=>1,clearTimeout(){},setInterval:()=>1,URL,Blob,FormData:class{constructor(){return new Map()}},Intl,Date,AbortController,window:{addEventListener(){},removeEventListener(){},print(){}}};vm.createContext(context);for(const name of ['app.js','admin.js','surfaces.js','premium.js','unified.js','experiential.js','workspace.js','domain.js','builders.js','media.js','launch-readiness.js','saved-workspace.js','reports.js','agent.js'])vm.runInContext(fs.readFileSync(require('path').join(__dirname,'../dist',name),'utf8'),context,{filename:name});const run=s=>{const result=vm.runInContext(s,context);for(const [,el] of els)for(const match of el.innerHTML.matchAll(/\bon(?:click|change|input|keydown)="([^"]*)"/g)){const code=match[1].replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>');new vm.Script('(function(event){'+code+'})')}return result};let count=0;
const routes=['dashboard','bookings','fleet','yacht/0','experiences','experience/0','offerings','calendar','pricing','crew','daysheet','customers','payments','documents','integrations','reports','settings','booking/AQ-1048','onboarding','states','catalog','catalog/fleet','catalog/experiences','vessel/0','offering/0/0','widget','checkout','portal','portal/Quotes','portal/Documents','portal/Profile','mytrip/AQ-1048','sign/AQ-1048','quote/AQ-1052','legal','signin','stafflogin','crewlogin','crewapp','crewapp/Offers','crewapp/Schedule','crewapp/Profile','crewtrip/AQ-1048','platform','platform/Plans','platform/Usage','platform/Support access','developer','developer/Keys & scopes','developer/Webhooks','developer/Sandbox'];
for(const route of routes){run(`location.hash='#${route}';render()`);assert(get('main').innerHTML.length>50,route);count++}
const tabs={calendar:['Timeline','Week','Month','Open slots','Maintenance','Templates'],pricing:['Rate cards','Seasons','Fees & taxes','Discounts & credits','Policies'],crew:['Assignment board','Crew roster','Certifications','Resources','Unavailability'],payments:['Ledger','Payment schedules','Refunds','Orphaned payments','Reconciliation'],integrations:['Webhooks','Delivery log','Event catalog','External intake'],settings:['Company','Branding','Domain & email','Staff & roles','API keys','Plan & modules'],yacht:['Identity','Specifications','Media','Amenities','Certificates','Crew requirements','Turnaround'],experience:['Commercial','Operational','Experience','Governance'],booking:['Overview','Guests & answers','Price & payments','Documents','Crew & resources','Timeline'],states:['Empty','Loading','Error','Permission','Offline','Success']};
for(const [key,list]of Object.entries(tabs))for(const tab of list){const route=key==='yacht'?'yacht/0':key==='experience'?'experience/0':key==='booking'?'booking/AQ-1048':key;run(`demo.tab[${JSON.stringify(key)}]=${JSON.stringify(tab)};location.hash='#${route}';render()`);count++}
for(let i=0;i<6;i++){run(`checkout.step=${i};location.hash='#checkout';render()`);count++}
run("demo.role='Finance';location.hash='#fleet';render()");assert(get('main').innerHTML.includes('Access restricted'));run("demo.role='Owner admin';checkout.step=0;checkout.guests=23;checkoutNext()");assert(run('checkout.step')===0);assert(run('checkout.error').toLowerCase().includes('insured'));
run("checkout.guests=6;checkout.step=5;checkout.holdUntil=Date.now()+100000;checkout.name='Sample Test';checkout.email='test@example.com';checkout.quoteId=null;confirmCheckout()");assert(run('bookings.at(-1).name')==='Sample Test');assert(run('bookings.at(-1).paid')>0);assert(run('checkout.step')===6);
run("demo.offline=true;demo.queue=[{type:'trip',id:'AQ-1048',status:'Completed'}];syncCrew()");assert(run('demo.queue.length')===0);assert(run("bookings.find(b=>b.id==='AQ-1048').status")==='Completed');
for(let i=0;i<3;i++){run(`selectWidgetExperience(${i})`);assert(run('widgetExperience')===i);assert(get('main').innerHTML.includes('widget-trip'));assert(get('main').innerHTML.includes('Choose departure'));}
assert(run('widgetVessels().length')===1);run('widgetYacht=0;checkout.guests=4;startCheckout(0,2,true)');assert(run('priceParts().base')===500);assert(run('checkout.source')==='Widget');
console.log('PASS:',count,'route/tab renders; widget experience selection and shared pricing; role gate; insured capacity; checkout confirmation; offline queue. DOM-simulation checks only, not browser visual QA.');

run("product.holds=[];checkout.quoteId=null;checkout.holdId=null");
assert.equal(run("availabilityCheck({yacht:0,experience:0,date:'2026-09-13',time:'10:00 AM',guests:23}).ok"),false);
assert.equal(run("availabilityCheck({yacht:2,experience:0,date:'2026-09-13',time:'10:00 AM',guests:4}).ok"),false);
run("bookings.push({id:'conflict-test',yacht:'Sea Breeze',tour:experiences[0].name,date:'2026-09-14',time:'10:00 AM',duration:240,guests:6,amount:2400,paid:0,status:'Confirmed',crew:'Emma Rodriguez'})");
assert.equal(run("availabilityCheck({yacht:1,experience:0,date:'2026-09-14',time:'1:00 PM',guests:4}).ok"),false);
assert.equal(run("availabilityCheck({yacht:1,experience:0,date:'2026-09-14',time:'2:15 PM',guests:4}).ok"),false);
assert.equal(run("availabilityCheck({yacht:1,experience:0,date:'2026-09-14',time:'2:30 PM',guests:4}).ok"),true);
assert.equal(run("refundFor({date:'2026-11-12',paid:1000}).amount"),1000);
assert.equal(run("refundFor({date:'2026-09-25',paid:1000}).amount"),500);
assert.equal(run("refundFor({date:'2026-09-13',paid:1000}).amount"),0);
assert.equal(run("refundFor({date:'2026-09-13',paid:1000},'Operator — weather').amount"),1000);
assert(run("eligibleCrew({...crewMembers[0],expiry:'2026-09-01'},{date:'2026-09-15',yacht:'Serenity',time:'10:00 AM'},'')").includes('expires'));
console.log('PASS: overlap and turnaround rules; vessel status; insured capacity; refund tiers; certificate expiry.');
run("reportFilters.from='2026-09-11';reportFilters.to='2026-09-11';reportFilters.yacht='Sea Breeze'");
assert.equal(run('reportData().records.length'),2);
assert.equal(run('reportData().revenue'),1850);
assert.equal(run('reportData().quotes.length'),1);
assert(run('reportCsv()').includes('AQ-1049'));
assert(!run('reportCsv()').includes('AQ-1048'));
for(const t of ['Overview','Revenue breakdown','Operations','Booking records'])run(`reportFilters.tab='${t}';location.hash='#reports';render()`);
run("reportFilters.from='2026-08-01';reportFilters.to='2026-08-31';reportsPage()");
assert.equal(run('reportData().records.length'),0);
assert(get('main').innerHTML.includes('No records in this date range'));
assert.equal(run('reportCsv().split("\\r\\n").length'),1);
console.log('PASS: report date/yacht filters, quote exclusion, four report views, empty state and scoped CSV.');
