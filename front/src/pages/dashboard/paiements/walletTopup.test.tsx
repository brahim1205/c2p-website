import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import AdminTransactionsTable from '@/pages/admin/payments/components/AdminTransactionsTable';
import { RechargeWalletModal } from './WalletActionModals';

afterEach(cleanup);

const noop = () => undefined;
const modal = { amount: '15000', request: null, submitting: false, onAmountChange: noop, onClose: noop, onSubmit: noop };

describe('recharge du portefeuille', () => {
  it('demande d’abord le montant, sans proposer de payer avant d’avoir une référence', () => {
    const onSubmit = vi.fn();
    render(<RechargeWalletModal {...modal} onSubmit={onSubmit} />);
    expect(screen.queryByText('Ouvrir Wave')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Continuer' }));
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it('donne ensuite la référence et annonce la vérification par C2P', () => {
    render(<RechargeWalletModal {...modal} request={{ amount: 15000, reference: 'C2P-ABC123' }} />);
    expect(screen.getByText('C2P-ABC123')).toBeTruthy();
    expect(screen.getByText(/quand C2P aura vérifié le paiement/)).toBeTruthy();
    expect(screen.getByText('Ouvrir Wave')).toBeTruthy();
  });

  it('empêche le double envoi', () => {
    render(<RechargeWalletModal {...modal} submitting />);
    expect(screen.getByRole('button', { name: 'Envoi...' }).hasAttribute('disabled')).toBe(true);
  });
});

describe('validation côté admin', () => {
  const row = {
    id: 'topup-1', user: 'Awa Client', type: 'deposit', amount: 15000, method: 'wave', status: 'pending' as const,
    date: '2026-12-24T10:00:00Z', reference: 'C2P-ABC123', operation_kind: 'wallet_topup_request',
  };
  const table = (transactions: Array<Omit<typeof row, 'status'> & { status: 'pending' | 'completed' | 'failed' }>, handlers = {}) => render(
    <AdminTransactionsTable
      activeTab="all" transactions={transactions} filteredTransactions={transactions} onTabChange={noop} renderStatusBadge={() => null}
      onOpenDetails={noop} onMarkCompleted={noop} onReject={noop} onRetry={noop} onRefund={noop} canRetry={() => false} canRefund={() => false}
      {...handlers}
    />,
  );

  it('présente les recharges en attente avec les deux décisions', () => {
    const onMarkCompleted = vi.fn();
    const onReject = vi.fn();
    table([row], { onMarkCompleted, onReject });
    fireEvent.click(screen.getAllByRole('button', { name: 'Confirmer Wave' })[0]!);
    fireEvent.click(screen.getByRole('button', { name: 'Paiement introuvable' }));
    expect(onMarkCompleted).toHaveBeenCalledWith(row);
    expect(onReject).toHaveBeenCalledWith(row);
  });

  it('ne propose plus de valider une recharge refusée ou déjà créditée', () => {
    table([{ ...row, status: 'failed' }, { ...row, id: 'topup-2', status: 'completed' }]);
    expect(screen.queryByText('Confirmer Wave')).toBeNull();
  });
});
