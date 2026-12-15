// Misiones con un chequeo propio en este equipo antes de reclamar. Las demas (horas de stream, multistream, canciones...)
// las mide la app en segundo plano y las valida el servidor: aqui basta con intentar reclamarlas.
// nuevoSeguidor pasa por el backend (POST /api/temporada/verificar-tiktok) y no por IPC directo: asi, si
// de verdad sigue el canal, el backend reporta el progreso real a la vez que confirma (ver features/temporada/
// index.js) -- window.electronAPI.verificarFollowTiktok() hacia el mismo chequeo pero sin avisarle a la wallet.
const COMPROBACIONES = {
  nuevoSeguidor: () => fetch('/api/temporada/verificar-tiktok', { method: 'POST' })
    .then((r) => r.json()).then((d) => d.completada === true).catch(() => false),
};

/** Recibe el id de la mision y resuelve con true si puede pasar a reclamarse. */
export const verificarMision = (id) => (COMPROBACIONES[id] ?? (async () => true))();
