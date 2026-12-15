import { crearCheckoutCoins, leerWallet, simularCompraCoins } from './api-cuenta.js';
import { abonarMonedas, leerSaldo } from './saldo.js';
import { avisarErrorCuenta } from './avisar-error-cuenta.js';
import { showToast } from '../../componentes/toast.js';
import { t } from '../../nucleo/i18n/i18n.js';

const CADA_MS = 3000;
const HASTA_MS = 5 * 60 * 1000; // el webhook de Polar suele tardar segundos; pasado esto, el saldo se corrige al volver a la ventana

/** Espera (sin bloquear el banco) a que el webhook acredite el paquete y entonces lo muestra con su animacion. */
function esperarAbono(monedas, esperado) {
  const limite = Date.now() + HASTA_MS;
  const vigilar = async () => {
    const { balance } = await leerWallet().catch(() => ({ balance: 0 }));
    if (balance >= esperado) return abonarMonedas(balance - leerSaldo(), document.querySelector('.temporada-saldo'));
    if (Date.now() < limite) window.setTimeout(vigilar, CADA_MS);
  };
  window.setTimeout(vigilar, CADA_MS);
}

/**
 * Compra de un paquete del Coin Bank. Con pagos configurados abre el checkout de Polar y deja vigilando el saldo; sin ellos
 * (desarrollo) acredita el paquete simulado del servicio. Resuelve true solo si las monedas ya estan en la cuenta.
 */
export async function procesarCompra({ monedas }) {
  try {
    const checkout = await crearCheckoutCoins(monedas).catch((error) => {
      if (error.status !== 501) throw error; // 501 = el servicio no tiene pagos reales configurados
      return null;
    });
    if (!checkout) {
      await simularCompraCoins(monedas);
      return true;
    }
    window.open(checkout.url, '_blank'); // window.js la abre en su ventana de checkout de Polar
    showToast(t('temporada.banco.pagoAbierto'));
    esperarAbono(monedas, leerSaldo() + monedas);
    return false;
  } catch (error) {
    avisarErrorCuenta(error);
    return false;
  }
}
