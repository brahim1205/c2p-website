// Parcours complet du client dans un vrai navigateur, contre l'API et la base de test :
// profil d'un nouveau client, tableau de bord, recherche de prestataire, favoris, demande payee
// avec le portefeuille (sequestre), annulation remboursee, avis, signalement et commandes.
// Chaque action doit aboutir cote serveur, sans erreur JS ni appel en echec.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';

const FRONT_URL = process.env.FRONT_URL ?? 'http://localhost:3000';
const API_URL = process.env.API_URL ?? 'http://localhost:3003/api';
const PASSWORD = process.env.C2P_PASSWORD ?? ['password', '123'].join('');
const NEW_CLIENT_SECRET = ['Pass', 'w0rd!', 'Client'].join('');
const ARTIFACTS = process.env.C2P_E2E_ARTIFACTS ?? 'test-results/client-e2e';
const ONLY = process.env.C2P_E2E_ONLY ?? '';
const TIMEOUT = 15_000;
// Donnees de demonstration du compte client@c2p.sn (base fraichement initialisee).
const DEMO = {
  activeRequests: ['Installation electrique', 'Plomberie residentielle'],
  completedBooking: 'Reparation fuite',
  newFavorite: 'Ibrahima Seck',
  newFavoriteSearch: 'Maintenance informatique',
  cancellableOrder: '4903',
};

