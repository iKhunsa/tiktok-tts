/**
 * Ajustes propios del overlay de meta de donaciones (el estilo, GIF y sonido los pone esquemas.js).
 * `formatoMeta` elige la cifra grande: lo recaudado, el porcentaje o lo que falta.
 * `iconoMeta` es el icono base de quien no usa GIF: `ICONOS_META` lo traduce al archivo de icons/.
 */
export const FORMATOS_META = ['monto', 'porcentaje', 'restante'];
export const ICONOS_META = { trofeo: 'emoji_events', regalo: 'card_giftcard', corazon: 'favorite', estrella: 'star' };

export const camposMeta = () => [
  { clave: 'meta', param: 'meta', tipo: 'numero', def: 100, min: 1, max: 10000000, step: 1, etiqueta: 'metaMonto', grupo: 'base' },
  { clave: 'tituloMeta', param: 'tit', tipo: 'texto', def: '', etiqueta: 'tituloMeta', grupo: 'base' },
  { clave: 'moneda', param: 'mon', tipo: 'texto', def: '$', etiqueta: 'monedaMeta', grupo: 'base' },
  { clave: 'formatoMeta', param: 'fm', tipo: 'opcion', def: 'monto', opciones: FORMATOS_META, opcionesTraducidas: FORMATOS_META, ui: 'botones', etiqueta: 'formatoMeta', grupo: 'base' },
  { clave: 'iconoMeta', param: 'ic', tipo: 'opcion', def: 'trofeo', opciones: Object.keys(ICONOS_META), opcionesTraducidas: Object.keys(ICONOS_META), iconos: ICONOS_META, ui: 'botones', etiqueta: 'iconoMeta', grupo: 'base' },
  { clave: 'mostrarUltimo', param: 'ult', tipo: 'bool', def: true, grupo: 'base' },
];
