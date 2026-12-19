// Jadispara Py · versión de prueba. Solo ubicación: retos de punto A a punto B.
{
  const TOL = 40;          // metros: qué tan cerca de la ruta cuenta
  const STEP = 25;         // metros entre puntos de control de la ruta
  const NEED = 0.8;        // parte de la ruta que hay que recorrer
  const MAX_SPEED = 7;     // m/s (~25 km/h): más rápido no es correr
  const KEY = 'jadispara-prueba-v1';

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  // ---------- datos guardados en el teléfono ----------
  let data = { pts: 0, routes: [], done: [], allowed: false };
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s) data = Object.assign(data, s); } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {} };

  // ---------- geometría ----------
  const R = 6371000, rad = (d) => d * Math.PI / 180;
  function dist(a, b) {
    const dLat = rad(b[0] - a[0]), dLng = rad(b[1] - a[1]);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  function routeLength(c) { let L = 0; for (let i = 1; i < c.length; i++) L += dist(c[i - 1], c[i]); return L; }
  function checkpoints(c) { // puntos cada STEP metros a lo largo de la ruta
    const out = [c[0]];
    for (let i = 1; i < c.length; i++) {
      const a = c[i - 1], b = c[i], d = dist(a, b), n = Math.max(1, Math.round(d / STEP));
      for (let k = 1; k <= n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
    }
    return out;
  }
  const fmtLen = (m) => m < 1000 ? Math.round(m / 10) * 10 + ' m' : (m / 1000).toFixed(1).replace('.', ',') + ' km';

  // ---------- mapa ----------
  const map = L.map('map', { zoomControl: false, attributionControl: true }).setView([-25.2867, -57.647], 14);
  // mapa: OpenStreetMap; si sus imágenes fallan, se usa CARTO
  const TILES = [
    ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: '© Esri, HERE, Garmin, © OpenStreetMap' }],
    ['https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }],
    ['https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', { maxZoom: 19, subdomains: 'abcd', attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> © <a href="https://carto.com/attributions">CARTO</a>' }]
  ];
  function info() {
    const el = document.getElementById('map-info'); if (!el) return;
    el.textContent = 'v5 · Mapa ' + (tileIdx + 1) + ' · cargó ' + tileOk + ' · falló ' + tileErr + ' · ' + (navigator.onLine ? 'con internet' : 'SIN internet');
  }
  let tileIdx = 0, tileErr = 0, tileOk = 0, tiles = null;
  function useTiles(i) {
    if (tiles) map.removeLayer(tiles);
    tileIdx = i; tileErr = 0; tileOk = 0;
    tiles = L.tileLayer(TILES[i][0], TILES[i][1]).addTo(map);
    tiles.on('tileload', () => { tileOk++; info(); });
    tiles.on('tileerror', () => { info(); if (++tileErr >= 4 && tileOk === 0 && tileIdx + 1 < TILES.length) useTiles(tileIdx + 1); });
  }
  useTiles(0);
  document.getElementById('btn-tiles').onclick = () => {
    useTiles((tileIdx + 1) % TILES.length);
    toast('Mapa ' + (tileIdx + 1) + ' de ' + TILES.length); info();
  };
  const layer = L.layerGroup().addTo(map);
  const icon = (cls, txt, s) => L.divIcon({ className: '', html: `<div class="mk ${cls}" style="width:${s}px;height:${s}px">${txt}</div>`, iconSize: [s, s], iconAnchor: [s / 2, s / 2] });
  let meMarker = null, myPos = null;

  function drawRoute(r, opts = {}) {
    const line = L.polyline(r.coords, { color: '#FF5A36', weight: opts.thin ? 4 : 7, opacity: opts.faded ? 0.5 : 1, lineJoin: 'round' }).addTo(layer);
    L.marker(r.coords[0], { icon: icon('a', 'A', 26) }).addTo(layer);
    if (r.coords.length > 1) L.marker(r.coords[r.coords.length - 1], { icon: icon('b', 'B', 30) }).addTo(layer);
    if (opts.onClick) line.on('click', opts.onClick);
    return line;
  }
  function showMe(p) {
    myPos = p;
    if (!meMarker) meMarker = L.marker(p, { icon: icon('me', '', 18), zIndexOffset: 1000 }).addTo(map);
    else meMarker.setLatLng(p);
  }

  // ---------- navegación ----------
  let view = '';
  function go(v) {
    view = v;
    document.querySelectorAll('.view').forEach((s) => s.classList.toggle('on', s.id === 'v-' + v));
    if (v === 'map') renderMap();
    if (v === 'prizes') renderPrizes();
    if (v === 'home') { renderHome(); $('v-home').scrollTop = 0; }
    setTimeout(() => map.invalidateSize(), 50);
  }
  document.addEventListener('click', (e) => { const g = e.target.closest('[data-go]'); if (g) go(g.dataset.go); });

  let toastT;
  function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); }

  // ---------- permiso de ubicación ----------
  function locate(cb, onErr) {
    if (!navigator.geolocation) { onErr && onErr('Este navegador no tiene GPS.'); return; }
    navigator.geolocation.getCurrentPosition((p) => cb([p.coords.latitude, p.coords.longitude]),
      (e) => onErr && onErr(e.code === 1 ? 'No diste permiso de ubicación. Actívalo en los ajustes del navegador.' : 'No se pudo obtener tu ubicación. Intenta al aire libre.'),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 });
  }
  $('btn-allow').onclick = () => {
    $('welcome-err').hidden = true;
    locate((p) => { data.allowed = true; save(); showMe(p); map.setView(p, 16); go('home'); },
      (m) => { $('welcome-err').textContent = m; $('welcome-err').hidden = false; });
  };

  // ---------- lista de retos ----------
  function renderMap() {
    layer.clearLayers();
    $('pts-top').textContent = data.pts.toLocaleString('es');
    const list = $('route-list');
    if (!data.routes.length) {
      list.innerHTML = '<h2>Aún no hay retos</h2><p class="empty">Crea uno de prueba: marca en el mapa una salida (A) y una llegada (B), por ejemplo de un parque a la universidad.</p>';
    } else {
      list.innerHTML = '<h2>Retos</h2>' + data.routes.map((r) => `<button class="route" data-id="${esc(r.id)}"><span class="ic">A→B</span><span class="t"><b>${esc(r.name)}</b><span>De A a B</span></span><span class="p">+${r.pts}</span></button>`).join('');
      const all = [];
      data.routes.forEach((r) => { drawRoute(r, { thin: true, onClick: () => openDetail(r.id) }); all.push(...r.coords); });
      if (all.length && !myPos) map.fitBounds(all, { padding: [60, 60] });
    }
    list.querySelectorAll('.route').forEach((b) => b.onclick = () => openDetail(b.dataset.id));
  }
  $('btn-prizes').onclick = () => go('prizes');

  // ---------- detalle ----------
  let current = null;
  function openDetail(id) {
    current = data.routes.find((r) => r.id === id); if (!current) return;
    go('detail'); layer.clearLayers(); drawRoute(current);
    map.fitBounds(current.coords, { paddingTopLeft: [40, 80], paddingBottomRight: [40, 280] });
    $('d-name').textContent = current.name;
    $('d-sub').textContent = 'Sigue la línea de A a B';
    $('d-pts').textContent = '+' + current.pts;
  }
  $('btn-del').onclick = () => {
    if ($('btn-del').dataset.sure !== '1') { $('btn-del').dataset.sure = '1'; $('btn-del').textContent = 'Toca otra vez para borrar'; setTimeout(() => { $('btn-del').dataset.sure = ''; $('btn-del').textContent = 'Borrar reto'; }, 3000); return; }
    data.routes = data.routes.filter((r) => r !== current); save(); $('btn-del').dataset.sure = ''; $('btn-del').textContent = 'Borrar reto'; go('map');
  };

  // ---------- crear reto ----------
  let draft = [], editing = false;
  function redrawDraft() { layer.clearLayers(); if (draft.length) drawRoute({ coords: draft }); $('btn-save').disabled = draft.length < 2; $('btn-undo').disabled = !draft.length;
    $('e-help').textContent = !draft.length ? 'Toca el mapa para marcar la salida (A).' : draft.length === 1 ? 'Ahora toca por dónde va la ruta. El último toque es la llegada (B).' : 'Sigue tocando para alargar la ruta, o guarda.'; }
  $('btn-new').onclick = () => { draft = []; editing = true; $('e-name').value = ''; $('e-pts').value = 200; go('edit'); redrawDraft(); if (myPos) map.setView(myPos, 16); };
  map.on('click', (e) => { if (view !== 'edit') return; draft.push([e.latlng.lat, e.latlng.lng]); redrawDraft(); });
  $('btn-undo').onclick = () => { draft.pop(); redrawDraft(); };
  $('btn-save').onclick = () => {
    if (draft.length < 2) return;
    const pts = Math.max(10, Math.min(5000, parseInt($('e-pts').value, 10) || 200));
    data.routes.push({ id: 'r' + Date.now(), name: $('e-name').value.trim() || 'Reto de prueba', pts, coords: draft });
    save(); editing = false; toast('Reto guardado'); go('map');
  };

  // ---------- corriendo ----------
  let run = null, watchId = null, wake = null, simT = null;
  async function keepAwake() { try { wake = await navigator.wakeLock?.request('screen'); } catch (e) {} }
  document.addEventListener('visibilitychange', () => { if (run && document.visibilityState === 'visible') keepAwake(); });

  function startRun(sim) {
    const cps = current.free ? [] : checkpoints(current.coords);
    run = { route: current, free: current.free || 0, far: 0, cps, hit: new Array(cps.length).fill(false), started: false, paused: false, track: [], fast: 0, last: null, sim, at: Date.now() };
    go('run'); layer.clearLayers(); drawRoute(current, { faded: true });
    run.trail = L.polyline([], { color: '#007AFF', weight: 5 }).addTo(layer);
    $('r-name').textContent = current.name; $('r-pts').textContent = '+' + current.pts + ' pts';
    $('btn-pause').textContent = 'Pausa'; updateRun();
    keepAwake();
    if (sim) simulate();
    else watchId = navigator.geolocation.watchPosition((p) => onFix([p.coords.latitude, p.coords.longitude], p.coords.accuracy, p.timestamp),
      () => { $('r-gps').textContent = 'GPS: sin señal'; }, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
  }
  $('btn-start').onclick = () => startRun(false);
  $('btn-sim').onclick = () => startRun(true);

  function onFix(p, acc, t) {
    if (!run || run.paused) return;
    showMe(p);
    $('r-gps').textContent = 'GPS: ±' + Math.round(acc) + ' m';
    if (acc > 60) return; // señal muy mala: no cuenta
    if (run.last) { // control de velocidad
      const dt = (t - run.last.t) / 1000, d = dist(run.last.p, p);
      if (dt > 0 && d / dt > MAX_SPEED) run.fast += d; else run.fast = Math.max(0, run.fast - d * 0.5);
    }
    run.last = { p, t };
    if (run.free) {
      if (!run.started) { run.started = true; run.origin = p; toast('¡Saliste! Camina en cualquier dirección'); }
      run.track.push(p); run.trail.setLatLngs(run.track);
      run.far = Math.max(run.far, dist(run.origin, p));
      updateRun();
      if (run.far >= run.free) finish(true);
      return;
    }
    if (!run.started) {
      if (dist(p, run.route.coords[0]) <= TOL) { run.started = true; toast('¡Saliste! Sigue la línea'); }
      else { updateRun(dist(p, run.route.coords[0])); return; }
    }
    run.track.push(p); run.trail.setLatLngs(run.track);
    run.cps.forEach((c, i) => { if (!run.hit[i] && dist(p, c) <= TOL) run.hit[i] = true; });
    updateRun();
    const B = run.route.coords[run.route.coords.length - 1];
    if (dist(p, B) <= TOL && progress() >= NEED) finish(true);
  }
  const progress = () => run.free ? Math.min(1, run.far / run.free) : run.hit.filter(Boolean).length / run.hit.length;

  function updateRun(toA) {
    if (!run) return;
    const pr = run.started ? progress() : 0;
    $('r-bar').style.width = Math.round(pr * 100) + '%';
    if (run.free && run.fast <= 200) {
      $('r-msg').textContent = run.started ? (pr < 0.5 ? 'Sigue caminando' : 'Ya casi') : 'Buscando tu ubicación…';
      $('r-sub').textContent = run.started ? 'Te faltan ' + Math.max(0, Math.round(run.free - run.far)) + ' m (en línea recta desde donde empezaste)' : 'Sal al aire libre para tener buena señal';
      return;
    }
    if (!run.started) { $('r-msg').textContent = 'Ve al punto A para empezar'; $('r-sub').textContent = toA ? 'Estás a ' + fmtLen(toA) + ' de la salida' : 'Buscando tu ubicación…'; }
    else if (run.fast > 200) { $('r-msg').textContent = 'Vas demasiado rápido'; $('r-sub').textContent = 'Los puntos son solo para quien corre a pie'; }
    else { $('r-msg').textContent = pr < 0.5 ? 'Sigue la línea' : pr < NEED ? 'Vas más de la mitad' : 'Ya casi: llega al punto B'; $('r-sub').textContent = Math.round(pr * 100) + '% de la ruta recorrida'; }
  }

  function stopTracking() {
    if (watchId != null) navigator.geolocation.clearWatch(watchId); watchId = null;
    clearInterval(simT); simT = null;
    try { wake && wake.release(); } catch (e) {} wake = null;
  }
  function finish(ok) {
    if (!run) return;
    const r = run.route, cheat = run.fast > 200, pr = run.started ? progress() : 0;
    stopTracking();
    const won = ok && !cheat;
    if (won) { data.pts += r.pts; data.done.unshift({ name: r.name, pts: r.pts, at: Date.now(), sim: run.sim }); save(); }
    $('done-icon').textContent = won ? '✓' : '!'; $('done-icon').classList.toggle('bad', !won);
    $('done-title').textContent = won ? (run.free ? '¡Prueba completada! El GPS funciona' : '¡Llegaste al punto B!') : cheat ? 'No contó: ibas demasiado rápido' : 'Corrida sin terminar';
    $('done-pts').textContent = won ? '+' + r.pts : '0';
    $('done-sub').textContent = won ? r.name + (run.sim ? ' (simulado)' : '') : 'Recorriste el ' + Math.round(pr * 100) + '% de la ruta. Para ganar hay que recorrer al menos el ' + NEED * 100 + '% y llegar a B.';
    run = null; go('done');
  }
  $('btn-stop').onclick = () => finish(false);
  $('btn-pause').onclick = () => { if (!run) return; run.paused = !run.paused; run.last = null; $('btn-pause').textContent = run.paused ? 'Seguir' : 'Pausa'; };

  // simulación: alguien corriendo a ~3 m/s por la ruta, 5 veces más rápido para probar
  function simulate() {
    const cps = checkpoints(run.route.coords);
    const pts = []; cps.forEach((c, i) => { if (i === 0) { pts.push(c); return; } const a = cps[i - 1], n = Math.max(1, Math.round(dist(a, c) / 3)); for (let k = 1; k <= n; k++) pts.push([a[0] + (c[0] - a[0]) * k / n, a[1] + (c[1] - a[1]) * k / n]); });
    let i = 0, t = Date.now();
    simT = setInterval(() => { if (!run) return; if (run.paused) return; if (i >= pts.length) { clearInterval(simT); return; } t += 1000; onFix(pts[i], 8, t); i++; }, 200);
  }

  // ---------- mis puntos ----------
  function renderPrizes() {
    $('p-total').textContent = data.pts.toLocaleString('es');
    $('p-hist').innerHTML = data.done.length ? data.done.slice(0, 30).map((d) => `<div class="row"><span>${esc(d.name)}${d.sim ? ' <small class="sub">(simulado)</small>' : ''}<br><small class="sub">${new Date(d.at).toLocaleDateString('es', { day: 'numeric', month: 'short' })}</small></span><span class="r">+${d.pts}</span></div>`).join('') : '<div class="row sub">Todavía no completaste rutas.</div>';
  }
  $('btn-reset').onclick = () => {
    if ($('btn-reset').dataset.sure !== '1') { $('btn-reset').dataset.sure = '1'; $('btn-reset').textContent = 'Toca otra vez para borrar todo'; setTimeout(() => { $('btn-reset').dataset.sure = ''; $('btn-reset').textContent = 'Borrar mis datos'; }, 3000); return; }
    data = { pts: 0, routes: [], done: [], allowed: data.allowed }; save(); $('btn-reset').dataset.sure = ''; $('btn-reset').textContent = 'Borrar mis datos'; renderPrizes();
  };

  // ---------- pantalla de inicio ----------
  const GOALS = [100, 250, 500, 1000, 2500, 5000, 10000, 25000];
  const dayKey = (t) => { const d = new Date(t); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
  const fmtPts = (n) => n.toLocaleString('es-PY');
  function renderHome() {
    const now = new Date();
    const date = now.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' });
    $('h-date').textContent = date.charAt(0).toUpperCase() + date.slice(1);
    const today = dayKey(now), byDay = {};
    data.done.forEach((d) => { const k = dayKey(d.at); byDay[k] = (byDay[k] || 0) + d.pts; });
    $('h-total').textContent = fmtPts(data.pts);
    $('h-today').textContent = '+' + fmtPts(byDay[today] || 0) + ' hoy';
    const next = GOALS.find((g) => g > data.pts) || data.pts;
    const prev = [...GOALS].reverse().find((g) => g <= data.pts) || 0;
    $('h-bar').style.width = Math.round(next > prev ? (data.pts - prev) / (next - prev) * 100 : 100) + '%';
    $('h-goal').innerHTML = data.pts >= GOALS[GOALS.length - 1] ? '¡Llegaste a la meta más alta!' : 'Te faltan <b>' + fmtPts(next - data.pts) + ' pts</b> para tu meta de <b>' + fmtPts(next) + '</b>';
    // reto destacado: el último creado
    const r = data.routes[data.routes.length - 1];
    $('h-reto').innerHTML = r
      ? `<div class="reto"><div class="split"><div><small>RETO DESTACADO</small><h2>${esc(r.name)}</h2><div>De A a B</div></div><div class="rp"><b>+${r.pts}</b><span>puntos</span></div></div><button class="go" id="h-go">▶ Iniciar</button></div>`
      : '';
    if (r) $('h-go').onclick = () => openDetail(r.id);
    // esta semana (lunes a domingo) y días seguidos
    const monday = new Date(now); monday.setHours(0, 0, 0, 0); monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    const names = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
    $('h-days').innerHTML = names.map((n, i) => {
      const d = new Date(monday); d.setDate(monday.getDate() + i); const k = dayKey(d);
      const cls = [byDay[k] ? 'on' : '', k === today ? 'today' : '', d > now && k !== today ? 'future' : ''].join(' ');
      return `<div class="day ${cls}"><i>${byDay[k] ? '✓' : ''}</i>${k === today ? 'Hoy' : n}</div>`;
    }).join('');
    let streak = 0; const d = new Date(now); if (!byDay[today]) d.setDate(d.getDate() - 1);
    while (byDay[dayKey(d)]) { streak++; d.setDate(d.getDate() - 1); }
    $('h-streak').textContent = streak ? streak + (streak === 1 ? ' día seguido' : ' días seguidos') : '¡Empieza hoy!';
  }
  $('h-pts-card').onclick = () => go('prizes');
  $('btn-draw').onclick = () => $('btn-new').onclick();
  $('btn-free').onclick = () => {
    toast('Buscando tu ubicación…');
    locate((p) => { showMe(p); map.setView(p, 17); current = { id: 'free', name: 'Prueba rápida', pts: 50, coords: [p], free: 150 }; startRun(false); },
      (m) => toast(m));
  };
  $('btn-demo').onclick = () => {
    const demo = (p) => { current = { id: 'demo', name: 'Corrida de demostración', pts: 100, coords: [p, [p[0] + 0.0018, p[1]], [p[0] + 0.0018, p[1] + 0.002]] }; startRun(true); };
    myPos ? demo(myPos) : locate((p) => { showMe(p); demo(p); }, () => demo([-25.2867, -57.647]));
  };

  // ---------- inicio ----------
  if (data.allowed) { go('home'); locate((p) => { showMe(p); if (!data.routes.length) map.setView(p, 16); }); }
  else go('welcome');
  window.__zona = { onFix, get run() { return run; }, get data() { return data; } }; // para pruebas
}
