// POST: empieza a buscar reseñas nuevas.  GET: informa cómo va y, al terminar, las guarda.
import {
  borrar, contarLeidas, ErrorVisible, guardar, iniciarLectura, itemsLeidos, leer, perfilActual, ruta, verLectura,
} from '../lib/apify.js';

const MAXIMO = Math.max(1, parseInt(process.env.MAX_RESENAS, 10) || 5000);
const UN_DIA = 86400000;

export default ruta({
  POST: async (req, res) => {
    const { placeId } = await perfilActual();
    // Si ya hay una búsqueda en marcha se retoma esa, para no gastar dos veces.
    if (await leer(`lectura-${placeId}`)) return res.status(200).json({ estado: 'chequeando' });

    const datos = await leer(`resenas-${placeId}`);
    const ultima = datos?.items?.length ? Math.max(...datos.items.map((i) => Date.parse(i[1]))) : null;
    const lectura = await iniciarLectura({
      placeIds: [placeId],
      maxReviews: MAXIMO,
      reviewsSort: 'newest',
      reviewsOrigin: 'google',
      language: 'es-419',
      personalData: true,
      // Un día de margen para no perder ninguna; las repetidas se descartan por ID.
      ...(ultima && { reviewsStartDate: new Date(ultima - UN_DIA).toISOString().slice(0, 19) }),
    });
    await guardar(`lectura-${placeId}`, { id: lectura.id, primera: !ultima });
    res.status(200).json({ estado: 'chequeando' });
  },

  GET: async (req, res) => {
    const { placeId } = await perfilActual();
    const clave = `lectura-${placeId}`;
    const lectura = await leer(clave);
    if (!lectura) return res.status(200).json({ estado: 'nada' });

    const run = await verLectura(lectura.id);
    if (run && ['READY', 'RUNNING', 'TIMING-OUT', 'ABORTING'].includes(run.status)) {
      const leidas = run.status === 'READY' ? 0 : await contarLeidas(run.defaultDatasetId);
      return res.status(200).json({
        estado: run.status === 'READY' ? 'en-cola' : 'chequeando', leidas, primera: lectura.primera,
      });
    }

    const crudas = run ? await itemsLeidos(run.defaultDatasetId) : [];
    const items = crudas
      .filter((r) => r.reviewId && r.stars && r.publishedAtDate)
      .map((r) => [r.reviewId, r.publishedAtDate, r.name || '', r.text || r.textTranslated || '', r.stars]);

    // Si una actualización se corta a la mitad no se guarda: dejaría un hueco de fechas sin leer.
    // En la primera carga sí sirve lo que haya llegado.
    const sirve = run?.status === 'SUCCEEDED' || (lectura.primera && items.length);
    if (!sirve || (lectura.primera && !items.length)) {
      await borrar(clave);
      throw new ErrorVisible(
        run?.status === 'SUCCEEDED'
          ? 'No llegaron reseñas de ese perfil. Revisá el perfil en /admin.'
          : 'La búsqueda se cortó antes de terminar. Puede ser falta de crédito en Apify. Probá de nuevo.',
        502,
      );
    }

    const anterior = await leer(`resenas-${placeId}`);
    const todas = new Map((anterior?.items || []).map((i) => [i[0], i]));
    const nuevas = items.filter((i) => !todas.has(i[0])).map((i) => i[0]);
    for (const i of items) todas.set(i[0], i);
    await guardar(`resenas-${placeId}`, {
      actualizado: new Date().toISOString(),
      items: [...todas.values()].sort((a, b) => Date.parse(b[1]) - Date.parse(a[1])),
    });
    await borrar(clave);
    res.status(200).json({ estado: 'listo', nuevas: nuevas.length, ids: lectura.primera ? [] : nuevas });
  },
});
