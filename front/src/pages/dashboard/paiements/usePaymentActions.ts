import { getRequestErrorMessage } from '@/lib/requestErrors';
import { useState } from 'react';
import type { AuthUser } from '@/lib/roles';
import {
  createDexPayCheckout,
  createPayoutRequest,
  purchaseProviderVisibility,
  syncDexPayOrder,
  requestWalletTopup,
  withdrawWallet,
} from '@/lib/paymentsApi';
import {
  getPaymentLifecycleLabel,
  resolvePaymentLifecycleStatus,
} from '@/lib/paymentStatus';
import type {
  PayoutAccount,
  ProviderVisibilityProduct,
} from '@/lib/saasApi';
import type { DexPayCheckoutForm } from './DexPayCheckoutModal';
import type { RechargeRequest, Transaction } from './paymentPageModel';
type ToastFn = (title: string, message?: string) => void;
interface UsePaymentActionsParams {
  user: AuthUser | null;
  walletId: string | number | null;
  availableWalletBalance: number;
  monetizedRole: boolean;
  defaultPayoutAccount: PayoutAccount | null;
  dexPayAvailable: boolean;
  refreshPayments: () => Promise<void>;
  success: ToastFn;
  error: ToastFn;
}
const normalizeTransaction = (rawTransaction: unknown): Transaction => {
  const transaction = rawTransaction as Transaction;
  return {
    ...transaction,
    lifecycle_status: transaction.lifecycle_status ?? resolvePaymentLifecycleStatus(transaction),
  };
};
export function usePaymentActions({
  user,
  walletId,
  availableWalletBalance,
  monetizedRole,
  defaultPayoutAccount,
  dexPayAvailable,
  refreshPayments,
  success,
  error,
}: UsePaymentActionsParams) {
  const [showRechargeModal, setShowRechargeModal] = useState(false);
  const [showWithdrawModal, setShowWithdrawModal] = useState(false);
  const [rechargeAmount, setRechargeAmount] = useState('');
  const [rechargeRequest, setRechargeRequest] = useState<RechargeRequest | null>(null);
  const [rechargeSubmitting, setRechargeSubmitting] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [selectedTransaction, setSelectedTransaction] = useState<Transaction | null>(null);
  const [showDexPayModal, setShowDexPayModal] = useState(false);
  const [dexPaySubmitting, setDexPaySubmitting] = useState(false);
  const [syncingDexPay, setSyncingDexPay] = useState(false);
  const [purchasingVisibilityProductId, setPurchasingVisibilityProductId] = useState<string | null>(null);
  const [dexPayForm, setDexPayForm] = useState<DexPayCheckoutForm>({
    direction: 'onramp',
    fiatAmount: '',
    tokenAmount: '',
    asset: 'DUSD',
    chain: 'BSC',
    bankCode: '',
    accountName: user ? `${user.firstName} ${user.lastName}` : '',
    accountNumber: '',
    recipientWallet: '',
  });

  const closeRechargeModal = () => {
    setShowRechargeModal(false);
    setRechargeAmount('');
    setRechargeRequest(null);
  };
  const closeWithdrawModal = () => { setShowWithdrawModal(false); setWithdrawAmount(''); };
  const updateDexPayForm = (patch: Partial<DexPayCheckoutForm>) => setDexPayForm((current) => ({ ...current, ...patch }));

  const handleRecharge = () => {
    if (!walletId) {
      error('Portefeuille indisponible', 'Votre portefeuille C2P n’est pas encore prêt.');
      return;
    }
    const amount = parseInt(rechargeAmount.replace(/\s/g, ''), 10);
    if (Number.isNaN(amount) || amount <= 0) {
      error('Montant invalide', 'Veuillez entrer un montant valide.');
      return;
    }

    setRechargeSubmitting(true);
    void (async () => {
      try {
        const { reference } = await requestWalletTopup(amount);
        setRechargeRequest({ amount, reference });
        await refreshPayments();
      } catch (requestError) {
        error('Erreur', getRequestErrorMessage(requestError, 'La demande de recharge n’a pas pu être enregistrée.'));
      } finally {
        setRechargeSubmitting(false);
      }
    })();
  };

  const handleWithdraw = () => {
    if (!walletId) {
      error('Portefeuille indisponible', 'Votre portefeuille C2P n’est pas encore prêt.');
      return;
    }
    const amount = parseInt(withdrawAmount.replace(/\s/g, ''), 10);
    if (Number.isNaN(amount) || amount <= 0) {
      error('Montant invalide', 'Veuillez entrer un montant valide.');
      return;
    }
    if (amount > availableWalletBalance) {
      error('Solde insuffisant', 'Le montant demandé dépasse votre solde disponible.');
      return;
    }
    if (monetizedRole) {
      if (!defaultPayoutAccount) {
        error('Compte de retrait manquant', 'Ajoutez d’abord un compte de retrait pour recevoir vos virements C2P.');
        return;
      }

      void (async () => {
        try {
          await createPayoutRequest({
            amount,
            account_id: defaultPayoutAccount.id,
            note: 'Demande initiée depuis le dashboard',
          });
          await refreshPayments();
          success('Demande envoyée', 'C2P a bien reçu votre demande de retrait.');
          closeWithdrawModal();
        } catch (requestError) {
          error('Erreur', getRequestErrorMessage(requestError, 'La demande de retrait n’a pas pu être enregistrée.'));
        }
      })();
      return;
    }

    void (async () => {
      try {
        await withdrawWallet({
          amount,
          method: 'wallet',
          description: 'Retrait portefeuille C2P',
        });
        await refreshPayments();
        success('Retrait effectué', `${amount.toLocaleString('fr-FR')} XAF ont été retirés de votre portefeuille.`);
        closeWithdrawModal();
      } catch (requestError) {
        error('Erreur', getRequestErrorMessage(requestError, 'Le retrait n’a pas pu être enregistré.'));
      }
    })();
  };

  const handleStartDexPayCheckout = async () => {
    if (!dexPayAvailable) {
      error('DexPay indisponible', 'Le provider DexPay n’est pas encore configure.');
      return;
    }
    setDexPaySubmitting(true);
    try {
      const result = await createDexPayCheckout({
        direction: dexPayForm.direction,
        fiatAmount: dexPayForm.fiatAmount ? Number(dexPayForm.fiatAmount) : undefined,
        tokenAmount: dexPayForm.tokenAmount ? Number(dexPayForm.tokenAmount) : undefined,
        asset: dexPayForm.asset,
        chain: dexPayForm.chain,
        bankCode: dexPayForm.bankCode || undefined,
        accountName: dexPayForm.accountName || undefined,
        accountNumber: dexPayForm.accountNumber || undefined,
        recipientWallet: dexPayForm.recipientWallet || undefined,
      });
      const transaction = normalizeTransaction(result.transaction);
      setSelectedTransaction(transaction);
      await refreshPayments();
      setShowDexPayModal(false);
      success(
        'Opération DexPay créée',
        transaction.payment_account
          ? 'Les instructions de paiement bancaire sont disponibles dans le détail.'
          : 'L’adresse de dépôt DexPay est disponible dans le détail.',
      );
    } catch (requestError) {
      error('DexPay indisponible', getRequestErrorMessage(requestError, 'Impossible de démarrer l’opération DexPay.'));
    } finally {
      setDexPaySubmitting(false);
    }
  };

  const syncDexPayTransaction = async (transactionRow: Transaction) => {
    setSyncingDexPay(true);
    try {
      const orderId = transactionRow.provider_order_id || transactionRow.reference;
      const result = await syncDexPayOrder(orderId, transactionRow.id);
      const transaction = normalizeTransaction(result.transaction);
      setSelectedTransaction(transaction);
      await refreshPayments();
      success('Statut synchronise', `Cycle de paiement: ${getPaymentLifecycleLabel(resolvePaymentLifecycleStatus(transaction))}.`);
    } catch (requestError) {
      error('Synchronisation impossible', getRequestErrorMessage(requestError, 'Impossible de synchroniser la transaction DexPay.'));
    } finally {
      setSyncingDexPay(false);
    }
  };

  const handleSyncDexPay = async () => {
    if (!selectedTransaction?.provider_order_id && !selectedTransaction?.reference) return;
    await syncDexPayTransaction(selectedTransaction);
  };

  const handleSyncDexPayTransaction = async (transactionRow: Transaction) => {
    setSelectedTransaction(transactionRow);
    await syncDexPayTransaction(transactionRow);
  };

  const handlePurchaseVisibilityProduct = async (product: ProviderVisibilityProduct) => {
    if (user?.role !== 'prestataire') return;
    setPurchasingVisibilityProductId(product.id);
    try {
      const result = await purchaseProviderVisibility({ product_id: product.id, payment_method: 'wallet' });
      await refreshPayments();
      success(
        'Billet activé',
        `${product.name} est actif${result.pass?.code ? ` avec le code ${result.pass.code}` : ''}. Paiement par solde C2P.`,
      );
    } catch (requestError) {
      error('Achat impossible', getRequestErrorMessage(requestError, 'Impossible d’acheter ce billet SenPresta.'));
    } finally {
      setPurchasingVisibilityProductId(null);
    }
  };

  return {
    closeRechargeModal,
    closeWithdrawModal,
    dexPayForm,
    dexPaySubmitting,
    handlePurchaseVisibilityProduct,
    handleRecharge,
    handleStartDexPayCheckout,
    handleSyncDexPay,
    handleSyncDexPayTransaction,
    handleWithdraw,
    purchasingVisibilityProductId,
    rechargeAmount,
    rechargeRequest,
    rechargeSubmitting,
    selectedTransaction,
    setRechargeAmount,
    setSelectedTransaction,
    setShowDexPayModal,
    setShowRechargeModal,
    setShowWithdrawModal,
    setWithdrawAmount,
    showDexPayModal,
    showRechargeModal,
    showWithdrawModal,
    syncingDexPay,
    updateDexPayForm,
    withdrawAmount,
  };
}
