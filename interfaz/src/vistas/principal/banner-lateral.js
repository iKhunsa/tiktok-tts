import { ruedaCarrusel } from '../../componentes/rueda-carrusel.js';

/** Alterna los banners del pie del sidebar; la rueda elige, y con el puntero o el foco encima no rota. */
export function iniciarBannerLateral(intervaloMs = 8000) {
  const caja = document.getElementById('bannerLateral');
  const banners = [...caja.querySelectorAll(':scope > a')];
  let actual = 0;

  const irA = (n) => {
    actual = (n + banners.length) % banners.length;
    banners.forEach((banner, i) => {
      banner.classList.toggle('is-active', i === actual);
      banner.inert = i !== actual; // el oculto no recibe clics ni foco
    });
  };
  irA(0);
  ruedaCarrusel(caja, (dir) => irA(actual + dir));
  setInterval(() => { if (!caja.matches(':hover, :focus-within')) irA(actual + 1); }, intervaloMs);
}
