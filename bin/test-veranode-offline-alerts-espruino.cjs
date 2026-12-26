/* Run the offline heart alert and its return on the pinned Bangle.js 2 interpreter. BLE and sensors are simulated. */
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),vm=require('node:vm'),crypto=require('node:crypto'),assert=require('node:assert/strict');
async function main(){
 const root=process.cwd(),manifest=require(root+'/test/veranode/fixtures/espruino-emulator-2v29.json');
 const dir=process.env.VERA_ESPRUINO_EMULATOR_DIR||path.join(os.tmpdir(),'vera-espruino-2v29',manifest.commit);
 let output='',resolve;const ready=new Promise(r=>resolve=r);
 const ctx=vm.createContext({console:{log(){},warn(){},error(){}},require,process,Buffer,__dirname:dir,
   setTimeout,clearTimeout,setInterval,clearInterval,Module:{noInitialRun:true,onRuntimeInitialized:()=>resolve()}});
 for(const [name,expected]of Object.entries(manifest.files)){
   const bytes=fs.readFileSync(path.join(dir,name));assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),expected);
   vm.runInContext(bytes.toString(),ctx,{filename:name});
 }
 let timer;try{await Promise.race([ready,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Interpreter startup timeout')),20000);})]);}finally{clearTimeout(timer);}
 ctx.jsRXCallback=ch=>output+=String.fromCharCode(ch);ctx.jsUpdateGfx=()=>{};ctx.jsInit();
 let seq=0;
 function value(expression){const mark='V_LOCAL_'+(++seq)+'_';output='';
   ctx.jsTransmitString('\x10(function(){try{print('+JSON.stringify(mark)+'+JSON.stringify({value:'+expression+'}));}catch(e){print('+JSON.stringify(mark)+'+JSON.stringify({error:String(e)}));}})()\n');ctx.jsStopIdle();
   const line=output.split(/\r?\n/).find(s=>s.includes(mark+'{'));if(!line)throw Error('No native reply');
   const result=JSON.parse(line.slice(line.indexOf(mark)+mark.length));if(result.error)throw Error(result.error);return result.value;}
 assert.equal(value('process.env.VERSION'),'2v29');


 const base = require(root+'/bin/build-veranode-release.cjs').build(fs.mkdtempSync(path.join(os.tmpdir(),'vera-node-alerts-'))).bundle;
 for(const f of base.files.filter(f=>f.name.endsWith('.js'))){
  const code=Buffer.from(f.base64,'base64');
  for(let offset=0;offset<code.length;offset+=384)value('require("Storage").write("'+f.name+'",atob('+JSON.stringify(code.subarray(offset,offset+384).toString('base64'))+'),'+offset+(offset===0?','+code.length:'')+')');
 }
const res=value(`(function(){
 var storage=require("Storage"),core=require("veranode.core.js"),user="11111111-1111-4111-8111-111111111111",scope="site."+user+".2",mac="AA:BB:CC:DD:EE:02";
 var heart,prompts=0,now=1797797100000,parts=[],jobs=[],clock={now:function(){return now;},setInterval:function(){return 1;},clearInterval:function(){},setTimeout:function(f,ms){if(ms<1000)jobs.push(f);return jobs.length+1;},clearTimeout:function(){}};
 var node=require("veranode.runtime.js").create({core:core,storage:storage,clock:clock,mac:mac,connected:function(){return true;},publish:function(){},hrm:function(){return true;},on:function(e,f){if(e==="HRM")heart=f;},off:function(){}});
 node.start();node.installPolicy({user:user,scope:scope,mac:mac,v:1,revision:3,expiresAt:1797836691263,rules:[{id:"battito_high",metric:"battito",direction:"high",enter:100,exit:90,durationMs:2000,maxGapMs:45000,maxAgeMs:45000,qualityMin:1,severity:"warning"}]},true);
 var server=require("veranode.wire.js").create({node:node,mac:mac,clock:clock,encrypted:function(){return true;},bonded:function(){return true;},trustedRenewal:function(){return true;},chunkSize:function(){return 180;},consent:function(v){if(v)prompts++;},send:function(s){parts.push(s);}});
 function cmd(r){parts=[];var text=JSON.stringify(r)+String.fromCharCode(10);server.receive(text.split("").map(function(c){return c.charCodeAt(0);}));while(jobs.length)jobs.shift()();return JSON.parse(parts.join("").trim());}
 var auth=cmd({id:"a",op:"authorize",user:user,scope:scope,mac:mac,relayKey:user});
 var live=cmd({id:"b",op:"collection_session",seconds:300});
 var initial=cmd({id:"c",op:"collection_state"}).result;
 server.reset();
 for(var i=0;i<5;i++){now+=1000;heart({bpm:110,confidence:90});}
 var count=node.state.queue.length,at=node.state.queue[0].at;
 now+=1000;heart({bpm:80,confidence:90});
 var again=cmd({id:"d",op:"authorize",user:user,scope:scope,mac:mac,relayKey:user});
 var after=cmd({id:"e",op:"collection_state"}).result;
 var initialResult=[auth.ok,live.result.active,initial.alertRevision,count,at,again.ok,after.eventPending-initial.eventPending,node.state.queue[0].returned,prompts];
 node.respond(node.state.queue[0].id);node.dispose();return initialResult;
})()`.replace(/\n/g,' '));
// Espruino can parse a journaled decimal to a slightly different float.
// Reprinting that object must not invalidate an exact copy of the wire bytes.
const fractional=value(`(function(){
 var storage=require("Storage"),core=require("veranode.core.js"),user="11111111-1111-4111-8111-111111111111",scope="site."+user+".2",mac="AA:BB:CC:DD:EE:02";
 var now=1797797245000,clock={now:function(){return now;},setInterval:function(){return 1;},clearInterval:function(){},setTimeout:function(){return 2;},clearTimeout:function(){}};
 var x;
 for(var i=1;i<200;i++){
   x=32+i/997;
   if(JSON.stringify(x)!==JSON.stringify(JSON.parse(JSON.stringify(x))))break;
 }
 var env={core:core,clock:clock,storage:storage,mac:mac,connected:function(){return false;},hrm:function(){return true;},on:function(){},off:function(){},pressure:function(){return {then:function(cb){cb({temperature:x});}};}};
 var node=require("veranode.runtime.js").create(env);
 node.start();node.installPolicy({user:user,scope:scope,mac:mac,v:1,revision:4,expiresAt:1797836691263,rules:[{id:"temperatura_high",metric:"temperatura",source:"barometer",direction:"high",enter:20,exit:19,durationMs:0,maxGapMs:45000,maxAgeMs:45000,qualityMin:1,severity:"warning"}]},true);
 node.setAppSession(300,scope);
 var fault=node.state.storageError, id=node.state.queue[0].id;
 node.dispose();node=require("veranode.runtime.js").create(env);
 return [i<200,!fault,node.state.queue.length,node.state.queue[0].id===id];
})()`.replace(/\n/g,' '));
assert.deepEqual(fractional,[true,true,1,true]);
console.log(JSON.stringify(res));assert.deepEqual(res,[true,true,3,1,1797797103000,true,2,true,0]);
}
main().then(()=>process.exit(0),e=>{console.error(e);process.exit(1);});
