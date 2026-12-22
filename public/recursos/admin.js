const $ = (id) => document.getElementById(id);
const boton = $('guardar');
const GIRO = '<svg class="gira" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><path d="M12 3a9 9 0 1 0 9 9"/></svg>';

function avisar(texto, error = false) {
  $('aviso').textContent = texto;
  $('aviso').classList.toggle('error', error);
}

async function pedir(opciones) {
  const r = await fetch('/api/perfil', opciones);
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'No se pudo conectar. Probá de nuevo.');
  return d;
}

pedir().then((p) => {
  $('link').value = p.link;
  avisar(`Monitoreando: ${p.nombre}`);
}).catch((e) => avisar(e.message, true)).finally(() => { boton.disabled = false; });

$('form').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  boton.disabled = true;
  boton.innerHTML = `${GIRO}GUARDANDO…`;
  boton.dataset.estado = 'chequeando';
  avisar('Buscando el perfil en Google. Puede tardar hasta un minuto.');
  try {
    const p = await pedir({
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ link: $('link').value }),
    });
    avisar(`Monitoreando: ${p.nombre}`);
    boton.textContent = 'GUARDADO';
    boton.dataset.estado = 'ok';
  } catch (e) {
    avisar(e.message, true);
    boton.textContent = 'NO SE GUARDÓ';
    boton.dataset.estado = 'error';
  }
  setTimeout(() => {
    boton.disabled = false;
    boton.textContent = 'GUARDAR';
    delete boton.dataset.estado;
  }, 2500);
});
