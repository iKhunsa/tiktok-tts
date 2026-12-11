const ESPERA_MS = 900;

// Misiones que ya se comprueban de verdad (via Electron). Las demas siguen simuladas hasta que el backend las compruebe.
const COMPROBACIONES = {
  nuevoSeguidor: () => window.electronAPI?.verificarFollowTiktok(),
};

const simular = () => new Promise((resolver) => setTimeout(() => resolver(true), ESPERA_MS));

/** Recibe el id de la mision y resuelve con true si esta cumplida. */
export const verificarMision = (id) => (COMPROBACIONES[id] ?? simular)();