const stamp = Date.now().toString(36);
const steps = [];
const step = (name, run) => steps.push({ name, run });
const visible = (locator) => locator.first().waitFor({ state: 'visible' });
const hidden = (locator) => locator.first().waitFor({ state: 'hidden' });
const isoDay = (offsetDays) => {
  const date = new Date(Date.now() + offsetDays * 86_400_000);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-FR' });
const login = await context.request.post(`${API_URL}/auth/login`, { data: { email: 'client@c2p.sn', password: PASSWORD } });
if (!login.ok()) throw new Error(`Connexion client impossible (${login.status()})`);

const page = await context.newPage();
page.setDefaultTimeout(TIMEOUT);
const problems = [];
// Les confirmations (annulation...) sont acceptees, comme le ferait le client.
page.on('dialog', (dialog) => void dialog.accept());
page.on('pageerror', (error) => problems.push(`erreur JS : ${error.message}`));
page.on('response', (response) => {
  const url = response.url();
  if (!url.startsWith(API_URL) || response.status() < 400) return;
  problems.push(`API ${response.status()} ${response.request().method()} ${url.slice(API_URL.length)}`);
});

/** Runs `action` and waits for the write request it triggers (POST/PUT/PATCH/DELETE) to succeed. */
async function saved(action, urlPart) {
  const response = page.waitForResponse((candidate) =>
    candidate.url().startsWith(API_URL)
    && candidate.request().method() !== 'GET'
    && !candidate.url().includes('/monitoring/')
    && (!urlPart || candidate.url().includes(urlPart)));
  // Keep the waiter attached even if the action fails, so its timeout cannot crash the run.
  response.catch(() => undefined);
  await action();
  const result = await response;
  if (result.status() >= 400) throw new Error(`${result.request().method()} ${result.url().slice(API_URL.length)} -> ${result.status()}`);
  return result;
}

const go = async (route) => {
  await page.goto(`${FRONT_URL}/dashboard/${route}`);
  await page.waitForLoadState('networkidle', { timeout: 8_000 }).catch(() => {});
};
const walletBalance = async () => Number((await (await context.request.get(`${API_URL}/payments/wallet/me`)).json()).balance ?? 0);
// Cartes : prestataire (article), reservation (div.rounded-2xl.p-5), commande (div.rounded-2xl.p-5).
const providerCard = (name) => page.locator('article').filter({ hasText: name }).first();
const bookingCard = (text) => page.locator('div.rounded-2xl.p-5').filter({ hasText: text }).first();

/** Confirms a Wave payment from the admin page, as a C2P operator would. */
async function confirmAsAdmin(reference, label) {
  const { staffContext, staffPage } = await openSession('admin@c2p.sn');
  await staffPage.goto(`${FRONT_URL}/admin/payments`);
  const request = staffPage.locator('article').filter({ hasText: reference });
  await visible(request.getByText(label));
  await request.getByRole('button', { name: 'Confirmer Wave' }).click();
  await hidden(request);
  await staffContext.close();
}

async function openSession(email) {
  const staffContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-FR' });
  const session = await staffContext.request.post(`${API_URL}/auth/login`, { data: { email, password: PASSWORD } });
  if (!session.ok()) throw new Error(`Connexion ${email} impossible (${session.status()})`);
  const staffPage = await staffContext.newPage();
  staffPage.setDefaultTimeout(TIMEOUT);
  staffPage.on('dialog', (confirmation) => void confirmation.accept());
  staffPage.on('pageerror', (error) => problems.push(`erreur JS (${email}) : ${error.message}`));
  return { staffContext, staffPage };
}

step('nouveau client : profil demandé avant d’entrer dans l’espace', async () => {
  const fresh = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-FR' });
  const email = `client.e2e.${stamp}@example.com`;
  const created = await fresh.request.post(`${API_URL}/auth/register`, {
    data: { email, password: NEW_CLIENT_SECRET, firstName: 'Khady', lastName: `E2E ${stamp}`, role: 'client', acceptTerms: true },
  });
  if (!created.ok()) throw new Error(`Création du compte client impossible (${created.status()})`);
  const session = await fresh.request.post(`${API_URL}/auth/login`, { data: { email, password: NEW_CLIENT_SECRET } });
  if (!session.ok()) throw new Error(`Connexion du nouveau client impossible (${session.status()})`);
  const freshPage = await fresh.newPage();
  freshPage.setDefaultTimeout(TIMEOUT);
  freshPage.on('pageerror', (error) => problems.push(`erreur JS (nouveau client) : ${error.message}`));
  await freshPage.goto(`${FRONT_URL}/dashboard/client`);
  await freshPage.waitForURL(/\/auth\/onboarding\/profil/);
  await freshPage.getByLabel(/Localisation/).fill('Dakar, Sénégal');
  await freshPage.getByRole('button', { name: 'Continuer' }).click();
  await freshPage.waitForURL(/\/dashboard\/client$/);
  await visible(freshPage.getByRole('heading', { name: /Bonjour, Khady/ }));
  await visible(freshPage.getByText('Aucune demande active sur cette période.'));
  await fresh.close();
});

step('tableau de bord : les demandes en cours restent à suivre', async () => {
  await go('client');
  for (const request of DEMO.activeRequests) await visible(page.getByText(request, { exact: true }));
  await visible(page.getByText('2 actifs'));
  await visible(page.getByText('2 en cours'));
  await page.getByRole('button', { name: 'Ce mois' }).click();
  await visible(page.getByText('Aucune demande active sur cette période.'));
  await page.getByRole('button', { name: 'À suivre' }).click();
  await visible(page.getByText(DEMO.activeRequests[0], { exact: true }));
});

step('recherche d’un prestataire et favoris', async () => {
  await go('client/prestataires');
  await page.getByPlaceholder(/Nom, service, localisation/).fill(DEMO.newFavoriteSearch);
  const card = providerCard(DEMO.newFavorite);
  await visible(card);
  await saved(() => card.getByTitle('Ajouter aux favoris').click(), '/favorites');
  await visible(card.getByTitle('Retirer des favoris'));
  await go('client');
  await visible(page.getByText(DEMO.newFavorite));
  await go('client/prestataires');
  await page.getByPlaceholder(/Nom, service, localisation/).fill(DEMO.newFavoriteSearch);
  await saved(() => card.getByTitle('Retirer des favoris').click(), '/favorites');
  await visible(card.getByTitle('Ajouter aux favoris'));
});

step('demande de prestation payée avec le portefeuille (séquestre)', async () => {
  const before = await walletBalance();
  await go('client/prestataires');
  await page.getByPlaceholder(/Nom, service, localisation/).fill(DEMO.newFavoriteSearch);
  await providerCard(DEMO.newFavorite).getByRole('button', { name: 'Réserver' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Date souhaitée').fill(isoDay(12));
  await dialog.getByLabel('Adresse / lieu de prestation').fill(`Sacré-Cœur 3, villa E2E ${stamp}`);
  await dialog.getByLabel('Budget indicatif (FCFA)').fill('10000');
  await dialog.getByLabel('Décrivez précisément votre besoin').fill(`Réinstaller le poste de caisse (E2E ${stamp}).`);
  await dialog.getByRole('button', { name: 'Envoyer à C2P' }).click();
  await page.waitForURL(/\/paiement\?type=prestation/);
  await saved(() => page.getByRole('button', { name: 'Payer avec mon portefeuille C2P' }).click(), '/marketplace/client/bookings');
  await page.waitForURL(/\/dashboard\/client\/reservations/);
  await visible(page.getByText(`Sacré-Cœur 3, villa E2E ${stamp}`));
  const after = await walletBalance();
  if (before - after !== 10000) throw new Error(`Portefeuille : ${before} -> ${after} (10 000 FCFA attendus en séquestre)`);
});

step('annulation de la demande : fonds rendus au portefeuille', async () => {
  const before = await walletBalance();
  const card = bookingCard(`Sacré-Cœur 3, villa E2E ${stamp}`);
  await saved(() => card.getByRole('button', { name: 'Annuler' }).click(), '/cancel');
  await visible(card.getByText('Annulée'));
  const after = await walletBalance();
  if (after - before !== 10000) throw new Error(`Remboursement : ${before} -> ${after} (10 000 FCFA attendus)`);
});

step('avis sur une prestation terminée, une seule fois', async () => {
  await go('client/reservations');
  await page.getByRole('button', { name: 'Terminée', exact: true }).click();
  const card = bookingCard(DEMO.completedBooking);
  await card.getByRole('button', { name: 'Noter' }).click();
  await card.getByRole('button', { name: '5 étoiles' }).click();
  await card.getByRole('textbox', { name: /Votre avis sur/ }).fill('Intervention soignée et ponctuelle.');
  await saved(() => card.getByRole('button', { name: 'Publier l’avis' }).click(), '/reviews');
  await visible(page.getByText('Avis publié'));
  await page.reload();
  await page.getByRole('button', { name: 'Terminée', exact: true }).click();
  await visible(page.getByText('Avis publié'));
  if (await page.getByRole('button', { name: 'Noter' }).count()) throw new Error('Le bouton « Noter » reste proposé après l’avis');
});

step('signalement d’un problème sur une prestation', async () => {
  const card = bookingCard(DEMO.completedBooking);
  await card.getByRole('button', { name: 'Signaler un problème' }).click();
  const dialog = page.getByRole('dialog', { name: 'Signaler un problème' });
  await dialog.getByRole('textbox').first().fill('Finition incomplète');
  await dialog.locator('textarea').fill('Une plinthe n’a pas été reposée.');
  await saved(() => dialog.getByRole('button', { name: /Envoyer/ }).click(), '/reports');
  await hidden(dialog);
});

step('commandes : annulation avant expédition', async () => {
  await go('client/commandes');
  const order = page.locator('div.overflow-hidden.rounded-2xl').filter({ hasText: `#${DEMO.cancellableOrder}` }).first();
  await order.locator('button').first().click();
  await saved(() => order.getByRole('button', { name: 'Annuler la commande' }).click(), '/status');
  await page.getByRole('button', { name: 'Annulée', exact: true }).click();
  await visible(page.getByText(`Commande #${DEMO.cancellableOrder}`));
  // Le client ne peut pas se declarer livre lui-meme.
  const { csrfToken } = await (await context.request.post(`${API_URL}/auth/login`, { data: { email: 'client@c2p.sn', password: PASSWORD } })).json();
  const forged = await context.request.patch(`${API_URL}/marketplace/client/orders/4902/status`, { headers: { 'x-csrf-token': csrfToken }, data: { status: 'delivered' } });
  if (forged.status() !== 400) throw new Error(`Statut « livrée » accepté pour le client (${forged.status()})`);
});

step('paiements : solde du portefeuille affiché', async () => {
  const balance = await walletBalance();
  await go('paiements');
  await visible(page.getByText(new RegExp(balance.toLocaleString('fr-FR').replace(/\s/g, '\\s?'))));
});

step('recharge du portefeuille : créditée seulement après validation par C2P', async () => {
  const before = await walletBalance();
  await go('paiements');
  await page.getByRole('button', { name: 'Recharger' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Montant (FCFA)').fill('15000');
  const response = await saved(() => dialog.getByRole('button', { name: 'Continuer' }).click(), '/wallet/topup');
  const { reference } = await response.json();
  await visible(dialog.getByText(reference));
  await dialog.getByRole('button', { name: 'Terminer' }).click();
  if (await walletBalance() !== before) throw new Error('Solde crédité avant la validation du paiement');

  await confirmAsAdmin(reference, 'Recharge portefeuille');

  const after = await walletBalance();
  if (after - before !== 15000) throw new Error(`Recharge validée : ${before} -> ${after} (15 000 FCFA attendus)`);
});

step('retrait : réservé à la demande, débité quand C2P l’a payé', async () => {
  const before = await walletBalance();
  await go('paiements');
  await page.getByRole('button', { name: 'Retirer' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Montant (FCFA)').fill('2000');
  // Le compte peut avoir deja un moyen de retrait enregistre.
  const known = dialog.getByLabel('Recevoir sur');
  if (await known.count()) await known.selectOption({ label: 'Un autre compte' });
  await dialog.getByLabel('Numéro Wave').fill('77 555 44 33');
  await saved(() => dialog.getByRole('button', { name: 'Envoyer la demande' }).click(), '/payouts/request');
  await hidden(dialog);
  if (await walletBalance() !== before) throw new Error('Portefeuille débité avant le paiement du retrait');

  const { staffContext, staffPage } = await openSession('admin@c2p.sn');
  await staffPage.goto(`${FRONT_URL}/admin/payments`);
  const request = staffPage.locator('div.rounded-2xl.p-4').filter({ hasText: '77 555 44 33' });
  await visible(request);
  await request.getByRole('button', { name: 'Approuver' }).click();
  await visible(request.getByText('Approuvé'));
  await request.getByRole('button', { name: 'Marquer payé' }).click();
  await hidden(request);
  await staffContext.close();

  const after = await walletBalance();
  if (before - after !== 2000) throw new Error(`Retrait payé : ${before} -> ${after} (2 000 FCFA attendus)`);
});

step('billet SenPresta payé par Wave : activé après validation, même en revenant plus tard', async () => {
  const { staffContext, staffPage } = await openSession('prestataire@c2p.sn');
  // Wave s'ouvre dans un autre onglet : inutile de charger le vrai site pendant le test.
  await staffContext.route(/pay\.wave\.com/, (route) => route.abort());
  const checkout = `${FRONT_URL}/paiement?type=visibilite&product=visprod-premium-30&returnTo=${encodeURIComponent('/tarifs')}`;
  await staffPage.goto(checkout);
  const opened = staffPage.waitForResponse((response) => response.url().includes('/wave/intents') && response.request().method() === 'POST');
  await staffPage.getByRole('button', { name: 'Payer avec Wave' }).click();
  const { reference } = await (await opened).json();
  await staffPage.getByRole('button', { name: 'Vérifier et finaliser' }).click();
  await visible(staffPage.getByText('Paiement Wave non confirmé'));
  await staffPage.goto(`${FRONT_URL}/tarifs`);

  await confirmAsAdmin(reference, 'visibilite');

  await staffPage.goto(checkout);
  await visible(staffPage.getByText(reference));
  await staffPage.getByRole('button', { name: 'Vérifier et finaliser' }).click();
  await staffPage.waitForURL(/\/tarifs/);
  await visible(staffPage.getByText('Billet activé'));
  await staffContext.close();
});

let failed = false;
for (const { name, run } of steps) {
  if (ONLY && !name.includes(ONLY)) continue;
  try {
    await run();
    console.log(`ok   ${name}`);
  } catch (error) {
    failed = true;
    console.error(`FAIL ${name}\n     ${String(error.message).split('\n').slice(0, 6).join('\n     ')}`);
    mkdirSync(ARTIFACTS, { recursive: true });
    await page.screenshot({ path: join(ARTIFACTS, 'echec.png'), fullPage: true }).catch(() => {});
    writeFileSync(join(ARTIFACTS, 'echec.txt'), await page.locator('body').innerText().catch(() => ''));
    console.error(`     capture : ${join(ARTIFACTS, 'echec.png')}`);
    break;
  }
}
await browser.close();

if (problems.length) {
  failed = true;
  console.error(`Problèmes relevés pendant le parcours :\n  ${[...new Set(problems)].join('\n  ')}`);
}
if (failed) process.exit(1);
console.log(`client-e2e : ${steps.length} étapes OK`);
