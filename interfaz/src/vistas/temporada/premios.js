const ARTE = 'img/eventos/winter';

// Monedas que cuesta cada giro. Abrir una Mystery Ball ya ganada no cuesta nada.
export const PRECIO_GIRO = 200;

// Premios del Lucky Drop (datos de ejemplo hasta tener los reales). `id` = clave de texto en temporada.luckyDrop.<id>.
// `icono` va en la casilla, `arte` en el centro al ganar y `peso` solo lo usa el sorteo, nunca el dibujo.
// `arteQuieto` sustituye a un `arte` animado cuando se pide movimiento reducido.
export const PREMIOS = [
  // Las tres monedas usan el arte de los paquetes del Coin Bank de menor a mayor ($3, $4 y el cofre), para distinguir de un vistazo cuanto toca.
  { id: 'coinDrop', icono: `${ARTE}/monedas-850.webp`, arte: `${ARTE}/monedas-850.webp`, peso: 1931 },
  { id: 'coinBoost', icono: `${ARTE}/monedas-1250.webp`, arte: `${ARTE}/monedas-1250.webp`, peso: 1545 },
  { id: 'coinJackpot', icono: `${ARTE}/cofre-monedas.webp`, arte: `${ARTE}/cofre-monedas.webp`, peso: 773 },
  { id: 'mysteryBall', icono: `${ARTE}/premios/bola-misteriosa.webp`, arte: `${ARTE}/premios/bola-misteriosa-animada.webp`, arteQuieto: `${ARTE}/premios/bola-misteriosa.webp`, peso: 5500 },
  { id: 'proUnlock', icono: `${ARTE}/premios/pro-desbloqueado.webp`, arte: `${ARTE}/premios/pro-desbloqueado.webp`, peso: 250 },
  { id: 'ultimatePro', icono: `${ARTE}/premios/pro-definitivo.webp`, arte: `${ARTE}/premios/pro-definitivo.webp`, peso: 1, destacado: true },
];

// El panel de premios del lateral junta las tres monedas en una sola entrada ("hay 3 versiones").
export const PREMIOS_LATERAL = [
  { id: 'coins', icono: `${ARTE}/moneda.webp` },
  ...PREMIOS.filter(({ id }) => !id.startsWith('coin')),
];
