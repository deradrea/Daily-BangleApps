const test=require('node:test'), assert=require('node:assert/strict');
const core=require('../../apps/veranode/core.js'), runtime=require('../../apps/veranode/runtime.js'),wire=require('../../apps/veranode/wire.js');
const {platform,policy}=require('./helpers.cjs');
function fixture(hours=11,rules=[]){
 const p=platform(core),n=runtime.create(p.env),o=[];
 const old={...policy(),rules,revision:3,expiresAt:p.clock.now()+(hours<0?11:hours)*3600000};
 n.start();n.installPolicy(old,true);if(hours<0)p.clock.time+=(11-hours)*3600000;
 let peer=true,bond=true,encrypted=true,prompts=0;
 const s=wire.create({node:n,mac:p.env.mac,clock:p.clock,encrypted:()=>encrypted,bonded:()=>bond,
 trustedRenewal:()=>peer,chunkSize:()=>180,consent:r=>{if(r)prompts++},send:v=>o.push(v)});
 const call=(op,extra={})=>{s.receive([...Buffer.from(JSON.stringify({id:'c',op,...extra})+'\n')]);p.clock.advance(500);
 const a=JSON.parse(o.join(''));o.length=0;return a;};
 const renew=(extra={})=>call('renew_collection',{base:3,revision:4,expiresAt:old.expiresAt+129600000,...extra});
 call('authorize',{user:old.user,scope:old.scope,mac:old.mac,relayKey:old.user});
 call('collection_session',{seconds:300});
 return {call,renew,p,n,old,s,revoke:k=>{if(k==='peer')peer=false;if(k==='bond')bond=false;if(k==='encrypted')encrypted=false;},prompts:()=>prompts};
}
test('renew exactly once with the approved series, persist, no management grant',()=>{
 const f=fixture();assert.equal(f.call('collection_state').result.renewal.revision,3);
 assert.equal(f.renew().result.revision,4);assert.equal(f.renew().ok,false);
 assert.equal(f.prompts(),0);assert.equal(f.call('profile',{profile:f.old}).ok,false);
 assert.deepEqual(core.unpack(f.p.storage.read('veranode.policy.json')),{...f.old,revision:4,expiresAt:f.old.expiresAt+129600000});
});
test('recover multiple periods after absence',()=>{
 const f=fixture(-61);assert.equal(f.renew({revision:6,expiresAt:f.old.expiresAt+3*129600000}).result.revision,6);
});
for(const k of ['peer','bond','encrypted','early','rules','stale','change','expired','disconnect','stop']){
 test('reject '+k,()=>{
 const f=fixture(k==='early'?16:11,k==='rules'?policy().rules:[]);
 f.revoke(k);if(k==='disconnect')f.s.reset();if(k==='stop')f.call('collection_session',{seconds:0});
 assert.equal(f.renew(k==='change'?{rules:[{}]}:k==='expired'?{expiresAt:0}:k==='stale'?{base:2}:{}).ok,false);
 assert.equal(f.n.state.policy.revision,3);
 });}
test('offline alerts advertise a pending journal without changing samples or acknowledging it',()=>{
 const f=fixture(11,policy().rules);
 const seq=f.n.samples.next, before=f.call('collection_state').result;
 assert.equal(before.alertRevision,3);
 assert.equal(before.alertExpiry,f.old.expiresAt);
 assert.equal(before.renewal,undefined);
 for (const bpm of [108,109,110]) {
  f.p.bus.emit('HRM',{bpm,confidence:90});
  f.p.clock.advance(1000);
 }
 const current=f.call('collection_state').result;
 assert.equal(current.eventPending,before.eventPending+1);
 assert.equal(f.n.state.queue.length,1);
 assert.equal(f.n.samples.next,seq);
 assert.equal(f.call('collection_state').result.eventPending,current.eventPending);
 assert.equal(f.renew().ok,false);
 f.n.dispose();
});
test('expired rules cannot reopen, even during live sensor input',()=>{
 const f=fixture(1,policy().rules);
 f.p.clock.time=f.old.expiresAt;
 const events=[];
 const engine=new core.RuleEngine(f.old,event=>events.push(event));
 for (let i=0;i<5;i++) {
   const at=f.p.clock.now()+i*1000;
   engine.evaluate({battito:{value:111,quality:90,at}},at);
 }
 assert.deepEqual(events,[]);
 const bad=policy();bad.rules[0].qualityMin=-1;
 assert.throws(()=>core.validatePolicy(bad,bad.mac));
 f.n.dispose();
});
test('at a shared boundary the same alert does not flap',()=>{
 const data=policy(),events=[];
 data.rules[0].exit=100;
 const engine=new core.RuleEngine(data,e=>events.push(e.type));
 for (let i=1;i<=8;i++) engine.evaluate({battito:{at:i*1000,value:i===8?99:100,quality:90}},i*1000);
 assert.deepEqual(events,['opened','returned']);
});
