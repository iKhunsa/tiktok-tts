# Traducciones pendientes de revisión lingüística

Las claves del panel **Telemetría** de Ajustes (`adv.telemetry*`, 40 claves) se añadieron el 2026-12-18 en los diez idiomas.
**El español es el texto fuente. Las traducciones a en, it, pt, fr, de, zh, ja, ko y ru las generó una IA y NO han sido revisadas por una persona nativa.**
El usuario las aprobó de forma provisional: hay que revisarlas antes de darlas por definitivas.

Lo que sí está comprobado automáticamente: que las 40 claves existen en los diez idiomas (`test/locales-key-parity.test.js`) y que no hay caracteres corruptos (`test/locales-mojibake.test.js`).

Qué revisar con más cuidado:
- Tono de las instrucciones al usuario y de los errores (`adv.telemetryRes*`).
- Terminología consistente: *credencial*, *código de recuperación*, *telemetría*, *ID de instalación*.
- Longitud: los textos deben caber en el panel sin cortarse (se vio el español; los demás idiomas no se han mirado en pantalla).

Cuando un idioma esté revisado, anótalo aquí: ____

## Claves (texto fuente en español)

| Clave | Español |
|---|---|
| `adv.telemetryTitle` | Telemetría |
| `adv.telemetryDesc` | Estado de la conexión y de la credencial de esta instalación |
| `adv.telemetryDisabled` | La telemetría está desactivada en esta instalación. |
| `adv.telemetryConnection` | Conexión con el servidor |
| `adv.telemetryCredential` | Credencial de la instalación |
| `adv.telemetryQueuedLabel` | Eventos pendientes de enviar |
| `adv.telemetryInstallId` | ID de instalación |
| `adv.telemetryCopyId` | Copiar ID de instalación |
| `adv.telemetryIdCopied` | ID copiado |
| `adv.telemetryIdCopyFailed` | No se pudo copiar el ID |
| `adv.telemetryConnOk` | Conectado |
| `adv.telemetryConnIdle` | Sin envíos todavía |
| `adv.telemetryConnRetrying` | Reintentando |
| `adv.telemetryConnOffline` | Sin conexión |
| `adv.telemetryConnUnauthorized` | No autorizado |
| `adv.telemetryCredVerified` | Verificada |
| `adv.telemetryCredChecking` | Verificando… |
| `adv.telemetryCredMismatch` | No coincide con el servidor |
| `adv.telemetryCredUnverified` | Sin verificar |
| `adv.telemetryCredError` | No se pudo comprobar |
| `adv.telemetryCredRejected` | Rechazada por el servidor |
| `adv.telemetryCredNoLocal` | No se pudo guardar en este equipo |
| `adv.telemetryRecoverHint` | Si el soporte de TikLiveTTS te ha dado un código de recuperación, introdúcelo para volver a sincronizar la credencial. No hace falta si la credencial figura como verificada. |
| `adv.telemetryRecoverBtn` | Recuperar credencial |
| `adv.telemetryCodeLabel` | Código de recuperación |
| `adv.telemetryCodePlaceholder` | 0123 4567 89ab cdef… |
| `adv.telemetryCodeHelp` | 32 caracteres: números y letras de la a a la f. Caduca a los 60 minutos y solo sirve una vez. |
| `adv.telemetryCodeConfirm` | Confirmar |
| `adv.telemetryCodeCancel` | Cancelar |
| `adv.telemetryRecovering` | Recuperando… |
| `adv.telemetryResRecovered` | Credencial recuperada y sincronizada con el servidor. |
| `adv.telemetryResInvalidFormat` | El código debe tener 32 caracteres: números y letras de la a a la f. |
| `adv.telemetryResInvalidCode` | Código no válido, caducado o ya usado. Pide uno nuevo al soporte. |
| `adv.telemetryResUnauthorized` | El servidor no aceptó la solicitud. Inténtalo más tarde. |
| `adv.telemetryResRateLimited` | Demasiados intentos. Espera un minuto y vuelve a intentarlo. |
| `adv.telemetryResNetwork` | No se pudo contactar con el servidor. Comprueba tu conexión; puedes reintentar con el mismo código. |
| `adv.telemetryResNoPersist` | No se pudo guardar la credencial nueva en este equipo. No se ha cambiado nada. |
| `adv.telemetryResBusy` | Ya hay una recuperación en curso. |
| `adv.telemetryResDisabled` | La telemetría está desactivada en esta instalación. |
| `adv.telemetryResUnexpected` | Algo ha fallado. Inténtalo de nuevo. |
