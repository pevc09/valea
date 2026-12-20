// Datos y reglas del negocio. Todo vive en IndexedDB, dentro del celular.
// El dinero se guarda en céntimos (enteros) para que las sumas cuadren siempre.

const ALMACENES = ['citas', 'clientes', 'equipo', 'servicios', 'movimientos', 'cajas', 'ajustes'];

export const D = Object.fromEntries(ALMACENES.map(a => [a, new Map()]));
export const METODOS = ['Efectivo', 'Yape', 'Plin', 'Tarjeta', 'Transferencia'];

const AJUSTES_INICIALES = {
  id: 'negocio',
  nombre: 'VALÉA',
  direccion: 'Jr. Bolognesi #763, Magdalena del Mar',
  pais: '51',
  abre: 9 * 60,
  cierra: 20 * 60,
  plantilla: 'Hola {nombre}, te recordamos tu cita en {negocio} el {fecha} a las {hora}: {servicios}. Te esperamos en {direccion}.',
  ultimoRespaldo: null,
};

// Servicios de los carteles de VALÉA. Sin precio: los pone el negocio.
// Los minutos son una estimación inicial y se cambian en Ajustes.
const SERVICIOS_INICIALES = [
  ['barberia', 'Cortes', [['Corte clásico', 30, 'corte'], ['Low fade', 40, 'low'], ['Skin fade', 45, 'skin'], ['Mid fade', 40, 'mid'], ['Taper fade', 40, 'taper']]],
  ['barberia', 'Rostro', [['Barba', 20, 'barba'], ['Cejas', 10, 'cejas'], ['Limpieza facial', 40, 'facial']]],
  ['salon', 'Alisados', [['Keratina', 180], ['Marroquí', 180], ['Dual HD', 180], ['Orgánico', 180], ['Botox capilar', 120], ['Anabolizante', 120]]],
  ['salon', 'Tintes', [['Iluminación', 180], ['Mechas', 180], ['Rayitos', 150], ['Balayage', 210], ['Babylights', 210], ['Contouring', 150], ['Framing', 120], ['Fantasía', 210], ['Morena iluminada', 210], ['Retoque de raíces', 90]]],
  ['salon', 'Manicura y pedicura', [['Rubber', 90], ['Acrílico', 120], ['Poligel', 120], ['Esmaltado gel', 60], ['Esmaltado tradicional', 45], ['Diseños personalizados', 30]]],
  ['salon', 'Otros servicios', [['Maquillaje', 60], ['Peinados', 60], ['Trenzas', 60], ['Limpieza facial', 60], ['Pigmentación de cejas', 60], ['Laminado de cejas', 45], ['Rizado de pestañas', 45], ['Lifting de pestañas', 60], ['Depilación con cera', 30], ['Depilación con hilo', 20]]],
];

export const SECCIONES = { barberia: 'Barbería', salon: 'Salón' };

// ---------- Base de datos ----------

let db;

export const nuevoId = () =>
  Date.now().toString(36) + Array.from(crypto.getRandomValues(new Uint8Array(6)), b => (b % 36).toString(36)).join('');

function abrirDB() {
  return new Promise((ok, mal) => {
    const p = indexedDB.open('valea', 1);
    p.onupgradeneeded = () => ALMACENES.forEach(a => p.result.createObjectStore(a, { keyPath: 'id' }));
    p.onsuccess = () => ok(p.result);
    p.onerror = () => mal(p.error);
  });
}

// Aplica varios cambios juntos: o se guardan todos o ninguno.
// La copia en memoria solo cambia cuando el celular confirma que guardó.
export function aplicar(cambios) {
  return new Promise((ok, mal) => {
    const t = db.transaction([...new Set(cambios.map(c => c.en))], 'readwrite');
    for (const c of cambios) {
      const s = t.objectStore(c.en);
      if (c.vaciar) s.clear();
      else if (c.borrar) s.delete(c.borrar);
      else s.put(c.poner);
    }
    t.oncomplete = () => {
      for (const c of cambios) {
        if (c.vaciar) D[c.en].clear();
        else if (c.borrar) D[c.en].delete(c.borrar);
        else D[c.en].set(c.poner.id, c.poner);
      }
      ok();
    };
    t.onerror = t.onabort = () => mal(t.error || new Error('El celular no pudo guardar'));
  });
}

export const guardar = (en, poner) => aplicar([{ en, poner }]);
export const borrar = (en, id) => aplicar([{ en, borrar: id }]);

