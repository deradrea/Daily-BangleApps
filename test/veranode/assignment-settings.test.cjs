const test=require('node:test'),assert=require('node:assert/strict');
const core=require('../../apps/veranode/core.js'),runtime=require('../../apps/veranode/runtime.js'),wire=require('../../apps/veranode/wire.js');
const {platform,policy}=require('./helpers.cjs');
function setup(){
 const p=platform(core),n=runtime.create(p.env),o=[],info=policy();
 let peer='phone1',bond=true,encrypted=true,prompt=null,grant=false,questions=0;
 n.start();
 const src={user:info.user,scope:info.scope,mac:info.mac,assignmentId:9,deviceId:8};
 const a={...src,relayKey:src.user},rule={...info.rules[0],id:'battito_high'};
 const s=wire.create({node:n,mac:p.env.mac,clock:p.clock,encrypted:()=>encrypted,bonded:()=>bond,
 assignedPeer:()=>peer,trustedRenewal:()=>grant,chunkSize:()=>180,consent:r=>{prompt=r;if(r)questions++},send:v=>o.push(v)});
 function read(){p.clock.advance(500);const v=o.join('');o.length=0;return v?JSON.parse(v):null;}
 function call(op,extra={}){s.receive([...Buffer.from(JSON.stringify({id:'m',op,...extra})+'\n')]);return read();}
 function pair(accept=true){
  assert.equal(call('authorize',{...src,pairSettings:true}),null);
  assert.equal(prompt.purpose,'settings');prompt.decide(accept);return read();
 }
 function relay(){s.reset();assert.equal(call('authorize',a).result.authorized,true);assert.equal(call('collection_session',{seconds:300}).result.active,true);}
 const sync=(extra={})=>call('sync_settings',{...src,generation:3,rules:[rule],...extra});
 return {p,n,o,info,src,rule,s,call,pair,relay,sync,questions:()=>questions,grant:()=>{grant=true},
 change:k=>{if(k==='bond')bond=false;if(k==='peer')peer='phone2';if(k==='encryption')encrypted=false;}};
}
test('first consent links only the assigned phone; no repeated prompt or flash write on lost settings reply',()=>{
 const f=setup();assert(f.pair().ok);assert.equal(f.call('admin_status').ok,false);
 assert.equal(f.sync().result.ruleCount,1);const disk=f.p.storage.read('veranode.policy.json');
 assert(!JSON.parse(JSON.stringify(f.call('status').result)).settings.peer);
 const count=f.n.events.next;f.relay();assert.equal(f.sync().result.generation,3);
 assert.equal(f.n.events.next,count);assert.equal(f.questions(),1);assert.equal(f.p.storage.read('veranode.policy.json'),disk);
 assert.equal(f.call('renew_collection').ok,false);assert.equal(f.call('profile',{profile:f.info}).ok,false);
 assert.equal(f.call('collection_state').result.settings.paired,true);assert.equal(f.n.state.policy.expiresAt,undefined);
 f.n.dispose();
});
test('settings survive power cycle and remain active offline past 48 hours',()=>{
 const f=setup();f.pair();f.sync();f.n.dispose();f.s.dispose();f.p.clock.time+=8*86400000;
 const n=runtime.create(f.p.env);n.start();n.setAppSession(300,f.src.scope);
 for(let i=0;i<5;i++){f.p.bus.emit('HRM',{bpm:110,confidence:95});f.p.clock.advance(1000);}
 assert.equal(n.state.policyStale,false);assert.equal(n.state.queue.length,1);assert.equal(n.state.queue[0].metric,'battito');n.dispose();
});
test('legacy grant is collection-only; it cannot assign thresholds or perform management',()=>{
 const f=setup();f.n.installPolicy({...f.info,rules:[]},true);f.relay();
 assert.equal(f.sync().ok,false);assert.equal(f.sync({rules:[],generation:1}).ok,false);
 f.grant();assert.equal(f.sync({rules:[],generation:1}).result.paired,false);assert.equal(f.sync().ok,false);
 assert.equal(f.questions(),0);f.s.reset();f.pair();assert.equal(f.sync().result.paired,true);assert.equal(f.questions(),1);f.n.dispose();
});
test('declining or cancelling association leaves storage unchanged',()=>{
 const f=setup();assert.equal(f.pair(false).ok,false);assert.equal(f.sync().ok,false);assert.equal(f.n.state.policy,null);
 f.relay();assert.equal(f.sync().ok,false);f.n.dispose();
});
test('changed settings need a fresh generation, consistent assignment and no undelivered alerts',()=>{
 const f=setup();f.pair();f.sync();f.relay();
 assert.equal(f.sync({rules:[]}).ok,false);assert.equal(f.sync({generation:2}).ok,false);assert.equal(f.sync({generation:4,deviceId:9}).ok,false);
 assert.equal(f.sync({generation:4,assignmentId:10}).ok,false);assert.equal(f.sync({generation:4,rules:[]}).ok,false);
 const st=f.call('status').result;
 f.call('ack',{stream:'events',epoch:st.eventEpoch,sequence:st.eventHigh,custody:true});
 assert.equal(f.sync({generation:5,rules:[]}).result.ruleCount,0);
 assert.equal(f.questions(),1);assert.equal(f.n.state.policy.rules.length,0);
 f.s.reset();assert.equal(f.call('authorize',{...f.src,assignmentId:10,relayKey:f.src.user}).ok,false);f.n.dispose();
});
for(const key of ['peer','bond','encryption']){
 test('recheck '+key+' after a valid pairing',()=>{
  const f=setup();f.pair();f.sync();f.relay();f.change(key);
  assert.equal(f.sync({generation:4,rules:[]}).ok,false);assert.equal(f.n.state.policy.generation,3);f.n.dispose();
 });
}
test('a resumed relay must present both current assignment identifiers',()=>{
 const f=setup();f.pair();f.sync();f.relay();f.s.reset();
 const resume={mac:f.src.mac,relayKey:f.src.user};
 assert.equal(f.call('collection_resume',resume).result.authorized,false);
 assert.equal(f.call('collection_resume',{...f.src,...resume,assignmentId:19}).result.authorized,false);
 assert.equal(f.call('collection_resume',{...f.src,...resume}).result.authorized,true);
 assert.equal(f.questions(),1);f.n.dispose();
});
