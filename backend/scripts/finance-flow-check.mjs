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

async function readAdminLedger({ cookieJar, limit = 50 }) {
  return readJson(`/payments/admin/ledger?limit=${encodeURIComponent(String(limit))}`, {
    headers: { Cookie: cookieJar },
  });
}

async function readAdminLedgerReconciliation({ cookieJar }) {
  return readJson('/payments/admin/ledger/reconciliation', {
    headers: { Cookie: cookieJar },
  });
}

/** A withdrawal reserves the money, and only the admin's "paid" decision takes it out of the wallet. */
async function checkWithdrawal(admin, email) {
  const user = await loginAs(email);
  const stamp = Date.now();
  const post = (session, path, body, requestId = `withdraw-${stamp}-${Math.random()}`) => readJson(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: session.cookieJar, 'X-CSRF-Token': session.csrfToken, 'X-Request-Id': requestId },
    body: JSON.stringify(body),
  });
  const decide = (id, status) => post(admin, `/payments/admin/payouts/${encodeURIComponent(id)}/status`, { status });
  const funds = async () => {
    const wallet = await readWallet(user.cookieJar);
    return { balance: toAmount(wallet.balance), available: toAmount(wallet.available_balance), pending: toAmount(wallet.pending_payout_amount) };
  };
  const expectFunds = async (expected, label) => {
    const actual = await funds();
    assert(JSON.stringify(actual) === JSON.stringify(expected), `${email} ${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  };

  const direct = await post(user, '/payments/wallet/withdraw', { amount: 1000, method: 'wallet' });
  assert(direct.response.status === 404, `direct wallet debit must be closed, got ${direct.response.status}`);

  const deposit = await topup({ ...user, requestId: `withdraw-fund-${email}-${stamp}`, amount: 3000 });
  await setTransactionStatus({ ...admin, transactionId: deposit.payload.transaction.id, status: 'completed' });

  const account = await post(user, '/payments/payout-accounts', {
    method: 'wave', account_name: 'Controle Retrait', account_identifier: '+221770001122', label: `Controle ${stamp}`, is_default: false,
  });
  assert(account.response.ok && account.payload?.account?.id, `${email}: expected a payout account, got ${account.response.status}`);
  const ask = (amount, requestId) => post(user, '/payments/payouts/request', { amount, account_id: account.payload.account.id }, requestId);

  const start = await funds();
  assert((await ask(999)).response.status === 400, 'a withdrawal under 1000 must be refused');
  assert((await ask(start.available + 1)).response.status === 400, 'a withdrawal above the available balance must be refused');

  // The whole available balance is reserved once, even when the request is replayed.
  const requestId = `withdraw-${email}-${stamp}`;
  const first = await ask(start.available, requestId);
  assert(first.response.ok, `${email}: expected 2xx on withdrawal request, got ${first.response.status}`);
  const replay = await ask(start.available, requestId);
  assert(replay.payload?.request?.id === first.payload.request.id, 'replayed withdrawal must return the same request');
  const reserved = { balance: start.balance, available: 0, pending: start.pending + start.available };
  await expectFunds(reserved, 'after the request');
  assert((await ask(1000)).response.status === 400, 'reserved money must not be withdrawn twice');
  if (email === 'client@c2p.sn') {
    const booking = await post(user, '/marketplace/client/bookings', {
      service: 'Controle retrait', booking_date: new Date(stamp + 41 * 86_400_000).toISOString().slice(0, 10), booking_time: '10:00',
      requested_provider_id: 5, price: 1000, payment_method: 'wallet', address: 'Dakar', description: 'Controle',
    });
    assert(booking.response.status === 402, `reserved money must not pay a booking, got ${booking.response.status}`);
  }
  const selfApproved = await post(user, `/payments/admin/payouts/${first.payload.request.id}/status`, { status: 'paid' });
  assert(selfApproved.response.status === 403, `a user must not settle a withdrawal, got ${selfApproved.response.status}`);

  assert((await decide(first.payload.request.id, 'rejected')).response.ok, 'admin must be able to refuse a withdrawal');
  await expectFunds(start, 'after the refusal');

  const second = await ask(start.available);
  assert(second.response.ok, `expected 2xx on the second withdrawal request, got ${second.response.status}`);
  assert((await decide(second.payload.request.id, 'approved')).response.ok, 'admin must be able to approve a withdrawal');
  await expectFunds(reserved, 'after the approval');
  const paid = await decide(second.payload.request.id, 'paid');
  assert(paid.response.ok, `${email}: expected 2xx when paying a withdrawal, got ${paid.response.status}`);
  await expectFunds({ balance: start.balance - start.available, available: 0, pending: start.pending }, 'after the payment');
  await decide(second.payload.request.id, 'paid');
  await expectFunds({ balance: start.balance - start.available, available: 0, pending: start.pending }, 'after a second payment click');

  const mine = await readJson('/payments/transactions/me', { headers: { Cookie: user.cookieJar } });
  const debits = mine.payload.filter((row) => row.type === 'withdrawal' && row.financial_operation_id === paid.payload.request.financial_operation_id);
  assert(debits.length === 1 && debits[0].amount === start.available, `${email}: a paid withdrawal must create one debit, got ${debits.length}`);

  // Refund of a real debit (the transfer bounced): credited once.
  const refundInput = { ...admin, requestId: `withdraw-refund-${email}-${stamp}`, transactionId: debits[0].id };
  const firstRefund = await refundTransaction(refundInput);
  assert(firstRefund.response.ok, `expected 2xx on refund, got ${firstRefund.response.status}`);
  const secondRefund = await refundTransaction(refundInput);
  assert(secondRefund.response.ok, `expected 2xx on idempotent refund, got ${secondRefund.response.status}`);
  assert(secondRefund.payload.transaction?.id === firstRefund.payload.transaction?.id, 'idempotent refund must return the same transaction');
  await expectFunds(start, 'after the refund');
  return firstRefund.payload.financialOperationId;
}

/** Mission paid from the wallet: refused -> refunded; delivered -> checked by C2P -> provider paid. */
async function checkMissionEscrow(admin) {
  const [client, provider] = await Promise.all([loginAs('client@c2p.sn'), loginAs('prestataire@c2p.sn')]);
  const stamp = Date.now();
  const send = (method, session, path, body = {}) => readJson(path, {
    method,
    headers: { 'Content-Type': 'application/json', Cookie: session.cookieJar, 'X-CSRF-Token': session.csrfToken, 'X-Request-Id': `mission-${stamp}-${Math.random()}` },
    body: JSON.stringify(body),
  });
  const balance = async (session) => toAmount((await readWallet(session.cookieJar)).balance);
  const move = (id, status) => send('PATCH', provider, `/marketplace/prestataire/bookings/${id}/status`, { status });
  const escrowOf = async (id) => (await readJson('/payments/admin/overview', { headers: { Cookie: admin.cookieJar } }))
    .payload.escrowCases.find((row) => String(row.booking_id) === String(id));
  const assigned = async (day) => {
    const booking = await send('POST', client, '/marketplace/client/bookings', {
      service: 'Controle mission', booking_date: new Date(stamp + day * 86_400_000).toISOString().slice(0, 10), booking_time: '09:00',
      requested_provider_id: 5, price: 4000, payment_method: 'wallet', address: 'Dakar', description: 'Controle',
    });
    assert(booking.response.ok, `expected a paid booking, got ${booking.response.status} ${JSON.stringify(booking.payload)}`);
    const result = await send('PATCH', admin, `/admin/bookings/${booking.payload.id}/assign`, { provider_id: 1 });
    assert(result.response.ok, `expected the mission to be assigned, got ${result.response.status}`);
    const escrow = await escrowOf(booking.payload.id);
    assert(escrow?.status === 'assigned' && escrow.provider_user_id === 'usr-prestataire', `assigned escrow must name the provider to pay: ${JSON.stringify(escrow)}`);
    return booking.payload.id;
  };

  const funding = await topup({ ...client, requestId: `mission-fund-${stamp}`, amount: 8000 });
  await setTransactionStatus({ ...admin, transactionId: funding.payload.transaction.id, status: 'completed' });
  const clientStart = await balance(client);
  const refused = await assigned(43);
  assert(await balance(client) === clientStart - 4000, 'the mission price must be held');
  assert((await move(refused, 'completed')).response.status === 409, 'a mission must be started before being finished');
  assert((await move(refused, 'declined')).response.ok, 'the provider must be able to refuse');
  assert(await balance(client) === clientStart, 'a refused mission must give the client their money back');
  assert((await escrowOf(refused)).status === 'refunded', 'the escrow of a refused mission must be refunded');
  assert((await move(refused, 'in_progress')).response.status === 409, 'a refused mission must stay closed');

  const providerStart = await balance(provider);
  const done = await assigned(44);
  assert((await move(done, 'in_progress')).response.ok && (await move(done, 'completed')).response.ok, 'the provider must be able to deliver');
  const escrow = await escrowOf(done);
  assert(escrow.status === 'delivery_review', `a finished mission must wait for C2P, got ${escrow.status}`);
  assert(await balance(provider) === providerStart, 'the provider is only paid once C2P has checked');
  const released = await send('POST', admin, `/payments/admin/escrows/${encodeURIComponent(escrow.id)}/status`, { status: 'released' });
  assert(released.response.ok, `expected the escrow to be released, got ${released.response.status}`);
  assert(await balance(provider) === providerStart + toAmount(escrow.provider_amount) && toAmount(escrow.provider_amount) > 0, 'the provider must receive their share');
  return [];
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

  const refundIds = [];
  for (const email of ['client@c2p.sn', 'apprenant@c2p.sn', 'formateur@c2p.sn']) {
    refundIds.push(await checkWithdrawal(admin, email));
  }

  const adminLedger = await readAdminLedger({ cookieJar: adminCookieJar });
  assert(adminLedger.response.ok && Array.isArray(adminLedger.payload), 'admin ledger read must return an array');
  for (const id of [topupLedger[0].financialOperationId, ...refundIds]) {
    assert(adminLedger.payload.some((entry) => entry.financial_operation_id === id), `admin ledger must expose ${id}`);
  }
  const reconciliation = await readAdminLedgerReconciliation({ cookieJar: adminCookieJar });
  assert(reconciliation.response.ok, `expected 200 on ledger reconciliation, got ${reconciliation.response.status}`);
  assert(typeof reconciliation.payload?.summary?.ledgerEntries === 'number', 'ledger reconciliation must return a count');

  await checkWavePurchase(admin);
  await checkMissionEscrow(admin);

  console.log('finance-flow-check: ok');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
}).finally(async () => {
  await prisma.$disconnect();
});
