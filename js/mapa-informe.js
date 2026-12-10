// Mapas fijos para el informe ejecutivo: uno por recorrido + uno general de puntos.
// Se arman con mosaicos de mapa (calles o satélite) y un dibujo SVG encima, para que se impriman bien.
// Maldonado Jorge Matias · JMM Gestiones y Tecnologías
import { esc, hora, tipoRep, triageDe } from './util.js';
import { tipoCapa, featsDe } from './capas.js';

const ANCHO = 680, ALTO = 400, TILE = 256;
const FONDOS = {
  calles: { url: (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`, atr: '© OpenStreetMap' },
  satelite: { url: (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`, atr: 'Imágenes © Esri' },
};
const px = (lat, lng, z) => { const n = TILE * 2 ** z; const s = Math.sin(lat * Math.PI / 180); return [(lng + 180) / 360 * n, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n]; };
const km = v => String(Math.round(v * 100) / 100).replace('.', ',');

// Todos los puntos numerados: puntos de las capas + reportes de campo con GPS
export function puntosDelInforme(capas, reps) {
  const out = [];
  capas.forEach(cp => featsDe(cp).filter(f => f.t === 'punto').forEach(f => {
    const tp = tipoCapa(cp.tipo, cp.tipoTxt);
    out.push({ lat: f.c[0][0], lng: f.c[0][1], color: cp.color || tp.c, cuando: cp.desde || null, tipo: cp.tipoTxt || tp.t, detalle: f.n && f.n !== cp.nombre && !cp.enviadoPor ? `${cp.nombre} · ${f.n}` : cp.nombre, quien: cp.efectivo?.nombre || cp.enviadoPor || '' });
  }));
  reps.filter(r => r.geo && isFinite(r.geo.lat)).forEach(r => {
    const tr = r.tipo === 'atencion' && triageDe(r.triage);
    out.push({ lat: r.geo.lat, lng: r.geo.lng, color: tr ? tr.c : tipoRep(r.tipo).c, cuando: +r.hora || null, tipo: `Reporte: ${tipoRep(r.tipo).t}${tr ? ' · ' + tr.t : ''}`, detalle: `${r.texto || ''}${r.lugar ? ' — ' + r.lugar : ''}`, quien: r.autorNombre || '', reporte: true });
  });
  out.sort((a, b) => (a.cuando || Infinity) - (b.cuando || Infinity));
  out.forEach((p, i) => { p.n = i + 1; });
  return out;
}

function encuadre(coords) {
  let [la1, lo1, la2, lo2] = [90, 180, -90, -180];
  coords.forEach(([a, b]) => { la1 = Math.min(la1, a); la2 = Math.max(la2, a); lo1 = Math.min(lo1, b); lo2 = Math.max(lo2, b); });
  let z = 17;
  for (; z > 3; z--) { const [x1, y1] = px(la2, lo1, z), [x2, y2] = px(la1, lo2, z); if (x2 - x1 <= ANCHO * 0.82 && y2 - y1 <= ALTO * 0.78) break; }
  const [x1, y1] = px(la2, lo1, z), [x2, y2] = px(la1, lo2, z);
  return { z, x0: (x1 + x2) / 2 - ANCHO / 2, y0: (y1 + y2) / 2 - ALTO / 2, lat: (la1 + la2) / 2 };
}
const dentro = (v, p) => { const [x, y] = px(p.lat, p.lng, v.z); return x >= v.x0 && x <= v.x0 + ANCHO && y >= v.y0 && y <= v.y0 + ALTO; };

function dibujar(v, fondo, capas, puntos, foco) {
  const F = FONDOS[fondo] || FONDOS.calles, n = 2 ** v.z;
  let tiles = '';
  for (let tx = Math.floor(v.x0 / TILE); tx <= Math.floor((v.x0 + ANCHO) / TILE); tx++)
    for (let ty = Math.floor(v.y0 / TILE); ty <= Math.floor((v.y0 + ALTO) / TILE); ty++) {
      if (ty < 0 || ty >= n) continue;
      tiles += `<img src="${F.url(v.z, ((tx % n) + n) % n, ty)}" alt="" onerror="this.style.visibility='hidden'" style="position:absolute;left:${Math.round(tx * TILE - v.x0)}px;top:${Math.round(ty * TILE - v.y0)}px;width:256px;height:256px">`;
    }
  const P = (lat, lng) => { const [x, y] = px(lat, lng, v.z); return [Math.round((x - v.x0) * 10) / 10, Math.round((y - v.y0) * 10) / 10]; };
  let svg = '';
  // Zonas, luego recorridos (el del mapa, más marcado), luego puntos
  capas.forEach(cp => featsDe(cp).filter(f => f.t === 'zona').forEach(f => { svg += `<polygon points="${f.c.map(c => P(...c).join(',')).join(' ')}" fill="${cp.color || tipoCapa(cp.tipo).c}" fill-opacity=".2" stroke="${cp.color || tipoCapa(cp.tipo).c}" stroke-width="2"/>`; }));
  capas.forEach(cp => featsDe(cp).filter(f => f.t === 'linea').forEach(f => {
    const col = cp.color || tipoCapa(cp.tipo).c, es = !foco || cp.id === foco, pts = f.c.map(c => P(...c).join(',')).join(' ');
    svg += `<polyline points="${pts}" fill="none" stroke="#fff" stroke-width="${es ? 7 : 4}" stroke-opacity="${es ? .9 : .5}" stroke-linejoin="round" stroke-linecap="round"/><polyline points="${pts}" fill="none" stroke="${col}" stroke-width="${es ? 4 : 2.5}" stroke-opacity="${es ? 1 : .55}" stroke-linejoin="round" stroke-linecap="round"/>`;
    if (es) { const [a, b] = P(...f.c[0]), [c, d] = P(...f.c[f.c.length - 1]); svg += `<circle cx="${a}" cy="${b}" r="6" fill="#16a34a" stroke="#fff" stroke-width="2"/><text x="${a}" y="${b - 9}" text-anchor="middle" font-size="10" font-weight="700" fill="#fff" stroke="#000" stroke-width="2.5" paint-order="stroke">Inicio</text><rect x="${c - 5}" y="${d - 5}" width="10" height="10" fill="#dc2626" stroke="#fff" stroke-width="2"/><text x="${c}" y="${d - 9}" text-anchor="middle" font-size="10" font-weight="700" fill="#fff" stroke="#000" stroke-width="2.5" paint-order="stroke">Fin</text>`; }
  }));
  puntos.filter(p => dentro(v, p)).forEach(p => { const [x, y] = P(p.lat, p.lng); svg += `<circle cx="${x}" cy="${y}" r="10" fill="${p.color}" stroke="#fff" stroke-width="2"/><text x="${x}" y="${y + 3.6}" text-anchor="middle" font-size="${p.n > 99 ? 8 : 10}" font-weight="800" fill="#fff" stroke="#000" stroke-width="1.6" paint-order="stroke">${p.n}</text>`; });
  // Escala y norte
  const mpp = 156543.03392 * Math.cos(v.lat * Math.PI / 180) / n;
  const nice = [10, 20, 50, 100, 200, 250, 500, 1000, 2000, 5000, 10000, 20000, 50000].find(m => m / mpp >= 70) || 50000, w = nice / mpp;
  svg += `<g transform="translate(12,${ALTO - 16})"><rect x="-4" y="-16" width="${w + 8}" height="24" fill="#fff" fill-opacity=".85" rx="3"/><path d="M0 0 h${w}" stroke="#111" stroke-width="3"/><path d="M0 -4 v8 M${w} -4 v8" stroke="#111" stroke-width="2"/><text x="${w / 2}" y="-5" text-anchor="middle" font-size="10" font-weight="700">${nice >= 1000 ? nice / 1000 + ' km' : nice + ' m'}</text></g>`;
  svg += `<g transform="translate(${ANCHO - 26},14)"><circle cx="0" cy="12" r="13" fill="#fff" fill-opacity=".9"/><path d="M0 1 L6 17 L0 13 L-6 17 Z" fill="#111"/><text x="0" y="31" text-anchor="middle" font-size="10" font-weight="800" fill="#111" stroke="#fff" stroke-width="2.5" paint-order="stroke">N</text></g>`;
  return `<div class="mapa-inf" style="position:relative;width:${ANCHO}px;height:${ALTO}px;overflow:hidden;border:1px solid #999;border-radius:4px;background:#e5e7eb;margin:6px auto 0">${tiles}<svg width="${ANCHO}" height="${ALTO}" style="position:absolute;left:0;top:0">${svg}</svg><div style="position:absolute;right:4px;bottom:2px;font-size:8px;background:rgba(255,255,255,.8);padding:0 3px">${F.atr}</div></div>`;
}

// Devuelve el HTML de todos los mapas
export function mapasInforme(capas, puntos, fondo) {
  const recorridos = capas.filter(cp => featsDe(cp).some(f => f.t === 'linea'));
  const otras = capas.filter(cp => !recorridos.includes(cp));
  const vistas = [], html = [];
  recorridos.forEach((cp, i) => {
    const coords = featsDe(cp).flatMap(f => f.c); if (!coords.length) return;
    const v = encuadre(coords); vistas.push(v);
    const enMapa = puntos.filter(p => dentro(v, p));
    html.push(`<div class="avoid" style="margin-top:10px"><div style="font-size:11.5px"><b>Mapa ${html.length + 1} · ${esc(cp.nombre)}</b> <span style="color:#555">· ${esc(cp.tipoTxt || tipoCapa(cp.tipo).t)}${cp.efectivo ? ' · ' + esc(cp.efectivo.nombre) : ''}${cp.km ? ' · ' + km(cp.km) + ' km' : ''}${cp.desde ? ' · ' + hora(new Date(cp.desde)) + (cp.hasta ? '–' + hora(new Date(cp.hasta)) : '') : ''}</span></div>
      ${dibujar(v, fondo, capas, puntos, cp.id)}
      <div style="font-size:9.5px;color:#444;margin-top:3px">Verde: inicio · Rojo: fin${recorridos.length > 1 ? ' · Los otros recorridos se ven más claros' : ''}${enMapa.length ? ` · Puntos en este mapa: ${enMapa.map(p => p.n).join(', ')}` : ''}</div></div>`);
  });
  // Mapa general con los puntos y zonas que no entraron en ningún mapa de recorrido
  const sueltos = puntos.filter(p => !vistas.some(v => dentro(v, p)));
  const zonas = otras.flatMap(cp => featsDe(cp).filter(f => f.t === 'zona').flatMap(f => f.c));
  const coords = [...sueltos.map(p => [p.lat, p.lng]), ...zonas];
  if (coords.length) {
    const v = encuadre(coords);
    html.push(`<div class="avoid" style="margin-top:10px"><div style="font-size:11.5px"><b>Mapa ${html.length + 1} · ${recorridos.length ? 'Otros puntos y zonas' : 'Puntos y zonas'}</b></div>${dibujar(v, fondo, capas, puntos, '-')}</div>`);
  }
  return html.join('');
}

// Tabla de puntos numerados (la que se cruza con los números del mapa)
export const tablaPuntos = puntos => puntos.length ? `<table style="margin-top:8px"><thead><tr><th style="width:26px">N°</th><th>Hora</th><th>Tipo</th><th>Detalle</th><th>Efectivo / enviado por</th><th>Coordenadas</th></tr></thead><tbody>${puntos.map(p => `<tr><td><span style="display:inline-block;min-width:18px;padding:1px 4px;border-radius:9px;background:${p.color};color:#fff;font-weight:800;text-align:center;-webkit-print-color-adjust:exact;print-color-adjust:exact">${p.n}</span></td><td>${p.cuando ? hora(new Date(p.cuando)) : '—'}</td><td>${esc(p.tipo)}</td><td>${esc(p.detalle)}</td><td>${esc(p.quien || '—')}</td><td>${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}</td></tr>`).join('')}</tbody></table>` : '';
