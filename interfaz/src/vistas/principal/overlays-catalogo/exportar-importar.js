import { appSettings, saveSettings } from '../../../nucleo/estado/ajustes-app.js';
import { ESQUEMAS, DEFAULTS_OVERLAYS } from '../../../../compartido/estilo/esquemas.js';
import { esCapaGif } from '../../../../compartido/estilo/campos-gif.js';
import { apiGifs, apiSonidos } from '../gif-buscador/api.js';
import { t } from '../../../nucleo/i18n/i18n.js';
import { esSkinEpik, idDeSkin } from '../../../../compartido/epik/skin-epik.js';
import { urlsDeEscena } from '../configurador-overlays.js';
import { prepararCapaGif, srcAbsoluta } from './gif-capas.js';
import { showToast } from '../../../componentes/toast.js';

// Exportar/importar escenas del editor de canvas, para hacer respaldo, llevarlas a otra cuenta o pasarselas a
// otra persona. El archivo es autocontenido: cada capa lleva su ajuste completo (estilo + posicion/tamano de ESA
// escena, ya fusionado) y, si es un GIF o imagen de esta cuenta (no un enlace externo), tambien sus bytes en
// base64 -de otro modo la imagen solo existiria en la computadora de quien exporto.
const FORMATO_APP = 'tiklivetts-escena';
const VERSION = 1;
const CAMPOS_CON_ARCHIVO = ['gifAlerta', 'sonidoAlerta']; // recursos de la biblioteca que usa una alerta

const slug = (texto) => (texto || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'escena';

/** Ajuste completo de la capa; nunca lee la configuracion del catalogo. */
const ajustesDeCapa = (escenaObj, id) => (escenaObj.ajustes?.[id] || appSettings.capasGif[id] || DEFAULTS_OVERLAYS[id]);

async function archivoComoBase64(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binario = '';
  for (const byte of bytes) binario += String.fromCharCode(byte);
  return window.btoa(binario);
}

/** Un archivo de esta cuenta viaja con sus bytes; de un enlace externo alcanza con la URL. */
async function medioDe(src) {
  const esLocal = new URL(src, location.origin).origin === location.origin;
  if (!esLocal) return { tipo: 'enlace' };
  try {
    const respuesta = await fetch(src);
    if (!respuesta.ok) throw new Error('no_encontrado');
    const blob = await respuesta.blob();
    const nombreArchivo = new URL(src, location.origin).pathname.split('/').pop() || 'archivo';
    return { tipo: 'local', mime: blob.type || 'application/octet-stream', nombreArchivo, datosBase64: await archivoComoBase64(blob) };
  } catch (_) {
    return { tipo: 'local', advertencia: 'archivo_no_encontrado' };
  }
}

async function capaDeExport(escenaObj, id) {
  const ajustes = ajustesDeCapa(escenaObj, id);
  const medio = esCapaGif(id) && ajustes.src ? await medioDe(ajustes.src) : undefined;
  const archivos = Object.fromEntries(await Promise.all(CAMPOS_CON_ARCHIVO.filter((campo) => ajustes[campo]).map(async (campo) => [campo, await medioDe(ajustes[campo])])));
  return { id, nombreCapa: escenaObj.nombres?.[id], bloqueada: !!escenaObj.bloqueadas?.includes(id), ajustes, archivos, ...(medio ? { medio } : {}) };
}

async function escenaDeExport(escenaObj) {
  const capas = await Promise.all((escenaObj.ids ?? []).map((id) => capaDeExport(escenaObj, id)));
  return { nombre: escenaObj.nombre, formato: escenaObj.formato, capas };
}

function descargar(nombreArchivo, datos) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(datos, null, 2)], { type: 'application/json' }));
  Object.assign(document.createElement('a'), { href: url, download: nombreArchivo }).click();
  URL.revokeObjectURL(url);
}

/** @param {number[]|null} indices indices de appSettings.escenas a exportar, o null para todas. */
export async function exportarEscenas(indices) {
  const escenas = (indices ?? appSettings.escenas.map((_, i) => i)).map((i) => appSettings.escenas[i]).filter(Boolean);
  if (!escenas.length) return;
  try {
    const datos = { app: FORMATO_APP, version: VERSION, exportado: Date.now(), escenas: await Promise.all(escenas.map(escenaDeExport)) };
    const unaSola = escenas.length === 1;
    descargar(unaSola ? `tiklivetts-escena-${slug(escenas[0].nombre)}.json` : 'tiklivetts-escenas.json', datos);
    showToast(t(unaSola ? 'overlayCat.editor.exportarHecho' : 'overlayCat.editor.exportarTodasHecho'));
  } catch (_) {
    showToast(t('overlayCat.editor.exportarError'), 'error');
  }
}

/** Decodifica el base64 embebido y lo sube con el mismo endpoint que ya usan Media/Mis GIFs: la cuenta que importa se queda con un recurso propio, nunca con el id/archivo original. */
async function subirArchivoLocal(medio, biblioteca) {
  const bytes = Uint8Array.from(window.atob(medio.datosBase64), (c) => c.charCodeAt(0));
  const archivo = new window.File([bytes], medio.nombreArchivo || 'archivo', { type: medio.mime });
  if (biblioteca === 'imagenes') {
    const formulario = new FormData();
    formulario.append('imagenes', archivo);
    const respuesta = await fetch('/api/imagenes', { method: 'POST', body: formulario });
    const resultado = await respuesta.json();
    if (!respuesta.ok || !resultado.items?.length) throw new Error(resultado.codigo || 'sin_archivo');
    return resultado.items[0];
  }
  const { items } = await (biblioteca === 'sonidos' ? apiSonidos : apiGifs).subir([archivo]);
  if (!items?.length) throw new Error('sin_archivo');
  return items[0];
}

