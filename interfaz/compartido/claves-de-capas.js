/**
 * Identidad de cada capa de una escena, para no recargar las que no cambiaron aunque cambie su lugar en la lista.
 * La profundidad (z) no cuenta; dos capas con la misma direccion se distinguen por orden.
 */
export function clavesDeCapas(destinos) {
  const vistas = new Map();
  return destinos.map((destino) => {
    const url = new URL(destino, 'http://overlay');
    url.searchParams.delete('z');
    const base = url.pathname + url.search;
    const repetida = vistas.get(base) ?? 0;
    vistas.set(base, repetida + 1);
    return `${base}#${repetida}`;
  });
}
