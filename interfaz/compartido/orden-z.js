/** Ids de abajo hacia arriba: por profundidad y, a igualdad, en el orden en que llegan. */
export const ordenarPorZ = (ids, zDe) => ids.toSorted((a, b) => zDe(a) - zDe(b));
