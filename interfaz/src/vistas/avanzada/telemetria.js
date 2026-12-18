/**
 * Panel "Telemetria" de Ajustes (advanced.html): estado de la conexion y de la
 * credencial de esta instalacion, y recuperacion con el codigo que da soporte.
 * Habla con /api/telemetria/estado y /api/telemetria/recuperar (solo loopback).
 * El codigo nunca se registra ni se guarda: vive en el campo hasta enviarlo y se
 * vacia al terminar.
 */
import { t } from '../../nucleo/i18n/i18n.js';
import { showToast } from './toast.js';
import {
  codigoValido, normalizarCodigo, conexionDe, credencialDe, resultadoDe, idCorto,
} from './telemetria-estado.js';

const POLL_MS = 5000;
let pollId = null;
let machineId = '';

const $ = (id) => document.getElementById(id);

function pintarEstado(el, { clave, tono }) {
  el.textContent = t(clave);
  el.dataset.tone = tono;
}

function pintar(estado) {
  const activa = Boolean(estado && estado.enabled);
  $('telemetryDisabled').hidden = activa;
  $('telemetryInfo').hidden = !activa;
  $('telemetryActions').hidden = !activa;
  if (!activa) {
    cerrarFormulario();
    return;
  }
  pintarEstado($('telemetryConn'), conexionDe(estado.connection));
  pintarEstado($('telemetryCred'), credencialDe(estado.credential));
  $('telemetryQueued').textContent = String(estado.queued ?? 0);
  machineId = estado.machineId || '';
  $('telemetryId').textContent = idCorto(machineId);
  $('telemetryId').title = machineId;
}

export async function refrescarTelemetria() {
  try {
    const res = await fetch('/api/telemetria/estado');
    pintar(await res.json());
  } catch (_) {
    // El servidor local no responde: Ajustes ya lo avisa con su propio toast.
  }
}

function mostrarResultado(resultado) {
  const { clave, tono } = resultadoDe(resultado);
  const el = $('telemetryResult');
  el.textContent = t(clave);
  el.dataset.tone = tono;
  el.setAttribute('role', tono === 'error' ? 'alert' : 'status');
}

function limpiarResultado() {
  const el = $('telemetryResult');
  el.textContent = '';
  delete el.dataset.tone;
}

function abrirFormulario() {
  $('telemetryForm').hidden = false;
  $('telemetryRecoverBtn').setAttribute('aria-expanded', 'true');
  limpiarResultado();
  $('telemetryCode').focus();
}

function cerrarFormulario() {
  const campo = $('telemetryCode');
  campo.value = '';
  campo.removeAttribute('aria-invalid');
  $('telemetryConfirm').disabled = true;
  $('telemetryForm').hidden = true;
  $('telemetryRecoverBtn').setAttribute('aria-expanded', 'false');
}

function ocupado(si) {
  $('telemetryConfirm').disabled = si || !codigoValido($('telemetryCode').value);
  $('telemetryCode').disabled = si;
  $('telemetryCancel').disabled = si;
  $('telemetryForm').setAttribute('aria-busy', String(si));
  $('telemetryConfirm').textContent = t(si ? 'adv.telemetryRecovering' : 'adv.telemetryCodeConfirm');
}

async function enviarCodigo() {
  const campo = $('telemetryCode');
  const code = normalizarCodigo(campo.value);
  if (!codigoValido(code)) return;
  ocupado(true);
  limpiarResultado();

  let resultado = 'network_error';
  try {
    const res = await fetch('/api/telemetria/recuperar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    });
    const cuerpo = await res.json();
    resultado = cuerpo && cuerpo.result ? cuerpo.result : 'unexpected';
  } catch (_) { /* sin respuesta: se muestra el error de red */ }

  ocupado(false);
  mostrarResultado(resultado);
  if (resultado === 'recovered') {
    cerrarFormulario();
    $('telemetryRecoverBtn').focus();
  } else {
    campo.setAttribute('aria-invalid', 'true');
    campo.focus();
    campo.select();
  }
  refrescarTelemetria();
}

async function copiarId() {
  if (!machineId) return;
  try {
    await navigator.clipboard.writeText(machineId);
    showToast(t('adv.telemetryIdCopied'));
  } catch (_) {
    showToast(t('adv.telemetryIdCopyFailed'));
  }
}

function conectarFormulario() {
  $('telemetryRecoverBtn').addEventListener('click', () => (
    $('telemetryForm').hidden ? abrirFormulario() : (cerrarFormulario(), limpiarResultado())
  ));
  $('telemetryCancel').addEventListener('click', () => {
    cerrarFormulario();
    limpiarResultado();
    $('telemetryRecoverBtn').focus();
  });
  $('telemetryCode').addEventListener('input', () => {
    $('telemetryCode').removeAttribute('aria-invalid');
    $('telemetryConfirm').disabled = !codigoValido($('telemetryCode').value);
  });
  $('telemetryForm').addEventListener('submit', (e) => {
    e.preventDefault();
    enviarCodigo();
  });
  $('telemetryForm').addEventListener('keydown', (e) => {
    if (e.key === 'Escape') $('telemetryCancel').click();
  });
  $('telemetryCopy').addEventListener('click', copiarId);
}

/** Estado al abrir y cada 5 s, en pausa con la pestana oculta (igual que estado-servidor.js). */
export function iniciarTelemetria() {
  if (!$('telemetryPanel')) return;
  conectarFormulario();
  refrescarTelemetria();
  pollId = setInterval(refrescarTelemetria, POLL_MS);
  document.addEventListener('visibilitychange', () => {
    clearInterval(pollId);
    if (!document.hidden) {
      refrescarTelemetria();
      pollId = setInterval(refrescarTelemetria, POLL_MS);
    }
  });
}