/** Enlace externo permanente: no hay bytes que subir, se registra la URL en la biblioteca de la cuenta que importa. */
async function importarEnlaceGif(url, titulo) {
  const respuesta = await fetch('/api/gifs/importar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url, titulo }) });
  const datos = await respuesta.json();
  if (!respuesta.ok) throw Object.assign(new Error(datos.error || 'error'), { codigo: datos.codigo });
  return datos.item;
}

/** Recrea una capa gif/imagen en la cuenta que importa y devuelve su id nuevo. Lanza si no se pudo (sin bytes, enlace muerto...). */
async function remaparCapaGif(capa) {
  const esMedia = capa.id.startsWith('gif:m');
  let item;
  if (!esMedia && capa.medio?.tipo === 'enlace') item = await importarEnlaceGif(capa.ajustes.src, capa.nombreCapa || 'GIF');
  else {
    if (capa.medio?.tipo !== 'local' || !capa.medio.datosBase64) throw new Error('sin_archivo');
    item = await subirArchivoLocal(capa.medio, esMedia ? 'imagenes' : 'gifs');
  }
  const idNuevo = esMedia ? `gif:m${item.id}` : `gif:${item.id}`;
  const srcNuevo = new URL(item.src, location.origin).href;
  prepararCapaGif(idNuevo, srcNuevo);
  Object.assign(appSettings.capasGif[idNuevo], capa.ajustes, { src: srcNuevo });
  return idNuevo;
}

/**
 * GIF y sonido de una alerta, y su diseno .epik: deja los ajustes apuntando a recursos de ESTA cuenta.
 * Devuelve cuantos faltan (los .epik no viajan en el archivo: son paquetes instalados aparte).
 */
async function traerRecursos(ajustes, archivos = {}) {
  let faltan = 0;
  for (const campo of CAMPOS_CON_ARCHIVO) {
    const medio = archivos[campo];
    if (!ajustes[campo] || !medio || medio.tipo === 'enlace') continue;
    try {
      if (!medio.datosBase64) throw new Error('sin_archivo');
      const biblioteca = new URL(ajustes[campo], location.origin).pathname.split('/')[1]; // gifs, sonidos o imagenes
      ajustes[campo] = srcAbsoluta(await subirArchivoLocal(medio, biblioteca));
    } catch (_) {
      ajustes[campo] = '';
      faltan += 1;
    }
  }
  if (esSkinEpik(ajustes.skin) && !(await fetch(`/epik/${idDeSkin(ajustes.skin)}/manifest.json`)).ok) faltan += 1;
  return faltan;
}

// Si ya existe una escena con el mismo nombre, se distingue (mismo criterio que "Duplicar", que usa " (2)").
function nombreEscenaLibre(nombre) {
  if (!nombre) return nombre;
  return appSettings.escenas.some((e) => (e.nombre || '') === nombre) ? `${nombre} (import)` : nombre;
}

async function importarEscenaDatos(escenaDatos) {
  const ids = [];
  const nombres = {};
  const bloqueadas = [];
  const ajustes = {};
  let omitidas = 0;
  let faltan = 0;
  for (const capa of escenaDatos.capas ?? []) {
    try {
      let id = capa.id;
      if (esCapaGif(id)) {
        id = await remaparCapaGif(capa);
        ajustes[id] = appSettings.capasGif[id];
      } else if (ESQUEMAS[id]) {
        ajustes[id] = { ...globalThis.structuredClone(DEFAULTS_OVERLAYS[id]), ...capa.ajustes };
        faltan += await traerRecursos(ajustes[id], capa.archivos);
      } else {
        omitidas += 1;
        continue;
      }
      ids.push(id);
      if (capa.nombreCapa) nombres[id] = capa.nombreCapa;
      if (capa.bloqueada) bloqueadas.push(id);
    } catch (_) {
      omitidas += 1;
    }
  }
  appSettings.escenas.push({
    id: window.crypto.randomUUID().slice(0, 8), nombre: nombreEscenaLibre(escenaDatos.nombre) || '',
    ids, nombres, bloqueadas, formato: escenaDatos.formato, ajustes,
    urls: urlsDeEscena(ids, (id) => ajustes[id]), // el enlace de OBS sirve sin abrir antes la escena
  });
  return { capas: ids.length, omitidas, faltan };
}

/** Importa un archivo exportado con exportarEscenas. Siempre aditivo: agrega escena(s) nuevas, nunca toca las que ya existen ni los ajustes globales. */
export async function importarArchivo(file) {
  let datos;
  try { datos = JSON.parse(await file.text()); } catch (_) { datos = null; }
  if (datos?.app !== FORMATO_APP || !Array.isArray(datos.escenas) || !datos.escenas.length) {
    showToast(t('overlayCat.editor.importarFormatoInvalido'), 'error');
    return false;
  }
  try {
    let capas = 0;
    let omitidas = 0;
    let faltan = 0;
    for (const escenaDatos of datos.escenas) {
      const resultado = await importarEscenaDatos(escenaDatos);
      capas += resultado.capas;
      omitidas += resultado.omitidas;
      faltan += resultado.faltan;
    }
    saveSettings();
    if (faltan) showToast(t('overlayCat.editor.importarSinRecursos', { n: faltan }), 'error');
    else showToast(t('overlayCat.editor.importarHecho', { escenas: datos.escenas.length, capas, omitidas }));
    return true;
  } catch (_) {
    showToast(t('overlayCat.editor.importarError'), 'error');
    return false;
  }
}
