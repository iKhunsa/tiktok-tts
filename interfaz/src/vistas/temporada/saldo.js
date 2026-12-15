import { animarGanancia, animarGasto } from './animar-ganancia.js';
import { leerWallet } from './api-cuenta.js';

// Saldo de monedas de la temporada, arriba a la derecha (menos en la pestana de inicio). El dinero real vive en la cuenta
// (servicio-cuentas); aqui solo se guarda la ultima cifra conocida y se anima. Parte de 0 hasta que `cargarSaldo` responda.
let monedas = 0;

export const leerSaldo = () => monedas;

/**
 * Suma `cantidad` al saldo y lo muestra con monedas que vuelan desde `origen` hasta `destino`: el recuadro de arriba, o
 * el del banco mientras esta abierto (el de arriba se pone al dia sin animarse, porque queda tapado).
 */
export function abonarMonedas(cantidad, origen, destino) {
  monedas += cantidad;
  const principal = document.querySelector('.temporada-saldo');
  if (destino) {
    const cifra = principal.querySelector('[data-cifra]');
    cifra.textContent = Number(cifra.textContent) + cantidad;
  }
  animarGanancia(destino ?? principal, cantidad, origen);
}

/** Muestra un gasto que el servidor ya cobro: la cifra baja con su "-N". */
export function cobrarEnPantalla(cantidad) {
  monedas -= cantidad;
  animarGasto(document.querySelector('.temporada-saldo'), cantidad);
}

/**
 * Pone la cifra que dice el servidor, sin animar. Tras una operacion con animacion solo se corrige el valor interno: la
 * pantalla ya lo va sumando con cada moneda que llega. ponytail: si otra ventana movio el saldo, la cifra visible se
 * corrige al volver a abrir; nada mas lo reconcilia en vivo.
 */
export function fijarSaldo(balance, { pintar = false } = {}) {
  monedas = balance;
  if (pintar) document.querySelectorAll('[data-cifra]').forEach((cifra) => { cifra.textContent = balance; });
}

/** Lee el saldo de la cuenta y lo pinta. Sin sesion o sin servicio se queda en 0: cada accion avisa de su propio fallo. */
export const cargarSaldo = () => leerWallet().then(({ balance }) => fijarSaldo(balance, { pintar: true })).catch(() => {});

/** El recuadro del saldo: moneda, cifra y un boton "+". Todo el recuadro lleva al banco de monedas. */
export function crearSaldo() {
  const saldo = document.createElement('div');
  saldo.className = 'temporada-saldo';
  saldo.hidden = true;
  saldo.innerHTML = `<span class="temporada-moneda" aria-hidden="true"></span>
    <strong class="temporada-saldo-cifra" data-cifra data-i18n-aria-label="temporada.saldo.titulo">${leerSaldo()}</strong>
    <button type="button" class="temporada-saldo-mas" data-i18n-aria-label="temporada.saldo.mas"></button>`;
  return saldo;
}
