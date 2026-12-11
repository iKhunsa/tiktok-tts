'use strict';

const net = require('net');

const PREFERIDO = 3000;
// Fuera de los puertos de desarrollo habituales (3000, 5000, 5173, 8000, 8080...)
// y por debajo del rango efimero de Windows (49152+), asi ni otras apps ni las
// conexiones salientes los ocupan por azar. Orden fijo: el puerto de respaldo es
// estable entre arranques, y las URLs de OBS guardadas con el siguen valiendo.
const ALTERNATIVOS = [38417, 41763, 45291, 47129];

function estaLibre(puerto, host) {
  return new Promise((resolve) => {
    const sonda = net.createServer();
    sonda.once('error', () => resolve(false));
    sonda.listen(puerto, host, () => sonda.close(() => resolve(true)));
  });
}

// Libre = se puede abrir en loopback Y en todas las interfaces. En Windows, otra app
// atada solo a 127.0.0.1:3000 no impide que listen(3000) en wildcard "funcione", pero
// entonces 127.0.0.1:3000 sigue llegando a la otra app.
async function elegirPuerto(candidatos = [PREFERIDO, ...ALTERNATIVOS]) {
  for (const puerto of candidatos) {
    if (await estaLibre(puerto, '127.0.0.1') && await estaLibre(puerto)) return puerto;
  }
  return candidatos[0]; // ninguno libre: se deja fallar con el error de siempre
}

module.exports = { elegirPuerto, PREFERIDO };
