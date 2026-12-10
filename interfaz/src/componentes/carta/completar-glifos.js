/**
 * La Caveat de Tegaki solo trae ASCII. Las letras con tilde se componen aqui: los trazos de la letra mas los de una
 * marca que si existe (` ^ ~ . , ') reducida y colocada encima o debajo. Un punto es [x, y, grosor]; y negativa = arriba.
 */
const HUECO = 70;

// marca combinante (NFD) -> [glifo del que sale, ancho destino, alto destino, opciones]
const MARCAS = {
  '\u0301': ['`', 110, 120, { espejo: true }], // aguda
  '\u0300': ['`', 110, 120], // grave
  '\u0302': ['^', 170, 90], // circunfleja
  '\u0303': ['~', 200, 70], // tilde de la ene
  '\u0308': ['.', 200, 0, { doble: true }], // dieresis
  '\u0327': [',', 60, 100, { debajo: true }], // cedilla
};

const caja = (trazos) => {
  const xs = trazos.flatMap((trazo) => trazo.p.map(([x]) => x));
  const ys = trazos.flatMap((trazo) => trazo.p.map(([, y]) => y));
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
};

// `n` (datos de pluma ligados a la geometria original) se descarta al deformar un trazo.
const mover = (trazos, fn) => trazos.map(({ n: _pluma, p, ...resto }) => ({ ...resto, p: p.map(([x, y, g]) => [...fn(x, y), g]) }));

function colocar(marca, destino, ancho, alto, espejo) {
  const de = caja(marca);
  const escalaX = de.x1 > de.x0 ? ancho / (de.x1 - de.x0) : 1;
  const escalaY = de.y1 > de.y0 && alto ? alto / (de.y1 - de.y0) : 1;
  return mover(marca, (x, y) => [
    destino.x + (x - (de.x0 + de.x1) / 2) * escalaX * (espejo ? -1 : 1),
    destino.y + (y - (de.y0 + de.y1) / 2) * escalaY,
  ]);
}

function componer(glifos, letra, signo) {
  const [origen, ancho, alto, { espejo, doble, debajo } = {}] = MARCAS[signo];
  const base = glifos[letra];
  // La i y la j cambian su punto (el trazo mas alto) por la tilde.
  const trazos = 'ij'.includes(letra) ? [...base.s].sort((a, b) => caja([a]).y1 - caja([b]).y1).slice(1) : base.s;
  const { x0, x1, y0, y1 } = caja(trazos);
  const centro = (x0 + x1) / 2 + (debajo ? 0 : 20); // la letra va algo inclinada
  const y = debajo ? y1 + alto / 2 : y0 - HUECO - alto / 2;
  const marca = (doble ? [-ancho / 2, ancho / 2] : [0])
    .flatMap((dx) => colocar(glifos[origen].s, { x: centro + dx, y }, doble ? 0 : ancho, alto, espejo));
  return conMarca(base, trazos, marca);
}

/** La marca se escribe despues de la letra, como a mano. */
function conMarca(base, trazos, marca) {
  const DURACION = 0.09;
  return { ...base, t: base.t + DURACION * marca.length, s: [...trazos, ...marca.map((trazo, i) => ({ ...trazo, d: base.t + DURACION * i, a: DURACION }))] };
}

/** ¡ y ¿ son ! y ? girados media vuelta. */
function invertir(glifo) {
  const { x0, x1, y0, y1 } = caja(glifo.s);
  return { ...glifo, s: mover(glifo.s, (x, y) => [x0 + x1 - x, y0 + y1 - y + 100]) };
}

/** Devuelve los glifos con todos los `caracteres` que se puedan componer; el resto queda como estaba. */
export function completarGlifos(glifos, caracteres) {
  const completos = { ...glifos };
  for (const caracter of new Set(caracteres)) {
    if (completos[caracter]) continue;
    if (caracter === '¡') completos[caracter] = invertir(glifos['!']);
    else if (caracter === '¿') completos[caracter] = invertir(glifos['?']);
    else if (caracter === '’') completos[caracter] = glifos["'"];
    else {
      const [letra, signo, ...resto] = caracter.normalize('NFD');
      if (signo && !resto.length && glifos[letra] && MARCAS[signo]) completos[caracter] = componer(glifos, letra, signo);
    }
  }
  return completos;
}
