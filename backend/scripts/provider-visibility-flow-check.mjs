const API_URL = process.env.API_URL || 'http://localhost:3003/api';
const PASSWORD = process.env.C2P_PASSWORD || ['password', '123'].join('');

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
  const payload = await response.json();
  return { response, payload };
}

/** Nothing is activated without money: wallet debit, or Wave payment confirmed by an operator. */
async function checkUnpaidActivations(session) {
  const post = (path, body) => readJson(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: session.cookieJar, 'X-CSRF-Token': session.csrfToken },
    body: JSON.stringify(body),
  });
  const expectStatus = (result, status, label) => {
    assert(result.response.status === status, `${label}: expected ${status}, got ${result.response.status}`);
  };
  const read = async (path) => (await readJson(path, { headers: { Cookie: session.cookieJar } })).payload;
  const before = await read('/payments/provider-visibility/orders/me');
  const subscriptionBefore = JSON.stringify(await read('/payments/subscriptions/me'));

  for (const method of ['wave', 'dexpay', 'card']) {
    expectStatus(await post('/payments/subscriptions/activate', { plan_id: 'plan-prestataire-premium', payment_method: method, renew_now: true }), 402, `unpaid ${method} subscription`);
    expectStatus(await post('/payments/provider-visibility/purchase', { product_id: 'visprod-premium-30', payment_method: method }), 402, `unpaid ${method} visibility`);
  }
  expectStatus(await post('/payments/subscriptions/activate', { plan_id: 'plan-prestataire-premium', trial: true }), 409, 'second trial');
  expectStatus(await post('/payments/wave/intents', { amount: 5000, description: 'x', target_type: 'abonnement', target_id: 'plan-formateur-premium' }), 400, 'plan of another role');
  assert(JSON.stringify(await read('/payments/subscriptions/me')) === subscriptionBefore, 'refused activations must not change the subscription');

  const products = await read('/payments/provider-visibility/products');
  const product = products.find((row) => row.id === 'visprod-premium-30');
  const pay = async (targetType, targetId, amount) => {
    const intent = await post('/payments/wave/intents', { amount, description: 'Controle', target_type: targetType, target_id: targetId });
    assert(intent.response.ok, `expected 2xx on ${targetType} intent, got ${intent.response.status}`);
    return intent.payload.transaction.id;
  };
  const visibilityPayment = await pay('visibilite', product.id, product.price);
  const buy = () => post('/payments/provider-visibility/purchase', { product_id: product.id, payment_method: 'wave', confirmed_transaction_id: visibilityPayment });
  expectStatus(await buy(), 402, 'pending wave visibility');
  await confirmPayment(visibilityPayment);
  expectStatus(await post('/payments/subscriptions/activate', { plan_id: 'plan-prestataire-premium', payment_method: 'wave', renew_now: true, confirmed_transaction_id: visibilityPayment }), 402, 'visibility payment used for a subscription');
  const bought = await buy();
  assert(bought.response.ok, `expected 2xx on confirmed wave visibility, got ${bought.response.status}`);
  expectStatus(await buy(), 409, 'visibility payment used twice');
  assert((await read('/payments/provider-visibility/orders/me')).length === before.length + 1, 'only the paid visibility order may exist');
  const used = (await read('/payments/transactions/me')).find((row) => row.id === visibilityPayment);
  assert(used?.status === 'completed' && used.consumed_at, 'buyer must see the payment as used');

  const planPayment = await pay('abonnement', 'plan-prestataire-premium', 15_000);
  await confirmPayment(planPayment);
  const renew = () => post('/payments/subscriptions/activate', { plan_id: 'plan-prestataire-premium', payment_method: 'wave', renew_now: true, confirmed_transaction_id: planPayment });
  const renewed = await renew();
  assert(renewed.response.ok && renewed.payload.subscription.status === 'active', `expected 2xx on paid subscription, got ${renewed.response.status}`);
  expectStatus(await renew(), 409, 'subscription payment used twice');
}

/** Payments are credited or usable only once an operator has confirmed them. */
async function confirmPayment(transactionId) {
  const admin = await loginAs('admin@c2p.sn');
  const confirmed = await readJson(`/payments/admin/transactions/${encodeURIComponent(transactionId)}/status`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: admin.cookieJar, 'X-CSRF-Token': admin.csrfToken },
    body: JSON.stringify({ status: 'completed' }),
  });
  assert(confirmed.response.ok, `expected 2xx on payment confirmation, got ${confirmed.response.status}`);
}

