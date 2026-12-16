/**
 * Winter Season: temporada de diciembre con Lucky Drop, Pase de Temporada y tienda de overlays exclusivos.
 * Una temporada nueva = un archivo como este + una linea en catalogo.js. El contenedor (anuncio, boton de la barra
 * de titulo y ventana) lo lee todo de aqui; los textos viven en las claves `temporada.<id>.*` de los idiomas.
 *
 * Contrato: { id, ventana: {desde:'MM-DD', hasta:'MM-DD'}, escena: ruta de la ilustracion (relativa a publico/), intro: video de entrada (opcional),
 *             pestanas: [{ id, saldo }] }  — `saldo:true` muestra el saldo de monedas arriba a la derecha en esa pestana.
 * Cada pestana la dibuja vistas/temporada/paneles/<id>.js.
 */
export const winter = {
  id: 'winter',
  ventana: { desde: '12-01', hasta: '01-15' }, // MM-DD inclusive; cruza fin de ano. Debe coincidir con seasons.ends_at de servicio-cuentas
  escena: 'img/eventos/winter/escena.webp',
  invitacion: 'img/eventos/winter/invitacion.webp', // primera pantalla de bienvenida (opcional; por defecto usa escena)
  intro: 'img/eventos/winter/intro.mp4', // video previo a la bienvenida, una vez por cuenta
  // Musica: suena al abrir la ventana de la temporada (desde el principio del archivo) y, la primera vez, ya desde el video de entrada:
  // `inicioIntro` (s del archivo) hace que la parte calmada llegue justo al terminar el video. Despues `bucle` (s) se repite hasta
  // cerrar la ventana de la temporada o la bienvenida ("Ahora no"). `volumen` 0-1: bajo, para que la voz del TTS se oiga.
  musica: { src: 'audio/eventos/winter/musica.mp3', inicioIntro: 18.7, bucle: { desde: 35.2, hasta: 111.7 }, volumen: 0.25 },
  // Sustituyen a los banners del chat mientras dura la temporada (mismo orden que data-ads).
  bannersChat: ['edicion', 'clips', 'rebranding'].map((nombre) => `asset/ads/navidad/banner-${nombre}.webp`),
  pestanas: [
    { id: 'inicio', saldo: false },
    { id: 'luckyDrop', saldo: true },
    { id: 'pase', saldo: true },
    { id: 'tienda', saldo: true },
  ],
};