export async function iniciar() {
  db = await abrirDB();
  db.onversionchange = () => db.close();
  await Promise.all(ALMACENES.map(a => new Promise((ok, mal) => {
    const p = db.transaction(a).objectStore(a).getAll();
    p.onsuccess = () => { p.result.forEach(x => D[a].set(x.id, x)); ok(); };
    p.onerror = () => mal(p.error);
  })));
  if (!D.ajustes.has('negocio')) {
    let orden = 0;
    await aplicar([
      { en: 'ajustes', poner: { ...AJUSTES_INICIALES } },
      ...SERVICIOS_INICIALES.flatMap(([seccion, grupo, lista]) => lista.map(([nombre, min, icono]) => ({
        en: 'servicios',
        poner: { id: nuevoId(), seccion, grupo, nombre, min, icono: icono || null, precio: null, activo: true, orden: orden++ },
      }))),
    ]);
  }
}

export const ajustes = () => ({ ...AJUSTES_INICIALES, ...D.ajustes.get('negocio') });

// ---------- Fechas y horas (siempre en la hora del celular) ----------

const dos = n => String(n).padStart(2, '0');
export const aISO = d => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
export const deISO = s => { const [a, m, d] = s.split('-').map(Number); return new Date(a, m - 1, d); };
export const hoy = () => aISO(new Date());
export const sumarDias = (iso, n) => { const d = deISO(iso); d.setDate(d.getDate() + n); return aISO(d); };
export const lunesDe = iso => sumarDias(iso, -((deISO(iso).getDay() + 6) % 7));
export const aHHMM = m => `${dos(Math.floor(m / 60))}:${dos(m % 60)}`;
export const deHHMM = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
export const hora = m => {
  const h = Math.floor(m / 60) % 24;
  return `${h % 12 || 12}:${dos(m % 60)} ${h < 12 ? 'a. m.' : 'p. m.'}`;
};
export const fechaLarga = iso => deISO(iso).toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '');
export const fechaCorta = iso => deISO(iso).toLocaleDateString('es-PE', { day: 'numeric', month: 'short', year: 'numeric' });

// ---------- Dinero ----------

export const soles = c => {
  const n = Math.abs(c);
  return `${c < 0 ? '−' : ''}S/ ${Math.floor(n / 100).toLocaleString('en-US')}${n % 100 ? '.' + dos(n % 100) : ''}`;
};
// "35", "35.5", "35,50" → céntimos. Vacío → null. Texto inválido → NaN.
export const aCentimos = t => {
  const s = String(t ?? '').trim().replace(/^S\/\s*/i, '');
  if (!s) return null;
  if (!/^\d{1,7}([.,]\d{1,2})?$/.test(s)) return NaN;
  return Math.round(parseFloat(s.replace(',', '.')) * 100);
};
export const aCampo = c => c == null ? '' : (c % 100 ? (c / 100).toFixed(2) : String(c / 100));

// ---------- Citas ----------

const OCUPA = new Set(['pendiente', 'atendida']);
export const citasDe = fecha => [...D.citas.values()].filter(c => c.fecha === fecha).sort((a, b) => a.ini - b.ini);

// Citas de la misma persona que se cruzan con el horario indicado.
export const cruces = ({ id, fecha, personaId, ini, dur }) =>
  citasDe(fecha).filter(c => c.id !== id && c.personaId === personaId && OCUPA.has(c.estado) && c.ini < ini + dur && ini < c.ini + c.dur);

// Reparte en carriles las citas que coinciden, para que ninguna tape a otra.
export function carriles(citas) {
  const salida = [];
  let grupo = [], fin = -1;
  const cerrar = () => {
    const finales = [];
    for (const c of grupo) {
      let i = finales.findIndex(f => f <= c.ini);
      if (i < 0) i = finales.length;
      finales[i] = c.ini + c.dur;
      salida.push({ cita: c, carril: i });
    }
    salida.slice(salida.length - grupo.length).forEach(x => { x.de = finales.length; });
    grupo = [];
  };
  for (const c of [...citas].sort((a, b) => a.ini - b.ini || b.dur - a.dur)) {
    if (grupo.length && c.ini >= fin) { cerrar(); fin = -1; }
    grupo.push(c);
    fin = Math.max(fin, c.ini + c.dur);
  }
  if (grupo.length) cerrar();
  return salida;
}

// La comisión se calcula al cobrar y queda fija, aunque luego cambie el porcentaje.
export function calcularCobro({ precios, descuento, propina, comisionPct }) {
  const subtotal = precios.reduce((a, b) => a + b, 0);
  const total = subtotal - descuento;
  return { subtotal, descuento, total, propina, comisionPct, comision: Math.round(total * comisionPct / 100) };
}

