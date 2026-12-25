import { listUsers } from '../auth/auth.store.js';
import { createAppNotificationRow } from '../notifications/notification-payloads.js';

/** One in-app notification per active administrator. */
export function buildAdminNotifications(input: {
  title: string;
  message: string;
  type: string;
  link: string;
  metadata: Record<string, unknown>;
}) {
  return listUsers()
    .filter((candidate) => (candidate.role === 'admin' || candidate.role === 'superadmin') && candidate.status === 'active')
    .map((admin) => createAppNotificationRow({
      userId: admin.id,
      title: input.title,
      message: input.message,
      type: input.type,
      link: input.link,
      metadata: input.metadata,
    }));
}
