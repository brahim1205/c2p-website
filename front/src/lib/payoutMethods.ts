export type SupportedPayoutMethod = 'bank' | 'paypal' | 'orange_money' | 'wave' | 'free_money' | 'mtn_money';

export const methodLabels: Record<SupportedPayoutMethod, string> = {
  bank: 'Virement bancaire',
  paypal: 'PayPal',
  orange_money: 'Orange Money',
  wave: 'Wave',
  free_money: 'Free Money',
  mtn_money: 'MTN Mobile Money',
};

export function getMethodLabel(method: string) {
  return methodLabels[method as SupportedPayoutMethod] ?? method;
}
