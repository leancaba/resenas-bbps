import { guardar, perfilActual, ruta } from '../lib/apify.js';
import { resolverPerfil } from '../lib/perfil.js';

export default ruta({
  GET: async (req, res) => res.status(200).json(await perfilActual()),
  POST: async (req, res) => {
    const perfil = await resolverPerfil(req.body?.link);
    await guardar('perfil', perfil);
    res.status(200).json(perfil);
  },
});
