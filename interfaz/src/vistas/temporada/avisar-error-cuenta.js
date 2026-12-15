import { mostrarAviso } from './mostrar-aviso.js';

const POR_ERROR = {
  'errors.unauthorized': 'sinSesion',
  'errors.eventInactive': 'eventoCerrado',
};

/** Un fallo al hablar con la cuenta (sin sesion, evento cerrado, red caida...) explicado al usuario. */
export function avisarErrorCuenta(error) {
  const tipo = POR_ERROR[error?.errorKey] ?? 'errorCuenta';
  mostrarAviso({
    titulo: `temporada.aviso.${tipo}Titulo`,
    texto: `temporada.aviso.${tipo}Texto`,
    acciones: [{ clave: 'temporada.tienda.listo' }],
  });
}
