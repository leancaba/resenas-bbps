// Conexión con Apify: lee las reseñas públicas de Google Maps y también
// guarda los datos (no hace falta base de datos aparte).
const BASE = process.env.APIFY_BASE || 'https://api.apify.com/v2';
const ALMACEN = 'resenas-bbps';
const ACTOR_RESENAS = 'compass~google-maps-reviews-scraper';
const ACTOR_LUGARES = 'compass~crawler-google-places';

export const PERFIL_INICIAL = {
  placeId: 'ChIJ4Z2rOaGk7ZURa5ulfWXpcfY',
  nombre: 'Bahía Blanca Plaza Shopping',
  link: 'https://share.google/BHNNuzafU9pA764LM',
};

export class ErrorVisible extends Error {
  constructor(mensaje, codigo = 500) {
    super(mensaje);
    this.codigo = codigo;
  }
}

async function pedir(ruta, { metodo = 'GET', cuerpo, vacioSi404 = false } = {}) {
  const token = (process.env.APIFY_TOKEN || '').trim();
  if (!token) {
    throw new ErrorVisible('Falta configurar APIFY_TOKEN en Vercel (Settings → Environment Variables) y volver a desplegar.');
  }
  const r = await fetch(BASE + ruta, {
    method: metodo,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(cuerpo !== undefined && { 'Content-Type': 'application/json; charset=utf-8' }),
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  if (r.status === 404 && vacioSi404) return null;
  if (!r.ok) {
    const detalle = (await r.json().catch(() => null))?.error?.message || `código ${r.status}`;
    if (r.status === 401) throw new ErrorVisible('Apify no reconoce el token. Revisá APIFY_TOKEN en Vercel.');
    if (r.status === 402) throw new ErrorVisible(`Se terminó el crédito de Apify de este mes. (${detalle})`);
    throw new ErrorVisible(`Apify respondió con un error: ${detalle}`);
  }
  const texto = await r.text();
  return texto ? JSON.parse(texto) : null;
}

let idAlmacen;
async function almacen() {
  // Un almacén con nombre no vence; este pedido lo crea la primera vez.
  idAlmacen ??= (await pedir(`/key-value-stores?name=${ALMACEN}`, { metodo: 'POST' })).data.id;
  return idAlmacen;
}
export const leer = async (clave) =>
  pedir(`/key-value-stores/${await almacen()}/records/${clave}`, { vacioSi404: true });
export const guardar = async (clave, valor) =>
  pedir(`/key-value-stores/${await almacen()}/records/${clave}`, { metodo: 'PUT', cuerpo: valor });
export const borrar = async (clave) =>
  pedir(`/key-value-stores/${await almacen()}/records/${clave}`, { metodo: 'DELETE', vacioSi404: true });

export const perfilActual = async () => (await leer('perfil')) || PERFIL_INICIAL;

export const iniciarLectura = async (entrada) =>
  (await pedir(`/acts/${ACTOR_RESENAS}/runs`, { metodo: 'POST', cuerpo: entrada })).data;
export const verLectura = async (id) =>
  (await pedir(`/actor-runs/${id}`, { vacioSi404: true }))?.data || null;
export const contarLeidas = async (dataset) =>
  (await pedir(`/datasets/${dataset}`, { vacioSi404: true }))?.data?.itemCount || 0;
export const itemsLeidos = async (dataset) =>
  pedir(`/datasets/${dataset}/items?clean=true&format=json&fields=reviewId,publishedAtDate,name,text,textTranslated,stars`);

export async function buscarLugar(entrada) {
  const r = await pedir(`/acts/${ACTOR_LUGARES}/run-sync-get-dataset-items?timeout=150`, {
    metodo: 'POST',
    cuerpo: { ...entrada, maxCrawledPlacesPerSearch: 1, language: 'es-419' },
  });
  return (r || []).find((l) => l.placeId) || null;
}

// Envuelve cada función: respuestas JSON sin caché y errores legibles.
export const ruta = (metodos) => async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const fn = metodos[req.method];
  if (!fn) return res.status(405).json({ error: 'Método no permitido' });
  try {
    await fn(req, res);
  } catch (e) {
    console.error(e);
    res.status(e.codigo || 500).json({
      error: e instanceof ErrorVisible ? e.message : 'No se pudo completar el pedido. Probá de nuevo en un momento.',
    });
  }
};
