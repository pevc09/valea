import {
  D, METODOS, SECCIONES, iniciar, aplicar, guardar, borrar, nuevoId, ajustes,
  hoy, aISO, deISO, sumarDias, lunesDe, aHHMM, deHHMM, hora, fechaLarga, fechaCorta,
  soles, aCentimos, aCampo, citasDe, cruces, carriles, calcularCobro,
  cobros, movimientos, resumenCaja, resumenPersona, porPagar,
  textoRecordatorio, enlaceWA, telefonoWA, crearRespaldo, leerRespaldo, restaurar,
} from './datos.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const vista = $('#vista'), hoja = $('#hoja'), pregunta = $('#pregunta'), aviso = $('#aviso');
const PX = 76; // alto de una hora en la agenda (igual que --hora en app.css)

const V = { pestana: 'agenda', fecha: hoy(), cajaFecha: hoy(), periodo: 'semana', buscar: '', irA: true };

// ---------- Utilidades de pantalla ----------

const e = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const TRAZOS = {
  agenda: '<path d="M4 6h16v14H4zM4 10h16M8 3v5M16 3v5"/>',
  clientes: '<circle cx="12" cy="8" r="4"/><path d="M4 21c.6-4.4 3.800-7 8-7s7.400 2.600 8 7"/>',
  caja: '<path d="M3 7h18v11H3z"/><circle cx="12" cy="12.500" r="2.600"/><path d="M6.500 10v0M17.500 15v0"/>',
  equipo: '<circle cx="6" cy="18" r="2.800"/><circle cx="18" cy="18" r="2.800"/><path d="M7.600 15.700 17 3M16.400 15.700 7 3"/>',
  engranaje: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.600"/><circle cx="8" cy="17" r="2.600"/>',
  tienda: '<path d="M4 10v10h16V10M3 10l2-6h14l2 6zM10 20v-5h4v5"/>', tarifa: '<path d="M4 4h8l8 8-8 8-8-8z"/><circle cx="8.500" cy="8.500" r="1.200"/>',
  entra: '<path d="M12 5v13M6.500 12.500 12 18l5.500-5.500"/>', sale: '<path d="M12 19V6M6.500 11.500 12 6l5.500 5.500"/>',
  mas: '<path d="M12 5v14M5 12h14"/>', izq: '<path d="m15 5-7 7 7 7"/>', der: '<path d="m9 5 7 7-7 7"/>',
  cerrar: '<path d="M6 6l12 12M18 6 6 18"/>', ok: '<path d="m5 12.500 4.500 4.500L19 7.500"/>', circulo: '<circle cx="12" cy="12" r="8.500"/>',
  lupa: '<circle cx="11" cy="11" r="6.500"/><path d="m16 16 4.500 4.500"/>', reloj: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5l3.500 2"/>',
  nota: '<path d="M5 4h14v16H5zM8.500 9h7M8.500 13h5"/>',
  chat: '<path d="M4 20l1.300-4A8.200 8.200 0 1 1 8.400 19z"/>',
};
const ic = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${TRAZOS[n]}</svg>`;
const icServicio = s => s.icono ? `<svg class="ico" aria-hidden="true"><use href="servicios.svg#${e(s.icono)}"/></svg>` : '';

let relojAviso;
function avisar(texto, error = false) {
  (pregunta.open ? pregunta : hoja.open ? hoja : document.body).append(aviso);
  aviso.textContent = texto;
  aviso.className = 'ver' + (error ? ' error' : '');
  clearTimeout(relojAviso);
  relojAviso = setTimeout(() => { aviso.className = ''; }, error ? 5000 : 2600);
}

function abrirHoja(titulo, cuerpo) {
  document.body.append(aviso);
  aviso.className = '';
  hoja.innerHTML = `<div class="hoja-cabeza"><h2 id="hoja-titulo" tabindex="-1">${e(titulo)}</h2><button class="redondo" data-a="cerrar" aria-label="Cerrar">${ic('cerrar')}</button></div>${cuerpo}`;
  if (!hoja.open) hoja.showModal();
  hoja.scrollTop = 0;
  $('#hoja-titulo').focus();
}
const cerrarHoja = () => { document.body.append(aviso); if (hoja.open) hoja.close(); };

function confirmar(texto, si, peligro = true) {
  pregunta.innerHTML = `<p id="pregunta-texto">${e(texto)}</p><div class="fila-botones"><button class="boton linea" value="no">Volver</button><button class="boton ${peligro ? 'mal' : 'lleno'}" value="si">${e(si)}</button></div>`;
  pregunta.showModal();
  return new Promise(fin => {
    pregunta.onclick = ev => { const b = ev.target.closest('button'); if (b) pregunta.close(b.value); };
    pregunta.onclose = () => { const r = pregunta.returnValue === 'si'; pregunta.returnValue = ''; fin(r); };
  });
}

const formulario = (accion, cuerpo, boton, extra = '') =>
  `<form class="hoja-cuerpo" data-f="${accion}" novalidate autocomplete="off">${cuerpo}<div class="hoja-pie"><div class="pie-info"></div><button class="boton lleno">${boton}</button>${extra}</div></form>`;
const campo = (texto, control) => `<label class="campo"><span>${texto}</span>${control}</label>`;
const dinero = (nombre, valor, ph = '0') => `<input name="${nombre}" inputmode="decimal" maxlength="10" placeholder="${ph}" value="${e(aCampo(valor))}">`;
const metodos = (elegido = 'Efectivo') => `<fieldset><legend>Forma de pago</legend><div class="opciones">${METODOS.map(m => `<label><input type="radio" name="metodo" value="${m}" ${m === elegido ? 'checked' : ''}><span>${m}</span></label>`).join('')}</div></fieldset>`;

class Falta extends Error { constructor(texto, nombre) { super(texto); this.campo = nombre; } }
function monto(datos, nombre, texto, { vacio = 0, minimo = 0 } = {}) {
  const v = aCentimos(datos.get(nombre));
  if (v === null && vacio !== null) return vacio;
  if (v === null || Number.isNaN(v) || v < minimo) throw new Falta(`${texto}: escribe un monto válido, por ejemplo 35 o 35.50.`, nombre);
  return v;
}
function texto(datos, nombre, mensaje) {
  const v = String(datos.get(nombre) || '').trim();
  if (!v && mensaje) throw new Falta(mensaje, nombre);
  return v;
}
function entero(datos, nombre, min, max, mensaje) {
  const s = String(datos.get(nombre)).trim(), v = Number(s);
  if (!s || !Number.isInteger(v) || v < min || v > max) throw new Falta(mensaje, nombre);
  return v;
}

const activos = () => [...D.equipo.values()].filter(p => p.activo).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
const nombrePersona = id => D.equipo.get(id)?.nombre ?? 'Sin asignar';
const serviciosOrdenados = () => [...D.servicios.values()].sort((a, b) => a.orden - b.orden);
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const sinTildes = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const inicial = n => `<span class="inicial" aria-hidden="true">${e(n.trim().split(/\s+/).slice(0, 2).map(p => [...p][0]).join('').toUpperCase())}</span>`;
const signo = n => `<span class="signo">${ic(n)}</span>`;
const listaServicios = c => c.servicios.map(s => s.nombre).join(', ');
const porRecordar = fecha => citasDe(fecha).filter(c => c.estado === 'pendiente' && !c.recordada);
const telDe = c => D.clientes.get(c.clienteId)?.tel || '';

// ---------- Pestañas ----------

const PESTANAS = { agenda: 'Agenda', clientes: 'Clientes', caja: 'Caja', equipo: 'Equipo' };
const PANTALLAS = { agenda: pantallaAgenda, clientes: pantallaClientes, caja: pantallaCaja, equipo: pantallaEquipo, ajustes: pantallaAjustes };

function pintar() {
  const y = scrollY, x = $('.agenda')?.scrollLeft || 0;
  const botones = Object.entries(PESTANAS).map(([k, t]) => `<button data-a="pestana" data-v="${k}" ${k === V.pestana ? 'aria-current="page"' : ''}>${ic(k)}${t}</button>`);
  botones.splice(2, 0, `<button class="agregar" data-a="nueva-cita" aria-label="Nueva cita"><span>${ic('mas')}</span></button>`);
  $('#pestanas').innerHTML = botones.join('');
  vista.innerHTML = barra() + PANTALLAS[V.pestana]();
  const ag = $('.agenda');
  if (ag) {
    ag.onscroll = () => { $('.nombres').scrollLeft = ag.scrollLeft; };
    ag.scrollLeft = x;
    ag.onscroll();
  }
  if (V.irA) {
    V.irA = false;
    const linea = $('.ahora');
    scrollTo(0, linea ? Math.max(0, linea.getBoundingClientRect().top + scrollY - innerHeight * .45) : 0);
  } else scrollTo(0, y);
}

function barra() {
  const f = V.fecha, faltan = V.pestana === 'agenda' && f >= hoy() ? porRecordar(f).length : 0;
  return `<header class="barra"><img src="logo.svg" alt="VALÉA" width="400" height="132"><div>${faltan ? `<button class="redondo" data-a="recordatorios" aria-label="Recordar por WhatsApp a ${plural(faltan, 'cliente', 'clientes')}">${ic('chat')}<span class="cuenta">${faltan}</span></button>` : ''}<button class="redondo" data-a="pestana" data-v="ajustes" aria-label="Ajustes" ${V.pestana === 'ajustes' ? 'aria-current="page"' : ''}>${ic('engranaje')}</button></div></header>`;
}

// ---------- Agenda ----------

function primerosPasos() {
  const hayEquipo = activos().length > 0, hayPrecios = [...D.servicios.values()].some(s => s.precio != null);
  if (hayEquipo && hayPrecios) return '';
  const paso = (listo, a, t, d) => `<li><button class="item ${listo ? 'hecho' : ''}" data-a="${a}">${ic(listo ? 'ok' : 'circulo')}<span class="cuerpo"><span>${t}</span><small>${d}</small></span>${ic('der')}</button></li>`;
  return `<section class="pasos"><h2>Para empezar</h2><ul class="lista">
    ${paso(hayEquipo, 'persona', 'Agrega a quienes atienden', 'Nombre y porcentaje de comisión')}
    ${paso(hayPrecios, 'servicios', 'Pon tus precios', 'Los servicios de tus carteles ya están cargados')}
  </ul></section>`;
}

function pantallaAgenda() {
  const a = ajustes(), f = V.fecha, lunes = lunesDe(f), citas = citasDe(f);
  const semana = Array.from({ length: 7 }, (_, i) => {
    const d = sumarDias(lunes, i), n = citasDe(d).filter(c => c.estado !== 'cancelada').length;
    return `<button data-a="fecha" data-v="${d}" aria-pressed="${d === f}" class="${d === hoy() ? 'es-hoy' : ''} ${n ? 'con' : ''}" aria-label="${fechaLarga(d)}, ${plural(n, 'cita', 'citas')}">${deISO(d).toLocaleDateString('es-PE', { weekday: 'short' }).slice(0, 3)}<b>${deISO(d).getDate()}</b></button>`;
  }).join('');
  const visibles = citas.filter(c => c.estado !== 'cancelada'), canceladas = citas.filter(c => c.estado === 'cancelada');
  const columnas = activos();
  for (const c of visibles) if (!columnas.some(p => p.id === c.personaId)) columnas.push(D.equipo.get(c.personaId) || { id: c.personaId, nombre: 'Sin asignar' });

  let cuerpo = '';
  if (columnas.length) {
    const desde = Math.floor(Math.min(a.abre, ...visibles.map(c => c.ini)) / 60);
    const hasta = Math.ceil(Math.max(a.cierra, ...visibles.map(c => c.ini + c.dur)) / 60);
    const y = m => (m - desde * 60) * PX / 60, alto = (hasta - desde) * PX;
    const ahora = new Date(), min = ahora.getHours() * 60 + ahora.getMinutes();
    const linea = f === hoy() && min >= desde * 60 && min <= hasta * 60 ? `<div class="ahora" style="top:${y(min)}px"></div>` : '';
    const fuera = (a.abre > desde * 60 ? `<div class="cerrado" style="top:0;height:${y(a.abre)}px"></div>` : '') + (a.cierra < hasta * 60 ? `<div class="cerrado" style="top:${y(a.cierra)}px;bottom:0"></div>` : '');
    cuerpo = `<div class="nombres"><div class="esquina"></div>${columnas.map(p => `<h2>${e(p.nombre)}</h2>`).join('')}</div><div class="agenda"><div class="horas" aria-hidden="true">${Array.from({ length: hasta - desde }, (_, i) => `<span>${(desde + i) % 12 || 12} ${desde + i < 12 ? 'am' : 'pm'}</span>`).join('')}</div>
      ${columnas.map(p => `<section class="columna" aria-label="${e(p.nombre)}"><div class="dia" data-a="hueco" data-persona="${e(p.id)}" data-desde="${desde}" style="height:${alto}px">${fuera}${linea}
        ${carriles(visibles.filter(c => c.personaId === p.id)).map(({ cita: c, carril, de }) => {
          const h = Math.max(26, c.dur * PX / 60);
          const estado = { atendida: 'cobrada', noasistio: 'no asistió', pendiente: 'pendiente' }[c.estado];
          return `<button class="cita ${c.estado} ${h < 44 ? 'baja' : ''}" data-a="cita" data-id="${e(c.id)}" style="top:${y(c.ini)}px;height:${h}px;left:calc(${100 * carril / de}% + 3px);width:calc(${100 / de}% - 6px)" aria-label="${hora(c.ini)}, ${e(c.clienteNombre)}, ${e(listaServicios(c))}, ${estado}"><b>${e(c.clienteNombre)}</b><span>${h < 64 ? '' : `${hora(c.ini)}</span><span>`}${e(listaServicios(c))}</span>${c.dur >= 150 ? `<b class="pie">${e(c.clienteNombre)}</b>` : ''}</button>`;
        }).join('')}</div></section>`).join('')}</div>`;
  }
  const cobradas = visibles.filter(c => c.estado === 'atendida').length;
  const resumen = !columnas.length ? '' : visibles.length ? `${plural(visibles.length, 'cita', 'citas')}${cobradas ? `, ${plural(cobradas, 'cobrada', 'cobradas')}` : ''}` : 'Sin citas. Toca una hora para agendar.';
  return `<div class="cabeza"><div><h1 class="mayus">${fechaLarga(f)}</h1>${resumen ? `<p class="suave">${resumen}</p>` : ''}</div><div class="flechas">${f !== hoy() ? `<button class="boton chico" data-a="fecha" data-v="${hoy()}">Hoy</button>` : ''}<button class="redondo" data-a="fecha" data-v="${sumarDias(f, -7)}" aria-label="Semana anterior">${ic('izq')}</button><button class="redondo" data-a="fecha" data-v="${sumarDias(f, 7)}" aria-label="Semana siguiente">${ic('der')}</button></div></div>
    <div class="semana">${semana}</div>${primerosPasos()}${f === hoy() ? siguiente(visibles) : ''}
    ${cuerpo}
    ${canceladas.length ? `<section class="bloque"><h2>Canceladas</h2><ul class="lista">${canceladas.map(x => filaCita(x)).join('')}</ul></section>` : ''}`;
}

// La cita en curso o la próxima de hoy, siempre a la vista.
function siguiente(citas) {
  const d = new Date(), m = d.getHours() * 60 + d.getMinutes();
  const c = citas.find(x => x.estado === 'pendiente' && x.ini + x.dur > m);
  if (!c) return '';
  const falta = c.ini - m;
  const cuando = falta <= 0 ? 'Ahora' : `Sigue en ${falta < 60 ? `${falta} min` : `${Math.floor(falta / 60)} h${falta % 60 ? ` ${falta % 60} min` : ''}`}`;
  return `<button class="panel siguiente" data-a="cita" data-id="${e(c.id)}"><span class="etiqueta">${cuando}</span><span class="quien"><span>${e(c.clienteNombre)}</span><span class="num">${hora(c.ini)}</span></span><span class="detalle">${e(listaServicios(c))}, con ${e(nombrePersona(c.personaId))}</span></button>`;
}

const ESTADOS = { pendiente: 'Pendiente', atendida: 'Cobrada', noasistio: 'No asistió', cancelada: 'Cancelada' };
const filaCita = (c, enFicha) => `<li><button class="item" data-a="cita" data-id="${e(c.id)}"><span class="cuerpo"><span>${e(enFicha ? listaServicios(c) : c.clienteNombre)}</span><small>${enFicha ? '' : `${e(listaServicios(c))}, `}${fechaCorta(c.fecha)}, ${hora(c.ini)}</small></span><span class="suave num">${c.estado === 'atendida' ? soles(c.cobro.total) : ESTADOS[c.estado]}</span></button></li>`;

function hojaCita(id) {
  const c = D.citas.get(id);
  if (!c) return cerrarHoja();
  const tel = telDe(c), wa = enlaceWA(tel, textoRecordatorio(c)), total = c.servicios.reduce((a, s) => a + (s.precio || 0), 0);
  const dato = (i, h) => `<div class="dato">${signo(i)}<div>${h}</div></div>`;
  const botones = {
    pendiente: `<button class="boton lleno" data-a="cobrar" data-id="${e(id)}">Cobrar</button>
      ${wa ? `<a class="boton" href="${e(wa)}" target="_blank" rel="noopener" data-a="recordada" data-id="${e(id)}">${ic('chat')}${c.recordada ? 'Recordar de nuevo' : 'Recordar por WhatsApp'}</a>` : `<p class="suave">Para enviar recordatorios, agrega el celular del cliente con Editar.</p>`}
      <div class="fila-botones"><button class="boton linea" data-a="editar-cita" data-id="${e(id)}">Editar</button><button class="boton linea" data-a="estado" data-v="noasistio" data-id="${e(id)}">No asistió</button><button class="boton linea mal" data-a="estado" data-v="cancelada" data-id="${e(id)}">Cancelar cita</button></div>`,
    atendida: `<button class="boton linea mal" data-a="anular-cobro" data-id="${e(id)}">Anular cobro</button>`,
  }[c.estado] || `<button class="boton" data-a="estado" data-v="pendiente" data-id="${e(id)}">Volver a pendiente</button>`;
  abrirHoja(c.clienteNombre, `<div class="hoja-cuerpo"><div class="datos">
    ${dato('reloj', `<span class="mayus">${fechaLarga(c.fecha)}</span><span class="suave">${hora(c.ini)} a ${hora(c.ini + c.dur)}</span>`)}
    ${dato('equipo', e(nombrePersona(c.personaId)))}
    ${tel ? dato('clientes', `<a class="oro" href="tel:${e(tel.replace(/[^\d+]/g, ''))}">${e(tel)}</a>`) : ''}
    ${c.notas ? dato('nota', `<span class="pre">${e(c.notas)}</span>`) : ''}</div>
    <table class="cuentas">${c.servicios.map(s => `<tr><th scope="row">${e(s.nombre)}</th><td class="num">${s.precio == null ? '<span class="suave">Sin precio</span>' : soles(s.precio)}</td></tr>`).join('')}
    ${c.estado === 'atendida' ? `${c.cobro.descuento ? `<tr><th scope="row">Descuento</th><td class="num">${soles(-c.cobro.descuento)}</td></tr>` : ''}<tr class="suma"><th scope="row">Cobrado, ${e(c.cobro.metodo)}</th><td class="num">${soles(c.cobro.total)}</td></tr>${c.cobro.propina ? `<tr><th scope="row">Propina</th><td class="num">${soles(c.cobro.propina)}</td></tr>` : ''}<tr><th scope="row">Comisión de ${e(nombrePersona(c.personaId))} (${c.cobro.comisionPct}%)</th><td class="num">${soles(c.cobro.comision)}</td></tr>` : `<tr class="suma"><th scope="row">Total</th><td class="num">${soles(total)}</td></tr>`}</table>
    ${c.estado === 'noasistio' || c.estado === 'cancelada' ? `<p class="mal">${ESTADOS[c.estado]}</p>` : ''}
    <div class="hoja-pie">${botones}</div></div>`);
}

// ---------- Nueva cita / editar ----------

let borrador;

function proximoHueco() {
  const a = ajustes(), d = new Date(), m = d.getHours() * 60 + d.getMinutes();
  return V.fecha === hoy() ? Math.min(Math.ceil(m / 15) * 15, 23 * 60) : a.abre;
}

function hojaFormCita(c) {
  const nueva = !c.id;
  borrador = { id: c.id || null, clienteId: c.clienteId || null, anteriores: c.servicios || [], durManual: !nueva, forzar: false };
  const elegidos = new Set((c.servicios || []).map(s => s.id));
  const personas = activos();
  if (c.personaId && !personas.some(p => p.id === c.personaId) && D.equipo.has(c.personaId)) personas.push(D.equipo.get(c.personaId));
  const primero = serviciosOrdenados().find(s => elegidos.has(s.id));
  const seccion = primero?.seccion || 'barberia';
  const cli = D.clientes.get(c.clienteId);
  abrirHoja(nueva ? 'Nueva cita' : 'Editar cita', formulario('cita', `
    <div class="campo"><label class="campo"><span>Cliente</span><input name="cliente" maxlength="80" placeholder="Nombre" value="${e(cli?.nombre || c.clienteNombre || '')}"></label><div class="sugerencias" hidden></div></div>
    ${campo('Celular (para el recordatorio)', `<input name="tel" type="tel" inputmode="tel" maxlength="20" placeholder="999 999 999" value="${e(cli?.tel || '')}">`)}
    <fieldset><legend>Servicios</legend><div class="segmentos">${Object.entries(SECCIONES).map(([k, t]) => `<button type="button" data-a="seccion" data-v="${k}" aria-pressed="${k === seccion}">${t}</button>`).join('')}</div>
    ${Object.keys(SECCIONES).map(k => `<div data-seccion="${k}" ${k === seccion ? '' : 'hidden'}>${listaElegible(k, elegidos)}</div>`).join('')}</fieldset>
    <fieldset><legend>Atiende</legend><div class="opciones">${personas.map(p => `<label><input type="radio" name="persona" value="${e(p.id)}" ${p.id === c.personaId || personas.length === 1 ? 'checked' : ''}><span>${e(p.nombre)}</span></label>`).join('')}</div></fieldset>
    ${campo('Día', `<input name="fecha" type="date" value="${c.fecha}">`)}
    <div class="par">${campo('Hora', `<input name="hora" type="time" step="300" value="${aHHMM(c.ini)}">`)}${campo('Duración (min)', `<input name="dur" inputmode="numeric" maxlength="3" value="${c.dur || ''}" placeholder="30">`)}</div>
    ${campo('Notas', `<textarea name="notas" maxlength="500" placeholder="Por ejemplo: degradado alto, trae foto">${e(c.notas || '')}</textarea>`)}`,
    nueva ? 'Agendar cita' : 'Guardar cambios'));
  revisarCita();
}

function listaElegible(seccion, elegidos) {
  const grupos = new Map();
  for (const s of serviciosOrdenados()) if (s.seccion === seccion && (s.activo || elegidos.has(s.id))) grupos.set(s.grupo, [...(grupos.get(s.grupo) || []), s]);
  return [...grupos].map(([g, lista]) => `<h3 class="grupo">${e(g)}</h3><div class="rejilla">${lista.map(s => `<label class="servicio"><input type="checkbox" name="servicio" value="${e(s.id)}" ${elegidos.has(s.id) ? 'checked' : ''}><div>${icServicio(s)}<span class="nombre">${e(s.nombre)}<small class="num">${s.precio == null ? `${s.min} min` : soles(s.precio)}</small></span><span class="marca-ok">${ic('ok')}</span></div></label>`).join('')}</div>`).join('') || '<p class="vacio">No hay servicios activos aquí. Agrégalos en Ajustes.</p>';
}

// Los servicios que ya estaban en la cita conservan el precio con que se agendó.
const serviciosElegidos = datos => datos.getAll('servicio').map(id => {
  const antes = borrador.anteriores.find(s => s.id === id), s = D.servicios.get(id);
  return { id, nombre: s?.nombre ?? antes.nombre, precio: antes?.precio ?? s?.precio ?? null, min: s?.min ?? 30 };
});

function revisarCita() {
  const form = $('form[data-f="cita"]', hoja);
  if (!form) return;
  const datos = new FormData(form), serv = serviciosElegidos(datos);
  if (!borrador.durManual) form.elements.dur.value = serv.reduce((a, s) => a + s.min, 0) || '';
  const dur = Number(form.elements.dur.value) || 0, fecha = datos.get('fecha'), h = datos.get('hora'), personaId = datos.get('persona');
  const avisos = [], a = ajustes();
  if (fecha && h && personaId && dur) {
    const ini = deHHMM(h);
    const x = cruces({ id: borrador.id, fecha, personaId, ini, dur });
    if (x.length) avisos.push(`${nombrePersona(personaId)} ya tiene a ${x.map(c => `${c.clienteNombre} de ${hora(c.ini)} a ${hora(c.ini + c.dur)}`).join(' y ')}.`);
    if (ini < a.abre || ini + dur > a.cierra) avisos.push(`Queda fuera del horario (${hora(a.abre)} a ${hora(a.cierra)}).`);
  }
  borrador.cruce = avisos.length > 0;
  const total = serv.reduce((s, x) => s + (x.precio || 0), 0);
  $('.pie-info', form).innerHTML = `${avisos.length ? `<p class="nota">${e(avisos.join(' '))}</p>` : ''}${serv.length ? `<div class="entre" ${avisos.length ? 'style="margin-top:10px"' : ''}><span class="suave">${plural(serv.length, 'servicio', 'servicios')}</span><strong class="num">${soles(total)}</strong></div>` : ''}`;
  $('.boton.lleno', form).textContent = avisos.length ? (borrador.id ? 'Guardar de todos modos' : 'Agendar de todos modos') : (borrador.id ? 'Guardar cambios' : 'Agendar cita');
}

function sugerir(valor) {
  const caja = $('.sugerencias', hoja), q = sinTildes(valor.trim());
  const lista = q.length < 2 ? [] : [...D.clientes.values()].filter(c => sinTildes(c.nombre).includes(q)).slice(0, 4);
  caja.hidden = !lista.length;
  caja.innerHTML = lista.map(c => `<button type="button" data-a="elegir-cliente" data-id="${e(c.id)}"><span>${e(c.nombre)}</span><span class="suave num">${e(c.tel)}</span></button>`).join('');
}

async function guardarCita(datos) {
  const nombre = texto(datos, 'cliente', 'Escribe el nombre del cliente.'), tel = texto(datos, 'tel');
  if (tel && !telefonoWA(tel)) throw new Falta('Revisa el celular: faltan dígitos.', 'tel');
  const personaId = datos.get('persona');
  if (!personaId) throw new Falta('Elige quién atiende.', 'persona');
  const fecha = texto(datos, 'fecha', 'Elige el día.'), ini = deHHMM(texto(datos, 'hora', 'Elige la hora.'));
  const servicios = serviciosElegidos(datos).map(({ id, nombre, precio }) => ({ id, nombre, precio }));
  if (!servicios.length) throw new Falta('Elige al menos un servicio.', 'servicio');
  const dur = entero(datos, 'dur', 5, 720, 'Los minutos deben ser un número entre 5 y 720.');
  if (ini + dur > 1440) throw new Falta('La cita no puede pasar de la medianoche.', 'hora');

  const cambios = [];
  let cli = D.clientes.get(borrador.clienteId);
  // Mismo nombre y mismo celular: es el mismo cliente, no se duplica.
  if (!cli) cli = [...D.clientes.values()].find(c => sinTildes(c.nombre) === sinTildes(nombre) && (!tel || telefonoWA(c.tel) === telefonoWA(tel)));
  if (!cli) cambios.push({ en: 'clientes', poner: cli = { id: nuevoId(), nombre, tel, notas: '', creado: hoy() } });
  else if (tel && cli.tel !== tel) cambios.push({ en: 'clientes', poner: cli = { ...cli, tel } });

  const antes = D.citas.get(borrador.id);
  const cambioHora = antes && (antes.fecha !== fecha || antes.ini !== ini);
  cambios.push({ en: 'citas', poner: {
    ...(antes || { id: nuevoId(), estado: 'pendiente', creada: new Date().toISOString() }),
    clienteId: cli.id, clienteNombre: cli.nombre, personaId, fecha, ini, dur, servicios, notas: texto(datos, 'notas'),
    recordada: antes && !cambioHora ? antes.recordada || null : null,
  } });
  await aplicar(cambios);
  navigator.storage?.persist?.();
  V.fecha = fecha; V.pestana = 'agenda';
  return antes ? 'Cita actualizada' : 'Cita agendada';
}

// ---------- Cobrar ----------

function hojaCobrar(id) {
  const c = D.citas.get(id), p = D.equipo.get(c.personaId);
  borrador = { id };
  abrirHoja(`Cobrar a ${c.clienteNombre}`, formulario('cobrar', `
    <div>${c.servicios.map((s, i) => `<label class="precio-linea"><span>${e(s.nombre)}</span>${dinero('precio' + i, s.precio, 'Precio')}</label>`).join('')}</div>
    <div class="par">${campo('Descuento', dinero('descuento'))}${campo(`Propina para ${e(p?.nombre || 'quien atendió')}`, dinero('propina'))}</div>
    ${metodos()}`, 'Cobrar'));
  revisarCobro();
}

function leerCobro(datos) {
  const c = D.citas.get(borrador.id);
  const precios = c.servicios.map((s, i) => monto(datos, 'precio' + i, s.nombre, { vacio: null }));
  const r = calcularCobro({ precios, descuento: monto(datos, 'descuento', 'Descuento'), propina: monto(datos, 'propina', 'Propina'), comisionPct: D.equipo.get(c.personaId)?.comision ?? 0 });
  if (r.total < 0) throw new Falta('El descuento no puede ser mayor que el total.', 'descuento');
  return { c, precios, r };
}

function revisarCobro() {
  const form = $('form[data-f="cobrar"]', hoja);
  if (!form) return;
  let info = '<span class="suave">Completa los precios</span>', boton = 'Cobrar';
  try {
    const { c, r } = leerCobro(new FormData(form));
    info = `<div class="entre"><span class="suave">Comisión de ${e(nombrePersona(c.personaId))} (${r.comisionPct}%)</span><span class="num">${soles(r.comision)}</span></div>`;
    boton = `Cobrar ${soles(r.total + r.propina)}`;
  } catch (x) { if (!(x instanceof Falta)) throw x; }
  $('.pie-info', form).innerHTML = info;
  $('.boton.lleno', form).textContent = boton;
}

async function guardarCobro(datos) {
  const { c, precios, r } = leerCobro(datos);
  // Si se cobra hoy una cita de un día anterior, entra en la caja de ese día.
  const fecha = c.fecha < hoy() ? c.fecha : hoy();
  await guardar('citas', { ...c, estado: 'atendida', servicios: c.servicios.map((s, i) => ({ ...s, precio: precios[i] })), cobro: { ...r, metodo: datos.get('metodo'), fecha, hora: new Date().toISOString() } });
  return `Cobrado: ${soles(r.total + r.propina)}`;
}

// ---------- Recordatorios ----------

function hojaRecordatorios() {
  const lista = porRecordar(V.fecha);
  if (!lista.length) return cerrarHoja();
  abrirHoja('Recordatorios', `<div class="hoja-cuerpo"><p class="suave">Toca a cada cliente: se abre WhatsApp con el mensaje escrito y tú lo envías.</p><ul class="lista">${lista.map(c => {
    const wa = enlaceWA(telDe(c), textoRecordatorio(c));
    const cuerpo = `<span class="cuerpo"><span>${e(c.clienteNombre)}</span><small>${wa ? e(listaServicios(c)) : 'Falta su celular'}, ${hora(c.ini)}</small></span>`;
    return `<li>${wa ? `<a class="item" href="${e(wa)}" target="_blank" rel="noopener" data-a="recordada" data-id="${e(c.id)}">${cuerpo}<span class="oro">${ic('chat')}</span></a>` : `<button class="item" data-a="editar-cita" data-id="${e(c.id)}">${cuerpo}<span class="oro">Agregar</span></button>`}</li>`;
  }).join('')}</ul></div>`);
}

// ---------- Clientes ----------

function pantallaClientes() {
  return `<div class="cabeza"><h1>Clientes</h1><button class="boton chico" data-a="cliente-nuevo">${ic('mas')}Agregar</button></div>
    ${D.clientes.size ? `<label class="buscar">${ic('lupa')}<input type="search" id="buscar" placeholder="Nombre o celular" aria-label="Buscar cliente" value="${e(V.buscar)}"></label>` : ''}
    <div id="lista-clientes">${listaClientes()}</div>`;
}

function listaClientes() {
  if (!D.clientes.size) return '<p class="vacio">Todavía no hay clientes. Se guardan solos al agendar su primera cita.</p>';
  const q = sinTildes(V.buscar.trim()), num = q.replace(/\D/g, '');
  const ultima = new Map();
  for (const c of D.citas.values()) if (c.estado === 'atendida' && (ultima.get(c.clienteId) || '') < c.fecha) ultima.set(c.clienteId, c.fecha);
  const lista = [...D.clientes.values()].filter(c => !q || sinTildes(c.nombre).includes(q) || (num && c.tel.replace(/\D/g, '').includes(num))).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  return lista.length ? `<ul class="lista">${lista.map(c => `<li><button class="item" data-a="cliente" data-id="${e(c.id)}">${inicial(c.nombre)}<span class="cuerpo"><span>${e(c.nombre)}</span><small>${ultima.has(c.id) ? `Última visita: ${fechaCorta(ultima.get(c.id))}` : 'Sin visitas todavía'}</small></span></button>${enlaceWA(c.tel) ? `<a class="redondo" href="${e(enlaceWA(c.tel))}" target="_blank" rel="noopener" aria-label="WhatsApp a ${e(c.nombre)}">${ic('chat')}</a>` : ''}</li>`).join('')}</ul>` : `<p class="vacio">Nadie coincide con “${e(V.buscar)}”.</p>`;
}

function hojaCliente(id) {
  const c = D.clientes.get(id);
  if (!c) return cerrarHoja();
  const citas = [...D.citas.values()].filter(x => x.clienteId === id).sort((a, b) => b.fecha.localeCompare(a.fecha) || b.ini - a.ini);
  const pagadas = citas.filter(x => x.estado === 'atendida'), faltas = citas.filter(x => x.estado === 'noasistio').length, wa = enlaceWA(c.tel);
  abrirHoja(c.nombre, `<div class="hoja-cuerpo">
    ${c.tel ? `<a class="oro" href="tel:${e(c.tel.replace(/[^\d+]/g, ''))}">${e(c.tel)}</a>` : '<p class="suave">Sin celular</p>'}
    ${c.notas ? `<p class="pre">${e(c.notas)}</p>` : ''}
    <p class="suave">${plural(pagadas.length, 'visita', 'visitas')}, ${soles(pagadas.reduce((a, x) => a + x.cobro.total, 0))} en total${faltas ? `, ${plural(faltas, 'falta', 'faltas')}` : ''}</p>
    <div class="fila-botones">${activos().length ? `<button class="boton lleno" data-a="cita-cliente" data-id="${e(id)}">Agendar cita</button>` : ''}${wa ? `<a class="boton" href="${e(wa)}" target="_blank" rel="noopener">${ic('chat')}WhatsApp</a>` : ''}<button class="boton linea" data-a="editar-cliente" data-id="${e(id)}">Editar</button></div>
    ${citas.length ? `<section><h2>Historial</h2><ul class="lista">${citas.map(x => filaCita(x, true)).join('')}</ul></section>` : ''}</div>`);
}

function hojaFormCliente(c = {}) {
  borrador = { id: c.id || null };
  abrirHoja(c.id ? 'Editar cliente' : 'Nuevo cliente', formulario('cliente', `
    ${campo('Nombre', `<input name="nombre" maxlength="80" value="${e(c.nombre)}">`)}
    ${campo('Celular', `<input name="tel" type="tel" inputmode="tel" maxlength="20" placeholder="999 999 999" value="${e(c.tel)}">`)}
    ${campo('Notas', `<textarea name="notas" maxlength="1000" placeholder="Por ejemplo: máquina 1 a los lados, alergia a un producto">${e(c.notas)}</textarea>`)}`,
    c.id ? 'Guardar cambios' : 'Guardar cliente', c.id ? `<button type="button" class="boton linea mal" data-a="borrar-cliente" data-id="${e(c.id)}">Borrar cliente</button>` : ''));
}

async function guardarCliente(datos) {
  const nombre = texto(datos, 'nombre', 'Escribe el nombre del cliente.'), tel = texto(datos, 'tel');
  if (tel && !telefonoWA(tel)) throw new Falta('Revisa el celular: faltan dígitos.', 'tel');
  const antes = D.clientes.get(borrador.id);
  const cli = { ...(antes || { id: nuevoId(), creado: hoy() }), nombre, tel, notas: texto(datos, 'notas') };
  const citas = antes && antes.nombre !== nombre ? [...D.citas.values()].filter(c => c.clienteId === cli.id) : [];
  await aplicar([{ en: 'clientes', poner: cli }, ...citas.map(c => ({ en: 'citas', poner: { ...c, clienteNombre: nombre } }))]);
  return 'Cliente guardado';
}

// ---------- Caja ----------

function pantallaCaja() {
  const f = V.cajaFecha, r = resumenCaja(f), lista = [
    ...cobros(f).map(c => ({ t: c.cobro.hora, h: `<button class="item" data-a="cita" data-id="${e(c.id)}">${signo('equipo')}<span class="cuerpo"><span>${e(c.clienteNombre)}</span><small>${e(listaServicios(c))}. ${e(c.cobro.metodo)}</small></span><span class="num">${soles(c.cobro.total + c.cobro.propina)}</span></button>` })),
    ...movimientos(f).map(m => ({ t: m.hora, h: `<button class="item" data-a="movimiento" data-id="${e(m.id)}">${signo(m.tipo === 'ingreso' ? 'entra' : 'sale')}<span class="cuerpo"><span>${e(m.concepto)}</span><small>${{ gasto: 'Gasto', ingreso: 'Otro ingreso', pago: 'Pago al equipo' }[m.tipo]}. ${e(m.metodo)}</small></span><span class="num ${m.tipo === 'ingreso' ? '' : 'mal'}">${soles(m.tipo === 'ingreso' ? m.monto : -m.monto)}</span></button>` })),
  ].sort((a, b) => b.t.localeCompare(a.t));
  const fila = (t, v) => `<tr><th scope="row">${t}</th><td class="num">${soles(v)}</td></tr>`;
  const usados = METODOS.filter(m => r.porMetodo[m]), entro = usados.reduce((a, m) => a + r.porMetodo[m], 0);
  return `<div class="cabeza"><div><h1>Caja</h1><p class="suave mayus">${f === hoy() ? 'Hoy, ' : ''}${fechaLarga(f)}</p></div><div class="flechas">${f !== hoy() ? `<button class="boton chico" data-a="caja-fecha" data-v="${hoy()}">Hoy</button>` : ''}<button class="redondo" data-a="caja-fecha" data-v="${sumarDias(f, -1)}" aria-label="Día anterior">${ic('izq')}</button><button class="redondo" data-a="caja-fecha" data-v="${sumarDias(f, 1)}" aria-label="Día siguiente" ${f >= hoy() ? 'disabled' : ''}>${ic('der')}</button></div></div>
    <section class="panel"><span class="etiqueta">Vendido</span><strong class="grande num">${soles(r.ventas + r.otros)}</strong><div class="trio detalle"><span>Propinas<b class="num">${soles(r.propinas)}</b></span><span>Gastos<b class="num">${soles(r.gastos)}</b></span><span>Pagos al equipo<b class="num">${soles(r.pagos)}</b></span></div></section>
    <div class="fila-botones"><button class="boton" data-a="nuevo-movimiento" data-v="gasto">${ic('sale')}Anotar gasto</button><button class="boton" data-a="nuevo-movimiento" data-v="ingreso">${ic('entra')}Otro ingreso</button></div>
    ${usados.length ? `<section class="bloque"><h2>Cómo pagaron</h2><div class="pagos">${usados.map(m => `<div><div class="entre"><span>${m}</span><b class="num">${soles(r.porMetodo[m])}</b></div><div class="barra-pago"><i style="width:${100 * r.porMetodo[m] / entro}%"></i></div></div>`).join('')}</div></section>` : ''}
    <section class="bloque"><div class="entre"><h2>Efectivo en caja</h2><button class="boton chico linea" data-a="caja-inicial">Cambiar inicio</button></div><table class="cuentas">${fila('Al abrir', r.inicial)}${fila('Entró en efectivo', r.porMetodo.Efectivo || 0)}${fila('Salió en efectivo', -r.salidasEfectivo)}<tr class="suma"><th scope="row">Debe haber</th><td class="num ${r.enCaja < 0 ? 'mal' : ''}">${soles(r.enCaja)}</td></tr></table></section>
    <section class="bloque"><h2>Movimientos</h2>${lista.length ? `<ul class="lista">${lista.map(x => `<li>${x.h}</li>`).join('')}</ul>` : '<p class="vacio">Nada todavía. Los cobros de las citas aparecen aquí.</p>'}</section>`;
}

function hojaFormMovimiento(tipo) {
  borrador = { tipo };
  const gasto = tipo === 'gasto';
  abrirHoja(gasto ? 'Anotar gasto' : 'Otro ingreso', formulario('movimiento', `
    ${campo(gasto ? '¿En qué se gastó?' : '¿De qué es?', `<input name="concepto" maxlength="80" placeholder="${gasto ? 'Navajas, almuerzo, luz…' : 'Venta de cera, shampoo…'}">`)}
    ${campo('Monto en soles', dinero('monto'))}${metodos()}`, gasto ? 'Anotar gasto' : 'Anotar ingreso'));
}

async function guardarMovimiento(datos) {
  const concepto = texto(datos, 'concepto', 'Escribe de qué se trata.'), m = monto(datos, 'monto', 'Monto', { vacio: null, minimo: 1 });
  await guardar('movimientos', { id: nuevoId(), tipo: borrador.tipo, concepto, monto: m, metodo: datos.get('metodo'), fecha: V.cajaFecha, hora: new Date().toISOString() });
  return borrador.tipo === 'gasto' ? 'Gasto anotado' : 'Ingreso anotado';
}

function hojaMovimiento(id) {
  const m = D.movimientos.get(id);
  abrirHoja(m.concepto, `<div class="hoja-cuerpo"><p class="total"><strong class="num">${soles(m.monto)}</strong><span class="suave">${e(m.metodo)}, ${fechaCorta(m.fecha)}</span></p><button class="boton linea mal" data-a="borrar-movimiento" data-id="${e(id)}">Borrar movimiento</button></div>`);
}

function hojaCajaInicial() {
  abrirHoja('Efectivo al abrir', formulario('caja-inicial', `<p class="suave">Cuánto efectivo había en la caja al empezar el ${e(fechaLarga(V.cajaFecha))}.</p>${campo('Monto en soles', dinero('monto', D.cajas.get(V.cajaFecha)?.inicial))}`, 'Guardar monto'));
}

// ---------- Equipo y comisiones ----------

const PERIODOS = { hoy: 'Hoy', semana: 'Semana', mes: 'Mes' };
function rango() {
  const h = hoy();
  if (V.periodo === 'hoy') return [h, h];
  if (V.periodo === 'semana') return [lunesDe(h), sumarDias(lunesDe(h), 6)];
  const d = deISO(h);
  return [aISO(new Date(d.getFullYear(), d.getMonth(), 1)), aISO(new Date(d.getFullYear(), d.getMonth() + 1, 0))];
}

function pantallaEquipo() {
  const [a, b] = rango();
  const gente = [...activos(), ...[...D.equipo.values()].filter(p => !p.activo && porPagar(p.id))];
  const deuda = gente.reduce((t, p) => t + Math.max(0, porPagar(p.id)), 0);
  return `<div class="cabeza"><h1>Equipo</h1><button class="boton chico" data-a="persona">${ic('mas')}Agregar</button></div>
    ${gente.length ? `<section class="panel"><span class="etiqueta">Por pagar al equipo</span><strong class="grande num">${soles(deuda)}</strong></section>
    <div class="segmentos">${Object.entries(PERIODOS).map(([k, t]) => `<button data-a="periodo" data-v="${k}" aria-pressed="${k === V.periodo}">${t}</button>`).join('')}</div>
    ${gente.map(p => {
      const r = resumenPersona(p.id, a, b), debe = porPagar(p.id), cifra = (t, v) => `<div><dt>${t}</dt><dd class="num">${v}</dd></div>`;
      return `<section class="persona"><div class="entre">${inicial(p.nombre)}<div class="cuerpo"><h2>${e(p.nombre)}</h2><span class="suave">${p.activo ? `Gana ${p.comision}%` : 'Ya no trabaja aquí'}</span></div><button class="boton chico linea" data-a="persona" data-id="${e(p.id)}">Editar</button></div>
        <dl class="cifras">${cifra('Atendió', plural(r.atendidos, 'cliente', 'clientes'))}${cifra('Vendió', soles(r.ventas))}${cifra('Comisión', soles(r.comision))}${cifra('Propinas', soles(r.propinas))}</dl>
        <div class="entre"><span>${debe > 0 ? `Por pagarle <strong class="num">${soles(debe)}</strong>` : debe < 0 ? `Adelantado <strong class="num">${soles(-debe)}</strong>` : '<span class="suave">Está al día</span>'}</span><button class="boton chico ${debe > 0 ? 'lleno' : ''}" data-a="pagar" data-id="${e(p.id)}">${debe > 0 ? 'Pagar' : 'Dar adelanto'}</button></div></section>`;
    }).join('')}` : '<p class="vacio">Agrega a quienes atienden para llevar su agenda y calcular sus comisiones.</p>'}`;
}

function hojaPersona(id) {
  const p = D.equipo.get(id) || {};
  borrador = { id: id || null };
  abrirHoja(id ? 'Editar persona' : 'Agregar al equipo', formulario('persona', `
    ${campo('Nombre', `<input name="nombre" maxlength="40" value="${e(p.nombre)}">`)}
    ${campo('Comisión (% de lo que cobra)', `<input name="comision" inputmode="numeric" maxlength="3" placeholder="50" value="${e(p.comision)}">`)}
    <p class="suave">La propina va completa para quien atiende. Si cambias el porcentaje, los cobros ya hechos no cambian.</p>`,
    id ? 'Guardar cambios' : 'Agregar', id ? `<button type="button" class="boton linea ${p.activo ? 'mal' : ''}" data-a="alternar-persona" data-id="${e(id)}">${p.activo ? 'Ya no trabaja aquí' : 'Volvió a trabajar aquí'}</button>` : ''));
}

async function guardarPersona(datos) {
  const nombre = texto(datos, 'nombre', 'Escribe el nombre.');
  const comision = entero(datos, 'comision', 0, 100, 'La comisión debe ser un número entre 0 y 100.');
  await guardar('equipo', { ...(D.equipo.get(borrador.id) || { id: nuevoId(), activo: true }), nombre, comision });
  return `${nombre} guardado en el equipo`;
}

function hojaPagar(id) {
  const p = D.equipo.get(id), debe = porPagar(id);
  borrador = { id };
  abrirHoja(`Pagar a ${p.nombre}`, formulario('pagar', `<p class="suave">${debe > 0 ? `Se le deben ${soles(debe)} entre comisiones y propinas.` : 'No se le debe nada. Lo que anotes queda como adelanto.'}</p>${campo('Monto en soles', dinero('monto', debe > 0 ? debe : null))}${metodos()}`, 'Anotar pago'));
}

async function guardarPago(datos) {
  const p = D.equipo.get(borrador.id), m = monto(datos, 'monto', 'Monto', { vacio: null, minimo: 1 });
  await guardar('movimientos', { id: nuevoId(), tipo: 'pago', personaId: p.id, concepto: `Pago a ${p.nombre}`, monto: m, metodo: datos.get('metodo'), fecha: hoy(), hora: new Date().toISOString() });
  return `Pago anotado: ${soles(m)}`;
}

// ---------- Ajustes ----------

const instalada = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

function pantallaAjustes() {
  const a = ajustes(), sinPrecio = [...D.servicios.values()].filter(s => s.activo && s.precio == null).length;
  const dias = a.ultimoRespaldo ? Math.round((deISO(hoy()) - deISO(a.ultimoRespaldo)) / 864e5) : null;
  const fila = (acc, i, t, d) => `<li><button class="item" data-a="${acc}">${signo(i)}<span class="cuerpo"><span>${t}</span><small>${d}</small></span>${ic('der')}</button></li>`;
  const urge = D.citas.size > 0 && (dias === null || dias > 7);
  return `<div class="cabeza"><h1>Ajustes</h1></div><ul class="lista">
    ${fila('servicios', 'tarifa', 'Servicios y precios', sinPrecio ? `${plural(sinPrecio, 'servicio', 'servicios')} sin precio` : 'Todos tienen precio')}
    ${fila('negocio', 'tienda', 'Negocio y horario', `${hora(a.abre)} a ${hora(a.cierra)}`)}
    ${fila('plantilla', 'chat', 'Mensaje de recordatorio', 'El texto que se envía por WhatsApp')}</ul>
    <section class="bloque"><h2>Copia de seguridad</h2><p class="suave" style="margin-bottom:14px">Todo se guarda solo en este celular. Si se pierde o se malogra, recuperas los datos con una copia. <span class="${urge ? 'mal' : ''}">${dias === null ? 'Todavía no hiciste ninguna.' : dias === 0 ? 'La última es de hoy.' : `La última es de hace ${plural(dias, 'día', 'días')}.`}</span></p>
    <div class="fila-botones"><button class="boton lleno" data-a="respaldar">Guardar copia</button><button class="boton linea" data-a="restaurar">Recuperar copia</button></div></section>
    ${instalada() ? '' : `<section class="bloque"><h2>Instalar en el celular</h2><p class="suave" style="margin-bottom:14px">${/iPhone|iPad/.test(navigator.userAgent) ? 'En Safari, toca Compartir y luego “Agregar a inicio”. Hazlo antes de cargar datos: la app instalada empieza vacía.' : 'En Chrome, abre el menú de tres puntos y toca “Instalar app” o “Agregar a pantalla de inicio”.'}</p>${instalador ? '<button class="boton" data-a="instalar">Instalar VALÉA</button>' : ''}</section>`}`;
}

function hojaServicios() {
  let grupo = '';
  const y = hoja.open && $('[data-lista-servicios]', hoja) ? hoja.scrollTop : 0;
  abrirHoja('Servicios y precios', `<div class="hoja-cuerpo" data-lista-servicios><button class="boton" data-a="servicio">${ic('mas')}Agregar servicio</button><div>${serviciosOrdenados().map(s => {
    const k = `${SECCIONES[s.seccion]}: ${s.grupo}`;
    return `${k !== grupo ? `<h3 class="grupo">${e(grupo = k)}</h3>` : ''}<button class="item" data-a="servicio" data-id="${e(s.id)}">${icServicio(s)}<span class="cuerpo"><span>${e(s.nombre)}</span><small>${s.min} min${s.activo ? '' : ', oculto'}</small></span><span class="num ${s.precio == null ? 'suave' : ''}">${s.precio == null ? 'Poner precio' : soles(s.precio)}</span></button>`;
  }).join('')}</div></div>`);
  hoja.scrollTop = y || borrador?.scroll || 0;
}

function hojaServicio(id) {
  const s = D.servicios.get(id) || { seccion: 'barberia', min: 30, activo: true };
  borrador = { id: id || null, scroll: hoja.scrollTop };
  abrirHoja(id ? s.nombre : 'Agregar servicio', formulario('servicio', `
    ${campo('Nombre', `<input name="nombre" maxlength="60" value="${e(s.nombre)}">`)}
    <div class="par">${campo('Precio en soles', dinero('precio', s.precio, 'Sin precio'))}${campo('Minutos', `<input name="min" inputmode="numeric" maxlength="3" value="${s.min}">`)}</div>
    ${id ? '' : `<fieldset><legend>Sección</legend><div class="opciones">${Object.entries(SECCIONES).map(([k, t]) => `<label><input type="radio" name="seccion" value="${k}" ${k === s.seccion ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div></fieldset>`}`,
    id ? 'Guardar cambios' : 'Agregar servicio', id ? `<button type="button" class="boton linea" data-a="alternar-servicio" data-id="${e(id)}">${s.activo ? 'Ocultar de la agenda' : 'Mostrar en la agenda'}</button>` : ''));
}