// ---------- Caja y comisiones ----------

const entre = (f, a, b) => f >= a && f <= b;
export const cobros = (desde, hasta = desde) => [...D.citas.values()].filter(c => c.estado === 'atendida' && entre(c.cobro.fecha, desde, hasta));
export const movimientos = (desde, hasta = desde) => [...D.movimientos.values()].filter(m => entre(m.fecha, desde, hasta));

export function resumenCaja(fecha) {
  const r = { ventas: 0, propinas: 0, otros: 0, gastos: 0, pagos: 0, porMetodo: {}, inicial: D.cajas.get(fecha)?.inicial ?? 0 };
  const suma = (m, v) => { r.porMetodo[m] = (r.porMetodo[m] || 0) + v; };
  let salidasEfectivo = 0;
  for (const { cobro } of cobros(fecha)) {
    r.ventas += cobro.total;
    r.propinas += cobro.propina;
    suma(cobro.metodo, cobro.total + cobro.propina);
  }
  for (const m of movimientos(fecha)) {
    if (m.tipo === 'ingreso') { r.otros += m.monto; suma(m.metodo, m.monto); continue; }
    r[m.tipo === 'pago' ? 'pagos' : 'gastos'] += m.monto;
    if (m.metodo === 'Efectivo') salidasEfectivo += m.monto;
  }
  r.salidasEfectivo = salidasEfectivo;
  r.enCaja = r.inicial + (r.porMetodo.Efectivo || 0) - salidasEfectivo;
  return r;
}

export function resumenPersona(id, desde, hasta) {
  const propios = cobros(desde, hasta).filter(c => c.personaId === id);
  const s = k => propios.reduce((a, c) => a + c.cobro[k], 0);
  return { atendidos: propios.length, ventas: s('total'), comision: s('comision'), propinas: s('propina') };
}

// Lo que se le debe en total: comisiones y propinas, menos lo ya pagado.
export function porPagar(id) {
  let v = 0;
  for (const c of D.citas.values()) if (c.estado === 'atendida' && c.personaId === id) v += c.cobro.comision + c.cobro.propina;
  for (const m of D.movimientos.values()) if (m.tipo === 'pago' && m.personaId === id) v -= m.monto;
  return v;
}

// ---------- WhatsApp ----------

export function telefonoWA(tel) {
  const crudo = String(tel || '').trim(), pais = ajustes().pais;
  const n = crudo.replace(/\D/g, '');
  if (n.length < 6) return null;
  if (crudo.startsWith('+')) return n;
  if (n.startsWith('00')) return n.slice(2);
  return n.startsWith(pais) && n.length > 9 ? n : pais + n;
}

export function textoRecordatorio(cita) {
  const a = ajustes();
  const datos = {
    nombre: cita.clienteNombre.split(' ')[0], negocio: a.nombre, direccion: a.direccion,
    fecha: fechaLarga(cita.fecha), hora: hora(cita.ini), servicios: cita.servicios.map(s => s.nombre).join(', '),
  };
  return a.plantilla.replace(/\{(\w+)\}/g, (t, k) => datos[k] ?? t);
}

export const enlaceWA = (tel, texto) => {
  const n = telefonoWA(tel);
  return n && `https://wa.me/${n}${texto ? '?text=' + encodeURIComponent(texto) : ''}`;
};

// ---------- Respaldo ----------

export const crearRespaldo = () => ({
  formato: 'valea-respaldo', version: 1, creado: new Date().toISOString(),
  datos: Object.fromEntries(ALMACENES.map(a => [a, [...D[a].values()]])),
});

export function leerRespaldo(texto) {
  let r;
  try { r = JSON.parse(texto); } catch { throw new Error('Ese archivo no es un respaldo de VALÉA.'); }
  const bien = r?.formato === 'valea-respaldo' && r.version === 1 &&
    ALMACENES.every(a => Array.isArray(r.datos?.[a]) && r.datos[a].every(x => x && typeof x.id === 'string')) &&
    r.datos.citas.every(c => Array.isArray(c.servicios) && Number.isFinite(c.ini) && Number.isFinite(c.dur) && (c.estado !== 'atendida' || c.cobro)) &&
    r.datos.ajustes.some(a => a.id === 'negocio');
  if (!bien) throw new Error('Ese archivo no es un respaldo de VALÉA o está dañado.');
  return r;
}

export const restaurar = r => aplicar([
  ...ALMACENES.map(en => ({ en, vaciar: true })),
  ...ALMACENES.flatMap(en => r.datos[en].map(poner => ({ en, poner }))),
]);
