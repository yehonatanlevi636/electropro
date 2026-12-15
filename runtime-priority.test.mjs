// Run with ELECTROPRO_RUNTIME pointing to the authorized private runtime file. Never commit that file.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';import vm from 'node:vm';import {webcrypto} from 'node:crypto';
import {adaptEngineeringRoutes} from './engineering-routes.mjs';
const path=process.env.ELECTROPRO_RUNTIME;
test('protected runtime project lifecycle, persistence and unchanged calculation prefix',{skip:!path},()=>{
 const original=fs.readFileSync(path,'utf8'),source=adaptEngineeringRoutes(original);
 assert.notEqual(source,original);assert.ok(source.includes('ep-project-confirm-delete'));
 // Pure calculation portion is byte-for-byte identical.
 const boundary='// projects.mjs';assert.equal(source.split(boundary)[0],original.split(boundary)[0]);
 const handlers={},events={},storage=new Map();let writeFails=false;
 const make=()=>({innerHTML:'',textContent:'',value:'',dataset:{},hidden:false,open:false,setAttribute(){},querySelector:()=>null,querySelectorAll:()=>[],insertAdjacentHTML(_,s){this.innerHTML+=s;},addEventListener(){},focus(){},showModal(){this.open=true},close(){this.open=false}});
 const nodes=new Map();const node=id=>{if(!nodes.has(id))nodes.set(id,make());return nodes.get(id)};
 const context=vm.createContext({console,crypto:webcrypto,localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>{if(writeFails)throw Error('quota');storage.set(k,v)}},
 document:{querySelector:node,querySelectorAll:()=>[],documentElement:{dataset:{}},addEventListener:(e,fn)=>handlers[e]=fn},
 location:{hash:'#voltage'},navigator:{onLine:true},matchMedia:()=>({matches:false}),addEventListener:(e,fn)=>events[e]=fn,
 setTimeout:()=>1,clearTimeout(){},scrollTo(){},structuredClone,URL,Blob,electroProWorkspace:{id:'fixture-user',migrateLocal:false}});
 vm.runInContext(source,context);
 assert.equal(context.state.projects.length,1);assert.equal(context.state.trash,undefined);
 const first=context.state.projects[0],second=context.newProject('QA');
 assert.equal(context.epCommitProjectChange({...context.state,projects:[first,second],active:second.id}),true);
 assert.equal(context.location.hash,'#voltage');assert.equal(context.state.active,second.id);
 const action=(name,id)=>handlers.click({target:{closest:()=>({dataset:{action:name,id}})}});
 action('ep-project-delete');assert.equal(context.dialog.open,true);assert.equal(context.state.projects.length,2);
 action('ep-project-manage');assert.equal(context.state.projects.length,2);
 action('ep-project-delete');action('ep-project-confirm-delete');assert.equal(context.state.projects.length,1);
 assert.equal(context.state.trash[0].project.id,second.id);assert.equal(context.state.active,first.id);
 const restored=context.restore();assert.equal(restored.trash.length,1);assert.equal(restored.trash[0].project.id,second.id);
 action('ep-project-restore',second.id);assert.equal(context.state.projects.length,2);
 assert.equal(context.state.trash.length,0);
 writeFails=true;const before=context.state;action('ep-project-delete');action('ep-project-confirm-delete');assert.equal(context.state,before);writeFails=false;
 context.state.active=second.id;action('ep-project-delete');action('ep-project-confirm-delete');
 action('ep-project-delete');action('ep-project-confirm-delete');assert.equal(context.state.projects.length,1);assert.equal(context.state.projects[0].circuits.length,0);
 assert.equal(context.state.trash.length,2);
 assert.ok(context.restore().trash.length===2);
});
