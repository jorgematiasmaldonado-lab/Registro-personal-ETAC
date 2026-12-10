// Capas del mapa: recorridos (KML / KMZ / GPX), zonas y puntos (ubicaciones de WhatsApp)
// Sólo las ve y las carga la Mesa de Comando.
// Maldonado Jorge Matias · JMM Gestiones y Tecnologías
import { $, $$, esc, norm, hora, fecha, fechaHora, modal, toast, leerCoordenadas, fmtCoord } from './util.js';

/* ---------- tipos ---------- */
export const TIPOS_CAPA = [
  { id: 'recorrido', t: 'Recorrido', c: '#38bdf8', ic: '〰' },
  { id: 'zona', t: 'Zona trabajada / rastrillada', c: '#22c55e', ic: '▢' },
  { id: 'avistamiento', t: 'Último avistamiento', c: '#f59e0b', ic: '👁' },
  { id: 'hallazgo', t: 'Hallazgo / indicio', c: '#a855f7', ic: '🔎' },
  { id: 'peligro', t: 'Peligro', c: '#ef4444', ic: '⚠' },
  { id: 'foco', t: 'Foco / frente de fuego', c: '#f97316', ic: '🔥' },
  { id: 'agua', t: 'Punto de agua', c: '#3b82f6', ic: '💧' },
  { id: 'acceso', t: 'Acceso / camino', c: '#eab308', ic: '🚙' },
  { id: 'otro', t: 'Otro', c: '#e5e7eb', ic: '📌' },
];
export const tipoCapa = (id, texto) => TIPOS_CAPA.find(t => t.id === id) || { id: 'otro', t: texto || 'Otro', c: '#e5e7eb', ic: '📌' };
const PALETA = ['#38bdf8', '#f472b6', '#a3e635', '#fbbf24', '#c084fc', '#2dd4bf', '#fb7185', '#60a5fa', '#facc15', '#4ade80'];

