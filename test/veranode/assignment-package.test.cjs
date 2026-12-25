const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {build}=require('../../bin/build-veranode-assignment.cjs');
test('the preserving settings pilot only accepts the previously published offline runtime',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vera-pilot-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const release=build(dir);assert.deepEqual(build(dir),release);
 const plan=JSON.parse(fs.readFileSync(path.join(dir,release.revision,'upgrade.json')));
 assert.equal(plan.sources.length,1);
 assert.equal(plan.sources[0].revision,'veranode-0.2.0-dev-9448f77423a4eb30');
 assert.equal(plan.sources[0].packageSha256,plan.provenance.betaPreparation.sourceRuntimeSha256);
 assert.equal(plan.target.revision,require('../../releases/veranode-runtime-candidate.json').revision);
 assert.equal(plan.eraseAllowed,false);assert.equal(plan.preserveSamples,true);
 assert.equal(plan.preserveProfile,true);assert.equal(plan.preservesFirmware,true);
 assert.equal(plan.hardwareValidated,false);assert.equal(plan.authorization.pinRequired,true);
 assert.equal(plan.authorization.confirmUpdate,true);assert.equal(plan.maintenance.contract.verifiedBoot,true);
});
