import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import { workspaceApi } from '../worker/index.js';
const sqlite=new DatabaseSync(':memory:');sqlite.exec(fs.readFileSync(new URL('../drizzle/0000_material_swordsman.sql',import.meta.url),'utf8'));
const env={DB:{prepare(sql){
 return {bind(...args){
  return {
   async first(){return sqlite.prepare(sql).get(...args)},
   async run(){const r=sqlite.prepare(sql).run(...args);return {meta:{changes:Number(r.changes)}}}
  };
 }};
}}};
const snapshot={schema:1,bookings:[],yachts:[],experiences:[],crewMembers:[],resources:[],docTemplates:[],demo:{company:'Private A'},product:{}};
function request(user,method='GET',body,origin='https://test.site'){return new Request('https://test.site/api/workspace',{method,headers:{...(user?{'oai-authenticated-user-id':user}:{}),'content-type':'application/json',origin},...(body?{body:JSON.stringify(body)}:{})})}
test('anonymous users cannot read or modify saved workspaces',async()=>{assert.equal((await workspaceApi(request(null),env)).status,401);assert.equal((await workspaceApi(request(null,'PUT',{snapshot,revision:0}),env)).status,401)});
test('a workspace is isolated by authenticated user and protected against stale updates',async()=>{let r=await workspaceApi(request('a','PUT',{snapshot,revision:0}),env);assert.equal(r.status,200);assert.equal((await r.json()).revision,1);r=await workspaceApi(request('b'),env);assert.equal((await r.json()).snapshot,null);r=await workspaceApi(request('a'),env);assert.equal((await r.json()).snapshot.demo.company,'Private A');assert.equal((await workspaceApi(request('a','PUT',{snapshot,revision:0}),env)).status,409);assert.equal((await workspaceApi(request('a','PUT',{snapshot,revision:1}),env)).status,200);assert.equal((await workspaceApi(request('a','PUT',{snapshot,revision:1}),env)).status,409)});
test('cross-origin writes and invalid structures are rejected',async()=>{assert.equal((await workspaceApi(request('b','PUT',{snapshot,revision:0},'https://evil.test'),env)).status,403);assert.equal((await workspaceApi(request('b','PUT',{snapshot:{},revision:0}),env)).status,400)});
test('database unavailability returns a recoverable error',async()=>{assert.equal((await workspaceApi(request('a'),{})).status,503)});
