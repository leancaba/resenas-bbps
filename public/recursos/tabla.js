const $ = (id) => document.getElementById(id);
const boton = $('actualizar');
const descargas = [...document.querySelectorAll('[data-dias]')];
const ZONA = 'America/Argentina/Buenos_Aires';
const fFecha = new Intl.DateTimeFormat('es-AR', { timeZone: ZONA, day: '2-digit', month: '2-digit', year: 'numeric' });
const fHora = new Intl.DateTimeFormat('es-AR', { timeZone: ZONA, hour: '2-digit', minute: '2-digit', hour12: false });
// Día en Argentina como aaaa-mm-dd, igual que el valor de los campos de fecha.
const diaISO = (f) => fFecha.format(new Date(f)).split('/').reverse().join('-');
const diaTexto = (iso) => iso.split('-').reverse().join('/');
const numero = (n) => n.toLocaleString('es-AR');
const cuantas = (n) => `${numero(n)} ${n === 1 ? 'reseña' : 'reseñas'}`;
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

// Cada reseña: [id, fecha ISO, usuario, texto, estrellas]; siempre de la más nueva a la más vieja.
let resenas = [];
let actualizado = null;
let masNuevasPrimero = true;
let destacadas = new Set();
let mostradas = 0;

/* ---------- Tabla ---------- */
const POR_TANDA = 100;
const ordenadas = () => (masNuevasPrimero ? resenas : [...resenas].reverse());
const estrella = (llena) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true" fill="${llena ? '#000' : 'none'}" stroke="#000" stroke-width="1" stroke-linejoin="miter"><path d="m12 2.500 2.350 7.260 7.640 0-6.180 4.490 2.360 7.260L12 17.020l-6.170 4.490 2.360-7.260-6.180-4.490 7.640 0z"/></svg>`;
const cincoEstrellas = [0, 1, 2, 3, 4, 5].map((n) => [1, 2, 3, 4, 5].map((i) => estrella(i <= n)).join(''));

function agregarFilas() {
  const tanda = ordenadas().slice(mostradas, mostradas + POR_TANDA);
  const f = document.createDocumentFragment();
  for (const [id, fecha, usuario, texto, estrellas] of tanda) {
    const tr = document.createElement('tr');
    if (destacadas.has(id)) tr.className = 'nueva';
    for (const t of [fFecha.format(new Date(fecha)), usuario, texto]) tr.insertCell().textContent = t;
    tr.cells[2].className = 'texto';
    const e = tr.insertCell();
    e.className = 'estrellas';
    e.setAttribute('aria-label', `${estrellas} de 5 estrellas`);
    e.innerHTML = cincoEstrellas[Math.round(estrellas)] || '';
    f.append(tr);
  }
  $('filas').append(f);
  mostradas += tanda.length;
}

function dibujar() {
  $('filas').textContent = '';
  mostradas = 0;
  agregarFilas();
  $('vacio').hidden = resenas.length > 0;
  $('vacio').textContent = 'Todavía no hay reseñas cargadas. Tocá ACTUALIZAR para traerlas por primera vez.';
  $('sube').classList.toggle('apagada', masNuevasPrimero);
  $('baja').classList.toggle('apagada', !masNuevasPrimero);
  $('th-fecha').setAttribute('aria-sort', masNuevasPrimero ? 'descending' : 'ascending');
  $('orden').title = masNuevasPrimero ? 'Ver primero las más viejas' : 'Ver primero las más nuevas';
  for (const b of [...descargas, $('bajar-periodo')]) b.disabled = !resenas.length;
  const hoy = diaISO(Date.now());
  for (const c of [$('desde'), $('hasta')]) {
    c.max = hoy;
    c.min = resenas.length ? diaISO(resenas[resenas.length - 1][1]) : '';
  }
}

$('orden').addEventListener('click', () => { masNuevasPrimero = !masNuevasPrimero; dibujar(); });
new IntersectionObserver((e) => {
  if (e[0].isIntersecting && mostradas && mostradas < resenas.length) agregarFilas();
}, { rootMargin: '1200px' }).observe($('fin'));

/* ---------- Botón ACTUALIZAR ---------- */
const trazo = (d, clase = '') =>
  `<svg class="${clase}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><path d="${d}"/></svg>`;
