import { cargarLocaleOverlay, aplicarI18nOverlay, idiomaOverlay, t } from './compartido/i18n-overlay.js';
import { leerParametros, aplicarParametrosVisuales } from './compartido/parametros.js';
import { iniciarAccesibilidadOverlay } from './compartido/accesibilidad.js';
import { registrarErroresOverlay } from './compartido/registrar-errores.js';
import { esVistaPrevia } from './compartido/vista-previa.js';
import { iniciarOverlayFijo } from './compartido/estilo/aplicar-overlay-fijo.js';
import { ICONOS_META } from './compartido/estilo/campos-meta.js';
import { iniciarFuenteMeta, iniciarFuenteSeguidores } from './compartido/fuente-meta.js';
import { progresoMeta } from './compartido/calcular-meta.js';
import { crearImagenGifAlerta } from './compartido/imagen-gif-alerta.js';
import { reproducirSonidoAlerta } from './compartido/sonido-alerta.js';
import { crearIconoPlataforma } from './compartido/iconos-plataforma.js';
import { avatarGenerado } from './compartido/avatar-generado.js';
import { elegirEntrada } from './compartido/epik/anfitrion.js';

const CUENTA_MS = 600;
const ULTIMO_VISIBLE_MS = 5000;
const GIF_LADO_MIN = 32;
const GIF_LADO_MAX = 96; // la tarjeta tiene una altura de diseno: un GIF mayor la desbordaria

// La misma pagina sirve las dos metas: ?tipo=seguidores cambia la fuente de datos y quita la moneda.
const deSeguidores = new URLSearchParams(location.search).get('tipo') === 'seguidores';
const TIPO = deSeguidores ? 'meta-seguidores' : 'meta-donaciones';

