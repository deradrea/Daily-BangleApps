// Clock with large digits using the "Anton" bold font
(function () {
// Each launch owns its callbacks and timers, including during fast reload.
let oldFont;
const font = function(scale) {
  // Actual height 69 (68 - 0)
this.setFontCustom(atob("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAf/gAAAAAAAAAAf/gAAAAAAAAAAf/gAAAAAAAAAAf/gAAAAAAAAAAf/gAAAAAAAAAAf/gAAAAAAAAAAf/gAAAAAAAAAAf/gAAAAAAAAAAf/gAAAAAAAAAAf/gAAAAAAAAAAf/gAAAAAAAAAAf/gAAAAAAAAAAf/gAAAAAAAAAAf/gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgAAAAAAAAAAA/gAAAAAAAAAAP/gAAAAAAAAAH//gAAAAAAAAB///gAAAAAAAAf///gAAAAAAAP////gAAAAAAD/////gAAAAAA//////gAAAAAP//////gAAAAH///////gAAAB////////gAAAf////////gAAP/////////gAD//////////AA//////////gAA/////////4AAA////////+AAAA////////gAAAA///////wAAAAA//////8AAAAAA//////AAAAAAA/////gAAAAAAA////4AAAAAAAA///+AAAAAAAAA///gAAAAAAAAA//wAAAAAAAAAA/8AAAAAAAAAAA/AAAAAAAAAAAAgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD//////AAAAAB///////8AAAAH////////AAAAf////////wAAA/////////4AAB/////////8AAD/////////+AAH//////////AAP//////////gAP//////////gAP//////////gAf//////////wAf//////////wAf//////////wAf//////////wA//8AAAAAB//4A//wAAAAAAf/4A//gAAAAAAP/4A//gAAAAAAP/4A//gAAAAAAP/4A//wAAAAAAf/4A///////////4Af//////////wAf//////////wAf//////////wAf//////////wAP//////////gAP//////////gAH//////////AAH//////////AAD/////////+AAB/////////8AAA/////////4AAAP////////gAAAD///////+AAAAAf//////4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/gAAAAAAAAAAP/gAAAAAAAAAAf/gAAAAAAAAAAf/gAAAAAAAAAAf/AAAAAAAAAAA//AAAAAAAAAAA/+AAAAAAAAAAB/8AAAAAAAAAAD//////////gAH//////////gAP//////////gA///////////gA///////////gA///////////gA///////////gA///////////gA///////////gA///////////gA///////////gA///////////gA///////////gA///////////gA///////////gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAH/4AAAAB/gAAD//4AAAAf/gAAP//4AAAB//gAA///4AAAH//gAB///4AAAf//gAD///4AAA///gAH///4AAD///gAP///4AAH///gAP///4AAP///gAf///4AAf///gAf///4AB////gAf///4AD////gA////4AH////gA////4Af////gA////4A/////gA//wAAB/////gA//gAAH/////gA//gAAP/////gA//gAA///8//gA//gAD///w//gA//wA////g//gA////////A//gA///////8A//gA///////4A//gAf//////wA//gAf//////gA//gAf/////+AA//gAP/////8AA//gAP/////4AA//gAH/////gAA//gAD/////AAA//gAB////8AAA//gAA////wAAA//gAAP///AAAA//gAAD//8AAAA//gAAAP+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB/+AAAAAD/wAAB//8AAAAP/wAAB///AAAA//wAAB///wAAB//wAAB///4AAD//wAAB///8AAH//wAAB///+AAP//wAAB///+AAP//wAAB////AAf//wAAB////AAf//wAAB////gAf//wAAB////gA///wAAB////gA///wAAB////gA///w//AAf//wA//4A//AAA//wA//gA//AAAf/wA//gB//gAAf/wA//gB//gAAf/wA//gD//wAA//wA//wH//8AB//wA///////////gA///////////gA///////////gA///////////gAf//////////AAf//////////AAP//////////AAP/////////+AAH/////////8AAH///+/////4AAD///+f////wAAA///8P////gAAAf//4H///+AAAAH//gB///wAAAAAP4AAH/8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/wAAAAAAAAAA//wAAAAAAAAAP//wAAAAAAAAB///wAAAAAAAAf///wAAAAAAAH////wAAAAAAA/////wAAAAAAP/////wAAAAAB//////wAAAAAf//////wAAAAH///////wAAAA////////wAAAP////////wAAA///////H/wAAA//////wH/wAAA/////8AH/wAAA/////AAH/wAAA////gAAH/wAAA///4AAAH/wAAA//+AAAAH/wAAA///////////gA///////////gA///////////gA///////////gA///////////gA///////////gA///////////gA///////////gA///////////gA///////////gA///////////gA///////////gA///////////gA///////////gAAAAAAAAH/4AAAAAAAAAAH/wAAAAAAAAAAH/wAAAAAAAAAAH/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB//8AAA/////+B///AAA/////+B///wAA/////+B///4AA/////+B///8AA/////+B///8AA/////+B///+AA/////+B////AA/////+B////AA/////+B////AA/////+B////gA/////+B////gA/////+B////gA/////+A////gA//gP/gAAB//wA//gf/AAAA//wA//gf/AAAAf/wA//g//AAAAf/wA//g//AAAA//wA//g//gAAA//wA//g//+AAP//wA//g////////gA//g////////gA//g////////gA//g////////gA//g////////AA//gf///////AA//gf//////+AA//gP//////+AA//gH//////8AA//gD//////4AA//gB//////wAA//gA//////AAAAAAAH////8AAAAAAAA////AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD//////gAAAAB///////+AAAAH////////gAAAf////////4AAB/////////8AAD/////////+AAH//////////AAH//////////gAP//////////gAP//////////gAf//////////wAf//////////wAf//////////wAf//////////wAf//////////4A//wAD/4AAf/4A//gAH/wAAP/4A//gAH/wAAP/4A//gAP/wAAP/4A//gAP/4AAf/4A//wAP/+AD//4A///wP//////4Af//4P//////wAf//4P//////wAf//4P//////wAf//4P//////wAP//4P//////gAP//4H//////gAH//4H//////AAH//4D/////+AAD//4D/////8AAB//4B/////4AAA//4A/////wAAAP/4AP////AAAAB/4AD///4AAAAAAAAAH/8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//AAAAAAAAAAA//gAAAAAAAAAA//gAAAAAAAAAA//gAAAAAAADgA//gAAAAAAP/gA//gAAAAAH//gA//gAAAAB///gA//gAAAAP///gA//gAAAD////gA//gAAAf////gA//gAAB/////gA//gAAP/////gA//gAB//////gA//gAH//////gA//gA///////gA//gD///////gA//gf///////gA//h////////gA//n////////gA//////////gAA/////////AAAA////////wAAAA///////4AAAAA///////AAAAAA//////4AAAAAA//////AAAAAAA/////4AAAAAAA/////AAAAAAAA////8AAAAAAAA////gAAAAAAAA///+AAAAAAAAA///4AAAAAAAAA///AAAAAAAAAA//4AAAAAAAAAA/+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD//gB///wAAAAP//4H///+AAAA///8P////gAAB///+f////4AAD///+/////8AAH/////////+AAH//////////AAP//////////gAP//////////gAf//////////gAf//////////wAf//////////wAf//////////wA///////////wA//4D//wAB//4A//wB//gAA//4A//gA//gAAf/4A//gA//AAAf/4A//gA//gAAf/4A//wB//gAA//4A///P//8AH//4Af//////////wAf//////////wAf//////////wAf//////////wAf//////////gAP//////////gAP//////////AAH//////////AAD/////////+AAD///+/////8AAB///8f////wAAAf//4P////AAAAH//wD///8AAAAA/+AAf//AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAH//gAAAAAAAAB///+AA/+AAAAP////gA//wAAAf////wA//4AAB/////4A//8AAD/////8A//+AAD/////+A///AAH/////+A///AAP//////A///gAP//////A///gAf//////A///wAf//////A///wAf//////A///wAf//////A///wA///////AB//4A//4AD//AAP/4A//gAB//AAP/4A//gAA//AAP/4A//gAA/+AAP/4A//gAB/8AAP/4A//wAB/8AAf/4Af//////////wAf//////////wAf//////////wAf//////////wAf//////////wAP//////////gAP//////////gAH//////////AAH/////////+AAD/////////8AAB/////////4AAAf////////wAAAP////////AAAAB///////4AAAAAD/////wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAf/AAB/8AAAAAA//AAD/8AAAAAA//AAD/8AAAAAA//AAD/8AAAAAA//AAD/8AAAAAA//AAD/8AAAAAA//AAD/8AAAAAA//AAD/8AAAAAA//AAD/8AAAAAA//AAD/8AAAAAA//AAD/8AAAAAA//AAD/8AAAAAA//AAD/8AAAAAA//AAD/8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=="), 46, atob("EiAnGicnJycnJycnEw=="), 78 + (scale << 8) + (1 << 16)); };

let acc_1, hrm_1, bar_1, mag_1;
let lastValidBPM = 0;

// ============================================================
// SLEEP/WORN STATUS + ICON (senza sleeplog)
// ============================================================
// sleepStatus: 0 ?, 1 X (not worn), 2 awake, 3 light, 4 deep
let sleepStatus = 0;
let sleepLastEval = 0;
let bootMs = Date.now();

let wornScore = 0;
const WORN_SCORE_MAX = 6;
const WORN_SCORE_MIN_WORN = 1;
const HRM_WORN_CONFIDENCE_MIN = 1;

// movement thresholds (tuning facile)
const SLEEP_MOV_DEEP = 30;
const SLEEP_MOV_LIGHT = 100;

// ============================================================
// SLEEPLOG INTEGRATION HELPERS
// ============================================================
function getEffectiveSleepStatus() {
  if (global.sleeplog && global.sleeplog.status !== undefined)
    return global.sleeplog.status;
  return sleepStatus;
}

function getEffectiveConsecutive() {
  if (global.sleeplog && global.sleeplog.consecutive !== undefined)
    return global.sleeplog.consecutive;
  return 0;
}

function drawSleepIcon() {
  const r = Bangle.appRect;
  const size = 18;   // più grande e leggibile
  const pad  = 4;
  const x = r.x2 - size - pad;
  const y = r.y2 - size - pad;

  // Bangle 2: colori MONO (0=nero, 1=bianco)
  g.setColor(1);                 // bianco
  g.fillRect(x, y, x+size, y+size);
  g.setColor(0);                 // nero
  g.drawRect(x, y, x+size, y+size);

  const eff = getEffectiveSleepStatus();
  let ch = "?";
  // 0=?, 1=X(not worn), 2=awake, 3=light, 4=deep
  if (eff === 1) ch = "X";
  else if (eff === 2) ch = "A";
  else if (eff === 3) ch = "L";
  else if (eff === 4) ch = "D";

  g.setFont("6x8", 2);
  g.setFontAlign(0, 0);
  g.drawString(ch, x + (size/2), y + (size/2) + 1);
}

function updateWornScoreFromHRM() {
  if (Bangle.isCharging()) { wornScore = 0; return; }
  if (!hrm_1) return;

  const bpm = hrm_1.bpm|0;
  const conf = hrm_1.confidence|0;

  const ok = (conf >= HRM_WORN_CONFIDENCE_MIN) || (bpm > 0) || (lastValidBPM > 0);

  wornScore = ok
    ? Math.min(WORN_SCORE_MAX, wornScore + 1)
    : Math.max(0, wornScore - 1);
}

function isWorn() { return wornScore >= WORN_SCORE_MIN_WORN; }

function evaluateSleepStatus() {
  const now = Date.now();
  // ogni 10 minuti (come sleeplog)
  if (now - sleepLastEval < 10*60*1000) return;
  sleepLastEval = now;

  // primi 2 minuti: mostra ? se non è worn (evita X subito)
  if ((now - bootMs) < 2*60*1000 && !isWorn()) {
    sleepStatus = 0;
    return;
  }

  if (Bangle.isCharging() || !isWorn()) {
    sleepStatus = 1;
    return;
  }

  const hs = Bangle.getHealthStatus("day") || {};
  const mv = hs.movement|0;

  if (mv <= SLEEP_MOV_DEEP) sleepStatus = 4;
  else if (mv <= SLEEP_MOV_LIGHT) sleepStatus = 3;
  else sleepStatus = 2;
}

// ============================================================
// HRM LOG (throttled)
// ============================================================
let _lastBpmPrint = 0;
function logBpmThrottled(v) {
  const now = Date.now();
  if (now - _lastBpmPrint < 2000) return;
  _lastBpmPrint = now;
  if (!v) return print("[HRM] none");
  print("[HRM] bpm=" + (v.bpm|0) + " conf=" + (v.confidence|0));
}

// ============================================================
// CLOCK DRAW (come originale)
// ============================================================
function drawClock() {
  const x = g.getWidth() / 2;
  const y = g.getHeight() / 2;

  g.reset().clearRect(Bangle.appRect);

  const date = new Date();
  const timeStr = require("locale").time(date, 1); // mantiene ":" come prima

  g.setFontAlign(0, 0);
  g.setFontAnton(1);
  g.drawString(timeStr, x, y);

  const dateStr = require("locale").date(date, 0).toUpperCase() + "\n" +
                  require("locale").dow(date, 0).toUpperCase();
  g.setFontAlign(0, 0).setFont("6x8", 2).drawString(dateStr, x, y + 48);
  g.setFontAlign(0, 0).setFont("6x8", 1.5).drawString(NRF.getAddress(), x, y + 80);

  drawSleepIcon();
}

// ============================================================
// SLEEP BLE SERVICE
// UUIDs custom 128-bit: "SLEEP" (534C454550) + padding + index
//   Service:    534C4545500000000000000000000001
//   Status char:534C4545500000000000000000000002  [status(0-4), consecutive(0-2)]
//   Stats char: 534C4545500000000000000000000003  [12 bytes, uint16-LE x6]
//     deepSleep | lightSleep | consecSleep | awakeTime | notWornTime | awakeSleep
// ============================================================
function u16le(v) { v = v|0; return [v & 0xFF, (v>>8) & 0xFF]; }

function getSleepStatsBytes() {
  var s = {deepSleep:0, lightSleep:0, consecSleep:0,
           awakeTime:0, notWornTime:0, awakeSleep:0};
  if (global.sleeplog) {
    try { var gs = global.sleeplog.getStats();
      if (gs) s = Object.assign(s, gs); } catch(e) {}
  }
  return [].concat(
    u16le(s.deepSleep),   u16le(s.lightSleep),  u16le(s.consecSleep),
    u16le(s.awakeTime),   u16le(s.notWornTime),  u16le(s.awakeSleep)
  );
}

function updateSleepBLE() {
  if (!NRF.updateServices) return;
  NRF.updateServices({
    "534C4545500000000000000000000001": {
      "534C4545500000000000000000000002": {
        value: [getEffectiveSleepStatus(), getEffectiveConsecutive()],
        notify: true
      },
      "534C4545500000000000000000000003": {
        value: getSleepStatsBytes(),
        notify: true
      }
    }
  });
}

// ============================================================
// BLE helpers (come originale)
// ============================================================
function toByteArray(value, bytes, signed) {
  if (signed && value < 0) value += 1 << (bytes * 8);
  const arr = [];
  for (let i = 0; i < bytes; i++) arr.push((value >> (i * 8)) & 0xFF);
  return arr;
}

function encodeAcc(data) {
  const x = toByteArray(data.x * 1000, 2, true);
  const y = toByteArray(data.y * 1000, 2, true);
  const z = toByteArray(data.z * 1000, 2, true);
  return [x[0], x[1], y[0], y[1], z[0], z[1]];
}

function encodeMag(data) {
  const x = toByteArray(data.x, 2, true);
  const y = toByteArray(data.y, 2, true);
  const z = toByteArray(data.z, 2, true);
  return [x[0], x[1], y[0], y[1], z[0], z[1]];
}

function updateBLE() {
  if (!NRF.updateServices) return;
  NRF.updateServices({
    0x180D: {
      0x2A37: {
        value: [6, hrm_1 && hrm_1.confidence >= 50 ? (hrm_1.bpm > 0 ? hrm_1.bpm : lastValidBPM) : lastValidBPM],
        notify: true
      }
    },
    0x181A: {
      0x2A1F: {
        value: bar_1 ? toByteArray(Math.round(bar_1.temperature * 10), 2, true) : [0, 0],
        notify: true
      },
      0x2AA1: {
        value: mag_1 ? encodeMag(mag_1) : [0, 0, 0, 0, 0, 0],
        notify: true
      }
    },
    "E95D0753251D470AA062FA1922DFA9A8": {
      "E95D0753251D470AA062FA1922DFA9A8": {
        value: acc_1 ? encodeAcc(acc_1) : [0, 0, 0, 0, 0, 0],
        notify: true
      }
    }
  });
}

function setupBLE() {
  NRF.setServices({
    0x180D: { 0x2A37: { value: [6, 0], notify: true, readable: true }},
    0x181A: {
      0x2A1F: { value: [0, 0], notify: true, readable: true },
      0x2AA1: { value: [0, 0, 0, 0, 0, 0], notify: true, readable: true }
    },
    "E95D0753251D470AA062FA1922DFA9A8": {
      "E95D0753251D470AA062FA1922DFA9A8": {
        value: [0, 0, 0, 0, 0, 0],
        notify: true,
        readable: true
      }
    },
    "534C4545500000000000000000000001": {
      "534C4545500000000000000000000002": { value: [0, 0],                         notify: true, readable: true },
      "534C4545500000000000000000000003": { value: [0,0,0,0,0,0,0,0,0,0,0,0],     notify: true, readable: true }
    }
  }, { uart: false });
}

let sensorTimer, widgetTimer, clockTimer, sleepTrigger;

function stopSensorCycle() {
  Bangle.setBarometerPower(false, "antonclk");
  Bangle.setCompassPower(false, "antonclk");
  sensorTimer = undefined;
}

function startSensorCycle() {
  // HRM sempre attivo
  if (!Bangle.isHRMOn()) Bangle.setHRMPower(true, "antonclk");

  // Barometro + Bussola temporanei
  Bangle.setBarometerPower(true, "antonclk");
  Bangle.setCompassPower(true, "antonclk");

  sensorTimer = setTimeout(stopSensorCycle, 5000);
}

function onHeart(v) {
  if (v && v.confidence >= 50) {
    if (v.bpm > 0) lastValidBPM = v.bpm;
  }
  hrm_1 = v;

  logBpmThrottled(v);
  updateWornScoreFromHRM();
  updateBLE();
}
function onPressure(v) { bar_1 = v; updateBLE(); }
function onMag(v) { mag_1 = v; updateBLE(); }
function onAccel(v) { acc_1 = v; updateBLE(); }

function remove() {
  if (clockTimer !== undefined) clearInterval(clockTimer);
  if (widgetTimer !== undefined) clearTimeout(widgetTimer);
  if (sensorTimer !== undefined) {
    clearTimeout(sensorTimer);
    stopSensorCycle();
  }
  Bangle.removeListener("HRM", onHeart);
  Bangle.removeListener("pressure", onPressure);
  Bangle.removeListener("mag", onMag);
  Bangle.removeListener("accel", onAccel);
  Bangle.setHRMPower(false, "antonclk");
  const hooks = global.sleeplog && global.sleeplog.trigger;
  if (hooks && sleepTrigger && hooks.antonclk === sleepTrigger) delete hooks.antonclk;
  if (Graphics.prototype.setFontAnton === font) {
    if (oldFont) Graphics.prototype.setFontAnton = oldFont;
    else delete Graphics.prototype.setFontAnton;
  }
}

Bangle.setUI({mode: "clock", remove: remove});
oldFont = Graphics.prototype.setFontAnton;
Graphics.prototype.setFontAnton = font;
Bangle.on("HRM", onHeart);
Bangle.on("pressure", onPressure);
Bangle.on("mag", onMag);
Bangle.on("accel", onAccel);
Bangle.loadWidgets();

setupBLE();
Bangle.setHRMPower(true, "antonclk");

// aggancia il trigger sleeplog se il servizio è attivo
if (typeof (global.sleeplog || {}).trigger === "object") {
  sleepTrigger = global.sleeplog.trigger["antonclk"] = {
    onChange: false,
    fn: function(data) {
      sleepStatus = data.status;
      updateSleepBLE();
      drawClock();
    }
  };
}

drawClock();
widgetTimer = setTimeout(() => { widgetTimer = undefined; Bangle.drawWidgets(); }, 0);
updateSleepBLE();

clockTimer = setInterval(() => {
  drawClock();
  startSensorCycle();
  updateWornScoreFromHRM();
  evaluateSleepStatus();
  updateSleepBLE();
}, 10000);
})();