const ICONO = {
  reposo: trazo('M20 12a8 8 0 1 1-2.500-5.800M20 2.500v5h-5'),
  giro: trazo('M12 3a9 9 0 1 0 9 9', 'gira'),
  ok: trazo('m4 12.500 5.500 5.500L20 6.500'),
};
function ponerBoton(estado, texto, icono) {
  boton.dataset.estado = estado;
  boton.disabled = !['reposo', 'error'].includes(estado);
  boton.innerHTML = ICONO[icono] || '';
  boton.append(texto);
}
function avisar(texto, error = false) {
  $('aviso').textContent = texto;
  $('aviso').classList.toggle('error', error);
}
function enReposo() {
  ponerBoton('reposo', 'ACTUALIZAR', 'reposo');
  if (actualizado) {
    const d = new Date(actualizado);
    avisar(`${cuantas(resenas.length)} · Última actualización: ${fFecha.format(d)} a las ${fHora.format(d)}`);
  } else avisar('');
}

async function pedir(ruta, opciones) {
  let r;
  try { r = await fetch(ruta, opciones); } catch {
    throw Object.assign(new Error('Sin conexión. Revisá internet y probá de nuevo.'), { red: true });
  }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'No se pudo conectar. Probá de nuevo.');
  return d;
}

async function cargar() {
  const d = await pedir('/api/resenas');
  resenas = d.items;
  actualizado = d.actualizado;
  dibujar();
  return d;
}

// Consulta cada 2 segundos el estado real de la búsqueda; el texto del botón sale de esa respuesta.
async function seguir() {
  const inicio = Date.now();
  let fallas = 0;
  let detalle = 'Conectando con Google…';
  const reloj = setInterval(() => avisar(`${detalle} ${Math.round((Date.now() - inicio) / 1000)} s`), 1000);
  try {
    for (;;) {
      let e;
      try {
        e = await pedir('/api/actualizar');
        fallas = 0;
      } catch (error) {
        if (!error.red || ++fallas > 5) throw error;
        await esperar(3000);
        continue;
      }
      if (e.estado === 'listo' || e.estado === 'nada') return e;
      if (e.estado === 'chequeando') {
        ponerBoton('chequeando', e.primera ? 'TRAYENDO RESEÑAS' : 'BUSCANDO NUEVAS', 'giro');
        detalle = e.primera
          ? `Primera carga: ${numero(e.leidas)} leídas. Puede tardar varios minutos.`
          : 'Chequeando en Google si hay reseñas nuevas…';
      }
      await esperar(2000);
    }
  } finally { clearInterval(reloj); }
}

async function actualizar(retomar = false) {
  destacadas = new Set();
  ponerBoton('chequeando', 'CONECTANDO…', 'giro');
  avisar('Conectando con Google…');
  try {
    if (!retomar) await pedir('/api/actualizar', { method: 'POST' });
    const fin = await seguir();
    destacadas = new Set(fin.ids);
    ponerBoton('cargando', 'CARGANDO TABLA…', 'giro');
    await cargar();
    enReposo();
    if (fin.estado === 'nada') return;
    ponerBoton('ok', fin.nuevas ? `${numero(fin.nuevas)} ${fin.nuevas === 1 ? 'NUEVA' : 'NUEVAS'}` : 'SIN NOVEDADES', 'ok');
    await esperar(5000);
    enReposo();
  } catch (e) {
    ponerBoton('error', 'REINTENTAR', 'reposo');
    avisar(e.message, true);
  }
}

let cargaInicialLista = false;
async function iniciar() {
  ponerBoton('cargando', 'CARGANDO TABLA…', 'giro');
  avisar('');
  try {
    const d = await cargar();
    cargaInicialLista = true;
    enReposo();
    if (d.lecturaEnCurso) actualizar(true);
  } catch (e) {
    $('vacio').textContent = 'No se pudieron cargar las reseñas.';
    ponerBoton('error', 'REINTENTAR', 'reposo');
    avisar(e.message, true);
  }
}
boton.addEventListener('click', () => (cargaInicialLista ? actualizar() : iniciar()));

/* ---------- Descarga Excel ---------- */
let libreria;
const cargarExcel = () => (libreria ??= new Promise((ok, mal) => {
  const s = document.createElement('script');
  s.src = '/recursos/exceljs.min.js';
  s.onload = ok;
  s.onerror = () => { libreria = null; mal(new Error('No se pudo preparar el Excel. Probá de nuevo.')); };
  document.head.append(s);
}));

