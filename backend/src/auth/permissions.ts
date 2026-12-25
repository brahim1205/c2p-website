import type { Role } from './auth.store.js';

export interface RbacRoleDefinition {
  id: string;
  label: string;
  description: string;
}

export interface RbacPermissionDefinition {
  id: string;
  label: string;
  description: string;
}

export const RBAC_ROLE_DEFINITIONS: readonly RbacRoleDefinition[] = [
  { id: 'superadmin', label: 'Super administrateur', description: 'Accès exclusif aux actions sensibles, sécurité, logs, provider et gouvernance.' },
  { id: 'admin', label: 'Administrateur', description: 'Contrôle total de la plateforme C2P.' },
  { id: 'client', label: 'Client / Prestateur', description: 'Soumet des besoins de prestation, suit les missions et passe par C2P pour la mise en relation.' },
  { id: 'prestataire', label: 'Prestataire', description: 'Reçoit des missions attribuées et gère ses flux financiers.' },
  { id: 'formateur', label: 'Formateur', description: 'Publie et vend des formations supervisées par C2P.' },
  { id: 'apprenant', label: 'Apprenant', description: 'Suit des formations et interagit avec les contenus.' },
  { id: 'parent', label: 'Parent', description: 'Suit la progression des apprenants rattachés et échange avec C2P.' },
  { id: 'porteur', label: 'Porteur de projet', description: 'Structure et suit des projets avec accompagnement C2P.' },
  { id: 'partenaire', label: 'Partenaire', description: 'Suit des projets et collaborations validés par C2P.' },
  { id: 'operator', label: 'Opérateur', description: 'Rôle futur pour opérations internes C2P.' },
  { id: 'finance_admin', label: 'Finance admin', description: 'Rôle futur pour supervision financière avancée.' },
  { id: 'mentor', label: 'Mentor', description: 'Rôle futur pour accompagnement projet ou formation.' },
] as const;

export const RBAC_PERMISSION_DEFINITIONS: readonly RbacPermissionDefinition[] = [
  { id: 'users.read', label: 'Lire les utilisateurs', description: 'Consulter la liste des utilisateurs et annuaires internes.' },
  { id: 'users.manage', label: 'Gérer les utilisateurs', description: 'Modifier les profils, statuts et rôles utilisateur.' },
  { id: 'communications.manage', label: 'Gérer les communications', description: 'Superviser les campagnes email et SMS de C2P.' },
  { id: 'support.request', label: 'Soumettre un signalement', description: 'Ouvrir une demande ou un signalement vers C2P.' },
  { id: 'support.manage', label: 'Gérer le support', description: 'Traiter les signalements, tickets et formulaires de contact.' },
  { id: 'payments.dexpay.read', label: 'Lire DexPay', description: 'Consulter l’état des intégrations DexPay.' },
  { id: 'payments.dexpay.write', label: 'Utiliser DexPay', description: 'Créer ou synchroniser des ordres DexPay.' },
  { id: 'payments.admin.read', label: 'Lire l’administration finance', description: 'Consulter les vues et journaux de supervision finance réservés à l’administration.' },
  { id: 'payments.admin.write', label: 'Administrer la finance', description: 'Exécuter les actions d’administration finance et provider réservées à l’administration.' },
  { id: 'superadmin.sensitive.read', label: 'Lire les surfaces superadmin', description: 'Consulter logs, sécurité, provider, outbox et autres surfaces sensibles.' },
  { id: 'superadmin.sensitive.write', label: 'Exécuter les actions superadmin', description: 'Exécuter les actions sensibles de supervision et de reprise.' },
  { id: 'finance.self_service', label: 'Utiliser les commandes finance', description: 'Exécuter les commandes self-service de wallet, retrait et comptes de retrait.' },
  { id: 'subscription.self_service', label: 'Utiliser les commandes abonnement', description: 'Activer ou renouveler son abonnement SaaS via les commandes métier.' },
  { id: 'data.admin.read', label: 'Lire les données admin', description: 'Consulter les tables et modules réservés à l’administration.' },
  { id: 'data.admin.write', label: 'Modifier les données admin', description: 'Modifier les tables et modules réservés à l’administration.' },
  { id: 'data.provider_catalog.read', label: 'Lire le catalogue prestataire', description: 'Consulter prestataires et services publics.' },
  { id: 'data.provider_catalog.write', label: 'Modifier le catalogue prestataire', description: 'Créer ou modifier les prestations et profils prestataires.' },
  { id: 'data.reviews.read', label: 'Lire les avis', description: 'Consulter les avis et notations prestataires.' },
  { id: 'data.reviews.write', label: 'Modifier les avis', description: 'Publier ou modifier des avis et retours.' },
  { id: 'data.marketplace.read', label: 'Lire les missions', description: 'Consulter demandes, commandes et réservations C2P.' },
  { id: 'data.marketplace.write', label: 'Modifier les missions', description: 'Créer ou mettre à jour les flux marketplace C2P.' },
  { id: 'data.finance.read', label: 'Lire la finance', description: 'Consulter wallets, escrows, retraits et factures.' },
  { id: 'data.finance.write', label: 'Modifier la finance', description: 'Déclencher ou mettre à jour les flux financiers internes.' },
  { id: 'data.subscriptions.read', label: 'Lire les abonnements', description: 'Consulter plans et souscriptions SaaS.' },
  { id: 'data.subscriptions.write', label: 'Modifier les abonnements', description: 'Créer ou mettre à jour les souscriptions SaaS.' },
  { id: 'data.learning.read', label: 'Lire les données learning', description: 'Consulter cours, leçons, lives, quiz et certifications.' },
  { id: 'data.learning.write', label: 'Modifier les données learning', description: 'Créer ou mettre à jour cours, leçons, lives, quiz et certifications.' },
  { id: 'data.messaging.read', label: 'Lire la messagerie', description: 'Consulter conversations et messages.' },
  { id: 'data.messaging.write', label: 'Modifier la messagerie', description: 'Créer ou envoyer des messages et conversations.' },
  { id: 'data.notifications.read', label: 'Lire les notifications', description: 'Consulter les notifications in-app.' },
  { id: 'data.notifications.write', label: 'Modifier les notifications', description: 'Émettre ou mettre à jour les notifications in-app.' },
  { id: 'data.projects.read', label: 'Lire les projets', description: 'Consulter projets, financements et collaborations.' },
  { id: 'data.projects.write', label: 'Modifier les projets', description: 'Créer ou mettre à jour projets, financements et collaborations.' },
] as const;

