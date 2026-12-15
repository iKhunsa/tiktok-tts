import { simularCompraCoins } from './api-cuenta.js';
import { avisarErrorCuenta } from './avisar-error-cuenta.js';

/**
 * Compra de un paquete del Coin Bank (misma firma de siempre: recibe el paquete y resuelve true si se pago). Hoy acredita en
 * la cuenta SIN cobrar y solo si el servicio lo permite (desarrollo); en produccion explica que aun no esta disponible. Es
 * el unico punto a cambiar cuando haya pago real por Polar (paso 4).
 */
export async function procesarCompra({ monedas }) {
  try {
    await simularCompraCoins(monedas);
    return true;
  } catch (error) {
    avisarErrorCuenta(error);
    return false;
  }
}