function nativo() {
  const cfg = iniciarOverlayFijo(TIPO, 420, 140);
  registrarErroresOverlay();
  const params = leerParametros();
  const vistaPrevia = esVistaPrevia(params);
  aplicarParametrosVisuales(params);

  const $ = (id) => document.getElementById(id);
  const tarjeta = $('tarjeta');
  const elementos = {
    insignia: $('insignia'), icono: $('icono'), titulo: $('titulo'), chip: $('chip'), chipTexto: $('chipTexto'),
    principal: $('principal'), de: $('de'), suma: $('suma'), barra: $('barra'), relleno: $('relleno'),
    resto: $('resto'), ultimo: $('ultimo'),
  };

  let recaudado = 0;
  let mostrado = 0;
  let cumplidaAntes = false;
  let animacion = null;
  let temporizadorUltimo = null;

  const moneda = cfg.moneda ?? ''; // los seguidores no son dinero
  const separador = () => (moneda.length > 1 ? ' ' : '');
  function monto(valor) {
    const cifra = new Intl.NumberFormat(idiomaOverlay(), { maximumFractionDigits: deSeguidores || valor >= 1000 ? 0 : 2 }).format(valor);
    return `${moneda}${separador()}${cifra}`;
  }

  function reiniciarAnimacion(elemento, clase) {
    elemento.classList.remove(clase);
    void elemento.offsetWidth;
    elemento.classList.add(clase);
  }

  // Cifra grande, aclaracion y chip segun el formato elegido. `valor` es lo que se ve ahora (la cuenta animada).
  const FORMATOS = {
    monto: (p, valor) => ({ principal: monto(valor), de: `/ ${monto(cfg.meta)}`, chip: true }),
    porcentaje: (p, valor) => ({ principal: `${p.porcentaje}%`, de: `${monto(valor)} / ${monto(cfg.meta)}`, chip: false }),
    restante: (p) => ({ principal: monto(p.restante), de: t('overlayStr.meta.faltanCorto'), chip: true }),
  };

  function pintarCifras(valor) {
    const progreso = progresoMeta(valor, cfg.meta);
    const { principal, de, chip } = FORMATOS[cfg.formatoMeta](progreso, valor);
    elementos.principal.textContent = principal;
    elementos.de.textContent = de;
    elementos.chip.hidden = !chip && !progreso.cumplida;
    elementos.chipTexto.textContent = `${progreso.porcentaje}%`;
    elementos.barra.setAttribute('aria-valuenow', String(progreso.porcentaje));
    elementos.resto.textContent = progreso.cumplida
      ? t('overlayStr.meta.cumplida')
      : t(cfg.formatoMeta === 'restante' ? 'overlayStr.meta.deMeta' : 'overlayStr.meta.faltan', { monto: monto(progreso.restante), actual: monto(valor), meta: monto(cfg.meta) });
  }

  // Una sola cuenta: si entra otra donacion mientras cuenta, sigue desde donde va.
  function contarHasta(destino) {
    cancelAnimationFrame(animacion);
    const desde = mostrado;
    const inicio = performance.now();
    const paso = (ahora) => {
      const avance = Math.min((ahora - inicio) / CUENTA_MS, 1);
      mostrado = desde + (destino - desde) * (1 - (1 - avance) ** 3);
      pintarCifras(mostrado);
      if (avance < 1) animacion = requestAnimationFrame(paso);
    };
    animacion = requestAnimationFrame(paso);
  }

  function pintarBarra(festeja) {
    const progreso = progresoMeta(recaudado, cfg.meta);
    elementos.relleno.style.setProperty('--p', String(progreso.fraccion));
    tarjeta.classList.toggle('cumplida', progreso.cumplida);
    if (festeja && progreso.cumplida && !cumplidaAntes) reiniciarAnimacion(tarjeta, 'celebra');
    cumplidaAntes = progreso.cumplida;
  }

  function mostrarUltimoDonante({ user, avatar, platform }, usd) {
    const foto = new Image();
    foto.className = 'avatar';
    foto.alt = '';
    foto.onerror = () => { foto.onerror = null; foto.src = avatarGenerado(user); };
    foto.src = avatar || avatarGenerado(user);
    const nombre = document.createElement('span');
    nombre.className = 'donante';
    nombre.textContent = user;
    const cantidad = document.createElement('span');
    cantidad.className = 'monto';
    cantidad.textContent = `+${monto(usd)}`;
    elementos.ultimo.replaceChildren(foto, crearIconoPlataforma(platform), nombre, cantidad);
    tarjeta.classList.add('ver-ultimo');
    clearTimeout(temporizadorUltimo);
    temporizadorUltimo = setTimeout(() => tarjeta.classList.remove('ver-ultimo'), ULTIMO_VISIBLE_MS);
  }

  function avisarDonacion({ justAdded, lastDonor, test }) {
    elementos.suma.textContent = `+${monto(justAdded)}`;
    reiniciarAnimacion(elementos.suma, 'visible');
    reiniciarAnimacion(elementos.relleno, 'brilla');
    if (!vistaPrevia || test) reproducirSonidoAlerta(cfg); // la vista previa solo suena con "Probar"
    if (cfg.mostrarUltimo && lastDonor) mostrarUltimoDonante(lastDonor, justAdded);
  }

  function alCambio(datos) {
    recaudado = Number(datos.raised) || 0;
    pintarBarra(datos.justAdded > 0);
    contarHasta(recaudado);
    if (datos.justAdded > 0) avisarDonacion(datos);
  }

  // GIF elegido en el editor: ocupa el hueco del icono. crearImagenGifAlerta ensancha el body para las alertas, aqui no.
  function aplicarImagen() {
    elementos.icono.style.setProperty('--icono', `url(icons/${ICONOS_META[cfg.iconoMeta]}.svg)`);
    const medio = crearImagenGifAlerta(cfg.gifAlerta, cfg);
    document.body.style.width = '';
    if (!medio) return;
    const lado = (valor) => `${Math.min(GIF_LADO_MAX, Math.max(GIF_LADO_MIN, valor))}px`;
    const medida = { width: lado(cfg.gifAncho), height: lado(cfg.gifAlto) };
    Object.assign(medio.style, medida);
    Object.assign(elementos.insignia.style, medida);
    elementos.insignia.classList.add('con-gif');
    elementos.insignia.append(medio);
  }

  function aplicarTitulo() {
    const texto = cfg.tituloMeta.trim();
    if (texto) { elementos.titulo.textContent = texto; elementos.titulo.removeAttribute('data-i18n'); }
    else elementos.titulo.textContent = t(`overlayCat.ov.${TIPO}.titulo`);
    elementos.barra.setAttribute('aria-label', elementos.titulo.textContent);
  }

  aplicarImagen();
  const aplicarA11y = iniciarAccesibilidadOverlay();
  // Los textos dependen del idioma: la fuente de datos arranca cuando ya estan cargados.
  cargarLocaleOverlay().then(() => {
    aplicarI18nOverlay();
    if (deSeguidores) elementos.titulo.removeAttribute('data-i18n');
    aplicarTitulo();
    return (deSeguidores ? iniciarFuenteSeguidores : iniciarFuenteMeta)({ vistaPrevia, metaDemo: cfg.meta, alCambio, alConfig: aplicarA11y });
  });
}

elegirEntrada({ nativo, epik: () => import('./compartido/epik/anfitrion-meta.js').then((m) => m.iniciar(nativo)) });