export const RBAC_ALL_PERMISSION_IDS = RBAC_PERMISSION_DEFINITIONS.map((definition) => definition.id);
const RBAC_ADMIN_PERMISSION_IDS = RBAC_ALL_PERMISSION_IDS.filter((permission) => !permission.startsWith('superadmin.'));

export const RBAC_DEFAULT_ROLE_PERMISSIONS: Readonly<Record<string, readonly string[]>> = {
  superadmin: RBAC_ALL_PERMISSION_IDS,
  admin: RBAC_ADMIN_PERMISSION_IDS,
  client: [
    'payments.dexpay.read',
    'payments.dexpay.write',
    'finance.self_service',
    'support.request',
    'data.provider_catalog.read',
    'data.reviews.read',
    'data.reviews.write',
    'data.marketplace.read',
    'data.marketplace.write',
    'data.finance.read',
    'data.messaging.read',
    'data.messaging.write',
    'data.notifications.read',
    'data.notifications.write',
  ],
  prestataire: [
    'payments.dexpay.read',
    'payments.dexpay.write',
    'finance.self_service',
    'subscription.self_service',
    'data.provider_catalog.read',
    'data.provider_catalog.write',
    'data.reviews.read',
    'data.reviews.write',
    'data.marketplace.read',
    'data.marketplace.write',
    'data.finance.read',
    'data.subscriptions.read',
    'data.messaging.read',
    'data.messaging.write',
    'data.notifications.read',
    'data.notifications.write',
  ],
  formateur: [
    'payments.dexpay.read',
    'payments.dexpay.write',
    'finance.self_service',
    'subscription.self_service',
    'data.learning.read',
    'data.learning.write',
    'data.finance.read',
    'data.subscriptions.read',
    'data.messaging.read',
    'data.messaging.write',
    'data.notifications.read',
    'data.notifications.write',
  ],
  apprenant: [
    'payments.dexpay.read',
    'payments.dexpay.write',
    'finance.self_service',
    'data.learning.read',
    'data.learning.write',
    'data.finance.read',
    'data.messaging.read',
    'data.messaging.write',
    'data.notifications.read',
    'data.notifications.write',
  ],
  parent: [
    'support.request',
    'data.learning.read',
    'data.messaging.read',
    'data.messaging.write',
    'data.notifications.read',
    'data.notifications.write',
  ],
  porteur: [
    'payments.dexpay.read',
    'payments.dexpay.write',
    'finance.self_service',
    'subscription.self_service',
    'data.projects.read',
    'data.projects.write',
    'data.finance.read',
    'data.subscriptions.read',
    'data.messaging.read',
    'data.messaging.write',
    'data.notifications.read',
    'data.notifications.write',
  ],
  partenaire: [
    'payments.dexpay.read',
    'payments.dexpay.write',
    'finance.self_service',
    'subscription.self_service',
    'data.projects.read',
    'data.projects.write',
    'data.finance.read',
    'data.subscriptions.read',
    'data.messaging.read',
    'data.messaging.write',
    'data.notifications.read',
    'data.notifications.write',
  ],
  operator: [
    'support.manage',
    'communications.manage',
    'data.marketplace.read',
    'data.marketplace.write',
    'data.admin.read',
  ],
  finance_admin: [
    'payments.dexpay.read',
    'payments.dexpay.write',
    'payments.admin.read',
    'payments.admin.write',
    'support.manage',
    'data.finance.read',
    'data.finance.write',
    'data.subscriptions.read',
    'data.subscriptions.write',
    'data.admin.read',
  ],
  mentor: [
    'data.projects.read',
    'data.learning.read',
    'data.messaging.read',
    'data.messaging.write',
    'data.notifications.read',
  ],
} as const;

export function getDefaultPermissionsForRole(role: string): readonly string[] {
  return RBAC_DEFAULT_ROLE_PERMISSIONS[role] ?? [];
}

export function getDefaultPermissionsForRoles(roles: Iterable<string>) {
  const effective = new Set<string>();
  for (const role of roles) {
    for (const permission of getDefaultPermissionsForRole(role)) {
      effective.add(permission);
    }
  }
  return effective;
}

export function isKnownApplicationRole(role: string): role is Role {
  return ['superadmin', 'admin', 'apprenant', 'formateur', 'prestataire', 'parent', 'porteur', 'partenaire', 'client'].includes(role);
}
