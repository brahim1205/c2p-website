import { type PayoutAccount, type PayoutRequest } from '@/lib/saasApi';
import type { SupportedPayoutMethod } from '@/lib/payoutMethods';

export { getMethodLabel, methodLabels, type SupportedPayoutMethod } from '@/lib/payoutMethods';

export interface CourseRevenue {
  id: string | number;
  title: string;
  revenue: number;
  students_count: number;
  current_price?: number;
}

export interface RevenueSnapshot {
  courses?: CourseRevenue[];
  accounts?: PayoutAccount[];
  requests?: PayoutRequest[];
  /** What the wallet lets the trainer withdraw now. */
  availableBalance?: number;
}

export const emptyAccountForm = {
  method: 'bank' as SupportedPayoutMethod,
  account_name: '',
  account_identifier: '',
  label: '',
  is_default: false,
};

export function buildRevenueTotals(courses: CourseRevenue[], requests: PayoutRequest[], availableBalance: number) {
  const grossRevenue = courses.reduce((sum, course) => sum + Number(course.revenue || 0), 0);
  const paidOut = requests.filter((item) => item.status === 'paid').reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const pending = requests
    .filter((item) => item.status === 'pending' || item.status === 'approved')
    .reduce((sum, item) => sum + Number(item.amount || 0), 0);

  return {
    grossRevenue,
    paidOut,
    pending,
    available: Math.max(availableBalance, 0),
  };
}

export function buildPayoutBreakdown(requests: PayoutRequest[]) {
  return {
    pending: requests.filter((item) => item.status === 'pending').length,
    approved: requests.filter((item) => item.status === 'approved').length,
    paid: requests.filter((item) => item.status === 'paid').length,
    rejected: requests.filter((item) => item.status === 'rejected').length,
  };
}