async function guardarServicio(datos) {
  const antes = D.servicios.get(borrador.id), nombre = texto(datos, 'nombre', 'Escribe el nombre del servicio.');
  const precio = texto(datos, 'precio') ? monto(datos, 'precio', 'Precio') : null;
  const min = entero(datos, 'min', 5, 720, 'Los minutos deben ser un número entre 5 y 720.');
  const seccion = antes?.seccion || datos.get('seccion');
  const base = antes || { id: nuevoId(), seccion, grupo: 'Agregados', icono: null, activo: true, orden: (seccion === 'barberia' ? 7.5 : 1000) + D.servicios.size / 1000 };
  await guardar('servicios', { ...base, nombre, precio, min });
  return 'Servicio guardado';
}

function hojaNegocio() {
  const a = ajustes();
  abrirHoja('Negocio y horario', formulario('negocio', `
    ${campo('Nombre', `<input name="nombre" maxlength="60" value="${e(a.nombre)}">`)}
    ${campo('Dirección', `<input name="direccion" maxlength="120" value="${e(a.direccion)}">`)}
    <div class="par">${campo('Abre', `<input name="abre" type="time" value="${aHHMM(a.abre)}">`)}${campo('Cierra', `<input name="cierra" type="time" value="${aHHMM(a.cierra)}">`)}</div>
    ${campo('Código de país para WhatsApp', `<input name="pais" inputmode="numeric" maxlength="4" value="${e(a.pais)}">`)}`, 'Guardar cambios'));
}

