// Equipamiento por operativo: quién tiene qué (chalecos, bolsas de rescate, DEA…)
// Maldonado Jorge Matias · JMM Gestiones y Tecnologías
import { norm } from './util.js';

export const TIPOS_EQUIPO = ['Chaleco salvavidas', 'Bolsa de rescate', 'Casco', 'Kit DEA', 'Linterna', 'Radio'];
export const COLORES_EQ = ['#38bdf8', '#f59e0b', '#a78bfa', '#22c55e', '#f472b6', '#2dd4bf', '#facc15', '#fb7185'];

// Estados: 'declarado' (lo cargó el efectivo, falta validar) · 'entregado' (validado o cargado por la Mesa)
export const enUso = eq => eq.filter(x => x.estado === 'entregado' && !x.devuelto);
export const declarados = eq => eq.filter(x => x.estado === 'declarado');
export const txtEq = x => x.detalle ? `${x.tipo} · ${x.detalle}` : x.tipo;
export const mismoTipo = (a, b) => norm(a || '') === norm(b || '');

// Totales por tipo (sólo lo entregado o validado)
export function resumenEquipo(eq) {
  const t = {};
  eq.filter(x => x.estado === 'entregado').forEach(x => {
    const k = Object.keys(t).find(y => mismoTipo(y, x.tipo)) || x.tipo;
    t[k] = t[k] || { tipo: k, entregados: 0, devueltos: 0, fuera: 0 };
    t[k].entregados++; x.devuelto ? t[k].devueltos++ : t[k].fuera++;
  });
  return Object.values(t).sort((a, b) => b.entregados - a.entregados);
}
// Agrupa lo que está afuera por efectivo
export function porEfectivo(lista) {
  const m = new Map();
  lista.forEach(x => { if (!m.has(x.pid)) m.set(x.pid, { pid: x.pid, nombre: x.efNombre, baseId: x.baseId, items: [] }); m.get(x.pid).items.push(x); });
  return [...m.values()].sort((a, b) => a.nombre.localeCompare(b.nombre));
}
