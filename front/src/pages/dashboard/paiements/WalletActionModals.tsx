import WavePaymentQr from '@/components/feature/WavePaymentQr';
import { formatAmount, type RechargeRequest } from './paymentPageModel';

interface RechargeWalletModalProps {
  amount: string;
  request: RechargeRequest | null;
  submitting: boolean;
  onAmountChange: (value: string) => void;
  onClose: () => void;
  onSubmit: () => void;
}

/** Two steps: the amount, then the Wave payment with the reference C2P uses to find it. */
export function RechargeWalletModal({
  amount,
  request,
  submitting,
  onAmountChange,
  onClose,
  onSubmit,
}: RechargeWalletModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="recharge-title"
        className="max-h-full w-full max-w-md overflow-y-auto rounded-xl bg-white p-6 shadow-xl"
      >
        <div className="mb-6 flex items-center justify-between">
          <h2 id="recharge-title" className="text-lg font-bold text-gray-900">
            {request ? 'Payez votre recharge avec Wave' : 'Recharger le portefeuille'}
          </h2>
          <button type="button" onClick={onClose} aria-label="Fermer" className="flex h-8 w-8 items-center justify-center text-gray-400 transition-colors hover:text-gray-600">
            <i className="ri-close-line text-xl" aria-hidden="true"></i>
          </button>
        </div>

        {request ? (
          <div className="space-y-4">
            <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-4 text-sm text-yellow-900">
              <p>Montant à payer : <strong>{formatAmount(request.amount, 'FCFA')}</strong></p>
              <p className="mt-1">Référence : <strong>{request.reference}</strong></p>
              <p className="mt-2">
                Payez exactement ce montant et gardez la référence. Votre solde augmentera quand C2P aura vérifié le paiement.
              </p>
            </div>
            <WavePaymentQr compact />
            <button type="button" onClick={onClose} className="w-full rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-700">
              Terminer
            </button>
          </div>
        ) : (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              onSubmit();
            }}
          >
            <label htmlFor="recharge-amount" className="mb-1 block text-sm font-medium text-gray-700">Montant (FCFA)</label>
            <input
              id="recharge-amount"
              type="number"
              min={1}
              step={1}
              required
              value={amount}
              onChange={(event) => onAmountChange(event.target.value)}
              placeholder="Ex: 25000"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-hidden"
            />
            <p className="mb-6 mt-2 text-sm text-gray-600">Le paiement se fait avec Wave à l’étape suivante.</p>
            <div className="flex space-x-3">
              <button type="button" onClick={onClose} className="flex-1 whitespace-nowrap rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50">
                Annuler
              </button>
              <button type="submit" disabled={submitting} className="flex-1 whitespace-nowrap rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-700 disabled:opacity-60">
                {submitting ? 'Envoi...' : 'Continuer'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

interface WithdrawWalletModalProps {
  amount: string;
  availableBalance: number;
  currency: string;
  onAmountChange: (value: string) => void;
  onClose: () => void;
  onSubmit: () => void;
}

export function WithdrawWalletModal({
  amount,
  availableBalance,
  currency,
  onAmountChange,
  onClose,
  onSubmit,
}: WithdrawWalletModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-lg font-bold text-gray-900">Retirer des fonds</h2>
          <button onClick={onClose} className="flex h-8 w-8 items-center justify-center text-gray-400 transition-colors hover:text-gray-600">
            <div className="flex h-5 w-5 items-center justify-center">
              <i className="ri-close-line text-xl"></i>
            </div>
          </button>
        </div>
        <p className="mb-4 text-sm text-gray-600">Solde disponible : {formatAmount(availableBalance, currency)}</p>
        <div className="mb-6 space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Montant (XAF)</label>
            <input
              type="number"
              value={amount}
              onChange={(event) => onAmountChange(event.target.value)}
              placeholder="Ex: 10000"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-hidden"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Moyen de retrait</label>
            <select className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-teal-500 focus:outline-hidden">
              <option>Orange Money</option>
              <option>Wave</option>
              <option>Carte Bancaire</option>
            </select>
          </div>
        </div>
        <div className="flex space-x-3">
          <button onClick={onClose} className="flex-1 whitespace-nowrap rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50">
            Annuler
          </button>
          <button onClick={onSubmit} className="flex-1 whitespace-nowrap rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-700">
            Retirer
          </button>
        </div>
      </div>
    </div>
  );
}
