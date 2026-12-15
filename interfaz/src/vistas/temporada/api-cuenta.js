// Economia de la temporada contra la cuenta del usuario (servicio-cuentas, via el proxy de la app). El servidor decide los
// premios y el dinero; esto solo pide y traduce el fallo a un ErrorCuenta con su `errorKey`.
export const SEASON_ID = 'winter-2026';

export class ErrorCuenta extends Error {
  constructor(status, errorKey) {
    super(errorKey);
    this.status = status;
    this.errorKey = errorKey;
  }
}

export const sinSaldo = (error) => error?.errorKey === 'errors.insufficientBalance';

async function pedir(ruta, cuerpo) {
  let respuesta;
  try {
    respuesta = await fetch(`/api/temporada/cuenta/${SEASON_ID}/${ruta}`, cuerpo === undefined ? undefined : {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo),
    });
  } catch {
    throw new ErrorCuenta(0, 'errors.serviceUnavailable');
  }
  const datos = await respuesta.json().catch(() => null);
  if (!respuesta.ok) throw new ErrorCuenta(respuesta.status, datos?.errorKey ?? 'errors.generic');
  return datos;
}

// Un reintento tras un corte de red (o un 5xx) reutiliza la clave del intento anterior: si el servidor si lo habia
// procesado, devuelve el mismo resultado y no cobra dos veces. Con una respuesta definitiva se estrena otra.
const clavesPendientes = new Map();
async function pedirUnaVez(ruta, cuerpo) {
  const huella = `${ruta}:${JSON.stringify(cuerpo)}`;
  const idempotencyKey = clavesPendientes.get(huella) ?? window.crypto.randomUUID();
  clavesPendientes.set(huella, idempotencyKey);
  try {
    const resultado = await pedir(ruta, { ...cuerpo, idempotencyKey });
    clavesPendientes.delete(huella); // procesado: la proxima vez, clave nueva
    return resultado;
  } catch (error) {
    if (error.status >= 400 && error.status < 500) clavesPendientes.delete(huella);
    throw error;
  }
}

export const leerEstado = () => pedir('status');
export const leerWallet = () => pedir('wallet');
export const leerMisiones = () => pedir('misiones');
export const leerInventario = () => pedir('inventory');
export const leerTienda = () => pedir('shop');
export const girar = () => pedirUnaVez('spin', {});
export const abrirBola = (ballId) => pedir('mystery/open', { ballId });
export const comprarProducto = (productId) => pedirUnaVez('shop/buy', { productId });
export const crearCheckoutCoins = (monedas) => pedir('coins/checkout', { monedas });
// Solo con COINS_SIMULADOS=1 en servicio-cuentas (desarrollo); en produccion responde 404 hasta que existan las compras reales.
export const simularCompraCoins = (monedas) => pedirUnaVez('coins/simular', { monedas });
export const reclamarMision = (missionId) => pedir(`misiones/${missionId}/reclamar`, {});
