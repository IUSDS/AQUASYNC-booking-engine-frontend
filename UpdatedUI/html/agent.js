if(document.modelContext?.registerTool){
 const lifecycle=new AbortController();
 Promise.resolve(document.modelContext.registerTool({name:'navigate_aquasync',description:'Open a section of the AquaSync sample-data UI.',inputSchema:{type:'object',properties:{section:{type:'string',enum:['dashboard','calendar','bookings','daysheet','fleet','crew','payments']}},required:['section'],additionalProperties:false},annotations:{readOnlyHint:false},execute(input){if(!input||!navs.some(n=>n[0]===input.section))throw new Error('Unknown section');location.hash=input.section;render();return {section:view,sampleData:true}}},{signal:lifecycle.signal})).catch(()=>{});
 window.addEventListener('pagehide',()=>lifecycle.abort(),{once:true});
}