async function main() {
  const { cookieJar, csrfToken } = await loginAs('prestataire@c2p.sn');
  assert(csrfToken, 'missing csrf cookie for prestataire');

  const beforePasses = await readJson('/data/provider_visibility_passes?order=issued_at&ascending=false', {
    headers: { Cookie: cookieJar },
  });
  assert(beforePasses.response.ok, `expected 200 on initial visibility passes, got ${beforePasses.response.status}`);
  assert(Array.isArray(beforePasses.payload) && beforePasses.payload.length > 0, 'expected seeded visibility pass');
  assert(
    beforePasses.payload.every((row) => String(row.user_id) === 'usr-prestataire'),
    'prestataire must only receive own visibility passes',
  );

  const latestBefore = beforePasses.payload[0];
  const latestBeforeIssuedAt = String(latestBefore.issued_at ?? '');

  const visibilityProducts = await readJson('/payments/provider-visibility/products', {
    headers: { Cookie: cookieJar },
  });
  assert(visibilityProducts.response.ok, `expected 200 on visibility products, got ${visibilityProducts.response.status}`);
  assert(Array.isArray(visibilityProducts.payload) && visibilityProducts.payload.length >= 2, 'expected SenPresta visibility products');

  const beforeOrders = await readJson('/payments/provider-visibility/orders/me', {
    headers: { Cookie: cookieJar },
  });
  assert(beforeOrders.response.ok, `expected 200 on initial visibility orders, got ${beforeOrders.response.status}`);
  const initialOrderCount = Array.isArray(beforeOrders.payload) ? beforeOrders.payload.length : 0;

  const wallet = await readJson('/payments/wallet/me', {
    headers: { Cookie: cookieJar },
  });
  assert(wallet.response.ok, `expected 200 on provider wallet, got ${wallet.response.status}`);
  if (Number(wallet.payload.available_balance ?? wallet.payload.balance ?? 0) < 150_000) {
    const topup = await readJson('/payments/wallet/topup', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieJar,
        'X-CSRF-Token': csrfToken,
      },
      body: JSON.stringify({
        amount: 250_000,
        method: 'wave',
      }),
    });
    assert(topup.response.ok, `expected 200 on provider wallet topup, got ${topup.response.status}`);
    await confirmPayment(topup.payload.transaction.id);
  }

  const renewed = await readJson('/payments/subscriptions/activate', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookieJar,
      'X-CSRF-Token': csrfToken,
    },
    body: JSON.stringify({
      plan_id: 'plan-prestataire-premium',
      auto_renew: true,
      renew_now: true,
    }),
  });
  assert(renewed.response.ok, `expected 200 on subscription renew, got ${renewed.response.status}`);
  assert(String(renewed.payload.subscription?.plan_id) === 'plan-prestataire-premium', 'renewed subscription must keep premium plan');

  const afterPasses = await readJson('/data/provider_visibility_passes?order=issued_at&ascending=false', {
    headers: { Cookie: cookieJar },
  });
  assert(afterPasses.response.ok, `expected 200 on refreshed visibility passes, got ${afterPasses.response.status}`);
  assert(Array.isArray(afterPasses.payload) && afterPasses.payload.length >= beforePasses.payload.length, 'visibility pass list should be preserved');

  const latestAfter = afterPasses.payload[0];
  assert(String(latestAfter.status) === 'active', 'latest visibility pass must be active');
  assert(String(latestAfter.plan_id) === 'plan-prestataire-premium', 'latest visibility pass must target premium plan');
  assert(String(latestAfter.user_id) === 'usr-prestataire', 'latest visibility pass must belong to prestataire');
  assert(String(latestAfter.issued_at ?? '') !== latestBeforeIssuedAt, 'renewal must issue a fresh visibility pass');
  assert(String(latestAfter.code ?? '') !== '', 'visibility pass code must be present');

  const purchaseRequestId = `provider-visibility-smoke-${Date.now()}`;
  const purchased = await readJson('/payments/provider-visibility/purchase', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookieJar,
      'X-CSRF-Token': csrfToken,
      'X-Request-Id': purchaseRequestId,
    },
    body: JSON.stringify({
      product_id: 'visprod-premium-30',
      idempotency_key: purchaseRequestId,
    }),
  });
  assert(purchased.response.ok, `expected 200 on visibility purchase, got ${purchased.response.status}`);
  assert(String(purchased.payload.order?.product_id) === 'visprod-premium-30', 'purchased visibility order must target premium product');
  assert(String(purchased.payload.order?.user_id) === 'usr-prestataire', 'visibility order must belong to prestataire');
  assert(String(purchased.payload.pass?.source_type ?? '') === 'provider_visibility_order', 'explicit purchase must emit order-backed pass');
  assert(String(purchased.payload.pass?.product_id ?? '') === 'visprod-premium-30', 'emitted pass must target premium product');
  assert(String(purchased.payload.pass?.code ?? '') !== '', 'purchased pass must expose a code');

  const replayedPurchase = await readJson('/payments/provider-visibility/purchase', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookieJar,
      'X-CSRF-Token': csrfToken,
      'X-Request-Id': purchaseRequestId,
    },
    body: JSON.stringify({
      product_id: 'visprod-premium-30',
      idempotency_key: purchaseRequestId,
    }),
  });
  assert(replayedPurchase.response.ok, `expected 200 on idempotent visibility purchase replay, got ${replayedPurchase.response.status}`);
  assert(
    String(replayedPurchase.payload.order?.id) === String(purchased.payload.order?.id),
    'idempotent visibility purchase replay must return the same order',
  );
  assert(
    String(replayedPurchase.payload.pass?.id) === String(purchased.payload.pass?.id),
    'idempotent visibility purchase replay must return the same pass',
  );

  const afterOrders = await readJson('/payments/provider-visibility/orders/me', {
    headers: { Cookie: cookieJar },
  });
  assert(afterOrders.response.ok, `expected 200 on refreshed visibility orders, got ${afterOrders.response.status}`);
  assert(Array.isArray(afterOrders.payload) && afterOrders.payload.length === initialOrderCount + 1, 'visibility order list must grow after purchase');
  assert(String(afterOrders.payload[0]?.product_id ?? '') === 'visprod-premium-30', 'latest visibility order must be premium');
  assert(String(afterOrders.payload[0]?.pass_code ?? '') !== '', 'visibility order must expose emitted pass code');

  const afterPurchasedPasses = await readJson('/payments/provider-visibility/passes/me', {
    headers: { Cookie: cookieJar },
  });
  assert(afterPurchasedPasses.response.ok, `expected 200 on refreshed visibility passes, got ${afterPurchasedPasses.response.status}`);
  assert(Array.isArray(afterPurchasedPasses.payload) && afterPurchasedPasses.payload.length > 0, 'visibility pass list must not be empty after purchase');
  assert(String(afterPurchasedPasses.payload[0]?.source_type ?? '') === 'provider_visibility_order', 'latest pass must come from explicit purchase');

  const createdRequest = await readJson('/marketplace/prestataire/verification-requests', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookieJar,
      'X-CSRF-Token': csrfToken,
    },
    body: JSON.stringify({
      provider_id: 1,
      note: 'Demande smoke de vérification SenPresta.',
    }),
  });
  assert(
    createdRequest.response.ok || createdRequest.response.status === 409,
    `expected 200 or 409 on verification request create, got ${createdRequest.response.status}`,
  );
  if (createdRequest.response.ok) {
    assert(String(createdRequest.payload.status) === 'pending', 'verification request must start pending');
    assert(String(createdRequest.payload.user_id) === 'usr-prestataire', 'verification request must belong to prestataire');
  }

  const duplicateRequest = await request('/marketplace/prestataire/verification-requests', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookieJar,
      'X-CSRF-Token': csrfToken,
    },
    body: JSON.stringify({
      provider_id: 1,
      note: 'Doublon interdit.',
    }),
  });
  assert(duplicateRequest.status === 409, `expected 409 on duplicate verification request, got ${duplicateRequest.status}`);

  const verificationRequests = await readJson('/data/provider_verification_requests?order=requested_at&ascending=false', {
    headers: { Cookie: cookieJar },
  });
  assert(verificationRequests.response.ok, `expected 200 on visibility request list, got ${verificationRequests.response.status}`);
  assert(Array.isArray(verificationRequests.payload) && verificationRequests.payload.length > 0, 'verification request list must not be empty');
  assert(
    verificationRequests.payload.every((row) => String(row.user_id) === 'usr-prestataire'),
    'prestataire must only receive own verification requests',
  );

  await checkUnpaidActivations({ cookieJar, csrfToken });

  console.log('provider-visibility-flow-check: ok');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
