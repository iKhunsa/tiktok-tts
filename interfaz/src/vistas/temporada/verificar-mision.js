const ESPERA_MS = 900;

// Misiones que ya se comprueban de verdad. Las demas siguen simuladas hasta que el backend las compruebe.
// nuevoSeguidor pasa por el backend (POST /api/temporada/verificar-tiktok) y no por IPC directo: asi, si
// de verdad sigue el canal, el backend reporta el progreso real a la vez que confirma (ver features/temporada/
// index.js) -- window.electronAPI.verificarFollowTiktok() hacia el mismo chequeo pero sin avisarle a la wallet.
const COMPROBACIONES = {
  nuevoSeguidor: () => fetch('/api/temporada/verificar-tiktok', { method: 'POST' })
    .then((r) => r.json()).then((d) => d.completada === true).catch(() => false),
};

const simular = () => new Promise((resolver) => setTimeout(() => resolver(true), ESPERA_MS));

/** Recibe el id de la mision y resuelve con true si esta cumplida. */
export const verificarMision = (id) => (COMPROBACIONES[id] ?? simular)();
