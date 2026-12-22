import { gzipSync } from 'node:zlib';
import { leer, perfilActual, ruta } from '../lib/apify.js';

export default ruta({
  GET: async (req, res) => {
    const perfil = await perfilActual();
    const [datos, lectura] = await Promise.all([
      leer(`resenas-${perfil.placeId}`),
      leer(`lectura-${perfil.placeId}`),
    ]);
    const cuerpo = JSON.stringify({
      perfil: perfil.nombre,
      actualizado: datos?.actualizado || null,
      items: datos?.items || [],
      lecturaEnCurso: Boolean(lectura),
    });
    // Comprimido, para no chocar con el límite de 4,5 MB por respuesta de Vercel.
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Encoding', 'gzip');
    res.status(200).send(gzipSync(cuerpo));
  },
});
