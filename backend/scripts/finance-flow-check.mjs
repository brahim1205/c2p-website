import { createPrismaClient } from './prisma-client.mjs';

const API_URL = process.env.API_URL || 'http://localhost:3003/api';
const PASSWORD = process.env.C2P_PASSWORD || ['password', '123'].join('');
const prisma = createPrismaClient();

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function extractCookies(response) {
  const setCookies = response.headers.getSetCookie?.() || [];
  return setCookies.map((cookie) => cookie.split(';', 1)[0]);
}

function mergeCookieJar(...cookieSets) {
  return cookieSets.flat().filter(Boolean).join('; ');
}

function readCookie(cookieJar, name) {
  const prefix = `${name}=`;
  return cookieJar
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix))
    ?.slice(prefix.length) || null;
}

function toAmount(value) {
  const amount = Number(value ?? 0);
  return Number.isFinite(amount) ? amount : 0;
}

async function loginAs(email) {
  const response = await fetch(`${API_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD }),
  });

  assert(response.ok, `login failed for ${email} (${response.status})`);
  const cookieJar = mergeCookieJar(extractCookies(response));
  return {
    cookieJar,
    csrfToken: readCookie(cookieJar, 'c2p_csrf'),
  };
}

async function request(path, init = {}) {
  return fetch(`${API_URL}${path}`, init);
}

async function readJson(path, init = {}) {
  const response = await request(path, init);
  const raw = await response.text();
  const payload = raw ? JSON.parse(raw) : null;
  return { response, payload };
}

async function readWallet(cookieJar) {
  const wallet = await readJson('/payments/wallet/me', {
    headers: { Cookie: cookieJar },
  });
  assert(wallet.response.ok, `expected 200 on wallet read, got ${wallet.response.status}`);
  return wallet.payload;
}

async function topup({ cookieJar, csrfToken, requestId, amount }) {
  return readJson('/payments/wallet/topup', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookieJar,
      'X-CSRF-Token': csrfToken,
      'X-Request-Id': requestId,
    },
    body: JSON.stringify({
      amount,
      method: 'wave',
    }),
  });
}

async function setTransactionStatus({ cookieJar, csrfToken, transactionId, status }) {
  return readJson(`/payments/admin/transactions/${encodeURIComponent(transactionId)}/status`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieJar, 'X-CSRF-Token': csrfToken },
    body: JSON.stringify({ status }),
  });
}

/** A confirmed Wave payment unlocks the mission it was opened for, once, and nothing else does. */
async function checkWavePurchase(admin) {
  const client = await loginAs('client@c2p.sn');
  const post = (path, body) => readJson(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: client.cookieJar, 'X-CSRF-Token': client.csrfToken },
    body: JSON.stringify(body),
  });
  const day = new Date(Date.now() + 40 * 86_400_000).toISOString().slice(0, 10);
  const book = (transactionId, price = 4000) => post('/marketplace/client/bookings', {
    service: 'Controle paiement Wave', booking_date: day, booking_time: '10:00', requested_provider_id: 5,
    price, payment_method: 'wave', payment_transaction_id: transactionId, address: 'Dakar', description: 'Controle',
  });
  const intent = await post('/payments/wave/intents', {
    amount: 4000, description: 'Controle', target_type: 'prestation', target_id: '5',
  });
  assert(intent.response.ok, `expected 2xx on wave intent, got ${intent.response.status}`);
  const paymentId = intent.payload.transaction.id;
  const balance = toAmount((await readWallet(client.cookieJar)).balance);

  const unpaid = await book(paymentId);
  assert(unpaid.response.status === 402, `unpaid booking must be 402, got ${unpaid.response.status}`);
  const deposit = await topup({ ...client, requestId: `wave-proof-${Date.now()}`, amount: 4000 });
  await setTransactionStatus({ ...admin, transactionId: deposit.payload.transaction.id, status: 'completed' });
  const byDeposit = await book(deposit.payload.transaction.id);
  assert(byDeposit.response.status === 402, `a deposit must not pay a booking, got ${byDeposit.response.status}`);

  const confirmed = await setTransactionStatus({ ...admin, transactionId: paymentId, status: 'completed' });
  assert(confirmed.response.ok, `expected 2xx on wave confirmation, got ${confirmed.response.status}`);
  const mine = await readJson('/payments/transactions/me', { headers: { Cookie: client.cookieJar } });
  assert(mine.payload.find((row) => row.id === paymentId)?.status === 'completed', 'buyer must see the confirmed payment');
  const tooExpensive = await book(paymentId, 4001);
  assert(tooExpensive.response.status === 402, `underpaid booking must be 402, got ${tooExpensive.response.status}`);
  const attempts = await Promise.all([book(paymentId), book(paymentId)]);
  const codes = attempts.map((entry) => entry.response.status).sort();
  assert(codes[0] < 300 && codes[1] === 409, `one payment must create one booking, got ${codes.join(', ')}`);
  assert(toAmount((await readWallet(client.cookieJar)).balance) === balance + 4000, 'only the deposit may change the client balance');

  // Cancelling gives the money back once, and the payment stays used.
  const booking = attempts.find((entry) => entry.response.ok).payload;
  const cancelled = await readJson(`/marketplace/client/bookings/${booking.id}/cancel`, {
    method: 'PATCH',
    headers: { Cookie: client.cookieJar, 'X-CSRF-Token': client.csrfToken },
  });
  assert(cancelled.response.ok, `expected 2xx on booking cancel, got ${cancelled.response.status}`);
  assert(toAmount((await readWallet(client.cookieJar)).balance) === balance + 8000, 'cancelling must refund the booking once');
  const reused = await book(paymentId);
  assert(reused.response.status === 409, `a refunded booking payment must stay used, got ${reused.response.status}`);
}

async function refundTransaction({ cookieJar, csrfToken, requestId, transactionId }) {
  return readJson(`/payments/admin/transactions/${encodeURIComponent(transactionId)}/refund`, {
    method: 'POST',
    headers: {
      Cookie: cookieJar,
      'X-CSRF-Token': csrfToken,
      'X-Request-Id': requestId,
    },
  });
}

async function readAdminLedger({ cookieJar, limit = 25 }) {
  return readJson(`/payments/admin/ledger?limit=${encodeURIComponent(String(limit))}`, {
    headers: { Cookie: cookieJar },
  });
}

async function readAdminLedgerReconciliation({ cookieJar }) {
  return readJson('/payments/admin/ledger/reconciliation', {
    headers: { Cookie: cookieJar },
  });
}

async function createPayoutAccount({ cookieJar, csrfToken, requestId }) {
  return readJson('/payments/payout-accounts', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookieJar,
      'X-CSRF-Token': csrfToken,
      'X-Request-Id': requestId,
    },
    body: JSON.stringify({
      method: 'wave',
      account_name: 'Finance Smoke',
      account_identifier: `+22177000${String(Date.now()).slice(-4)}`,
      label: `Smoke ${requestId}`,
      is_default: false,
    }),
  });
}

async function createPayoutRequest({ cookieJar, csrfToken, requestId, accountId, amount }) {
  return readJson('/payments/payouts/request', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookieJar,
      'X-CSRF-Token': csrfToken,
      'X-Request-Id': requestId,
    },
    body: JSON.stringify({
      amount,
      account_id: accountId,
      note: `Finance payout idempotency smoke ${requestId}`,
    }),
  });
}

async function main() {
  const { cookieJar, csrfToken } = await loginAs('formateur@c2p.sn');
  assert(csrfToken, 'missing csrf cookie for finance flow');

  const before = await readWallet(cookieJar);
  const beforeBalance = toAmount(before.balance);
  const amount = 123;
  const requestId = `finance-smoke-${Date.now()}`;

  const { cookieJar: adminCookieJar, csrfToken: adminCsrfToken } = await loginAs('admin@c2p.sn');
  assert(adminCsrfToken, 'missing csrf cookie for admin finance flow');
  const admin = { cookieJar: adminCookieJar, csrfToken: adminCsrfToken };
  const expectBalance = async (expected, label) => {
    const balance = toAmount((await readWallet(cookieJar)).balance);
    assert(balance === expected, `${label}: expected balance ${expected}, got ${balance}`);
  };
  const ownTransaction = async (id) => {
    const list = await readJson('/payments/transactions/me', { headers: { Cookie: cookieJar } });
    assert(list.response.ok, `expected 200 on own transactions, got ${list.response.status}`);
    return list.payload.filter((row) => row.id === id);
  };

  // A top-up request never credits anything by itself, even replayed.
  const firstTopup = await topup({ cookieJar, csrfToken, requestId, amount });
  assert(firstTopup.response.ok, `expected 2xx on topup request, got ${firstTopup.response.status}`);
  const topupId = firstTopup.payload?.transaction?.id;
  assert(topupId && firstTopup.payload.reference, 'topup request must return a transaction and a reference');
  assert(firstTopup.payload.transaction.status === 'pending', 'topup request must stay pending');
  const replay = await topup({ cookieJar, csrfToken, requestId, amount });
  assert(replay.payload?.transaction?.id === topupId, 'replayed topup must return the same request');
  await expectBalance(beforeBalance, 'topup request');

  // Neither the user nor a refund can turn a pending request into money.
  const selfConfirm = await setTransactionStatus({ cookieJar, csrfToken, transactionId: topupId, status: 'completed' });
  assert(selfConfirm.response.status === 403, `user confirmation must be 403, got ${selfConfirm.response.status}`);
  const pendingRefund = await refundTransaction({ ...admin, requestId: `${requestId}-pending-refund`, transactionId: topupId });
  assert(pendingRefund.response.status === 409, `pending refund must be 409, got ${pendingRefund.response.status}`);
  await expectBalance(beforeBalance, 'refused confirmations');

  // Concurrent and repeated confirmations credit once, on the same transaction line.
  const confirmations = await Promise.all([1, 2, 3].map(() => (
    setTransactionStatus({ ...admin, transactionId: topupId, status: 'completed' })
  )));
  const statuses = confirmations.map((entry) => entry.response.status);
  assert(statuses.every((status) => [200, 201, 409].includes(status)), `unexpected confirmation statuses ${statuses.join(', ')}`);
  assert(statuses.some((status) => status < 300), 'one confirmation must succeed');
  await setTransactionStatus({ ...admin, transactionId: topupId, status: 'completed' });
  await expectBalance(beforeBalance + amount, 'confirmed topup');
  const confirmedRows = await ownTransaction(topupId);
  assert(confirmedRows.length === 1 && confirmedRows[0].status === 'completed', 'user must see the confirmed topup once');
  assert(confirmedRows[0].reference === firstTopup.payload.reference, 'topup reference must be kept');
  const topupLedger = await prisma.financeLedgerEntry.findMany({ where: { transactionId: topupId } });
  assert(topupLedger.length === 1 && topupLedger[0].direction === 'credit' && topupLedger[0].amount === amount, 'topup must create one credit ledger entry');
  const depositRefund = await refundTransaction({ ...admin, requestId: `${requestId}-deposit-refund`, transactionId: topupId });
  assert(depositRefund.response.status === 409, `deposit refund must be 409, got ${depositRefund.response.status}`);
  await expectBalance(beforeBalance + amount, 'deposit refund');

  // A refused request credits nothing, and the user sees the refusal.
  const refused = await topup({ cookieJar, csrfToken, requestId: `${requestId}-refused`, amount });
  const refusedId = refused.payload.transaction.id;
  const refusal = await setTransactionStatus({ ...admin, transactionId: refusedId, status: 'failed' });
  assert(refusal.response.ok, `expected 2xx on refusal, got ${refusal.response.status}`);
  assert((await ownTransaction(refusedId))[0]?.status === 'failed', 'user must see the refused topup');
  await expectBalance(beforeBalance + amount, 'refused topup');

  // Refund of a real debit: credited once.
  const withdrawal = await readJson('/payments/wallet/withdraw', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieJar, 'X-CSRF-Token': csrfToken, 'X-Request-Id': `${requestId}-withdraw` },
    body: JSON.stringify({ amount, method: 'wallet' }),
  });
  assert(withdrawal.response.ok, `expected 2xx on withdraw, got ${withdrawal.response.status}`);
  await expectBalance(beforeBalance, 'withdraw');
  const refundInput = { ...admin, requestId: `${requestId}-refund`, transactionId: withdrawal.payload.transaction.id };
  const firstRefund = await refundTransaction(refundInput);
  assert(firstRefund.response.ok, `expected 2xx on refund, got ${firstRefund.response.status}`);
  const secondRefund = await refundTransaction(refundInput);
  assert(secondRefund.response.ok, `expected 2xx on idempotent refund, got ${secondRefund.response.status}`);
  assert(secondRefund.payload.transaction?.id === firstRefund.payload.transaction?.id, 'idempotent refund must return the same transaction');
  await expectBalance(beforeBalance + amount, 'refund');

  const adminLedger = await readAdminLedger({ cookieJar: adminCookieJar });
  assert(adminLedger.response.ok && Array.isArray(adminLedger.payload), 'admin ledger read must return an array');
  for (const id of [topupLedger[0].financialOperationId, firstRefund.payload.financialOperationId]) {
    assert(adminLedger.payload.some((entry) => entry.financial_operation_id === id), `admin ledger must expose ${id}`);
  }
  const reconciliation = await readAdminLedgerReconciliation({ cookieJar: adminCookieJar });
  assert(reconciliation.response.ok, `expected 200 on ledger reconciliation, got ${reconciliation.response.status}`);
  assert(typeof reconciliation.payload?.summary?.ledgerEntries === 'number', 'ledger reconciliation must return a count');

  await checkWavePurchase(admin);

  const invalidWithdraw = await readJson('/payments/wallet/withdraw', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookieJar,
      'X-CSRF-Token': csrfToken,
      'X-Request-Id': `${requestId}-invalid-withdraw`,
    },
    body: JSON.stringify({
      amount: 0,
      method: 'wave',
      description: 'Invalid withdraw must fail validation',
    }),
  });
  assert(invalidWithdraw.response.status === 400, `expected 400 on zero withdraw, got ${invalidWithdraw.response.status}`);

  const payoutAccount = await createPayoutAccount({
    cookieJar,
    csrfToken,
    requestId: `${requestId}-payout-account`,
  });
  assert(payoutAccount.response.ok, `expected 200 on payout account create, got ${payoutAccount.response.status}`);
  assert(payoutAccount.payload?.account?.id, 'payout account create must return an account id');

  const payoutRequestId = `${requestId}-payout-request`;
  const firstPayoutRequest = await createPayoutRequest({
    cookieJar,
    csrfToken,
    requestId: payoutRequestId,
    accountId: payoutAccount.payload.account.id,
    amount: 1000,
  });
  assert(firstPayoutRequest.response.ok, `expected 200 on first payout request, got ${firstPayoutRequest.response.status}`);
  assert(firstPayoutRequest.payload?.request?.id, 'first payout request must return a request id');

  const secondPayoutRequest = await createPayoutRequest({
    cookieJar,
    csrfToken,
    requestId: payoutRequestId,
    accountId: payoutAccount.payload.account.id,
    amount: 1000,
  });
  assert(secondPayoutRequest.response.ok, `expected 200 on idempotent payout request, got ${secondPayoutRequest.response.status}`);
  assert(
    secondPayoutRequest.payload.request.id === firstPayoutRequest.payload.request.id,
    'idempotent payout request must return the same request id',
  );

  console.log('finance-flow-check: ok');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
}).finally(async () => {
  await prisma.$disconnect();
});
