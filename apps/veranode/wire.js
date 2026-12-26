/* Bounded, paced JSON RPC over a dedicated encrypted BLE characteristic.
 * Assigned App collection uses the bonded phone; management keeps local consent.
 */
exports.service = "d4a10000-7b2c-4c61-9e3a-5f42616e676c";
exports.request = "d4a10001-7b2c-4c61-9e3a-5f42616e676c";
exports.response = "d4a10002-7b2c-4c61-9e3a-5f42616e676c";
exports.create = function(env) {
  var dropping = false, buffer = "", owner = null, displaySession = null, pending = null, replies = [], timer, consentTimer, displayTimer, closed = false;
  var replyOptions = {};
  var diagnostics = env.node.state.management = {bytes: 0, frames: 0, parseErrors: 0, invalidIds: 0, requests: 0, authorizations: 0, decisions: 0, responses: 0, lastOp: null, lastError: null};
  function ascii(value) {
    return JSON.stringify(value).replace(/[^\x20-\x7e]/g, function(c) {
      return "\\u" + ("0000" + c.charCodeAt(0).toString(16)).slice(-4);
    }) + "\n";
  }
  function pump() {
    timer = undefined;
    if (closed || !replies.length) return;
    var size = env.chunkSize ? env.chunkSize() : 20;
    if (typeof size !== "number" || !isFinite(size) || size < 20) size = 20;
    size = Math.min(180, Math.floor(size));
    if (replies[0].safeTransport) size = 20;
    var item = replies[0], part = item.text.slice(item.at, item.at + size);
    try { env.send(part); } catch (e) { reset(); return; }
    item.at += part.length;
    if (item.at >= item.text.length) replies.shift();
    if (replies.length) timer = env.clock.setTimeout(pump, 25);
  }
  function answer(id, result, error) {
    diagnostics.responses++; diagnostics.lastError = error || null;
    var options = replyOptions["$" + id] || {}; delete replyOptions["$" + id];
    if (replies.length >= 4) return;
    var text = ascii(error ? {id: id, ok: false, error: error} : {id: id, ok: true, result: result});
    if (text.length > 8183) text = ascii({id: id, ok: false, error: "Risposta troppo grande"});
    if (options.integrity) {
      text = text.slice(0, -1);
      // CRC32 is native on Bangle.js 2. Keep legacy FNV replies unless the
      // client explicitly requests CRC32 and this runtime supplies it.
      if (options.checksum === "crc32" && typeof env.crc32 === "function") {
        text += "#c" + ("00000000" + (env.crc32(text) >>> 0).toString(16)).slice(-8) + "\n";
      } else {
      var hash = 0x811c9dc5;
      for (var i = 0; i < text.length; i++) {
        hash ^= text.charCodeAt(i);
        hash += (hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24);
        hash = hash >>> 0;
      }
      text += "#" + ("00000000" + hash.toString(16)).slice(-8) + "\n";
      }
    }
    replies.push({text: text, at: 0, safeTransport: options.safeTransport === true});
    if (!timer) pump();
  }
  function clearDisplay() {
    displaySession=null;
    if(displayTimer)env.clock.clearTimeout(displayTimer);
    displayTimer=undefined;
  }
  function clearConsent() {
    if (consentTimer) env.clock.clearTimeout(consentTimer);
    consentTimer = undefined; pending = null; env.consent(null);
  }
  var relayGrant;
  function decide(approved) {
    if (!pending) return false;
    diagnostics.decisions++;
    var req = pending;
    if (approved && env.encrypted()) {
      if(req.op==="authorize_display") {
        clearDisplay();displaySession={active:true};
        displayTimer=env.clock.setTimeout(clearDisplay,300000);
      }
      else {
        owner = {user: req.user, scope: req.scope, relay: !!req.relayKey,
          pair: req.pairSettings === true, deviceId:req.deviceId, assignmentId:req.assignmentId};
        if (req.relayKey) relayGrant = {key:req.relayKey, user:req.user, scope:req.scope};
      }
    }
    env.node.state.peerName = (owner || displaySession) && typeof req.peerName === "string" ? req.peerName : null;
    if (env.node.changed) env.node.changed();
    clearConsent(); answer(req.id, {authorized: !!(owner || displaySession)}, (owner || displaySession) ? null : "Collegamento non autorizzato");
    return true;
  }
  // The trusted relay can advance only the server's 36-hour series.
  // Never accept a replacement profile, context, rule or clock from this command.
  function renewal() {
    var p = env.node.state.policy;
    if (!owner || !owner.relay || !env.bonded || !env.bonded() || !p || p.v !== 1 ||
        p.user !== owner.user || p.scope !== owner.scope || p.mac !== env.mac ||
        !Array.isArray(p.rules) || p.rules.length || !env.trustedRenewal ||
        !env.trustedRenewal(p)) return null;
    return {revision:p.revision,expiresAt:p.expiresAt};
  }
  function renew(req) {
    var previous = renewal(), step = 129600000;
    if (!previous || !env.node.appSessionActive() || req.base !== previous.revision ||
        typeof req.revision !== "number" || Math.floor(req.revision) !== req.revision ||
        req.revision <= previous.revision || req.revision > 2147483647 ||
        req.profile !== undefined || req.rules !== undefined)
      throw new Error("Rinnovo non autorizzato");
    var now = env.clock.now(), expiry = previous.expiresAt + (req.revision-previous.revision)*step;
    if (expiry !== req.expiresAt || !(expiry > now + 43200000 && expiry <= now + 172800000))
      throw new Error("Rinnovo fuori finestra");
    var next = JSON.parse(JSON.stringify(env.node.state.policy));
    next.expiresAt = expiry;
    next.revision = req.revision;
    env.node.installPolicy(next,true);
    return renewal();
  }
  function peer() {
    return env.encrypted() && env.bonded && env.bonded() && env.assignedPeer && env.assignedPeer();
  }
  function sameAssignment(p, req) {
    return p.deviceId === req.deviceId && p.assignmentId === req.assignmentId && p.peer === peer();
  }
  function settingsState() {
    var p = env.node.state.policy;
    if (p && p.v === 2) {
      return {deviceId:p.deviceId,assignmentId:p.assignmentId,generation:p.generation,
        paired:p.alertSync,ruleCount:p.rules.length,revision:p.revision};
    }
    return {generation:0,paired:false,ruleCount:p ? p.rules.length : 0};
  }
  function syncSettings(req) {
    var n=env.node,p=n.state.policy,key=peer(),managed=p && p.v===2;
    if (!key || !owner || !owner.deviceId || !owner.assignmentId ||
        req.deviceId!==owner.deviceId || req.assignmentId!==owner.assignmentId ||
        req.user!==owner.user || req.scope!==owner.scope || req.mac!==env.mac ||
        (managed && !sameAssignment(p,req)) || n.state.storageError || n.state.maintenancePaused ||
        !Array.isArray(req.rules) || req.rules.length>4 || (owner.relay && !n.appSessionActive()))
      throw Error("Assegnazione non valida");
    // A previous collection grant may never enable alerts or change their limits.
    var canAlert=!!(owner.pair || (managed && p.alertSync));
    if (!owner.pair && (!owner.relay || (!managed && !renewal()) || (!canAlert && req.rules.length)))
      throw Error("Collega il Bangle per gli avvisi");
    if (managed && req.generation === p.generation) {
      // A repeated request after a lost reply must never replace active rules.
      if (req.rules.length!==p.rules.length || req.rules.some(function(r,i){
        var saved=p.rules[i];
        return !r || ["id","metric","direction","enter","exit","durationMs","qualityMin",
          "maxAgeMs","maxGapMs","severity","source"].some(function(k){return r[k]!==saved[k];});
      })) throw Error("Regole incoerenti");
      if (!owner.pair || p.alertSync) return settingsState();
    }
    if (managed && req.generation < p.generation) throw Error("Impostazioni superate");
    req.rules.forEach(function(r){
      if (!r || r.id!==r.metric+"_"+r.direction || r.edit!==undefined || r.presentation!==undefined ||
          (r.direction==="high" ? r.exit>=r.enter : r.exit<=r.enter)) throw Error("Regola non valida");
    });
    if (n.events.pending() && (p && p.rules.length)) throw Error("Prima recupera gli avvisi");
    n.installPolicy({v:2,user:owner.user,scope:owner.scope,mac:env.mac,revision:p?p.revision+1:1,
      deviceId:req.deviceId,assignmentId:req.assignmentId,generation:req.generation,
      peer:key,alertSync:canAlert,rules:req.rules},true);
    return settingsState();
  }
  // Separate, opt-in authorization. The PIN-approved installer pinned the
  // server context before boot. No bearer token, PIN or relay claim is trusted.
  function pairPhone(r) {
    var n=env.node,p=n.state.policy,k=peer(),now=env.clock.now();
    if (r.rules!==undefined || r.relayKey!==undefined || !k || !p || p.v!==2 || pending || owner || displaySession || !env.alertInstallation ||
        n.appSessionActive() || n.state.storageError || n.state.maintenancePaused ||
        p.mac!==env.mac || p.peer!==k || p.rules.length || p.generation!==r.generation ||
        typeof r.context!=="string" || r.context.length>1200 ||
        typeof r.proof!=="string" || r.proof.length!==64 || !/^[a-f0-9]+$/.test(r.proof))
      throw Error("Contesto");
    var a=env.alertInstallation(),b=a && a.binding;
    if (!b || !b.operationId || b.operationId!==r.operationId || b.deviceId!==p.deviceId ||
        b.mac!==p.mac || a.hash(r.context)!==b.contextSha256) throw Error("Installazione");
    var c=JSON.parse(r.context),g=c.alert_link;
    if (!g || g.v!==1 || c.actor_id!==b.actorId || c.device_active!==true ||
        c.device_id!==p.deviceId || c.assignment_id!==p.assignmentId || c.user_uuid!==p.user ||
        c.mac!==p.mac || p.scope!==g.origin+"."+p.user+"."+c.company_id ||
        g.generation!==p.generation || !(now>=g.issued*1000 && now<g.until*1000) ||
        g.until-g.issued>7200 || a.hash(r.proof)!==g.digest || peer()!==k)
      throw Error("Permesso");
    if (p.alertSync) return settingsState();
    if (n.events.pending() || n.samples.pending() || n.state.queue.length) throw Error("Consegna");
    // Install only the empty, approved assignment. No rules, owner session,
    // administrative capabilities or supplied policy can be injected here.
    var next=JSON.parse(JSON.stringify(p));
    next.alertSync=true;
    next.revision++;
    n.installPolicy(next,true);
    return settingsState();
  }
  function handle(req) {
    // Espruino does not implement bounded regex repetitions such as {1,40}.
    if (!req || typeof req.id !== "string" || req.id.length < 1 || req.id.length > 40 || !/^[a-z0-9_-]+$/i.test(req.id)) { diagnostics.invalidIds++; return; }
    replyOptions["$" + req.id] = {integrity: req.integrity === true, checksum: req.checksum, safeTransport: req.safeTransport === true};
    diagnostics.requests++; diagnostics.lastOp = req.op;
    if (req.op === "authorize") diagnostics.authorizations++;
    // Public transport metadata only. No identity, samples or authorization.
    if (req.op === "link_security") {
      var security = {encrypted: !!env.encrypted()};
      if (env.assignedPeer) security.assignmentSettings=2;
      if (env.alertInstallation) security.phoneAlertLink=1;
      if (typeof env.bonded === "function" && typeof env.node.bindAppOwner === "function")
        security.assignedCollection = true;
      answer(req.id, security); return;
    }
    if (!env.encrypted()) { answer(req.id, null, "Collegamento cifrato richiesto"); return; }
    if (req.op==="pair_phone") {
      try { answer(req.id,pairPhone(req)); }
      catch (_) { answer(req.id,null,"Collegamento avvisi non autorizzato o non disponibile"); }
      return;
    }
    // This grants only harmless display settings after local physical consent.
    // No server token is interpreted or claimed to be verified by the watch.
    if(req.op==="authorize_display") {
      if(pending){answer(req.id,null,"Conferma gia in corso");return;}
      if(req.mac!==env.mac){answer(req.id,null,"Contesto non valido");return;}
      if(req.peerName!==undefined && (typeof req.peerName!=="string" || !req.peerName.trim() || req.peerName.length>32 || /[\x00-\x1f\x7f]/.test(req.peerName))){answer(req.id,null,"Nome dispositivo non valido");return;}
      owner=null;clearDisplay();env.node.state.peerName=null;pending=req;
      env.consent({id:req.id,purpose:"display",decide:decide});
      consentTimer=env.clock.setTimeout(function(){decide(false);},60000);return;
    }
    if (req.op === "collection_resume") {
      var policy = env.node.state.policy;
      if (pending || owner || displaySession || !relayGrant || relayGrant.key !== req.relayKey ||
          (policy && policy.v===2 && (!sameAssignment(policy,relayGrant) || !sameAssignment(policy,req))) ||
          (typeof env.bonded === "function" && !env.bonded()) ||
          (policy && (policy.user !== relayGrant.user || policy.scope !== relayGrant.scope)) ||
          req.mac !== env.mac || !env.node.appSessionActive()) {
        answer(req.id, {authorized:false}); return;
      }
      owner = {user:relayGrant.user, scope:relayGrant.scope, relay:true,deviceId:relayGrant.deviceId,assignmentId:relayGrant.assignmentId};
      answer(req.id,{authorized:true}); return;
    }
    if (req.op === "authorize") {
      if (req.relayKey !== undefined && (typeof req.relayKey !== "string" ||
          req.relayKey.length !== 36 || !/^[a-f0-9-]+$/.test(req.relayKey))) {
        answer(req.id,null,"Chiave sessione non valida");return;
      }
      if (pending) { answer(req.id, null, "Conferma gia in corso"); return; }
      if (typeof req.user !== "string" || req.user.length !== 36 || !/^[0-9a-f-]+$/i.test(req.user) ||
          typeof req.scope !== "string" || !req.scope || req.scope.length > 120 || req.mac !== env.mac) {
        answer(req.id, null, "Contesto non valido"); return;
      }
      if (req.peerName !== undefined && (typeof req.peerName !== "string" ||
          !req.peerName.trim() || req.peerName.length > 32 || /[\x00-\x1f\x7f]/.test(req.peerName))) {
        answer(req.id, null, "Nome dispositivo non valido"); return;
      }
      var policy = env.node.state.policy;
      if (policy && (policy.user !== req.user || policy.scope !== req.scope)) {
        answer(req.id, null, "Device assegnato a un altro contesto"); return;
      }
      if ((policy && policy.v===2 && !sameAssignment(policy,req)) ||
          (req.pairSettings && (req.relayKey || !peer() || !req.deviceId || !req.assignmentId))) {
        answer(req.id,null,"Verifica assegnazione e telefono associato");return;
      }
      // Mobile verifies the current assignment with Vera before opening this
      // relay. First use trusts that assigned App on an already bonded phone;
      // persist its context before authorizing, then reject context changes.
      // This is not server-signature verification by the watch.
      if (req.relayKey && typeof env.bonded === "function") {
        if (!env.bonded()) { answer(req.id, null, "Galaxy non associato al Bangle"); return; }
        try { env.node.bindAppOwner(req.user, req.scope); }
        catch (e) { answer(req.id, null, e.message || "Legame App da verificare"); return; }
        relayGrant = {key: req.relayKey, user: req.user, scope: req.scope,deviceId:req.deviceId,assignmentId:req.assignmentId};
        owner = {user: req.user, scope: req.scope, relay: true,deviceId:req.deviceId,assignmentId:req.assignmentId};
        if (req.prepareHeart === true && env.node.prepareHeart) {
          try { owner.preparedAt = env.node.prepareHeart(); }
          catch (_) { /* Session startup retries sensor power normally. */ }
        }
        clearDisplay(); env.node.state.peerName = req.peerName || null;
        if (env.node.changed) env.node.changed();
        answer(req.id, {authorized: true, authorization: "assigned-bond-v1"}); return;
      }
      owner = null; clearDisplay(); env.node.state.peerName = null; pending = req;
      env.consent({id: req.id, user: req.user, scope: req.scope, purpose:req.pairSettings?"settings":"management", decide: decide});
      consentTimer = env.clock.setTimeout(function() { decide(false); }, 60000);
      return;
    }
    if (req.op === "revoke") { owner = null; clearDisplay(); clearConsent(); answer(req.id, {revoked: true}); return; }
    if(!owner && displaySession && req.op!=="settings_get" && req.op!=="settings_set") {answer(req.id,null,"Sessione limitata al display");return;}
    if (!owner && !displaySession) { answer(req.id, null, "Conferma sul Bangle richiesta"); return; }
    if (owner && owner.pair && !["status","sync_settings"].includes(req.op)) {
      answer(req.id,null,"Solo impostazioni automatiche");return;
    }
    if (owner && owner.relay && !["status","sync_settings","clock","clock_sync","batch","sample_index","ack","collection_state","collection_session","renew_collection"].includes(req.op)) {
      answer(req.id,null,"Sessione limitata alla raccolta");return;
    }
    if (owner && owner.relay && req.op === "clock_sync" && req.source !== "vera_server") {
      answer(req.id,null,"Riferimento Vera richiesto per la raccolta");return;
    }
    try {
      var node = env.node, state = node.state;
      if (req.op === "status") {
        var snapshot = {version: "0.2.0", mac: env.mac, revision: state.policy ? state.policy.revision : null,
          sampleEpoch: node.samples.checkpoint.epoch, sampleHigh: node.samples.next - 1,
          sampleAck: node.samples.checkpoint.ack, sampleDiscardedThrough: node.samples.checkpoint.discardedThrough || 0,
          sampleAdministrativePending: !!node.samples.eraseLock, eventEpoch: node.events.checkpoint.epoch,
          eventHigh: node.events.next - 1, eventAck: node.events.checkpoint.ack,
          live: state.running && state.collectionEnabled !== false, capabilities: {light: true, sound: true, soundWeak: true, vibration: true, touch: true, clockTracking: !!node.timeHistory, manualClock: !!node.timeHistory && typeof node.setLocalClock === "function"}};
        if (node.timeHistory) {
          snapshot.capabilities.clockServerSync = true;
          // Observe first, then freeze journal counters for this snapshot.
          snapshot.clock = node.readClock();
          snapshot.timeEpoch = node.timeHistory.checkpoint.epoch;
          snapshot.timeHigh = node.timeHistory.next - 1; snapshot.timeAck = node.timeHistory.checkpoint.ack;
        }
        snapshot.buffers = {samples: node.samples.stats(), events: node.events.stats()};
        if (node.timeHistory) snapshot.buffers.clock = node.timeHistory.stats();
        snapshot.transfer = {chunkBytes: env.chunkSize ? env.chunkSize() : 20, batchRecords: 4, sampleIndexRecords: 16, integrity: "fnv1a32"};
        snapshot.recordIntervalMs = state.recordIntervalMs;
        snapshot.recordingBlocked = state.paused === true || state.maintenancePaused === true || state.collectionEnabled === false;
        snapshot.capabilities.collectionControl = typeof node.setCollection === "function";
        if (snapshot.capabilities.collectionControl) snapshot.collectionEnabled = state.collectionEnabled;
        snapshot.capabilities.collectionModes = typeof node.setCollectionMode === "function";
        if (snapshot.capabilities.collectionModes) snapshot.collectionMode = state.collectionMode;
        if (node.appSessionActive) snapshot.appSessionActive = node.appSessionActive();
        snapshot.preparationPaused = state.maintenancePaused === true;
        snapshot.storageError = state.storageError;
        if (node.health) snapshot.acquisitionHealth = node.health();
        snapshot.contextConfigured = !!state.policy;
        snapshot.configuration = state.policy ? {user:state.policy.user,scope:state.policy.scope,
          revision:state.policy.revision,expiresAt:state.policy.expiresAt,
          stale:state.policy.v!==2 && env.clock.now()>=state.policy.expiresAt} : null;
        if (env.assignedPeer) snapshot.settings=settingsState();
        if (state.policy && state.policy.v===2) snapshot.configuration.automatic=true;
        snapshot.capabilities.displaySettings = !!node.displaySettings;
        snapshot.capabilities.administrativeErase = !!(node.administration && node.administration.status().executionEnabled);
        if (env.describe) {
          try { snapshot.hardware = env.describe(); }
          catch (_) { snapshot.hardwareError = true; }
        }
        answer(req.id, snapshot);
      } else if (req.op === "collection_state") {
        var collection = {mode: state.collectionMode, active: node.appSessionActive(), pending: node.samples.pending()};
        // Signal a pending journal independently from the 30 s sample cursor.
        // Values and ACKs still use the authenticated custody protocol.
        if (state.policy && owner && state.policy.scope === owner.scope &&
            state.policy.user === owner.user && state.policy.rules.length) {
          collection.eventPending = node.events.pending();
          collection.alertExpiry = state.policy.expiresAt;
          collection.alertRevision = state.policy.revision;
        }
        if (env.assignedPeer) collection.settings=settingsState();
        var offer = renewal();
        if (offer) collection.renewal = offer;
        answer(req.id, collection);
      } else if (req.op === "sync_settings") {
        answer(req.id,syncSettings(req));
      } else if (req.op === "renew_collection") {
        answer(req.id, renew(req));
      } else if (req.op === "collection_session") {
        if (req.seconds !== 0 && state.policy && (state.policy.user !== owner.user || state.policy.scope !== owner.scope))
          throw new Error("Configurazione orologio non associata alla sessione");
        var preparedAt = owner.preparedAt;
        owner.preparedAt = undefined;
        var active = node.setAppSession(req.seconds, owner.scope, req.firstAt, preparedAt);
        if (req.seconds === 0) relayGrant = null;
        answer(req.id, {active: active});
      } else if (req.op === "collection_set") {
        if (typeof node.setCollection !== "function") throw new Error("Controllo raccolta non disponibile");
        if (req.mode !== undefined) {
          if (req.enabled !== undefined || typeof node.setCollectionMode !== "function")
            throw new Error("Modalita raccolta non disponibile");
          answer(req.id, {collectionMode: node.setCollectionMode(req.mode), collectionEnabled: state.collectionEnabled});
        } else answer(req.id, {collectionEnabled: node.setCollection(req.enabled)});
      } else if (req.op === "settings_get" || req.op === "settings_set") {
        if(!node.displaySettings)throw new Error("Preferenze display non disponibili");
        answer(req.id,req.op==="settings_get"?node.displaySettings.read():node.displaySettings.set(req));
      } else if (req.op === "clock") {
        answer(req.id, node.readClock());
      } else if (req.op === "clock_sync") {
        answer(req.id, node.syncClock(req));
      } else if (req.op === "profile") {
        if (!req.profile || req.profile.v!==1 || req.profile.user !== owner.user || req.profile.scope !== owner.scope) throw new Error("Profilo fuori contesto");
        var revision = node.installPolicy(req.profile, true);
        answer(req.id, {appliedRevision: revision});
      } else if (req.op === "admin_status" || req.op === "admin_challenge" || req.op === "admin_offer" || req.op === "admin_plan") {
        if (!node.administration || !node.administration.status().executionEnabled)
          throw new Error("Cancellazione protetta non abilitata");
        if (req.op === "admin_status") answer(req.id,node.administration.status());
        else if(req.op === "admin_challenge") {
          var challengeBody=node.administration.prepare(req.operationId);
          var initialPlan=node.administration.plan(req.operationId);
          answer(req.id,{body:challengeBody,segment_plan:initialPlan.slice(0,16),plan_count:initialPlan.length,next_offset:initialPlan.length>16?16:null});
        } else if(req.op === "admin_plan") {
          var plan=node.administration.plan(req.operationId),offset=req.offset;
          if(typeof offset!=="number" || offset<0 || offset>=plan.length || Math.floor(offset)!==offset || offset%16!==0)throw new Error("Pagina piano non valida");
          answer(req.id,{operationId:req.operationId,offset:offset,segment_plan:plan.slice(offset,offset+16),plan_count:plan.length,next_offset:offset+16<plan.length?offset+16:null});
        }
        else {node.administration.offer(req.grant);answer(req.id,{confirmationRequired:true});}
        // Destruction can only be confirmed from the watch UI. No BLE execute op.
      } else if (req.op === "sample_index") {
        var samples = node.samples;
        if (req.epoch !== samples.checkpoint.epoch) throw new Error("Archivio cambiato");
        var limit = req.limit;
        if (typeof limit !== "number" || Math.floor(limit) !== limit || limit < 1 || limit > 16)
          throw new Error("Limite indice non valido");
        var index = samples.readBatch(req.after, limit).map(function(row) { return [row.seq, row.at]; });
        answer(req.id, {epoch: samples.checkpoint.epoch, index: index});
      } else if (req.op === "batch" || req.op === "ack") {
        if (!["samples", "events", "clock"].includes(req.stream)) throw new Error("Archivio non valido");
        var journal = req.stream === "samples" ? node.samples : req.stream === "events" ? node.events : node.timeHistory;
        if (!journal) throw new Error("Archivio non disponibile");
        if (req.epoch !== journal.checkpoint.epoch) throw new Error("Archivio cambiato");
        if (req.op === "batch") answer(req.id, {rows: journal.readBatch(req.after, 4)});
        else {
          if (req.custody !== true) throw new Error("Custodia non confermata");
          journal.ack(req.epoch, req.sequence); answer(req.id, {acknowledged: journal.checkpoint.ack});
        }
      } else throw new Error("Operazione non supportata");
    } catch (e) { answer(req.id, null, e.message || "Operazione fallita"); }
  }
  function receive(bytes) {
    if (closed) return;
    diagnostics.bytes += bytes.length;
    for (var i = 0; i < bytes.length; i++) {
      if (dropping) { if (bytes[i] === 10) dropping = false; continue; }
      if (bytes[i] > 127 || bytes[i] < 0) { buffer = ""; dropping = true; continue; }
      if (bytes[i] === 10) {
        var line = buffer; buffer = ""; diagnostics.frames++;
        var req;
        try { req = JSON.parse(line); } catch (e) { diagnostics.parseErrors++; continue; }
        try { handle(req); } catch (e) {
          // Never leak request data or confuse runtime failures with malformed JSON.
          diagnostics.lastError = "Errore interno gestione";
          owner = null; clearDisplay();
          try { clearConsent(); } catch (_) { /* UI failure must still revoke authorization. */ }
          if (req && typeof req.id === "string" && req.id.length <= 40 && /^[a-z0-9_-]+$/i.test(req.id)) {
            answer(req.id, null, "Errore interno gestione");
          }
        }
      } else {
        buffer += String.fromCharCode(bytes[i]);
        if (buffer.length > 8192) { buffer = ""; dropping = true; }
      }
    }
  }
  function reset() {
    replyOptions = {}; owner = null; clearDisplay(); env.node.state.peerName = null; buffer = ""; dropping = false; replies = [];
    if (timer) env.clock.clearTimeout(timer); timer = undefined;
    clearConsent();
  }
  return {receive: receive, reset: reset, decide: decide,
    dispose: function() { reset(); closed = true; }};
};
