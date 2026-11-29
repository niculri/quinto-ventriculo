// The texts of BlockDialogs.

import { plural } from '../../../../../shared/lib/plural';

export const blockDialogsStrings = {
  block: {
    title: (email: string) => `Bloquear a ${email}`,
    done: 'Listo',
    closes:
      'Se cierran sus sesiones y no puede volver a entrar, ni siquiera con el sitio abierto a toda la U o con invitación.',
    keeps:
      'Su cuenta, su avance y su invitación, si la tiene, quedan: si se desbloquea, sigue donde iba.',
    reason: (reason: string) => `Motivo: ${reason}`,
    cancel: 'Cancelar',
    blocking: 'Bloqueando…',
    confirm: 'Bloquear',
    blocked: (n: number) => plural(n, 'cuenta bloqueada', 'cuentas bloqueadas'),
    and: ' y ',
    sessions: (n: number) => plural(n, 'sesión cerrada', 'sesiones cerradas'),
    end: '.',
    were: 'Ya estaba bloqueada',
    kept: 'No se bloqueó',
    keptWhy: 'es administrador',
    refused: 'Rechazado',
  },
  unblock: {
    title: (email: string) => `Desbloquear a ${email}`,
    rule: 'Vuelve a entrar como antes: con su invitación, o con cualquier cuenta @ug.uchile.cl si el sitio está abierto a toda la U.',
    cancel: 'Cancelar',
    unblocking: 'Desbloqueando…',
    confirm: 'Desbloquear',
  },
} as const;
