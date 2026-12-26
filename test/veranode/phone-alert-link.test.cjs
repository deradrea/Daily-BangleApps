const test=require('node:test'),assert=require('node:assert/strict');
const {randomBytes,createHash}=require('node:crypto');
const core=require('../../apps/veranode/core.js'),runtime=require('../../apps/veranode/runtime.js'),wire=require('../../apps/veranode/wire.js');
const {platform,policy}=require('./helpers.cjs');
const hash=s=>createHash('sha256').update(s).digest('hex');
function setup(t,mod={}){
 const x=platform(core),{user,mac}=policy(),origin='https://example.invalid';
 const proof=randomBytes(32).toString('hex'),scope=origin+'.'+user+'.2';
 const p={v:2,user,scope,mac,deviceId:8,assignmentId:5,revision:8,peer:'galaxy',generation:1,rules:[],alertSync:false};
 x.storage.write('veranode.policy.json',core.pack(p));
 const context=JSON.stringify({actor_id:2,user_uuid:user,device_id:8,company_id:2,assignment_id:5,mac,device_active:true,
    alert_link:{v:1,issued:95,until:120,origin,generation:1,digest:hash(proof),...mod.grant},...mod.ctx});
 const binding={operationId:'fixture',mac,actorId:2,deviceId:8,contextSha256:hash(context),...mod.binding};
 const n=runtime.create(x.env),out=[];n.start();
 const srv=wire.create({node:n,mac,clock:x.clock,encrypted:()=>!mod.clear,bonded:()=>!mod.unbonded,
   assignedPeer:()=>mod.phone||'galaxy',alertInstallation:()=>mod.incomplete?null:{hash,binding},
   chunkSize:()=>180,consent:r=>{if(r)assert.fail('No implicit consent');},send:v=>out.push(v)});
 t.after(()=>{srv.dispose();n.dispose();});
 const send=msg=>{
   srv.receive([...Buffer.from(JSON.stringify({id:'m',...msg})+'\n')]);
   x.clock.advance(500);
   return JSON.parse(out.splice(0).join(''));
 };
 const link=(extra={})=>send({op:'pair_phone',operationId:binding.operationId,context,proof,generation:1,...extra});
 return {x,n,srv,send,link,context,p};
}
test('phone opt-in only links alerts after explicit enrollment and a completed installation',t=>{
 const f=setup(t);assert.equal(f.send({op:'link_security'}).result.phoneAlertLink,1);
 assert.equal(f.link({rules:[{}]}).ok,false);assert.equal(f.link({relayKey:'x'}).ok,false);
 assert.equal(f.link().result.paired,true);
 assert.deepEqual(f.n.state.policy,{...f.p,revision:9,alertSync:true});
 assert.equal(f.send({op:'status'}).ok,false);
 assert.equal(f.send({op:'admin_status'}).ok,false);
 const count=f.n.events.next;
 f.srv.reset();assert.equal(f.link().result.revision,9);assert.equal(f.n.events.next,count);
 assert.equal(f.x.storage.read('veranode.policy.json').includes('digest'),false);
});
for (const [label,mod] of Object.entries({
  unbonded:{unbonded:true},unencrypted:{clear:true},peer:{phone:'other'},rollback:{incomplete:true},
  expired:{grant:{until:100}},future:{grant:{issued:101}},tooLong:{grant:{until:9000}},
  generation:{grant:{generation:2}},issuer:{grant:{origin:'https://other.invalid'}},
  company:{ctx:{company_id:3}},user:{ctx:{user_uuid:'other'}},disabled:{ctx:{device_active:false}},
  assignment:{ctx:{assignment_id:6}},mac:{ctx:{mac:'other'}},actor:{binding:{actorId:7}},
  device:{binding:{deviceId:2}},missingApproval:{ctx:{alert_link:null}}
})) test('phone enrollment rejects '+label,t=>{
 const f=setup(t,mod);assert.equal(f.link().ok,false);assert.deepEqual(f.n.state.policy,f.p);
});
test('replacing a receipt or secret, or using the collector cannot enroll',t=>{
 const f=setup(t);
 for(const change of [{operationId:'invalid'},{context:f.context+' '},{proof:'0'.repeat(64)},{generation:2}])
   assert.equal(f.link(change).ok,false);
 assert(f.send({op:'authorize',...f.p,relayKey:f.p.user}).result.authorized);
 assert.equal(f.link().ok,false);assert.deepEqual(f.n.state.policy,f.p);
});
