export const ROLES = {
  ADMIN_IT: 'ADMIN_IT',
  TECNICO_IT: 'TECNICO_IT',
  SOLICITANTE: 'SOLICITANTE',
  AUDITOR: 'AUDITOR',
} as const;

export type Role = (typeof ROLES)[keyof typeof ROLES];

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN_IT: 'Administrador de IT',
  TECNICO_IT: 'Tecnico de IT',
  SOLICITANTE: 'Solicitante',
  AUDITOR: 'Auditor de solo lectura',
};