async function guardarNegocio(datos) {
  const abre = deHHMM(texto(datos, 'abre', 'Pon la hora de apertura.')), cierra = deHHMM(texto(datos, 'cierra', 'Pon la hora de cierre.'));
  if (cierra <= abre) throw new Falta('La hora de cierre debe ser después de la de apertura.', 'cierra');
  const pais = String(entero(datos, 'pais', 1, 9999, 'El código de país es un número. Perú es 51.'));
  await guardar('ajustes', { ...ajustes(), nombre: texto(datos, 'nombre', 'Escribe el nombre del negocio.'), direccion: texto(datos, 'direccion'), abre, cierra, pais });
  return 'Datos guardados';
}

const hojaPlantilla = () => abrirHoja('Mensaje de recordatorio', formulario('plantilla', `
  ${campo('Mensaje', `<textarea name="plantilla" rows="6" maxlength="600">${e(ajustes().plantilla)}</textarea>`)}
  <p class="suave">Lo que va entre llaves se completa solo: {nombre}, {fecha}, {hora}, {servicios}, {negocio} y {direccion}.</p>`, 'Guardar mensaje'));

async function respaldar() {
  const archivo = new File([JSON.stringify(crearRespaldo())], `valea-copia-${hoy()}.json`, { type: 'application/json' });
  const movil = matchMedia('(pointer: coarse)').matches;
  if (movil && navigator.canShare?.({ files: [archivo] })) {
    try { await navigator.share({ files: [archivo] }); } catch (x) { if (x.name === 'AbortError') return; descargar(archivo); }
  } else descargar(archivo);
  await guardar('ajustes', { ...ajustes(), ultimoRespaldo: hoy() });
  pintar();
  avisar('Copia creada. Guárdala fuera de este celular.');
}
function descargar(archivo) {
  const url = URL.createObjectURL(archivo), a = Object.assign(document.createElement('a'), { href: url, download: archivo.name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function pedirCopia() {
  const i = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json' });
  i.onchange = async () => {
    if (!i.files[0]) return;
    try {
      const r = leerRespaldo(await i.files[0].text());
      const si = await confirmar(`La copia del ${fechaCorta(aISO(new Date(r.creado)))} tiene ${plural(r.datos.citas.length, 'cita', 'citas')} y ${plural(r.datos.clientes.length, 'cliente', 'clientes')}. Reemplazará todo lo que hay ahora en este celular.`, 'Reemplazar todo');
      if (!si) return;
      await restaurar(r);
      pintar();
      avisar('Copia recuperada');
    } catch (x) { avisar(x.message, true); }
  };
  i.click();
}

// ---------- Acciones ----------

const ACCIONES = {
  pestana: b => { V.pestana = b.dataset.v; V.irA = true; aviso.className = ''; pintar(); vista.focus({ preventScroll: true }); },
  fecha: b => { V.fecha = b.dataset.v; pintar(); },
  'caja-fecha': b => { V.cajaFecha = b.dataset.v; pintar(); },
  periodo: b => { V.periodo = b.dataset.v; pintar(); },
  cerrar: cerrarHoja,
  hueco: (b, ev) => {
    const m = Number(b.dataset.desde) * 60 + Math.floor((ev.clientY - b.getBoundingClientRect().top) / PX * 4) * 15;
    hojaFormCita({ fecha: V.fecha, ini: Math.max(0, Math.min(m, 1425)), personaId: b.dataset.persona });
  },
  'nueva-cita': () => {
    if (!activos().length) { hojaPersona(); avisar('Primero agrega a quien atiende.'); return; }
    if (V.pestana !== 'agenda' && V.fecha < hoy()) V.fecha = hoy();
    hojaFormCita({ fecha: V.fecha, ini: proximoHueco() });
  },
  'cita-cliente': b => { if (V.fecha < hoy()) V.fecha = hoy(); hojaFormCita({ fecha: V.fecha, ini: proximoHueco(), clienteId: b.dataset.id }); },
  cita: b => hojaCita(b.dataset.id),
  'editar-cita': b => hojaFormCita(D.citas.get(b.dataset.id)),
  cobrar: b => hojaCobrar(b.dataset.id),
  seccion: b => {
    $$('[data-a="seccion"]', hoja).forEach(x => x.setAttribute('aria-pressed', x === b));
    $$('[data-seccion]', hoja).forEach(x => { x.hidden = x.dataset.seccion !== b.dataset.v; });
  },
  'elegir-cliente': b => {
    const c = D.clientes.get(b.dataset.id), f = $('form', hoja).elements;
    borrador.clienteId = c.id; f.cliente.value = c.nombre; f.tel.value = c.tel;
    $('.sugerencias', hoja).hidden = true;
  },
  estado: async b => {
    const c = D.citas.get(b.dataset.id), v = b.dataset.v;
    if (v === 'cancelada' && !await confirmar(`¿Cancelar la cita de ${c.clienteNombre}? La hora queda libre.`, 'Cancelar cita')) return;
    await guardar('citas', { ...c, estado: v });
    cerrarHoja(); pintar();
    avisar({ cancelada: 'Cita cancelada', noasistio: 'Anotado: no asistió', pendiente: 'Cita pendiente otra vez' }[v]);
  },
  'anular-cobro': async b => {
    const { cobro, ...c } = D.citas.get(b.dataset.id);
    if (!await confirmar(`¿Anular el cobro de ${soles(cobro.total)}? Sale de la caja y de la comisión, y la cita vuelve a pendiente.`, 'Anular cobro')) return;
    await guardar('citas', { ...c, estado: 'pendiente' });
    pintar(); hojaCita(c.id); avisar('Cobro anulado');
  },
  recordatorios: hojaRecordatorios,
  recordada: async b => {
    // El enlace abre WhatsApp por su cuenta; aquí solo se anota.
    const c = D.citas.get(b.dataset.id), enLista = b.classList.contains('item');
    await guardar('citas', { ...c, recordada: new Date().toISOString() });
    pintar();
    setTimeout(() => enLista ? hojaRecordatorios() : hojaCita(c.id), 400);
  },
  'cliente-nuevo': () => hojaFormCliente(),
  cliente: b => hojaCliente(b.dataset.id),
  'editar-cliente': b => hojaFormCliente(D.clientes.get(b.dataset.id)),
  'borrar-cliente': async b => {
    const c = D.clientes.get(b.dataset.id);
    if (!await confirmar(`¿Borrar a ${c.nombre}? Se pierden su celular y sus notas. Sus citas y cobros se conservan.`, 'Borrar cliente')) return;
    await borrar('clientes', c.id);
    cerrarHoja(); pintar(); avisar('Cliente borrado');
  },
  'nuevo-movimiento': b => hojaFormMovimiento(b.dataset.v),
  movimiento: b => hojaMovimiento(b.dataset.id),
  'borrar-movimiento': async b => {
    const m = D.movimientos.get(b.dataset.id);
    if (!await confirmar(`¿Borrar “${m.concepto}” por ${soles(m.monto)}?`, 'Borrar')) return;
    await borrar('movimientos', m.id);
    cerrarHoja(); pintar(); avisar('Movimiento borrado');
  },
  'caja-inicial': hojaCajaInicial,
  persona: b => hojaPersona(b.dataset.id),
  'alternar-persona': async b => {
    const p = D.equipo.get(b.dataset.id);
    const futuras = [...D.citas.values()].filter(c => c.personaId === p.id && c.estado === 'pendiente' && c.fecha >= hoy()).length;
    if (p.activo && !await confirmar(`${p.nombre} dejará de aparecer para citas nuevas. Su historial se conserva.${futuras ? ` Ojo: tiene ${plural(futuras, 'cita pendiente', 'citas pendientes')}.` : ''}`, 'Ya no trabaja aquí')) return;
    await guardar('equipo', { ...p, activo: !p.activo });
    cerrarHoja(); pintar();
  },
  pagar: b => hojaPagar(b.dataset.id),
  servicios: () => { borrador = null; hojaServicios(); },
  servicio: b => hojaServicio(b.dataset.id),
  'alternar-servicio': async b => {
    const s = D.servicios.get(b.dataset.id);
    await guardar('servicios', { ...s, activo: !s.activo });
    pintar(); hojaServicios(); avisar(s.activo ? 'Servicio oculto' : 'Servicio visible');
  },
  negocio: hojaNegocio,
  plantilla: hojaPlantilla,
  respaldar, restaurar: pedirCopia,
  instalar: async () => { const i = instalador; instalador = null; await i.prompt(); pintar(); },
};

const GUARDAR = {
  cita: guardarCita, cobrar: guardarCobro, cliente: guardarCliente, movimiento: guardarMovimiento,
  persona: guardarPersona, pagar: guardarPago, servicio: guardarServicio, negocio: guardarNegocio,
  'caja-inicial': async d => { await guardar('cajas', { id: V.cajaFecha, inicial: monto(d, 'monto', 'Monto') }); return 'Monto guardado'; },
  plantilla: async d => { await guardar('ajustes', { ...ajustes(), plantilla: texto(d, 'plantilla', 'Escribe el mensaje.') }); return 'Mensaje guardado'; },
};

const fallo = x => { console.error(x); avisar('No se pudo guardar. Revisa si el celular tiene espacio libre.', true); };

document.addEventListener('click', ev => {
  if (ev.target === hoja) return cerrarHoja(); // toque en el fondo
  const b = ev.target.closest('[data-a]');
  if (!b || b.disabled) return;
  Promise.resolve(ACCIONES[b.dataset.a](b, ev)).catch(fallo);
});

document.addEventListener('submit', async ev => {
  ev.preventDefault();
  const form = ev.target, tipo = form.dataset.f, boton = $('.boton.lleno', form);
  if (boton.disabled) return;
  boton.disabled = true;
  try {
    const mensaje = await GUARDAR[tipo](new FormData(form));
    pintar();
    tipo === 'servicio' ? hojaServicios() : cerrarHoja();
    avisar(mensaje);
  } catch (x) {
    if (!(x instanceof Falta)) return fallo(x);
    avisar(x.message, true);
    const c = form.elements[x.campo], el = c?.focus ? c : c?.[0];
    el?.focus();
  } finally { boton.disabled = false; }
});

document.addEventListener('input', ev => {
  const t = ev.target;
  if (t.id === 'buscar') { V.buscar = t.value; $('#lista-clientes').innerHTML = listaClientes(); return; }
  const tipo = t.form?.dataset.f;
  if (tipo === 'cita') {
    if (t.name === 'cliente') {
      // Si se escribe otro nombre, la cita deja de ser del cliente elegido.
      borrador.clienteId = null;
      sugerir(t.value);
    }
    if (t.name === 'dur') borrador.durManual = true;
    if (t.name === 'servicio') borrador.durManual = false;
    revisarCita();
  }
  if (tipo === 'cobrar') revisarCobro();
});

// ---------- Arranque ----------

let instalador = null;
addEventListener('beforeinstallprompt', ev => { ev.preventDefault(); instalador = ev; if (V.pestana === 'ajustes') pintar(); });

// Si la app queda abierta de un día para otro, pasa sola al día nuevo.
let dia = hoy();
function refrescar() {
  if (document.hidden) return;
  if (dia !== hoy()) {
    if (V.fecha === dia) V.fecha = hoy();
    if (V.cajaFecha === dia) V.cajaFecha = hoy();
    dia = hoy();
    pintar();
  } else if (V.pestana === 'agenda' && !hoja.open) pintar();
}
document.addEventListener('visibilitychange', refrescar);
setInterval(refrescar, 60000);

try {
  await iniciar();
  pintar();
} catch (x) {
  console.error(x);
  vista.innerHTML = '<p class="vacio">No se pudieron abrir los datos en este celular. Cierra otras pestañas de VALÉA, sal del modo privado y vuelve a abrir la app.</p>';
}
// Al volver a la app busca si hay versión nueva; la aplica cuando no hay nada a medio escribir.
if ('serviceWorker' in navigator) {
  const sw = navigator.serviceWorker;
  let nueva = false;
  const actualizar = () => { if (nueva && !hoja.open && !pregunta.open) location.reload(); };
  if (sw.controller) sw.addEventListener('controllerchange', () => { nueva = true; actualizar(); });
  hoja.addEventListener('close', () => setTimeout(actualizar, 3000));
  sw.register('sw.js').then(r => {
    document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); });
  }).catch(x => console.warn('Sin modo sin conexión:', x));
}
