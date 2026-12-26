/* Bangle.js2 platform adapter. Display absence and BLE disconnect never stop acquisition. */
exports.create = function(env) {
  var core = env.core, storage = env.storage, clock = env.clock;
  var config = storage.readJSON("veranode.config.json", true) || {};
  // App collection is bound once to the assigned context, independently of
  // optional alert profiles. Read one small record; never scan sensor data.
  var appOwnerKey = "veranode.owner", appOwnerRaw = storage.read(appOwnerKey);
  var appOwner = core.unpack(appOwnerRaw);
  function validAppOwner(value) {
    return value && value.v === 1 && value.mac === env.mac &&
      typeof value.user === "string" && value.user.length === 36 && /^[0-9a-f-]+$/i.test(value.user) &&
      typeof value.scope === "string" && value.scope.length > 0 && value.scope.length <= 120;
  }
  var appOwnerInvalid = appOwnerRaw !== undefined && !validAppOwner(appOwner);
  function bindAppOwner(user, scope) {
    var next = {v: 1, mac: env.mac, user: user, scope: scope};
    if (!validAppOwner(next) || appOwnerInvalid) throw new Error("Legame App da verificare");
    if ((appOwner && (appOwner.user !== user || appOwner.scope !== scope)) ||
        (state.policy && (state.policy.user !== user || state.policy.scope !== scope)))
      throw new Error("Device assegnato a un altro contesto");
    if (appOwner) return true;
    try {
      storage.write(appOwnerKey, core.pack(next));
      var checked = core.unpack(storage.read(appOwnerKey));
      if (!validAppOwner(checked) || JSON.stringify(checked) !== JSON.stringify(next))
        throw new Error("Legame App non salvato");
      appOwner = checked;
    } catch (e) { appOwnerInvalid = true; throw e; }
    return true;
  }
  var intervalMs = typeof config.recordMs === "number" && isFinite(config.recordMs) ?
    Math.max(10000, Math.min(45000, config.recordMs)) : 30000;
  // 24 hours at the configured cadence, plus two segments for partial ACKs.
  // Reserve quota, not RAM: records continue to be appended directly to flash.
  var sampleSegments = Math.ceil(86400000 / intervalMs / 32) + 2;
  // A single inventory is enough: initialization only creates normal metadata
  // files; no StorageFile is appended until the collector starts.
  var files = storage.list(undefined, {sf: true});
  function journal(prefix, segments, records, label) {
    return new core.Journal(storage, prefix, {maxSegments: segments, segmentRecords: records,
      segmentHash: env.segmentHash, files: files,
      progress: function(done, total) { if (env.progress) env.progress(label, done, total); }});
  }
  var samples = journal("veranode.s", sampleSegments, 32, "Campioni");
  var events = journal("veranode.e", 4, 16, "Eventi");
  var timeHistory = env.timeFactory ? journal("veranode.t", 4, 16, "Orario") : null;
  var collectionKey = "veranode.collection";
  var storedCollection = storage.read(collectionKey);
  var savedCollection = core.unpack(storedCollection);
  // Earlier versions stored a boolean. Keep their choices on first boot.
  var collectionMode = storedCollection === undefined || savedCollection === "app" ? "app" :
    savedCollection === true || savedCollection === "active" ? "active" : "off";
  var state = {v: "0.2.0", mac: env.mac, connected: false, recordIntervalMs: intervalMs, lastRecordAt: null, nextRecordAt: null, peerName: null, values: {}, running: false,
    policy: null, policyStale: false, queue: [], storageError: null, temperatureSource: "barometer", paused: false,
    collectionMode: collectionMode, collectionEnabled: collectionMode !== "off"};
  var sensorHealth = {schemaVersion: 1, hrmRequested: false, tickCount: 0, heartEvents: 0, temperatureReads: 0, temperatureFailures: 0, startError: null};
  var heartEventAt = 0, heartRestartUsed = false;
  sensorHealth.heartRestarts = 0;
  function requestHeart(message) {
    if (env.hrm(true) === false) throw new Error(message || "Sensore battito non avviato");
    heartEventAt = clock.now(); heartRestartUsed = false;
  }
  function recoverQuietHeart() {
    // A powered sensor without any HRM events is distinct from low confidence.
    // One recovery per activation; never cycle repeatedly on poor skin contact.
    if (!sensorHealth.hrmRequested || heartRestartUsed ||
        clock.now() < heartEventAt || clock.now() - heartEventAt < 45000) return;
    heartRestartUsed = true;
    try {
      env.hrm(false);
      if (env.hrm(true) === false) throw new Error("HRM unavailable");
      sensorHealth.heartRestarts++;
    } catch (_) { sensorHealth.startError = "Ripresa sensore battito non riuscita"; }
  }
  var appUntil = 0, probeUntil = 0, probePurpose, appScope, displayGraceTimer;
  var listeners = [], timer, pressureLead, pendingPressure = false, pressureGeneration = 0, pressureTimer;
  var engine, disposed = false, lastNotify = 0, notifyTimer;
  function clearPressureTimer() {
    // Espruino reuses timer slots. Release the handle when its timer ends so
    // later sensor cleanup cannot cancel an unrelated BLE/UI timer.
    var id = pressureTimer;
    pressureTimer = undefined;
    if (id !== undefined) clock.clearTimeout(id);
  }
  function rebaseTime(delta) {
    state.values = {};
    heartEventAt += delta;
    if (appUntil) appUntil += delta;
    if (probeUntil) probeUntil += delta;
    if (state.lastRecordAt !== null) state.lastRecordAt += delta;
    if (state.nextRecordAt !== null) state.nextRecordAt += delta;
    if (engine) Object.keys(engine.states).forEach(function(id) {
      engine.states[id].last = null; engine.states[id].since = null;
    });
    pressureGeneration++; pendingPressure = false;
    clearPressureTimer();
    lastNotify = 0;
    if (timeTracker) state.clockRevision = timeTracker.status().revision;
    changed();
  }
  var timeTracker = env.timeFactory ? env.timeFactory({core: core, storage: storage,
    clock: clock, samples: samples, history: timeHistory, adjusted: rebaseTime}) : null;
  function observeTime() {
    if (timeTracker) timeTracker.observe();
  }
  var savedA = core.unpack(storage.read("veranode.al0")), savedB = core.unpack(storage.read("veranode.al1"));
  var alertCheckpoint = savedA && (!savedB || savedA.generation > savedB.generation) ? savedA : savedB;
  var alertGeneration = alertCheckpoint ? alertCheckpoint.generation : 0;
  function changed() { listeners.slice().forEach(function(fn) { fn(state); }); }
  function saveAlerts() {
    var active = [];
    if (engine) Object.keys(engine.states).forEach(function(id) { if (engine.states[id].active) active.push(id); });
    var value = {generation: ++alertGeneration, cursor: events.next - 1, queue: state.queue,
      active: active, revision: state.policy ? state.policy.revision : null,
      scope: state.policy ? state.policy.scope : "unprovisioned"};
    var name = "veranode.al" + alertGeneration % 2;
    try {
      // Compare the exact encoded record. On Espruino, parsing and printing a
      // barometer reading again can change its last decimal even on intact flash.
      var encoded = core.pack(value);
      storage.write(name, encoded);
      var stored = storage.read(name);
      if (stored !== encoded || !core.unpack(stored)) throw new Error("Readback");
    } catch (e) { state.storageError = "Stato alert da verificare"; }
  }
  function storeEvent(kind, data) {
    try {
      var row = events.append(kind, clock.now(), {scope: state.policy ? state.policy.scope : "unprovisioned", payload: data});
      if (!row) { state.storageError = "Memoria eventi piena"; changed(); }
      return row;
    } catch (error) { state.storageError = "Errore memoria eventi"; changed(); }
  }
  function onRule(event) {
    var row = storeEvent("alert", event);
    if (event.type === "opened") {
      var alert = {id: row ? row.epoch + ":" + row.seq : "unsaved:" + event.rule + ":" + event.at,
        persisted: !!row, revision: event.revision, rule: event.rule, metric: event.metric,
        value: event.value, severity: event.severity, at: event.at, origin: "local", returned: false};
      alert.presentation = state.policy.rules.filter(function(r) { return r.id === event.rule; })[0].presentation;
      if (state.queue.length < 8) state.queue.push(alert);
      else state.storageError = "Avvisi da recuperare nello storico";
      // Display/sound/light interaction is owned by the active Vera UI.
    }
    if (event.type === "returned") state.queue.forEach(function(a) {
      if (a.rule === event.rule && a.revision === event.revision) a.returned = true;
    });
    saveAlerts();
    changed();
  }
  function collecting() {
    return !disposed && state.running && state.collectionEnabled && !state.maintenancePaused &&
      (state.collectionMode !== "app" || probeUntil > clock.now() ||
        (appUntil > 0 && appUntil >= clock.now()));
  }
  function notify() {
    if (!state.connected || !collecting()) return;
    if (lastNotify > clock.now()) lastNotify = clock.now() - 1000;
    var wait = 1000 - (clock.now() - lastNotify);
    if (wait > 0) {
      if (notifyTimer === undefined) notifyTimer = clock.setTimeout(function() { notifyTimer = undefined; notify(); }, wait);
      return;
    }
    lastNotify = clock.now();
    try { env.publish(core.frames(state.values, clock.now())); }
    catch (e) { state.connected = false; }
  }
  function ingest(field, value, quality) {
    if (!collecting()) return;
    observeTime();
    state.values[field] = {value: value, at: clock.now(), quality: quality};
    if (state.collectionMode === "app" && appUntil <= clock.now()) { changed(); return; }
    if (engine) {
      state.policyStale = core.stale(state.policy,clock.now());
      if (!state.policyStale) engine.evaluate(state.values, clock.now());
    }
    notify(); changed();
  }
  function pressure() {
    if (pendingPressure || disposed) return;
    pendingPressure = true;
    var generation = ++pressureGeneration;
    pressureTimer = clock.setTimeout(function() {
      if (generation !== pressureGeneration) return;
      pressureTimer = undefined;
      pressureGeneration++; pendingPressure = false; sensorHealth.temperatureFailures++;
    }, 5000);
    var request;
    try {
      request = env.pressure();
      if (!request || typeof request.then !== "function") throw new Error("Sensore non disponibile");
    } catch (e) { clearPressureTimer(); pendingPressure = false; sensorHealth.temperatureFailures++; return; }
    request.then(function(value) {
      if (disposed || generation !== pressureGeneration) return;
      clearPressureTimer(); pendingPressure = false;
      if (value && typeof value.temperature === "number" && isFinite(value.temperature)) {
        sensorHealth.temperatureReads++; ingest("temperatura", value.temperature, 100);
      } else sensorHealth.temperatureFailures++;
    }, function() {
      if (generation === pressureGeneration) { clearPressureTimer(); pendingPressure = false; sensorHealth.temperatureFailures++; }
    });
  }
  // Read before the deadline. The barometer is asynchronous and the first
  // request can time out. A live update never appends a journal entry.
  function primePressure(delay) {
    if (pressureLead !== undefined) clock.clearTimeout(pressureLead);
    pressureLead = clock.setTimeout(function() {
      pressureLead = undefined;
      if (collecting() && state.collectionMode === "app" && appUntil > clock.now()) pressure();
    }, (delay || intervalMs) - 5000);
  }
  function tick() {
    if (!collecting()) { if (state.collectionMode === "app" && timer !== undefined) quietSensors(); return; }
    observeTime();
    sensorHealth.tickCount++;
    recoverQuietHeart();
    var appWindow = state.collectionMode === "app" && !probePurpose && appUntil > 0;
    if (!appWindow) pressure();
    var acc;
    try { acc = env.accel(); } catch (e) { acc = null; }
    if (acc && [acc.x, acc.y, acc.z].every(function(v) { return typeof v === "number" && isFinite(v); })) {
      ingest("accelerometro", {x: acc.x, y: acc.y, z: acc.z}, 100);
    }
    state.policyStale = !!state.policy && core.stale(state.policy,clock.now());
    var now = clock.now();
    if (state.collectionMode === "app" && (!appWindow || appUntil < now)) {
      if (appWindow) quietSensors();
      changed(); return;
    }
    state.lastRecordAt = now; state.nextRecordAt = now + intervalMs;
    if (engine) engine.evaluate(state.values, clock.now());
    var values = {};
    Object.keys(state.values).forEach(function(field) {
      var sample = state.values[field];
      if (now >= sample.at && now - sample.at <= 45000) values[field] = sample;
    });
    try {
      if (storage.getFree && storage.getFree() < 8192) { state.paused = true; state.storageError = "Spazio insufficiente"; }
      else {
        var row = samples.append("sample", now, {scope: state.collectionMode === "app" ? appScope : state.policy ? state.policy.scope : "unprovisioned",
          revision: state.policy ? state.policy.revision : null, collectionMode: state.collectionMode, values: values});
        state.paused = !row;
        if (!row) state.storageError = "Memoria campioni piena";
        else if (["Memoria campioni piena", "Spazio insufficiente", "Errore memoria campioni"].includes(state.storageError)) state.storageError = null;
      }
    } catch (e) { state.storageError = "Errore memoria campioni"; state.paused = true; }
    if (appWindow) {
      if (appUntil <= now) { appUntil = 0; appScope = undefined; quietSensors(); }
      else primePressure();
    }
    changed(); notify();
  }
  function installPolicy(profile, trusted) {
    if (trusted !== true) throw new Error("Profilo Vera non verificato");
    var canonical = core.validatePolicy(profile, state.mac);
    if (appOwner && (canonical.user !== appOwner.user || canonical.scope !== appOwner.scope))
      throw new Error("Cambio utente: necessaria procedura di riassegnazione");
    if (state.policy && (canonical.scope !== state.policy.scope || canonical.user !== state.policy.user)) {
      throw new Error("Cambio utente: necessaria procedura di riassegnazione");
    }
    if (state.policy && canonical.revision <= state.policy.revision) throw new Error("Revisione obsoleta");
    if (core.stale(canonical,clock.now())) throw new Error("Profilo scaduto");
    if (state.policy && state.policy.v === 2 && (canonical.v !== 2 ||
        canonical.assignmentId !== state.policy.assignmentId || canonical.deviceId !== state.policy.deviceId ||
        canonical.peer !== state.policy.peer || canonical.generation < state.policy.generation))
      throw new Error("Assegnazione cambiata");
    storage.write("veranode.policy.json", core.pack(canonical));
    var readback = core.unpack(storage.read("veranode.policy.json"));
    if (!readback || JSON.stringify(readback) !== JSON.stringify(canonical)) throw new Error("Profilo non applicato");
    state.policy = canonical; state.policyStale = false;
    engine = new core.RuleEngine(canonical, onRule);
    storeEvent("policy", {revision: canonical.revision}); saveAlerts(); changed();
    return canonical.revision;
  }
  if (env.progress) env.progress("Impostazioni", 0, 0);
  var saved = core.unpack(storage.read("veranode.policy.json"));
  if (saved) {
    try {
      state.policy = core.validatePolicy(saved, state.mac);
      state.policyStale = core.stale(saved,clock.now());
      engine = new core.RuleEngine(state.policy, onRule);
    } catch (e) { state.storageError = "Profilo da verificare"; }
  }
  // Restore pending interactions independently of phone connection and display.
  // Replay records newer than the state checkpoint to handle a torn state write.
  if (engine) {
    var cursor = 0;
    if (alertCheckpoint && alertCheckpoint.scope === state.policy.scope) {
      state.queue = (alertCheckpoint.queue || []).slice(0, 8);
      (alertCheckpoint.revision === state.policy.revision ? alertCheckpoint.active || [] : []).forEach(function(id) {
        if (state.policy.rules.some(function(r) { return r.id === id; })) engine.states[id] = {active: true, last: null, since: null};
      });
      cursor = alertCheckpoint.cursor;
    }
    var batch;
    while ((batch = events.readBatch(cursor, 16)).length) {
      batch.forEach(function(row) {
        cursor = row.seq;
        if (row.data.scope !== state.policy.scope) return;
        var event = row.data.payload;
        if (row.kind === "alert" && event.revision === state.policy.revision) {
          engine.states[event.rule] = {active: event.type === "opened", last: null, since: null};
          if (event.type === "opened" && state.queue.length < 8) state.queue.push({id: row.epoch + ":" + row.seq,
            rule: event.rule, revision: event.revision, metric: event.metric, value: event.value, severity: event.severity, at: event.at,
            origin: "local", returned: false});
          if (event.type === "opened" && state.queue.length) {
            var rule = state.policy.rules.filter(function(r) { return r.id === event.rule; })[0];
            state.queue[state.queue.length - 1].presentation = rule && rule.presentation;
          }
          if (event.type === "returned") state.queue.forEach(function(a) {
            if (a.rule === event.rule && a.revision === event.revision) a.returned = true;
          });
        }
        if (row.kind === "response") state.queue = state.queue.filter(function(a) { return a.id !== event.alert; });
      });
    }
  }
  function respond(id, action) {
    var alert = state.queue[0];
    if (!alert || alert.id !== id) return false;
    action = action || "dismissed";
    if (action !== "dismissed" && action !== "seen") return false;
    if (!storeEvent("response", {alert: id, action: action, at: clock.now()})) return false;
    state.queue.shift(); saveAlerts(); changed(); return true;
  }
  function onHeart(value) {
    if (collecting()) { sensorHealth.heartEvents++; heartEventAt = clock.now(); }
    if (value && typeof value.confidence === "number" && value.confidence >= 50 &&
        typeof value.bpm === "number" && isFinite(value.bpm) && value.bpm > 0 && value.bpm <= 65535) ingest("battito", value.bpm, value.confidence);
  }
  function connected() { state.connected = true; lastNotify = 0; notify(); changed(); }
  function disconnected() {
    state.connected = false; state.peerName = null;
    if (notifyTimer !== undefined) clock.clearTimeout(notifyTimer);
    notifyTimer = undefined;
    changed();
  }
  function start() {
    if (state.running || disposed) return;
    if (env.progress) env.progress("Sensori", 0, 0);
    // A failed hardware start must never leave a successful running flag.
    sensorHealth.startError = null;
    try {
      if (timeTracker) { timeTracker.start(); state.clockRevision = timeTracker.status().revision; }
      env.on("HRM", onHeart); env.on("connect", connected); env.on("disconnect", disconnected);
      state.connected = env.connected();
      var acquiring = state.collectionMode === "active";
      if (acquiring) requestHeart();
      sensorHealth.hrmRequested = acquiring;
      state.running = true;
      if (acquiring) scheduleCollection();
      changed();
      if (env.progress) env.progress("Pronto", 1, 1);
    } catch (e) {
      state.running = false; sensorHealth.hrmRequested = false;
      sensorHealth.startError = String(e).slice(0, 120);
      if (timer !== undefined) clock.clearInterval(timer);
      timer = undefined;
      clearPressureTimer();
      pressureGeneration++; pendingPressure = false;
      env.off("HRM", onHeart); env.off("connect", connected); env.off("disconnect", disconnected);
      try { env.hrm(false); } catch (_) { /* Keep the original startup error. */ }
      throw e;
    }
  }
  function health() {
    return {schemaVersion: 1, running: state.running, scheduled: timer !== undefined,
      displayReadActive: probePurpose === "display" && probeUntil > clock.now() && appUntil <= clock.now(),
      sensorProbeActive: probePurpose === "installer" && probeUntil > clock.now() && appUntil <= clock.now(),
      appIdle: state.collectionMode === "app" && appUntil <= clock.now() && probeUntil <= clock.now(),
      hrmRequested: sensorHealth.hrmRequested, maintenancePaused: state.maintenancePaused === true,
      recordingBlocked: state.paused === true || !collecting(),
      tickCount: sensorHealth.tickCount, heartEvents: sensorHealth.heartEvents,
      heartRestarts: sensorHealth.heartRestarts,
      temperatureReads: sensorHealth.temperatureReads, temperatureFailures: sensorHealth.temperatureFailures,
      lastRecordAt: state.lastRecordAt, nextRecordAt: state.nextRecordAt,
      startError: sensorHealth.startError};
  }

  function scheduleCollection(firstAt, preparedBeat) {
    // Align only a fresh, authorized App session. Never replay a missed tick.
    var delay = intervalMs;
    if (intervalMs === 30000 && typeof firstAt === "number" && isFinite(firstAt)) {
      var wait = firstAt - clock.now();
      if (wait >= 2000 && wait < intervalMs) delay = wait;
    }
    if (timer === undefined) {
      if (delay === intervalMs) timer = clock.setInterval(tick, intervalMs);
      else timer = clock.setInterval(function() {
        clock.clearInterval(timer);
        timer = clock.setInterval(tick, intervalMs);
        tick();
      }, delay);
    }
    if (state.collectionMode === "app" && appUntil > clock.now()) {
      // A new App session owns its own cadence, even after a display probe.
      // Keep optical power on, but never borrow readings from a prior session.
      state.values = {};
      if (preparedBeat) state.values.battito = preparedBeat;
      pressureGeneration++; pendingPressure = false;
      clearPressureTimer();
      state.nextRecordAt = clock.now() + delay;
      pressure();
      if (delay > 5000) primePressure(delay);
    } else tick();
  }

  function quietSensors() {
    clearDisplayGrace();
    if (pressureLead !== undefined) clock.clearTimeout(pressureLead);
    pressureLead = undefined;
    if (timer !== undefined) clock.clearInterval(timer);
    timer = undefined;
    state.nextRecordAt = null;
    pressureGeneration++; pendingPressure = false;
    clearPressureTimer();
    if (notifyTimer !== undefined) clock.clearTimeout(notifyTimer);
    notifyTimer = undefined;
    sensorHealth.hrmRequested = false;
    env.hrm(false);
  }

  function setCollectionMode(mode) {
    if (disposed || !["active", "off", "app"].includes(mode)) throw new Error("Modalita raccolta non valida");
    if (state.collectionMode === mode) return mode;
    var enabled = mode !== "off";
    var resume = mode === "active" && !collecting() && state.running && !state.maintenancePaused;
    if (resume) requestHeart("Sensore battito non riavviato");
    var value = core.pack(mode === "app" ? mode : enabled);
    try {
      storage.write(collectionKey, value);
      if (storage.read(collectionKey) !== value) throw new Error("Preferenza raccolta non confermata");
    } catch (e) {
      if (resume) env.hrm(false);
      throw e;
    }
    appUntil = probeUntil = 0;
    appScope = undefined;
    state.collectionMode = mode; state.collectionEnabled = enabled;
    if (mode !== "active") {
      state.values = {};
      quietSensors();
    } else if (resume) {
      sensorHealth.hrmRequested = true;
      scheduleCollection();
    }
    changed();
    return mode;
  }

  function setCollection(enabled) {
    if (typeof enabled !== "boolean") throw new Error("Comando raccolta non valido");
    setCollectionMode(enabled ? "active" : "off");
    return enabled;
  }

  // Explicit preparation hold: drain the archive before a fresh offline trial.
  // This neither erases data nor releases the management/UI listeners.
  function pauseRecording(paused) {
    if (disposed) throw new Error("Software non attivo");
    var next = paused === true;
    if ((state.maintenancePaused === true) === next) return;
    if (next) {
      state.maintenancePaused = true;
      quietSensors();
    } else {
      // A failed resume must remain visibly paused, with no false running proof.
      var resume = state.running && state.collectionEnabled &&
        (state.collectionMode !== "app" || appUntil > clock.now());
      if (resume) requestHeart("Sensore battito non riavviato");
      sensorHealth.hrmRequested = resume;
      state.maintenancePaused = false;
      if (resume) scheduleCollection();
    }
    changed();
  }
  // Installer-only sensor check: bounded in RAM, no user records or alerts.
  function clearDisplayGrace() {
    var id = displayGraceTimer;
    displayGraceTimer = undefined;
    if (id !== undefined) clock.clearTimeout(id);
  }
  function probeSensors(purpose) {
    if (!disposed && state.running && purpose === "display" && probePurpose === "display" && probeUntil > clock.now() &&
        state.collectionMode === "app" && appUntil <= clock.now() && !state.maintenancePaused) {
      // A quick second look reuses the live sensor and its timestamped values.
      // No flash write, recording window or extra HRM power cycle.
      clearDisplayGrace(); probeUntil = clock.now() + 65000;
      pressure(); changed(); return true;
    }
    if (purpose !== "display" && probePurpose === "display" && probeUntil > clock.now()) {
      clearDisplayGrace();
      probePurpose = "installer"; probeUntil = clock.now() + 65000; return true;
    }
    if (state.collectionMode !== "app" || !state.running || state.maintenancePaused ||
        appUntil > clock.now() || probeUntil > clock.now()) return false;
    // A just-expired App lease may still own the next scheduled tick.
    // Reclaim it as a display probe without a journal write or stale scope.
    appUntil = 0; appScope = undefined;
    if (timer === undefined) requestHeart();
    probeUntil = clock.now() + 65000;
    probePurpose = purpose === "display" ? "display" : "installer";
    if (probePurpose === "display") {
      // Keep valid, recent values visible while the sensor reacquires. Their
      // original timestamps remain unchanged; stale or future values expire.
      var now = clock.now();
      Object.keys(state.values).forEach(function(field) {
        var value = state.values[field];
        if (!value || typeof value.at !== "number" || !isFinite(value.at) ||
            now < value.at || now - value.at > 45000) delete state.values[field];
      });
    }
    sensorHealth.hrmRequested = true;
    scheduleCollection();
    return true;
  }
  function endDisplayRead() {
    if (probePurpose !== "display") return false;
    if (displayGraceTimer !== undefined) return true;
    // Keep optical acquisition warm for at most 15 seconds after LCD standby.
    // The existing display-only path still cannot append samples or alerts.
    displayGraceTimer = clock.setTimeout(function() {
      displayGraceTimer = undefined;
      if (probePurpose !== "display") return;
      probeUntil = 0; probePurpose = undefined;
      if (state.collectionMode === "app" && appUntil <= clock.now()) quietSensors();
    }, 15000);
    return true;
  }
  // Only a bonded relay may ask for this bounded, RAM-only head start.
  function prepareHeart() {
    if (intervalMs !== 30000 || !probeSensors("installer")) return null;
    var now = clock.now();
    probeUntil = now + intervalMs;
    return now;
  }
  function setAppSession(seconds, scope, firstAt, preparedAt) {
    if (state.collectionMode !== "app") return false;
    if (seconds === 0) {
      probeUntil = 0; probePurpose = undefined;
      appUntil = 0; appScope = undefined; quietSensors(); changed(); return false;
    }
    scope = scope || (state.policy && state.policy.scope);
    if (!state.running || state.maintenancePaused || !scope ||
        typeof seconds !== "number" || seconds < 1 || seconds > 86400 || Math.floor(seconds) !== seconds)
      throw new Error("Sessione App non disponibile");
    var resume = timer === undefined || appUntil <= clock.now() || appScope !== scope;
    if (timer === undefined) requestHeart("Sensore battito non riavviato");
    else if (resume) { clock.clearInterval(timer); timer = undefined; }
    var beat = state.values.battito, now = clock.now();
    // Reject display readings, stale probes and samples outside this window.
    var ready = probePurpose === "installer" && probeUntil > now &&
      typeof preparedAt === "number" && typeof firstAt === "number" &&
      firstAt >= now + 2000 && firstAt <= now + intervalMs &&
      beat && beat.at > preparedAt && beat.at <= now && beat.at >= firstAt - intervalMs;
    clearDisplayGrace();
    probeUntil = 0; probePurpose = undefined;
    appScope = scope;
    appUntil = clock.now() + seconds * 1000;
    if (resume) { sensorHealth.hrmRequested = true; scheduleCollection(firstAt, ready ? beat : undefined); changed(); }
    return true;
  }
  function dispose() {
    clearDisplayGrace();
    disposed = true; state.running = false; sensorHealth.hrmRequested = false;
    if (pressureLead !== undefined) clock.clearTimeout(pressureLead);
    pressureLead = undefined;
    if (timer !== undefined) clock.clearInterval(timer);
    timer = undefined;
    if (notifyTimer !== undefined) clock.clearTimeout(notifyTimer);
    notifyTimer = undefined;
    clearPressureTimer();
    env.off("HRM", onHeart); env.off("connect", connected); env.off("disconnect", disconnected);
    env.hrm(false); listeners = [];
  }
  return {state: state, prepareHeart: prepareHeart, probeSensors: probeSensors, startDisplayRead: function() { return probeSensors("display"); }, endDisplayRead: endDisplayRead, health: health, start: start, dispose: dispose, pauseRecording: pauseRecording, setCollection: setCollection, setCollectionMode: setCollectionMode, setAppSession: setAppSession, appSessionActive: function() { return state.collectionMode === 'app' && appUntil > clock.now(); }, installPolicy: installPolicy, respond: respond,
    administration: env.administration || null, bindAppOwner: bindAppOwner,
    displaySettings: new core.DisplayPreferences(storage),
    samples: samples, events: events, timeHistory: timeHistory, tick: tick,
    readClock: function() { if (!timeTracker) throw new Error("Controllo orario non disponibile"); observeTime(); return timeTracker.status(); },
    syncClock: function(req) { if (!timeTracker) throw new Error("Controllo orario non disponibile"); return timeTracker.sync(req); },
    setLocalClock: function(req) { if (!timeTracker) throw new Error("Controllo orario non disponibile"); return timeTracker.manual(req); },
    onChange: function(fn) { listeners.push(fn); return function() { listeners = listeners.filter(function(v) { return v !== fn; }); }; },
    changed: changed};
};
