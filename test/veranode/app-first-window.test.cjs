const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../../apps/veranode/core.js');
const runtime = require('../../apps/veranode/runtime.js');
const {platform} = require('./helpers.cjs');

function setup(ms=30000) {
  const f = platform(core);
  f.storage.write('veranode.config.json', JSON.stringify({recordMs: ms}));
  const n = runtime.create(f.env);
  n.start();
  return {...f,n,begin:(seconds=300)=>n.setAppSession(seconds,'pilot'),rows:()=>n.samples.readBatch(0,20)};
}
const beat = (f,bpm=72,confidence=95) => f.bus.emit('HRM',{bpm,confidence});

for (const interval of [10000,30000,45000]) {
  test('App primes live sensors but commits only at the first full '+interval+' ms', async()=>{
    const f=setup(interval), start=f.clock.now();
    f.begin(); await Promise.resolve();
    assert.equal(f.n.state.lastRecordAt,null);
    assert.equal(f.n.state.nextRecordAt,start+interval);
    f.clock.advance(3000);beat(f);
    assert.equal(f.n.state.values.battito.value,72);
    assert.equal(f.n.state.values.temperatura.value,23.4);
    f.clock.advance(interval-3001);await Promise.resolve();
    assert.equal(f.rows().length,0);
    f.clock.advance(1);
    const [first]=f.rows();
    assert.equal(first.at,start+interval);
    assert.equal(first.data.values.battito.at,start+3000);
    assert.equal(first.data.values.temperatura.value,23.4);
    assert.ok(first.data.values.temperatura.at>=first.at-6000);
    assert.ok(first.data.values.accelerometro);
    f.n.dispose();assert.equal(f.clock.timers.size,0);
  });
}
test('Display grace and a late previous pressure response cannot contaminate the first App window',async()=>{
  const f=setup();let late;
  f.env.pressure=()=>new Promise(resolve=>{late=resolve;});
  f.n.startDisplayRead();beat(f,90);f.n.endDisplayRead();
  f.clock.advance(4000);
  f.env.pressure=()=>Promise.resolve({temperature:24});
  f.begin();late({temperature:99});await Promise.resolve();
  beat(f,135,0);f.clock.advance(26000);await Promise.resolve();
  assert.equal(f.rows().length,0);
  f.clock.advance(4000);
  assert.equal(f.rows()[0].data.values.battito,undefined);
  assert.equal(f.rows()[0].data.values.temperatura.value,24);
  assert.deepEqual(f.power,[true]);
  f.n.dispose();
});
test('A silent first pressure request can recover before the first record',async()=>{
  const f=setup();let count=0;
  f.env.pressure=()=>++count===1?new Promise(()=>{}):Promise.resolve({temperature:25});
  f.begin();f.clock.advance(25000);beat(f);await Promise.resolve();f.clock.advance(5000);
  const rows=f.rows();
  assert.equal(rows.length,1);assert.equal(rows[0].data.values.temperatura.value,25);
  assert.equal(rows[0].data.values.battito.value,72);
  assert.equal(f.n.health().temperatureFailures,1);
  f.n.dispose();
});
test('No signal means missing values, never a placeholder or a reading from the previous session',async()=>{
  const f=setup();f.begin();beat(f);await Promise.resolve();f.clock.advance(8000);
  f.n.setAppSession(0);assert.equal(f.n.samples.pending(),0);
  f.env.pressure=()=>Promise.reject(Error('offline'));
  f.begin();beat(f,79,49);await Promise.resolve();f.clock.advance(25000);await Promise.resolve();f.clock.advance(5000);
  const rows=f.rows();assert.equal(rows.length,1);
  assert.equal(rows[0].data.values.battito,undefined);
  assert.equal(rows[0].data.values.temperatura,undefined);
  assert.ok(rows[0].data.values.accelerometro);
  f.n.dispose();
});
test('An App renewal across BLE loss preserves the first deadline and subsequent cadence',async()=>{
  const f=setup(),start=f.clock.now();
  f.begin();beat(f);await Promise.resolve();f.bus.emit('disconnect');f.clock.advance(20000);
  f.begin(280);f.clock.advance(5000);await Promise.resolve();f.clock.advance(40000);
  f.bus.emit('connect');f.begin(235);f.clock.advance(25000);
  assert.deepEqual(f.rows().map(r=>[r.seq,r.at-start]),[[1,30000],[2,60000],[3,90000]]);
  f.n.setAppSession(0);f.clock.advance(90100);
  assert.equal(f.n.samples.pending(),3);assert.equal(f.n.state.nextRecordAt,null);
  assert.equal(f.clock.timers.size,0);
});
test('App expiry at a full interval closes the last window exactly once',async()=>{
  const f=setup();f.begin(300);
  for(let i=0;i<10;i++){
    f.clock.advance(25000);beat(f);await Promise.resolve();f.clock.advance(5000);
  }
  assert.equal(f.rows().length,10);
  assert.ok(f.rows().every(r=>r.data.values.battito && r.data.values.temperatura));
  assert.equal(f.n.appSessionActive(),false);assert.equal(f.n.health().hrmRequested,false);
  f.n.tick();f.clock.advance(61000);assert.equal(f.rows().length,10);f.n.dispose();
});
test('A wake after a partial last interval refreshes the display without a journal entry',async()=>{
  const f=setup();f.begin(35);await Promise.resolve();
  f.clock.advance(30000);f.clock.advance(6000);
  f.env.pressure=()=>Promise.resolve({temperature:27});
  assert.equal(f.n.startDisplayRead(),true);
  await Promise.resolve();
  assert.equal(f.n.state.values.temperatura.value,27);
  f.clock.advance(30000);assert.equal(f.rows().length,1);
  assert.equal(f.n.appSessionActive(),false);
  f.n.dispose();assert.equal(f.clock.timers.size,0);
});

test('phone start anchors ten actual samples despite a 20 s handshake',async()=>{
  const f=setup(),start=f.clock.now();
  f.clock.advance(20000);
  f.n.setAppSession(280,'pilot',start+30000);
  for(let i=1;i<=10;i++){
    beat(f,70+i);await Promise.resolve();
    f.clock.advance(i===1?9999:29999);await Promise.resolve();
    assert.equal(f.rows().length,i-1);f.clock.advance(1);
    const row=f.rows()[i-1];
    assert.equal(row.at,start+i*30000);
    assert.equal(row.data.values.battito.value,70+i);
    assert.equal(row.data.values.temperatura.value,23.4);
  }
  f.n.dispose();assert.equal(f.clock.timers.size,0);
});
test('missed first deadline does not backdate data or leave a timer after stop',()=>{
  const f=setup(),start=f.clock.now();
  f.n.setAppSession(300,'pilot',start-1);
  assert.equal(f.n.state.nextRecordAt,start+30000);
  f.n.setAppSession(0);
  f.n.setAppSession(280,'pilot',start+8000);
  f.n.setAppSession(0);f.clock.advance(60000);
  assert.equal(f.rows().length,0);f.n.dispose();assert.equal(f.clock.timers.size,0);
});
