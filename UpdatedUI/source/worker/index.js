/* Private, user-scoped saved workspaces. This is not a live reservation API. */
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json','cache-control':'private, no-store','x-content-type-options':'nosniff'}});
export async function workspaceApi(request,env){
 const url=new URL(request.url),id=request.headers.get('oai-authenticated-user-id');
 if(url.pathname==='/api/session')return json({authenticated:!!id});
 if(!id)return json({error:'Sign in to save or load your private workspace.'},401);
 if(url.pathname!=='/api/workspace')return json({error:'Not found'},404);
 if(!env.DB)return json({error:'Saved workspaces are temporarily unavailable.'},503);
 try{
  if(request.method==='GET'){const row=await env.DB.prepare('SELECT payload, revision, updated_at FROM workspaces WHERE owner_id = ?').bind(id).first();return json(row?{snapshot:JSON.parse(row.payload),revision:row.revision,updatedAt:row.updated_at}:{snapshot:null,revision:0})}
  if(request.method!=='PUT')return json({error:'Method not allowed'},405);
  if(request.headers.get('origin')!==url.origin||request.headers.get('sec-fetch-site')==='cross-site')return json({error:'This request must originate from your workspace.'},403);
  if(!request.headers.get('content-type')?.startsWith('application/json'))return json({error:'JSON required'},415);
  if(Number(request.headers.get('content-length')||0)>1000000)return json({error:'Workspace exceeds the save limit.'},413);
  const raw=await request.text();if(raw.length>1000000)return json({error:'Workspace exceeds the save limit.'},413);
  let data;try{data=JSON.parse(raw)}catch{return json({error:'Invalid workspace data.'},400)}
  if(!Number.isSafeInteger(data.revision)||data.revision<0||!validSnapshot(data.snapshot))return json({error:'Invalid workspace structure.'},400);
  const payload=JSON.stringify(data.snapshot),now=new Date().toISOString();let result;
  if(data.revision===0)result=await env.DB.prepare('INSERT INTO workspaces (owner_id, payload, revision, updated_at) VALUES (?, ?, 1, ?) ON CONFLICT(owner_id) DO NOTHING').bind(id,payload,now).run();
  else result=await env.DB.prepare('UPDATE workspaces SET payload = ?, revision = revision + 1, updated_at = ? WHERE owner_id = ? AND revision = ?').bind(payload,now,id,data.revision).run();
  if(!result.meta.changes)return json({error:'A newer workspace was saved in another tab. Load it before saving again. Your current changes have not been overwritten.'},409);
  return json({revision:data.revision+1,updatedAt:now});
 }catch(error){console.error('Workspace storage failed',error?.message);return json({error:'Unable to save or load right now. Your current changes remain on screen.'},503)}
}
function validSnapshot(s){if(!s||s.schema!==1||typeof s!=='object')return false;for(const key of ['bookings','yachts','experiences','crewMembers','resources','docTemplates'])if(!Array.isArray(s[key])||s[key].length>1000)return false;if(!s.demo||!s.product||typeof s.demo!=='object'||typeof s.product!=='object')return false;return s.yachts.every(y=>typeof y.name==='string'&&Number.isInteger(y.capacity)&&y.capacity>0&&y.capacity<=10000)&&s.bookings.every(b=>typeof b.id==='string'&&typeof b.name==='string'&&Number.isInteger(b.guests)&&b.guests>0&&Number.isFinite(b.amount)&&b.amount>=0&&Number.isFinite(b.paid)&&b.paid>=0)}
