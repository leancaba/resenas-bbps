// Convierte lo que se pega en /admin (link o nombre) en un perfil de Google Maps.
import { buscarLugar, ErrorVisible, PERFIL_INICIAL } from './apify.js';

const HOST_GOOGLE = /^(share\.google|g\.co|g\.page|goo\.gl|maps\.app\.goo\.gl|([a-z0-9-]+\.)*google\.(com|com\.ar|com\.[a-z]{2}|[a-z]{2}))$/i;

// Los links de Maps traen el lugar como 0x…:0x…; el Place ID son esos dos números en base64.
export function hexAPlaceId(a, b) {
  const buf = Buffer.alloc(20);
  buf.set([0x0a, 0x12, 0x09]);
  buf.writeBigUInt64LE(BigInt(a), 3);
  buf[11] = 0x11;
  buf.writeBigUInt64LE(BigInt(b), 12);
  return buf.toString('base64url');
}

function idDentroDe(texto) {
  const directo = texto.match(/(?:ChIJ|GhIJ)[\w-]{23}/);
  if (directo) return directo[0];
  const hex = texto.match(/(0x[0-9a-f]{1,16}):(0x[0-9a-f]{1,16})/i);
  return hex ? hexAPlaceId(hex[1], hex[2]) : null;
}

const decodificar = (t) => { try { return decodeURIComponent(t); } catch { return t; } };

function pistas(url) {
  const placeId = idDentroDe(decodificar(url.href));
  if (placeId) return { placeId };
  const cid = url.searchParams.get('cid') || url.searchParams.get('ludocid');
  if (cid && /^\d+$/.test(cid)) return { mapa: `https://www.google.com/maps?cid=${cid}` };
  const deRuta = url.pathname.match(/\/maps\/(?:place|search)\/([^/@]+)/);
  const nombre = deRuta
    ? decodificar(deRuta[1]).replace(/\+/g, ' ')
    : url.searchParams.get('q') || url.searchParams.get('query');
  return nombre ? { nombre } : null;
}

async function seguirLink(inicial) {
  let url = inicial;
  for (let i = 0; i < 6; i++) {
    if (url.protocol !== 'https:' || !HOST_GOOGLE.test(url.hostname)) {
      throw new ErrorVisible('Ese link no es de Google. Pegá el link para compartir del perfil.', 400);
    }
    const p = pistas(url);
    if (p) return p;
    const r = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(10000) }).catch(() => null);
    const destino = r?.headers.get('location');
    if (!destino) return null;
    url = new URL(destino, url);
  }
  return null;
}

export async function resolverPerfil(texto) {
  const link = String(texto || '').trim().slice(0, 2000);
  if (!link) throw new ErrorVisible('Pegá el link del perfil.', 400);
  if (link === PERFIL_INICIAL.link) return PERFIL_INICIAL;

  let p;
  if (/^[a-z]+:\/\//i.test(link) || /^(www\.|share\.google|maps\.|g\.)/i.test(link)) {
    let url;
    try {
      url = new URL(/^[a-z]+:\/\//i.test(link) ? link.replace(/^http:/i, 'https:') : `https://${link}`);
    } catch {
      throw new ErrorVisible('El link no es válido.', 400);
    }
    p = await seguirLink(url);
  } else {
    const placeId = /^(ChIJ|GhIJ)[\w-]{23}$/.test(link) ? link : null;
    p = placeId ? { placeId } : { nombre: link };
  }
  if (!p) throw new ErrorVisible('No pude leer ese link. Probá con el nombre del negocio y la ciudad.', 400);

  const lugar = await buscarLugar(
    p.placeId ? { placeIds: [p.placeId] } : p.mapa ? { startUrls: [{ url: p.mapa }] } : { searchStringsArray: [p.nombre] },
  );
  if (!lugar) throw new ErrorVisible('No encontré ese perfil en Google Maps. Probá con el nombre del negocio y la ciudad.', 404);
  return { placeId: lugar.placeId, nombre: lugar.title, link };
}
