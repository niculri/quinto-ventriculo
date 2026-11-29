// The texts of BlockedSection.

export const blockedSectionStrings = {
  title: 'Bloqueadas',
  lead: 'Una cuenta bloqueada no entra aunque el sitio esté abierto a toda la U o esté invitada. Un administrador no se bloquea: primero se le quita el rol.',
  email: 'Correo @ug.uchile.cl',
  reason: 'Motivo',
  optional: '(opcional)',
  block: 'Bloquear',
  none: 'No hay cuentas bloqueadas.',
  blockedOn: (date: string) => `Bloqueada el ${date}`,
  by: (email: string) => ` por ${email}`,
  hasAccount: 'tiene cuenta',
  noAccount: 'sin cuenta',
  unblock: 'Desbloquear',
  unblockLabel: (email: string) => `Desbloquear a ${email}`,
} as const;
