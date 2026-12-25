import { useState, type FormEvent } from 'react';
import { createPayoutAccount, createPayoutRequest } from '@/lib/paymentsApi';
import { getMethodLabel, type SupportedPayoutMethod } from '@/lib/payoutMethods';
import { getRequestErrorMessage } from '@/lib/requestErrors';
import type { PayoutAccount } from '@/lib/saasApi';
import { formatAmount } from './paymentPageModel';

const MIN_WITHDRAWAL = 1000;
const NEW_ACCOUNT = 'new';

const METHODS: Array<{ id: SupportedPayoutMethod; identifierLabel: string }> = [
  { id: 'wave', identifierLabel: 'Numéro Wave' },
  { id: 'orange_money', identifierLabel: 'Numéro Orange Money' },
  { id: 'free_money', identifierLabel: 'Numéro Free Money' },
  { id: 'bank', identifierLabel: 'IBAN ou numéro de compte' },
];

interface WithdrawWalletModalProps {
  accounts: PayoutAccount[];
  availableBalance: number;
  currency: string;
  holderName: string;
  onClose: () => void;
  onRequested: (amount: number) => void;
}

const fieldClass = 'w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-teal-500 focus:outline-hidden';

/** Sends a withdrawal request: C2P pays it by hand, then the wallet is debited. */
export default function WithdrawWalletModal({
  accounts,
  availableBalance,
  currency,
  holderName,
  onClose,
  onRequested,
}: WithdrawWalletModalProps) {
  // Kept when the request itself fails, so that retrying does not save the same account twice.
  const [savedAccount, setSavedAccount] = useState<{ id: string; label: string } | null>(null);
  const usableAccounts = accounts.filter((account) => account.status !== 'archived');
  const choices = savedAccount && !usableAccounts.some((account) => String(account.id) === savedAccount.id)
    ? [...usableAccounts, savedAccount]
    : usableAccounts;
  const preferred = usableAccounts.find((account) => account.is_default) ?? usableAccounts[0];
  const [amount, setAmount] = useState('');
  const [accountId, setAccountId] = useState(preferred ? String(preferred.id) : NEW_ACCOUNT);
  const [method, setMethod] = useState<SupportedPayoutMethod>('wave');
  const [identifier, setIdentifier] = useState('');
  const [name, setName] = useState(holderName);
  const [problem, setProblem] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const selectedMethod = METHODS.find((entry) => entry.id === method) ?? METHODS[0]!;

  const validate = (value: number) => {
    if (!Number.isInteger(value) || value < MIN_WITHDRAWAL) return 'Le montant minimum est de 1 000 FCFA.';
    if (value > availableBalance) return 'Ce montant dépasse votre solde disponible.';
    if (accountId === NEW_ACCOUNT) {
      if (!name.trim()) return 'Indiquez le nom du bénéficiaire.';
      const digits = identifier.replace(/\D/g, '');
      if (method === 'bank' ? !identifier.trim() : digits.length < 9) return `Vérifiez le champ « ${selectedMethod.identifierLabel} ».`;
    }
    return '';
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const value = Number(amount);
    const invalid = validate(value);
    setProblem(invalid);
    if (invalid) return;

    setSubmitting(true);
    try {
      let targetId = accountId;
      if (targetId === NEW_ACCOUNT) {
        const label = `${getMethodLabel(method)} ${identifier.trim()}`;
        const { account } = await createPayoutAccount({
          method,
          account_name: name.trim(),
          account_identifier: identifier.trim(),
          label,
          is_default: usableAccounts.length === 0,
        });
        targetId = String(account.id);
        setSavedAccount({ id: targetId, label });
        setAccountId(targetId);
      }
      await createPayoutRequest({ amount: value, account_id: targetId });
      onRequested(value);
    } catch (requestError) {
      setProblem(getRequestErrorMessage(requestError, 'La demande de retrait n’a pas pu être enregistrée.'));
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="withdraw-title"
        className="max-h-full w-full max-w-md overflow-y-auto rounded-xl bg-white p-6 shadow-xl"
      >
        <div className="mb-6 flex items-center justify-between">
          <h2 id="withdraw-title" className="text-lg font-bold text-gray-900">Demander un retrait</h2>
          <button type="button" onClick={onClose} aria-label="Fermer" className="flex h-8 w-8 items-center justify-center text-gray-400 transition-colors hover:text-gray-600">
            <i className="ri-close-line text-xl" aria-hidden="true"></i>
          </button>
        </div>
        <p className="mb-4 text-sm text-gray-600">Solde disponible : {formatAmount(availableBalance, currency)}</p>

        <form noValidate onSubmit={(event) => void submit(event)} className="space-y-4">
          <div>
            <label htmlFor="withdraw-amount" className="mb-1 block text-sm font-medium text-gray-700">Montant (FCFA)</label>
            <input id="withdraw-amount" type="number" inputMode="numeric" min={MIN_WITHDRAWAL} value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="Ex: 10000" className={fieldClass} />
          </div>

          {choices.length > 0 ? (
            <div>
              <label htmlFor="withdraw-account" className="mb-1 block text-sm font-medium text-gray-700">Recevoir sur</label>
              <select id="withdraw-account" value={accountId} onChange={(event) => setAccountId(event.target.value)} className={fieldClass}>
                {choices.map((account) => (
                  <option key={account.id} value={String(account.id)}>{account.label}</option>
                ))}
                <option value={NEW_ACCOUNT}>Un autre compte</option>
              </select>
            </div>
          ) : null}

          {accountId === NEW_ACCOUNT ? (
            <>
              <div>
                <label htmlFor="withdraw-method" className="mb-1 block text-sm font-medium text-gray-700">Moyen de retrait</label>
                <select id="withdraw-method" value={method} onChange={(event) => setMethod(event.target.value as SupportedPayoutMethod)} className={fieldClass}>
                  {METHODS.map((entry) => <option key={entry.id} value={entry.id}>{getMethodLabel(entry.id)}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="withdraw-identifier" className="mb-1 block text-sm font-medium text-gray-700">{selectedMethod.identifierLabel}</label>
                <input id="withdraw-identifier" type={method === 'bank' ? 'text' : 'tel'} maxLength={100} value={identifier} onChange={(event) => setIdentifier(event.target.value)} placeholder={method === 'bank' ? undefined : 'Ex: 77 123 45 67'} className={fieldClass} />
              </div>
              <div>
                <label htmlFor="withdraw-name" className="mb-1 block text-sm font-medium text-gray-700">Nom du bénéficiaire</label>
                <input id="withdraw-name" type="text" autoComplete="name" maxLength={120} value={name} onChange={(event) => setName(event.target.value)} className={fieldClass} />
              </div>
            </>
          ) : null}

          <p className="text-sm text-gray-600">
            C2P vérifie la demande puis vous envoie l’argent. En attendant, ce montant est réservé et ne peut plus être dépensé.
          </p>
          {problem ? <p role="alert" className="text-sm text-red-700">{problem}</p> : null}

          <div className="flex space-x-3">
            <button type="button" onClick={onClose} className="flex-1 whitespace-nowrap rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50">
              Annuler
            </button>
            <button type="submit" disabled={submitting} className="flex-1 whitespace-nowrap rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-700 disabled:opacity-60">
              {submitting ? 'Envoi...' : 'Envoyer la demande'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
