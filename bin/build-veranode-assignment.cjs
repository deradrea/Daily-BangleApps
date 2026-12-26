/* Preserving pilot for watches already running automatic assignment settings.
 * No general install channel, firmware image or personal identifier is used. */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const {execFileSync} = require('node:child_process');
const {createHash} = require('node:crypto');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const bytes = data => Buffer.from(JSON.stringify(data, null, 2) + '\n');
const previous = 'veranode-0.2.0-dev-5a952ebde73ba5b3';
const previousSha = '51d5198f953d3626e843b9f7e3e4bf592ea2d41fd28ca809abe7139ad36b59de';
const zeroSha = '10a3006b75ede520d65f2175c1c2a693f1d3f9499f84b7fdbbf599a7d53a2127';

function build(output = path.join(root, 'dist/veranode-upgrade'), commit = 'HEAD') {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'vera-settings-'));
  let base;
  try {
    base = require('./build-veranode-upgrade.cjs').build(temp, {channel:'candidate', sourceCommit:commit});
  } finally { fs.rmSync(temp, {recursive:true,force:true}); }
  const plan = base.plan, origin = plan.provenance.sourceCommit;
  const read = file => execFileSync('git',['show',origin+':'+file],{cwd:root});
  const script = read('bin/build-veranode-assignment.cjs');
  assert.deepEqual(script,fs.readFileSync(__filename));
  const raw = read('dist/veranode/'+previous+'/package.json');
  assert.equal(sha(raw),previousSha);
  const old = JSON.parse(raw);
  assert.equal(old.revision,previous);
  assert.notEqual(previous,plan.target.revision);
  assert.equal(sha(read('dist/veranode-zero/veranode-zero-1-10a3006b75ede520/initialize.json')),zeroSha);
  assert.deepEqual(old.files.map(f=>f.name),plan.target.files.map(f=>f.name));
  const files = old.files.map(({name,size,sha256,base64})=>{
    const f=Buffer.from(base64,'base64');
    assert.equal(f.length,size);assert.equal(sha(f),sha256);
    return {name,size,sha256};
  });
  plan.sources = [{revision:previous,packageSha256:previousSha,files,journalCompatibility:'veranode-journal-crc16/1'}];
  plan.provenance.betaPreparation = {basePlanSha256:base.sha256,
    runtimeSha256:plan.target.packageSha256,sourceZeroSha256:zeroSha,
    sourceRuntimeSha256:previousSha,preparationSha256:sha(script)};
  const payload = bytes(plan), sha256 = sha(payload), revision = 'veranode-upgrade-1-'+sha256.slice(0,16);
  assert(payload.length<262144);
  const descriptor = {...base.descriptor,revision,sha256,size:payload.length};
  const directory=path.join(output,revision);
  fs.mkdirSync(directory,{recursive:true});
  for (const [file,body] of [['upgrade.json',payload],['descriptor.json',bytes(descriptor)]]) {
    const target=path.join(directory,file);
    if (!fs.existsSync(target)) fs.writeFileSync(target,body,{flag:'wx'});
    assert.deepEqual(fs.readFileSync(target),body);
  }
  return descriptor;
}
if (require.main===module) console.log(JSON.stringify(build()));
module.exports={build};
