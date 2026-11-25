/* Yacht information stays independent of checkout state. */
function widgetYachtPhotos(i){
 const saved=yachtMediaRows(i);
 const rows=saved.length?saved:[yachtVisual(i),visualLibrary[2],visualLibrary[5]].map(m=>({...m,representative:true}));
 return rows.filter((m,n,a)=>m.src&&a.findIndex(p=>p.src===m.src)===n).slice().sort((a,b)=>Number(!!b.hero)-Number(!!a.hero));
}
const widgetBaseSummary=checkoutSummary;
checkoutSummary=function(){
 const i=checkout.yacht,y=yachts[i],photos=widgetYachtPhotos(i),m=photos[0];
 const hero=`<div class="wy-preview"><button type="button" class="wy-cover" onclick="openWidgetYacht(${i})" aria-label="View photos and details of ${E(y.name)}"><img src="${E(m.src)}" alt="${E(m.alt||m.label||y.name)}"><span>${photos.length} photos · Explore yacht</span></button><button type="button" class="btn wy-open" onclick="openWidgetYacht(${i})">View yacht photos &amp; details ${icon('arrow')}</button><p class="wy-hint">Description, features &amp; guest guidelines</p></div>`;
 return widgetBaseSummary().replace(/<div class="summary-photo">[\s\S]*?<\/div>/,hero);
};
function openWidgetYacht(i){
 if(!yachts[i])return;
 const y=yachts[i],s=opYachtConfig(i,'Specifications'),photos=widgetYachtPhotos(i);
 let dialog=document.getElementById('widget-yacht-dialog');
 if(!dialog){dialog=document.createElement('dialog');dialog.id='widget-yacht-dialog';dialog.className='wy-dialog';document.body.appendChild(dialog);dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});}
 const facts=[['Yacht type',y.type],['Guests',y.capacityConfigured===false?'Confirm with operator':'Up to '+y.capacity],['Home marina',y.location],['Length',s.length?s.length+' ft':''],['Cabins',s.cabins],['Bathrooms',s.heads],['Builder / model',[s.builder,s.model].filter(Boolean).join(' ')]];
 const rules=[['Fuel',s.fuel],['Pets',s.pets],['Smoking',s.smoking],['Accessibility',s.accessibility]].filter(([,v])=>v!==undefined&&v!=='');
 dialog.innerHTML=`<header class="wy-header"><div><p class="eyebrow">EXPLORE YOUR YACHT</p><h2 id="wy-title">${E(y.name)}</h2><p>${E(y.location)}</p></div><button type="button" class="icon-button" aria-label="Close yacht details" onclick="document.getElementById('widget-yacht-dialog').close()">${icon('close')}</button></header><div class="wy-content"><section aria-label="Yacht photo gallery"><div class="wy-stage"><img id="wy-photo" alt=""><button type="button" class="wy-prev" aria-label="Previous photo" onclick="widgetYachtPhoto(-1)">‹</button><button type="button" class="wy-next" aria-label="Next photo" onclick="widgetYachtPhoto(1)">›</button></div><p id="wy-caption" class="wy-caption" aria-live="polite"></p><div class="wy-thumbs">${photos.map((p,n)=>`<button type="button" aria-label="View photo ${n+1}: ${E(p.caption||p.label||y.name)}" onclick="widgetYachtPhoto(0,${n})"><img src="${E(p.src)}" alt="" loading="lazy"></button>`).join('')}</div></section><section class="wy-about"><h3>About ${E(y.name)}</h3><p class="wy-copy">${E(s.description||y.description||'A '+y.type+' based in '+y.location+'. Explore the yacht specifications and amenities below, or contact the operator for more details.')}</p><dl class="wy-facts">${facts.filter(([,v])=>v!==undefined&&v!=='').map(([k,v])=>`<div><dt>${E(k)}</dt><dd>${E(v)}</dd></div>`).join('')}</dl><details open><summary>Features &amp; amenities</summary>${y.amenities?.length?`<ul class="wy-features">${y.amenities.map(a=>`<li><strong>${E(a.name)}</strong>${a.quantity?' · '+E(a.quantity):''}${a.note?'<p>'+E(a.note)+'</p>':''}</li>`).join('')}</ul>`:'<p>The operator has not added amenities for this yacht yet. Please confirm any must-have features before booking.</p>'}</details><details open><summary>Guest guidelines</summary>${s.guidelines?`<p class="wy-copy">${E(s.guidelines)}</p>`:''}${rules.length?`<dl class="wy-rules">${rules.map(([k,v])=>`<div><dt>${E(k)}</dt><dd>${E(v)}</dd></div>`).join('')}</dl>`:''}${!s.guidelines&&!rules.length?'<p>Yacht-specific guidelines have not been supplied. Please confirm boarding requirements, accessibility and onboard rules with the operator.</p>':''}</details></section></div><footer class="wy-footer"><span>Your booking selections are kept.</span><button type="button" class="btn primary" onclick="document.getElementById('widget-yacht-dialog').close()">Back to booking</button></footer>`;
 dialog.setAttribute('aria-labelledby','wy-title');dialog._photos=photos;dialog._index=0;
 dialog.onkeydown=e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();widgetYachtPhoto(e.key==='ArrowLeft'?-1:1)}};
 widgetYachtPhoto(0,0);dialog.showModal();
}
function widgetYachtPhoto(delta,index){
 const d=document.getElementById('widget-yacht-dialog');if(!d?._photos?.length)return;
 d._index=index===undefined?(d._index+delta+d._photos.length)%d._photos.length:index;
 const p=d._photos[d._index],img=d.querySelector('#wy-photo');img.src=p.src;img.alt=p.alt||p.label||'Yacht photo';
 d.querySelector('#wy-caption').textContent=(d._index+1)+' / '+d._photos.length+' · '+(p.caption||p.label||'Yacht photo')+(p.representative?' — Representative imagery; not the actual yacht.':'');
 d.querySelectorAll('.wy-thumbs button').forEach((b,n)=>b.setAttribute('aria-pressed',String(n===d._index)));
 d.querySelectorAll('.wy-prev,.wy-next').forEach(b=>b.hidden=d._photos.length<2);
}
const widgetBaseSpecFields=yachtSpecFields;
yachtSpecFields=function(i){const s=opYachtConfig(i,'Specifications');return widgetBaseSpecFields(i)+`<fieldset class="yacht-fieldset"><legend>Guest-facing yacht information</legend><p class="op-form-help">Shown in the booking widget’s yacht details.</p>${field('description','Yacht description',s.description||'','textarea')}${field('guidelines','Guest guidelines',s.guidelines||'','textarea')}</fieldset>`};

render();
