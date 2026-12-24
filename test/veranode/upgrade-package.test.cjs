const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const {build}=require('../../bin/build-veranode-upgrade.cjs');
test('preserving upgrade is reproducible, distinct from first install and binds every source/destination byte',()=>{
 const output=fs.mkdtempSync(path.join(os.tmpdir(),'vera-upgrade-')),r=build(output),again=build(output);assert.equal(r.sha256,again.sha256);assert.equal(r.plan.eraseAllowed,false);assert.equal(r.plan.preserveSamples,true);assert.equal(r.plan.preserveProfile,true);
 assert.equal(r.plan.mode,'preserving-upgrade');assert.equal(r.plan.sources.length,6);assert.equal(r.plan.target.files.length,8);assert.equal(r.plan.maintenance.files.length,4);
 for(const f of [...r.plan.target.files,...r.plan.maintenance.files]){const b=Buffer.from(f.base64,'base64');assert.equal(b.length,f.size);assert.equal(crypto.createHash('sha256').update(b).digest('hex'),f.sha256);}
 const seen=new Set(r.plan.target.files.map(f=>f.name));for(const s of r.plan.sources){assert.equal(s.files.length,8);for(const f of s.files)assert.ok(seen.has(f.name));}
 assert.equal(r.descriptor.executionEnabled,true);assert.equal(r.plan.maintenance.contract.postBootRecovery,true);assert.equal(r.plan.hardwareValidated,false);
 fs.writeFileSync(r.path,'changed');assert.throws(()=>build(output),/Immutable/);fs.rmSync(output,{recursive:true,force:true});
});


test('upgrade provenance selects the canonical target, retains prior sources and exact maintenance bytes',()=>{
 const cp=require('node:child_process'),root=path.resolve(__dirname,'../..'),out=fs.mkdtempSync(path.join(os.tmpdir(),'vera-upgrade-git-'));
 try{const r=build(out),p=r.plan,old=JSON.parse(fs.readFileSync(path.join(root,'dist/veranode-upgrade/veranode-upgrade-1-d749066fdad7002d/upgrade.json')));
  const selected=require('../../bin/veranode-runtime-selection.cjs').select(n=>cp.execFileSync('git',['show',p.provenance.sourceCommit+':'+n],{cwd:root}));
  assert.deepEqual(p.target,selected);
  assert.equal(p.sources.at(-1).revision, selected.revision);
  assert.equal(new Set(p.sources.map(s=>s.revision)).size, p.sources.length);
  for(const id of ['1ab4c48d08d2890d','431266536aa528ed']){
   const revision='veranode-0.2.0-dev-'+id;
   const bytes=fs.readFileSync(path.join(root,'dist/veranode',revision,'package.json'));
   const source=p.sources.find(s=>s.revision===revision);
   assert.equal(source.packageSha256,crypto.createHash('sha256').update(bytes).digest('hex'));
   assert.deepEqual(source.files,JSON.parse(bytes).files.map(({name,size,sha256})=>({name,size,sha256})));
   assert.equal(source.journalCompatibility,'veranode-journal-crc16/1');
  }
  for(const source of old.sources)assert.deepEqual(p.sources.find(s=>s.revision===source.revision),source);
  assert.deepEqual(p.maintenance.backupExclusions,old.maintenance.backupExclusions);
  assert.deepEqual(p.maintenance.bootloader,old.maintenance.bootloader);
  const init=JSON.parse(fs.readFileSync(path.join(root,'dist/veranode-initialize/veranode-initialize-1-866f85f37a599201/initialize.json')));
  assert.deepEqual(p.maintenance.acceptedBootloaderSha256,init.target.acceptedBootloaderSha256);
  assert.deepEqual(p.maintenance.acceptedBootupdateSha256,init.target.acceptedBootupdateSha256);
  for(const [name,sha]of Object.entries(p.provenance.inputs)){const raw=cp.execFileSync('git',['show',p.provenance.sourceCommit+':'+name],{cwd:root});assert.equal(crypto.createHash('sha256').update(raw).digest('hex'),sha,name);}
  for(const [name,src]of [['veram.provider.js','provider.js'],['veram.platform.js','platform.js'],['veram.0.boot.js','guard.js'],['veram.app.js','app.js']]){
   const raw=cp.execFileSync('git',['show',p.provenance.sourceCommit+':maintenance/veranode/'+src],{cwd:root});assert.equal(Buffer.from(p.maintenance.files.find(f=>f.name===name).base64,'base64').equals(raw),true,name);
   assert.equal(/Number\s*\.\s*(?:isInteger|isFinite|isSafeInteger)\s*\(/.test(raw.toString()),false,name);
  }
  assert.equal(build(out,{sourceCommit:p.provenance.sourceCommit}).sha256,r.sha256);
  assert.equal(r.descriptor.executionEnabled,true);assert.equal(r.descriptor.hardwareValidated,false);
 }finally{fs.rmSync(out,{recursive:true,force:true});}
});

test('explicit candidate upgrade accepts the pinned stable source and does not change the default',()=>{
 const make=require('../../bin/build-veranode-upgrade.cjs').build;
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vera-preserve-beta-'));
 const stable=make(dir),candidate=make(dir,{channel:'candidate'});
 const chosen=require('../../releases/veranode-runtime-candidate.json');
 assert.equal(stable.descriptor.targetRevision,require('../../releases/veranode-runtime.json').revision);
 assert.equal(candidate.descriptor.targetRevision,chosen.revision);
 assert.equal(candidate.descriptor.targetPackageSha256,chosen.sha256);
 assert.ok(candidate.plan.sources.some(s=>s.revision===stable.descriptor.targetRevision));
 assert.equal(candidate.plan.eraseAllowed,false);
 assert.equal(candidate.plan.preserveProfile,true);
 assert.equal(candidate.plan.preserveSamples,true);
 assert.equal(candidate.plan.preservesFirmware,true);
 assert.equal(candidate.descriptor.hardwareValidated,false);
 assert.equal(make(dir).sha256,stable.sha256);
 assert.throws(()=>make(dir,{channel:'preview'}),/Invalid runtime channel/);
});