async function descargar({ incluye, titulo, archivo }) {
  const filas = ordenadas().filter((r) => incluye(r[1]));
  if (!filas.length) throw new Error(`No hay reseñas para descargar. (${titulo})`);
  const [, logo] = await Promise.all([
    cargarExcel(),
    fetch('/recursos/logo.png').then((r) => r.arrayBuffer()),
  ]);

  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet('Reseñas', {
    views: [{ state: 'frozen', ySplit: 3, showGridLines: false }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '3:3' },
  });
  hoja.columns = [{ width: 16 }, { width: 30 }, { width: 90 }, { width: 18 }];
  hoja.addImage(libro.addImage({ buffer: logo, extension: 'png' }), {
    tl: { col: 0.1, row: 0.25 }, ext: { width: 349, height: 30 },
  });
  hoja.getRow(1).height = 36;
  hoja.getCell('A2').value = `${titulo} · ${cuantas(filas.length)}`;
  hoja.getCell('A2').font = { name: 'Montserrat', size: 10 };
  hoja.getRow(2).height = 22;

  const linea = { style: 'thin', color: { argb: 'FF000000' } };
  const fondo = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF5F3EE' } };
  const poner = (n, valores, encabezado) => {
    const fila = hoja.getRow(n);
    fila.values = valores;
    for (let c = 1; c <= 4; c++) {
      const celda = fila.getCell(c);
      celda.fill = fondo;
      celda.font = { name: 'Montserrat', size: 11, bold: encabezado };
      celda.border = { bottom: linea, ...(c > 1 && { left: linea }) };
      celda.alignment = { vertical: 'middle', horizontal: encabezado || c === 1 || c === 4 ? 'center' : 'left', wrapText: true, indent: !encabezado && (c === 2 || c === 3) ? 1 : 0 };
    }
    return fila;
  };
  poner(3, ['FECHA', 'USUARIO', 'RESEÑA', 'ESTRELLAS'], true).height = 28;
  filas.forEach(([, fecha, usuario, texto, estrellas], i) => {
    const [d, m, a] = fFecha.format(new Date(fecha)).split('/').map(Number);
    const fila = poner(i + 4, [new Date(Date.UTC(a, m - 1, d)), usuario, texto, '★'.repeat(estrellas) + '☆'.repeat(5 - estrellas)], false);
    fila.getCell(1).numFmt = 'dd/mm/yyyy';
    const renglones = Math.max(Math.ceil(usuario.length / 24), texto.split('\n').reduce((s, t) => s + Math.max(1, Math.ceil(t.length / 78)), 0));
    fila.height = Math.min(409, 14 + renglones * 16);
  });
  hoja.autoFilter = { from: 'A3', to: `D${filas.length + 3}` };

  const blob = new Blob([await libro.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `resenas-bbps-${archivo}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

function porDias(dias) {
  const hoy = diaISO(Date.now());
  if (!dias) return { incluye: () => true, titulo: 'Todas las reseñas cargadas', archivo: `todo-${hoy}` };
  const limite = Date.now() - dias * 86400000;
  return { incluye: (f) => Date.parse(f) >= limite, titulo: `Últimos ${dias} días`, archivo: `ultimos-${dias}-dias-${hoy}` };
}

// Los dos días elegidos quedan incluidos. "Desde" vacío es desde la más vieja; "hasta" vacío es hasta hoy.
function porFechas() {
  if ($('desde').validity.badInput || $('hasta').validity.badInput) throw new Error('Hay una fecha incompleta. Revisala.');
  if (!$('desde').value && !$('hasta').value) throw new Error('Elegí al menos una fecha para descargar.');
  const desde = $('desde').value || diaISO(resenas[resenas.length - 1][1]);
  const hasta = $('hasta').value || diaISO(Date.now());
  if (desde > hasta) throw new Error('La fecha "desde" tiene que ser anterior a la fecha "hasta".');
  return {
    incluye: (f) => { const d = diaISO(f); return d >= desde && d <= hasta; },
    titulo: `Del ${diaTexto(desde)} al ${diaTexto(hasta)}`,
    archivo: `${desde}-al-${hasta}`,
  };
}

async function alDescargar(b, periodo) {
  const texto = b.textContent;
  b.style.minWidth = `${b.offsetWidth}px`;
  b.textContent = 'GENERANDO…';
  b.disabled = true;
  await esperar(30);
  try {
    await descargar(periodo());
    if (boton.dataset.estado === 'reposo') enReposo(); // borra un error anterior
  } catch (e) { avisar(e.message, true); }
  b.textContent = texto;
  b.style.minWidth = '';
  b.disabled = false;
}

for (const b of descargas) b.addEventListener('click', () => alDescargar(b, () => porDias(Number(b.dataset.dias))));
$('periodo').noValidate = true;
$('periodo').addEventListener('submit', (ev) => { ev.preventDefault(); alDescargar($('bajar-periodo'), porFechas); });

iniciar();
