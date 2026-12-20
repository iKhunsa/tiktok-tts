import { apiGifs, apiSonidos } from '../gif-buscador/api.js';
import { esSkinEpik, idDeSkin } from '../../../../compartido/epik/skin-epik.js';

// Los archivos de la cuenta que usa una escena exportada: como viajan en el archivo y como se vuelven a subir.
const CAMPOS_DE_ALERTA = ['gifAlerta', 'sonidoAlerta'];

async function comoBase64(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binario = '';
  for (const byte of bytes) binario += String.fromCharCode(byte);
  return globalThis.btoa(binario);
}

/** Un archivo de esta cuenta viaja con sus bytes; de un enlace externo alcanza con la URL. */
export async function medioDe(src) {
  const url = new URL(src, location.origin);
  if (url.origin !== location.origin) return { tipo: 'enlace' };
  try {
    const respuesta = await fetch(src);
    if (!respuesta.ok) throw new Error('no_encontrado');
    const blob = await respuesta.blob();
    return { tipo: 'local', mime: blob.type || 'application/octet-stream', nombreArchivo: url.pathname.split('/').pop() || 'archivo', datosBase64: await comoBase64(blob) };
  } catch (_) {
    return { tipo: 'local', advertencia: 'archivo_no_encontrado' };
  }
}

async function subirImagen(archivo) {
  const formulario = new FormData();
  formulario.append('imagenes', archivo);
  const respuesta = await fetch('/api/imagenes', { method: 'POST', body: formulario });
  const resultado = await respuesta.json();
  if (!respuesta.ok) throw new Error(resultado.codigo || 'sin_archivo');
  return resultado;
}

// Por la primera carpeta de la direccion del archivo: /gifs/..., /sonidos/..., /imagenes/...
const BIBLIOTECAS = {
  imagenes: subirImagen,
  gifs: (archivo) => apiGifs.subir([archivo]),
  sonidos: (archivo) => apiSonidos.subir([archivo]),
};

/** Sube el archivo embebido: la cuenta que importa se queda con un recurso propio, nunca con el id original. */
export async function subirArchivo(medio, biblioteca) {
  if (medio?.tipo !== 'local' || !medio.datosBase64) throw new Error('sin_archivo');
  const bytes = Uint8Array.from(globalThis.atob(medio.datosBase64), (c) => c.charCodeAt(0));
  const archivo = new globalThis.File([bytes], medio.nombreArchivo || 'archivo', { type: medio.mime });
  const { items } = await BIBLIOTECAS[biblioteca](archivo);
  if (!items?.length) throw new Error('sin_archivo');
  return items[0];
}

/** Lo que hay que embeber de los ajustes de una alerta: { campo: medio }. */
export async function adjuntosDeAlerta(ajustes) {
  const usados = CAMPOS_DE_ALERTA.filter((campo) => ajustes[campo]);
  return Object.fromEntries(await Promise.all(usados.map(async (campo) => [campo, await medioDe(ajustes[campo])])));
}

/**
 * Deja los ajustes importados apuntando a recursos de ESTA cuenta. `faltan` cuenta lo que no se pudo traer, incluido
 * el diseno .epik (no viaja en el archivo: es un paquete que se instala aparte).
 */
export async function traerRecursos(ajustes, archivos = {}) {
  const traidos = { ...ajustes };
  let faltan = 0;
  for (const [campo, medio] of Object.entries(archivos)) {
    if (!traidos[campo] || medio.tipo === 'enlace') continue;
    try {
      const biblioteca = new URL(traidos[campo], location.origin).pathname.split('/')[1];
      traidos[campo] = new URL((await subirArchivo(medio, biblioteca)).src, location.origin).href;
    } catch (_) {
      traidos[campo] = '';
      faltan += 1;
    }
  }
  if (esSkinEpik(traidos.skin) && !(await fetch(`/epik/${idDeSkin(traidos.skin)}/manifest.json`)).ok) faltan += 1;
  return { ajustes: traidos, faltan };
}
