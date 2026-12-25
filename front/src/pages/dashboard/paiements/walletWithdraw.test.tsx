import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import AdminFinanceOperationsPanel from '@/pages/admin/payments/components/AdminFinanceOperationsPanel';
import { createPayoutAccount, createPayoutRequest } from '@/lib/paymentsApi';
import WithdrawWalletModal from './WithdrawWalletModal';

vi.mock('@/lib/paymentsApi', () => ({ createPayoutAccount: vi.fn(), createPayoutRequest: vi.fn() }));

const createAccount = vi.mocked(createPayoutAccount);
const createRequest = vi.mocked(createPayoutRequest);
const noop = () => undefined;
const props = { accounts: [], availableBalance: 20000, currency: 'XAF', holderName: 'Awa Ndiaye', onClose: noop, onRequested: noop };
const saved = { id: 'acc-1', user_id: 'u1', method: 'wave', account_name: 'Awa Ndiaye', account_identifier: '77 000 00 00', label: 'Mon Wave', is_default: true };
const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const send = () => fireEvent.click(screen.getByRole('button', { name: 'Envoyer la demande' }));

beforeEach(() => {
  createAccount.mockReset().mockResolvedValue({ account: { id: 'acc-new' } });
  createRequest.mockReset().mockResolvedValue({ request: { id: 'req-1' } });
});
afterEach(cleanup);

describe('demande de retrait', () => {
  it('enregistre le compte choisi puis envoie la demande', async () => {
    const onRequested = vi.fn();
    render(<WithdrawWalletModal {...props} onRequested={onRequested} />);
    fill('Montant (FCFA)', '5000');
    fireEvent.change(screen.getByLabelText('Moyen de retrait'), { target: { value: 'orange_money' } });
    fill('Numéro Orange Money', '77 123 45 67');
    send();
    await waitFor(() => expect(onRequested).toHaveBeenCalledWith(5000));
    expect(createAccount).toHaveBeenCalledWith(expect.objectContaining({ method: 'orange_money', account_identifier: '77 123 45 67', account_name: 'Awa Ndiaye', is_default: true }));
    expect(createRequest).toHaveBeenCalledWith({ amount: 5000, account_id: 'acc-new' });
  });

  it('réutilise un compte déjà enregistré', async () => {
    render(<WithdrawWalletModal {...props} accounts={[saved]} />);
    expect(screen.queryByLabelText('Numéro Wave')).toBeNull();
    fill('Montant (FCFA)', '1000');
    send();
    await waitFor(() => expect(createRequest).toHaveBeenCalledWith({ amount: 1000, account_id: 'acc-1' }));
    expect(createAccount).not.toHaveBeenCalled();
  });

  it('refuse un montant trop petit, trop grand, ou un numéro incomplet sans rien envoyer', () => {
    render(<WithdrawWalletModal {...props} />);
    const refuse = (amount: string, message: RegExp) => {
      fill('Montant (FCFA)', amount);
      send();
      expect(screen.getByRole('alert').textContent).toMatch(message);
    };
    refuse('999', /minimum/);
    refuse('20001', /dépasse/);
    fill('Numéro Wave', '77');
    refuse('5000', /Numéro Wave/);
    expect(createAccount).not.toHaveBeenCalled();
    expect(createRequest).not.toHaveBeenCalled();
  });

  it('montre l’erreur du serveur et ne recrée pas le compte au second essai', async () => {
    createRequest.mockRejectedValueOnce({ message: 'Service indisponible' });
    const onRequested = vi.fn();
    render(<WithdrawWalletModal {...props} onRequested={onRequested} />);
    fill('Montant (FCFA)', '5000');
    fill('Numéro Wave', '77 123 45 67');
    send();
    await screen.findByRole('alert');
    expect(onRequested).not.toHaveBeenCalled();
    send();
    await waitFor(() => expect(onRequested).toHaveBeenCalledWith(5000));
    expect(createAccount).toHaveBeenCalledOnce();
    expect(createRequest).toHaveBeenLastCalledWith({ amount: 5000, account_id: 'acc-new' });
  });
});

it('l’admin voit à qui et sur quel numéro envoyer l’argent', () => {
  const allow = () => true;
  const request = { id: 'r1', user: 'Awa Ndiaye', method: 'wave', account_name: 'Awa Ndiaye', account_identifier: '77 123 45 67', status: 'pending', amount: 5000 };
  render(
    <AdminFinanceOperationsPanel
      pendingEscrows={[]} pendingPayouts={[request]} activeSubscriptions={[]} onEscrowAction={noop} onPayoutAction={noop}
      canReleaseEscrow={allow} canRefundEscrow={allow} canApprovePayout={allow} canMarkPayoutPaid={allow} canRejectPayout={allow}
    />,
  );
  expect(screen.getByText('77 123 45 67')).toBeTruthy();
  expect(screen.getByText(/Wave :/)).toBeTruthy();
});