/* ---------- geometría ---------- */
const R = 6371000, rad = x => x * Math.PI / 180;
export function distancia(a, b) { const dLat = rad(b[0] - a[0]), dLng = rad(b[1] - a[1]); const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); }
export const largo = c => c.reduce((s, p, i) => i ? s + distancia(c[i - 1], p) : 0, 0);
// Simplificación (Douglas-Peucker) en metros, para que el recorrido no pese demasiado
function simplificar(pts, tol = 3) {
  if (pts.length < 3) return pts;
  const lat0 = rad(pts[0][0]); const xy = pts.map(p => [p[1] * Math.cos(lat0) * 111320, p[0] * 110540]);
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const pila = [[0, pts.length - 1]];
  while (pila.length) {
    const [a, b] = pila.pop(); let max = 0, idx = -1;
    const [x1, y1] = xy[a], [x2, y2] = xy[b]; const dx = x2 - x1, dy = y2 - y1, L2 = dx * dx + dy * dy || 1e-9;
    for (let i = a + 1; i < b; i++) { const t = Math.max(0, Math.min(1, ((xy[i][0] - x1) * dx + (xy[i][1] - y1) * dy) / L2)); const d = Math.hypot(xy[i][0] - (x1 + t * dx), xy[i][1] - (y1 + t * dy)); if (d > max) { max = d; idx = i; } }
    if (max > tol && idx > 0) { keep[idx] = 1; pila.push([a, idx], [idx, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
const r6 = x => Math.round(x * 1e6) / 1e6;
function limpiarLinea(c) {
  let s = simplificar(c.filter(p => isFinite(p[0]) && isFinite(p[1])), 3);
  for (let tol = 6; s.length > 4000; tol *= 2) s = simplificar(s, tol);
  return s.map(p => [r6(p[0]), r6(p[1])]);
}

/* ---------- lectura de archivos ---------- */
// Cada elemento: { t: 'linea'|'punto'|'zona', nombre, c: [[lat,lng],...], desde?, hasta? }
const txt = (el, sel) => el.getElementsByTagName(sel)[0]?.textContent?.trim() || '';
const coordsKML = s => String(s || '').trim().split(/\s+/).map(x => x.split(',').map(Number)).filter(p => p.length >= 2 && isFinite(p[0]) && isFinite(p[1])).map(p => [p[1], p[0]]);
function leerKML(xml) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('El archivo KML está dañado.');
  const out = [];
  for (const pm of doc.getElementsByTagName('Placemark')) {
    const nombre = txt(pm, 'name');
    for (const p of pm.getElementsByTagName('Point')) { const c = coordsKML(txt(p, 'coordinates')); if (c.length) out.push({ t: 'punto', nombre, c: [c[0]] }); }
    for (const l of pm.getElementsByTagName('LineString')) { const c = coordsKML(txt(l, 'coordinates')); if (c.length > 1) out.push({ t: 'linea', nombre, c }); }
    for (const pg of pm.getElementsByTagName('Polygon')) { const ob = pg.getElementsByTagName('outerBoundaryIs')[0] || pg; const c = coordsKML(txt(ob, 'coordinates')); if (c.length > 2) out.push({ t: 'zona', nombre, c }); }
    // gx:Track (Google Earth / apps de rastreo)
    const tracks = [...pm.getElementsByTagName('gx:Track'), ...pm.getElementsByTagNameNS('*', 'Track')];
    for (const tr of new Set(tracks)) {
      const cs = [...tr.getElementsByTagName('gx:coord'), ...tr.getElementsByTagNameNS('*', 'coord')];
      const c = [...new Set(cs)].map(e => e.textContent.trim().split(/\s+/).map(Number)).filter(p => isFinite(p[0]) && isFinite(p[1])).map(p => [p[1], p[0]]);
      const w = [...tr.getElementsByTagName('when')].map(e => Date.parse(e.textContent)).filter(isFinite);
      if (c.length > 1) out.push({ t: 'linea', nombre, c, desde: w[0] || null, hasta: w[w.length - 1] || null });
    }
  }
  return out;
}
function leerGPX(xml) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('El archivo GPX está dañado.');
  const out = []; const pt = e => [Number(e.getAttribute('lat')), Number(e.getAttribute('lon'))];
  for (const trk of doc.getElementsByTagName('trk')) {
    const nombre = txt(trk, 'name');
    for (const seg of trk.getElementsByTagName('trkseg')) {
      const ps = [...seg.getElementsByTagName('trkpt')]; const c = ps.map(pt);
      const w = ps.map(e => Date.parse(txt(e, 'time'))).filter(isFinite);
      if (c.length > 1) out.push({ t: 'linea', nombre, c, desde: w[0] || null, hasta: w[w.length - 1] || null });
    }
  }
  for (const rte of doc.getElementsByTagName('rte')) { const c = [...rte.getElementsByTagName('rtept')].map(pt); if (c.length > 1) out.push({ t: 'linea', nombre: txt(rte, 'name'), c }); }
  for (const w of doc.getElementsByTagName('wpt')) out.push({ t: 'punto', nombre: txt(w, 'name'), c: [pt(w)], desde: Date.parse(txt(w, 'time')) || null });
  return out;
}
// KMZ = ZIP con un .kml adentro (se descomprime en el navegador, sin librerías)
async function leerKMZ(buf) {
  const dv = new DataView(buf); let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('El archivo KMZ está dañado.');
  let p = dv.getUint32(eocd + 16, true); const n = dv.getUint16(eocd + 10, true);
  for (let k = 0; k < n; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const metodo = dv.getUint16(p + 10, true), comp = dv.getUint32(p + 20, true), lnom = dv.getUint16(p + 28, true), lext = dv.getUint16(p + 30, true), lcom = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    const nombre = new TextDecoder().decode(new Uint8Array(buf, p + 46, lnom));
    p += 46 + lnom + lext + lcom;
    if (!/\.kml$/i.test(nombre)) continue;
    const ini = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true);
    const datos = new Uint8Array(buf, ini, comp);
    if (metodo === 0) return new TextDecoder().decode(datos);
    if (metodo !== 8 || typeof DecompressionStream === 'undefined') throw new Error('Este navegador no puede abrir KMZ. Exportalo como KML.');
    const s = new Blob([datos]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return await new Response(s).text();
  }
  throw new Error('El KMZ no tiene ningún archivo KML adentro.');
}
export async function leerArchivoMapa(file) {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (ext === 'kmz') return leerKML(await leerKMZ(await file.arrayBuffer()));
  const t = await file.text();
  if (ext === 'gpx' || /<gpx[\s>]/i.test(t.slice(0, 2000))) return leerGPX(t);
  if (ext === 'kml' || /<kml[\s>]/i.test(t.slice(0, 2000))) return leerKML(t);
  throw new Error('Formato no reconocido. Usá archivos KML, KMZ o GPX.');
}

/* ---------- ubicaciones pegadas de WhatsApp ---------- */
// Reconoce el chat exportado ("10/12/26, 08:15 - Juan: ubicación: https://maps.google.com/?q=…")
// y también links o coordenadas sueltas.
export function leerWhatsApp(texto) {
  const out = []; let ultimo = null;
  for (const linea of String(texto || '').split(/\r?\n/)) {
    const cab = linea.match(/^\[?(\d{1,2})\/(\d{1,2})\/(\d{2,4}),?\s+(\d{1,2}):(\d{2})(?::\d{2})?\s*(?:[ap]\.?\s?m\.?)?\]?\s*(?:-\s*)?([^:]{1,60}):\s*(.*)$/i);
    let quien = '', cuando = null, resto = linea;
    if (cab) { const [, d, m, a, h, mi, q, r] = cab; const anio = a.length === 2 ? 2000 + Number(a) : Number(a); cuando = new Date(anio, Number(m) - 1, Number(d), Number(h), Number(mi)).getTime(); quien = q.trim(); resto = r; ultimo = { quien, cuando }; }
    const links = resto.match(/https?:\/\/\S+/g) || [];
    const candidatos = links.length ? links : [resto];
    for (const c of candidatos) {
      const p = leerCoordenadas(c.replace(/[)\].,]+$/, '')); if (!p) continue;
      out.push({ lat: p.lat, lng: p.lng, quien: quien || ultimo?.quien || '', cuando: cuando || ultimo?.cuando || null });
    }
  }
  return out;
}

/* ---------- modal para agregar al mapa ---------- */
// c: { st, db, eid, regs, por, log, baseNombre }
export function modalAgregarCapa(c) {
  const { regs } = c;
  let pestana = 'archivo', tipo = 'recorrido', tipoLibre = '', elementos = [], wa = [], archivo = '';
  const efOpts = (sel = '') => `<option value="">Sin indicar</option>${regs.slice().sort((a, b) => a.nombre.localeCompare(b.nombre)).map(r => `<option value="${r.id}" ${r.id === sel ? 'selected' : ''}>${esc(r.nombre)}</option>`).join('')}`;
  const m = modal(`<h2>Agregar al mapa</h2><div class="small muted mt8">Sólo lo ve la Mesa de Comando. Sirve para cualquier operativo: búsquedas, incendios o eventos.</div>
    <div class="chips mt16" id="cptabs"></div><div id="cpbody" class="mt12"></div>
    <div id="cperr" class="small mt12" style="color:#f87171"></div>
    <button class="btn red big block mt16" id="cpok">Agregar al mapa</button>`, { wide: true });
  const tipoSel = () => `<div class="label mt16">Tipo</div><div class="chips mt8" id="cptipo">${TIPOS_CAPA.map(t => `<button class="chip ${tipo === t.id ? 'on' : ''}" data-tp="${t.id}" style="padding:7px 12px;font-size:13.5px">${t.ic} ${esc(t.t)}</button>`).join('')}</div>
    ${tipo === 'otro' ? `<input class="input mt8" id="cptlibre" maxlength="40" placeholder="Escribí el tipo (opcional). Ej: Puesto sanitario" value="${esc(tipoLibre)}" style="padding:9px 12px;font-size:15px">` : ''}`;
  function pinta() {
    $('#cptabs', m.el).innerHTML = [['archivo', 'Archivo KML / KMZ / GPX'], ['punto', 'Una ubicación'], ['whatsapp', 'Pegar de WhatsApp']].map(([k, t]) => `<button class="chip ${pestana === k ? 'on' : ''}" data-pt="${k}" style="padding:9px 14px">${t}</button>`).join('');
    const b = $('#cpbody', m.el);
    if (pestana === 'archivo') {
      const nl = elementos.filter(e => e.t === 'linea'), np = elementos.filter(e => e.t === 'punto'), nz = elementos.filter(e => e.t === 'zona');
      b.innerHTML = `<label class="btn ghost block" style="cursor:pointer;border-style:dashed">${archivo ? esc(archivo) + ' · cambiar' : 'Elegir archivo (KML, KMZ o GPX)'}<input type="file" id="cpfile" accept=".kml,.kmz,.gpx,application/vnd.google-earth.kml+xml,application/vnd.google-earth.kmz,application/gpx+xml" hidden></label>
        ${elementos.length ? `<div class="card pad mt12 small">${[nl.length ? `${nl.length} recorrido${nl.length > 1 ? 's' : ''} · ${(nl.reduce((s, e) => s + largo(e.c), 0) / 1000).toFixed(2).replace('.', ',')} km` : '', nz.length ? `${nz.length} zona${nz.length > 1 ? 's' : ''}` : '', np.length ? `${np.length} punto${np.length > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ')}${elementos.find(e => e.desde) ? `<div class="xs muted mt8">Con horario: ${fechaHora(new Date(Math.min(...elementos.filter(e => e.desde).map(e => e.desde))))}</div>` : ''}</div>` : ''}
        <label class="field"><span class="label">Nombre</span><input class="input" id="cpnom" maxlength="60" placeholder="Ej: Rastrillaje margen derecha" value="${esc(archivo.replace(/\.(kml|kmz|gpx)$/i, ''))}"></label>
        ${tipoSel()}
        <label class="field"><span class="label">Efectivo que lo hizo <span class="muted2">(opcional)</span></span><select class="input" id="cpef">${efOpts()}</select></label>`;
    }
    if (pestana === 'punto') {
      b.innerHTML = `<label class="field"><span class="label">Link de Google Maps o coordenadas</span><input class="input" id="cpcoord" placeholder="Pegá el link que llegó por WhatsApp o -31.41, -64.45"></label>
        <label class="field"><span class="label">Nombre</span><input class="input" id="cpnom" maxlength="60" placeholder="Ej: Zapatilla encontrada en la orilla"></label>
        ${tipo === 'recorrido' || tipo === 'zona' ? (tipo = 'avistamiento', tipoSel()) : tipoSel()}
        <div class="row" style="gap:12px;align-items:flex-start"><label class="field grow"><span class="label">Efectivo <span class="muted2">(opcional)</span></span><select class="input" id="cpef">${efOpts()}</select></label>
        <label class="field" style="width:130px"><span class="label">Hora <span class="muted2">(opc.)</span></span><input class="input" id="cphora" type="time"></label></div>`;
    }
    if (pestana === 'whatsapp') {
      b.innerHTML = `<label class="field"><span class="label">Pegá acá los mensajes con ubicaciones</span><textarea class="input" id="cpwa" rows="5" placeholder="Copiá los mensajes del grupo de WhatsApp (o el chat exportado) y pegalos acá. La app busca todas las ubicaciones."></textarea></label>
        <button class="btn ghost sm" data-wabuscar>Buscar ubicaciones</button>
        ${wa.length ? `<div class="card list mt12" style="max-height:260px;overflow:auto">${wa.map((w, i) => `<div class="item" style="padding:8px 12px;gap:10px"><input type="checkbox" data-wai="${i}" ${w.on ? 'checked' : ''} style="width:20px;height:20px">
            <div class="grow" style="min-width:0"><b>${esc(w.quien || 'Sin remitente')}</b>${w.cuando ? ` <span class="xs muted">${fechaHora(new Date(w.cuando))}</span>` : ''}<div class="xs muted">${esc(fmtCoord(w))}</div></div>
            <select class="input" data-waef="${i}" style="width:180px;padding:6px 8px;font-size:13px">${efOpts(w.pid)}</select></div>`).join('')}</div>` : ''}
        ${wa.length ? tipoSel() : ''}`;
      if (wa.length && (tipo === 'recorrido' || tipo === 'zona')) { tipo = 'avistamiento'; pinta(); }
    }
    $('#cpok', m.el).textContent = pestana === 'whatsapp' && wa.length ? `Agregar ${wa.filter(w => w.on).length} ${wa.filter(w => w.on).length === 1 ? 'ubicación' : 'ubicaciones'}` : 'Agregar al mapa';
    const f = $('#cpfile', m.el);
    if (f) f.onchange = async e => {
      const file = e.target.files[0]; if (!file) return; $('#cperr', m.el).textContent = '';
      try { elementos = await leerArchivoMapa(file); archivo = file.name; if (!elementos.length) throw new Error('El archivo no tiene recorridos ni puntos.'); tipo = elementos.some(x => x.t === 'linea') ? 'recorrido' : elementos.some(x => x.t === 'zona') ? 'zona' : 'otro'; pinta(); }
      catch (er) { elementos = []; archivo = ''; pinta(); $('#cperr', m.el).textContent = er.message || 'No se pudo leer el archivo.'; }
    };
  }
  pinta();
  m.el.addEventListener('click', e => {
    const t = e.target.closest('[data-pt]'); if (t) { pestana = t.dataset.pt; if (pestana !== 'archivo' && (tipo === 'recorrido' || tipo === 'zona')) tipo = 'avistamiento'; if (pestana === 'archivo' && elementos.length && elementos.some(x => x.t === 'linea')) tipo = 'recorrido'; pinta(); return; }
    const tp = e.target.closest('[data-tp]'); if (tp) { tipoLibre = $('#cptlibre', m.el)?.value || tipoLibre; tipo = tp.dataset.tp; const keep = { nom: $('#cpnom', m.el)?.value, ef: $('#cpef', m.el)?.value, coord: $('#cpcoord', m.el)?.value, hora: $('#cphora', m.el)?.value, wa: $('#cpwa', m.el)?.value }; pinta(); if (keep.nom != null && $('#cpnom', m.el)) $('#cpnom', m.el).value = keep.nom; if (keep.ef && $('#cpef', m.el)) $('#cpef', m.el).value = keep.ef; if (keep.coord && $('#cpcoord', m.el)) $('#cpcoord', m.el).value = keep.coord; if (keep.hora && $('#cphora', m.el)) $('#cphora', m.el).value = keep.hora; if (keep.wa && $('#cpwa', m.el)) $('#cpwa', m.el).value = keep.wa; return; }
    if (e.target.closest('[data-wabuscar]')) {
      const texto = $('#cpwa', m.el).value; wa = leerWhatsApp(texto).map(w => {
        // Si el nombre del remitente coincide con un registrado, se lo sugiere
        const n = norm(w.quien); const r = n.length > 3 ? regs.find(x => { const nx = norm(x.nombre); return nx === n || n.split(' ').filter(p => p.length > 2).every(p => nx.includes(p)); }) : null;
        return { ...w, on: true, pid: r?.id || '' };
      });
      pinta(); if ($('#cpwa', m.el)) $('#cpwa', m.el).value = texto;
      if (!wa.length) $('#cperr', m.el).textContent = 'No encontré ubicaciones en el texto. Tienen que ser links de Google Maps o coordenadas.'; else $('#cperr', m.el).textContent = '';
    }
  });
  m.el.addEventListener('change', e => {
    const w = e.target.closest('[data-wai]'); if (w) { wa[+w.dataset.wai].on = w.checked; $('#cpok', m.el).textContent = `Agregar ${wa.filter(x => x.on).length} ${wa.filter(x => x.on).length === 1 ? 'ubicación' : 'ubicaciones'}`; }
    const we = e.target.closest('[data-waef]'); if (we) wa[+we.dataset.waef].pid = we.value;
  });
  const efectivo = pid => { const r = regs.find(x => x.id === pid); return r ? { pid: r.id, nombre: r.nombre } : null; };
  $('#cpok', m.el).onclick = async () => {
    const err = t => { $('#cperr', m.el).textContent = t; };
    const tl = $('#cptlibre', m.el)?.value?.trim() || tipoLibre;
    const tipoTxt = tipo === 'otro' && tl ? tl.slice(0, 40) : '';
    const color = PALETA[(c.capas?.length || 0) % PALETA.length];
    const lista = [];
    if (pestana === 'archivo') {
      if (!elementos.length) return err('Elegí un archivo KML, KMZ o GPX.');
      const feats = elementos.map(x => ({ t: x.t, n: (x.nombre || '').slice(0, 60), c: x.t === 'punto' ? x.c.map(p => [r6(p[0]), r6(p[1])]) : limpiarLinea(x.c), d: x.desde || null, h: x.hasta || null }));
      const km = feats.filter(x => x.t === 'linea').reduce((s, x) => s + largo(x.c), 0) / 1000;
      const ds = elementos.map(x => x.desde).filter(Boolean), hs = elementos.map(x => x.hasta || x.desde).filter(Boolean);
      const geom = JSON.stringify(feats);
      if (geom.length > 800000) return err('El archivo es demasiado grande. Probá exportando sólo el recorrido de este operativo.');
      lista.push({ tipo, tipoTxt, nombre: ($('#cpnom', m.el).value.trim() || archivo).slice(0, 60), color, efectivo: efectivo($('#cpef', m.el).value), geom, km: Math.round(km * 100) / 100, desde: ds.length ? Math.min(...ds) : null, hasta: hs.length ? Math.max(...hs) : null, origen: archivo.split('.').pop().toLowerCase() });
    }
    if (pestana === 'punto') {
      const p = leerCoordenadas($('#cpcoord', m.el).value); if (!p) return err('No entendí la ubicación. Pegá el link de Google Maps o coordenadas como -31.41, -64.45.');
      const hh = $('#cphora', m.el).value; let cuando = null; if (hh) { const d = new Date(); const [h, mi] = hh.split(':').map(Number); d.setHours(h, mi, 0, 0); cuando = d.getTime(); }
      lista.push({ tipo, tipoTxt, nombre: ($('#cpnom', m.el).value.trim() || tipoCapa(tipo, tipoTxt).t).slice(0, 60), color: tipoCapa(tipo).c, efectivo: efectivo($('#cpef', m.el).value), geom: JSON.stringify([{ t: 'punto', n: '', c: [[p.lat, p.lng]] }]), km: 0, desde: cuando, hasta: null, origen: 'ubicacion' });
    }
    if (pestana === 'whatsapp') {
      const sel = wa.filter(w => w.on); if (!sel.length) return err('Pegá los mensajes, tocá “Buscar ubicaciones” y marcá cuáles agregar.');
      sel.forEach(w => lista.push({ tipo, tipoTxt, nombre: `${tipoCapa(tipo, tipoTxt).t}${w.quien ? ' · ' + w.quien : ''}`.slice(0, 60), color: tipoCapa(tipo).c, efectivo: efectivo(w.pid), geom: JSON.stringify([{ t: 'punto', n: w.quien || '', c: [[w.lat, w.lng]] }]), km: 0, desde: w.cuando || null, hasta: null, origen: 'whatsapp', enviadoPor: (w.quien || '').slice(0, 60) }));
    }
    const b = $('#cpok', m.el); b.disabled = true; b.textContent = 'Guardando…';
    try {
      for (const x of lista) await c.db.addCapa(c.eid, { ...x, por: c.por() });
      lista.forEach(x => c.log('mapa', `${x.km ? 'Recorrido' : 'Punto'} cargado en el mapa: ${x.nombre}${x.km ? ' · ' + String(x.km).replace('.', ',') + ' km' : ''}${x.efectivo ? ' · ' + x.efectivo.nombre : ''}`));
      m.close(); toast(lista.length > 1 ? `${lista.length} ubicaciones agregadas al mapa` : 'Agregado al mapa'); c.alAgregar?.();
    } catch (er) { err(er.message || 'No se pudo guardar.'); b.disabled = false; b.textContent = 'Agregar al mapa'; }
  };
}

/* ---------- dibujo en el mapa (Leaflet) ---------- */
export const featsDe = capa => { try { return JSON.parse(capa.geom || '[]'); } catch { return []; } };
export function dibujarCapas(L, grupo, capas, ocultas) {
  grupo.clearLayers(); const todos = [];
  capas.forEach(cp => {
    if (ocultas.has(cp.id)) return;
    const tp = tipoCapa(cp.tipo, cp.tipoTxt); const col = cp.color || tp.c;
    const pop = `<b>${esc(cp.nombre)}</b><div class="xs muted">${esc(cp.tipoTxt || tp.t)}${cp.efectivo ? ' · ' + esc(cp.efectivo.nombre) : ''}${cp.enviadoPor && !cp.efectivo ? ' · enviado por ' + esc(cp.enviadoPor) : ''}</div>${cp.km ? `<div class="small mt8">${String(cp.km).replace('.', ',')} km</div>` : ''}${cp.desde ? `<div class="xs muted">${fechaHora(new Date(cp.desde))}${cp.hasta && cp.hasta !== cp.desde ? ' → ' + hora(new Date(cp.hasta)) : ''}</div>` : ''}`;
    featsDe(cp).forEach(f => {
      if (f.t === 'linea') { const l = L.polyline(f.c, { color: col, weight: 4, opacity: .9 }).bindPopup(pop + (f.n && f.n !== cp.nombre ? `<div class="xs mt8">${esc(f.n)}</div>` : '')).addTo(grupo); todos.push(...f.c); L.circleMarker(f.c[0], { radius: 5, color: '#fff', weight: 2, fillColor: col, fillOpacity: 1 }).bindTooltip('Inicio').addTo(grupo); }
      if (f.t === 'zona') { L.polygon(f.c, { color: col, weight: 2, fillOpacity: .18 }).bindPopup(pop).addTo(grupo); todos.push(...f.c); }
      if (f.t === 'punto') {
        const icon = L.divIcon({ className: '', html: `<div style="width:30px;height:30px;border-radius:50%;background:${col};border:2px solid #fff;display:flex;align-items:center;justify-content:center;font-size:15px;box-shadow:0 2px 6px rgba(0,0,0,.5)">${tp.ic}</div>`, iconSize: [30, 30], iconAnchor: [15, 15] });
        L.marker(f.c[0], { icon, zIndexOffset: 300 }).bindPopup(pop + (f.n && f.n !== cp.nombre ? `<div class="xs mt8">${esc(f.n)}</div>` : '') + `<a class="btn ghost sm mt8" target="_blank" rel="noopener" href="https://www.google.com/maps?q=${f.c[0][0]},${f.c[0][1]}">Google Maps</a>`).addTo(grupo); todos.push(f.c[0]);
      }
    });
  });
  return todos;
}
