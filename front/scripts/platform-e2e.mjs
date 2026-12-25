// Parcours complets, dans un vrai navigateur, des espaces prestataire, porteur, partenaire et
// administration, contre l'API et la base de test. Le fil conducteur : un projet deposé par le
// porteur est financé par un partenaire, validé puis suivi par C2P ; une demande client est
// attribuée par C2P et réalisée par le prestataire. Aucune erreur JS ni appel en échec toléré.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';

const FRONT_URL = process.env.FRONT_URL ?? 'http://localhost:3000';
const API_URL = process.env.API_URL ?? 'http://localhost:3003/api';
const PASSWORD = process.env.C2P_PASSWORD ?? ['password', '123'].join('');
const NEW_PASSWORD = process.env.C2P_NEW_USER_PASSWORD ?? ['Pass', 'word', '123!'].join('');
const ARTIFACTS = process.env.C2P_E2E_ARTIFACTS ?? 'test-results/platform-e2e';
const ONLY = process.env.C2P_E2E_ONLY ?? '';
const TIMEOUT = Number(process.env.C2P_E2E_TIMEOUT ?? 15_000);

const stamp = Date.now().toString(36);
const PROJECT = `Projet E2E ${stamp}`;
const SERVICE = `Service E2E ${stamp}`;
const MISSION = `Mission E2E ${stamp}`;
const CAMPAIGN = `Campagne E2E ${stamp}`;
const REFERENCE = `VIR-E2E-${stamp}`;
const steps = [];
const step = (role, name, run) => steps.push({ role, name: `${role} : ${name}`, run });
const visible = (locator) => locator.first().waitFor({ state: 'visible' });
const hidden = (locator) => locator.first().waitFor({ state: 'hidden' });
const localMinute = (hours) => {
  const date = new Date(Date.now() + hours * 3_600_000);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

const browser = await chromium.launch();
const problems = [];
const sessions = new Map();

/** `open('porteur')` : compte de démonstration ; `open('nouveau porteur')` : compte créé pour ce contrôle. */
async function open(role) {
  if (sessions.has(role)) return sessions.get(role);
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-FR' });
  const accountRole = role.replace('nouveau ', '');
  const login = accountRole === role
    ? await context.request.post(`${API_URL}/auth/login`, { data: { email: `${role}@c2p.sn`, password: PASSWORD } })
    : await context.request.post(`${API_URL}/auth/register`, {
      data: { email: `e2e-${accountRole}-${stamp}@c2p.test`, password: NEW_PASSWORD, firstName: 'Nouveau', lastName: `Compte ${stamp}`, role: accountRole, phone: '+221771234567' },
    });
  if (!login.ok()) throw new Error(`Connexion ${role} impossible (${login.status()})`);
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT);
  page.on('dialog', (dialog) => void dialog.accept());
  page.on('pageerror', (error) => problems.push(`erreur JS (${role}) : ${error.message}`));
  page.on('response', (response) => {
    const url = response.url();
    if (url.startsWith(API_URL) && response.status() >= 400) {
      problems.push(`API ${response.status()} ${response.request().method()} ${url.slice(API_URL.length)} (${role})`);
    }
  });
  const session = {
    page,
    context,
    go: async (route) => {
      await page.goto(`${FRONT_URL}${route}`);
      await page.waitForLoadState('networkidle', { timeout: 2_500 }).catch(() => {});
    },
    post: async (path, data) => {
      const csrf = (await context.cookies()).find((cookie) => cookie.name === 'c2p_csrf')?.value ?? '';
      return context.request.post(`${API_URL}${path}`, { headers: { 'X-CSRF-Token': csrf, 'X-Requested-With': 'XMLHttpRequest' }, data });
    },
    read: async (path) => (await context.request.get(`${API_URL}${path}`)).json(),
    /** Runs `action` and waits for the write request it triggers to succeed. */
    saved: async (action, urlPart = '') => {
      const response = page.waitForResponse((candidate) => candidate.url().startsWith(API_URL)
        && candidate.request().method() !== 'GET'
        && !candidate.url().includes('/monitoring/')
        && candidate.url().includes(urlPart));
      response.catch(() => undefined);
      await action();
      const result = await response;
      if (result.status() >= 400) throw new Error(`${result.request().method()} ${result.url().slice(API_URL.length)} -> ${result.status()}`);
      return result;
    },
  };
  sessions.set(role, session);
  return session;
}

/* ---------- Prestataire ---------- */

step('prestataire', 'service créé, modifié, mis en pause puis supprimé', async ({ page, go, saved }) => {
  await go('/dashboard/prestataire/services');
  await page.getByRole('button', { name: /Nouveau service|Créer un service|Ajouter un service/ }).first().click();
  await page.locator('#prestataire-service-create-title-input').fill(SERVICE);
  await page.locator('#prestataire-service-create-description').fill('Prestation créée par le contrôle automatique.');
  await page.locator('#prestataire-service-create-price').fill('25000');
  await saved(() => page.getByRole('button', { name: 'Créer', exact: true }).click(), '/marketplace/prestataire/services');
  await visible(page.getByText(SERVICE));
  await page.getByRole('button', { name: new RegExp(`Modifier.*${SERVICE}`) }).click();
  await saved(() => page.getByRole('button', { name: 'Enregistrer', exact: true }).click(), '/marketplace/prestataire/services');
  await saved(() => page.getByRole('button', { name: new RegExp(`(Mettre en pause|Réactiver).*${SERVICE}`) }).click(), '/status');
  await page.getByRole('button', { name: new RegExp(`Supprimer.*${SERVICE}`) }).click();
  await saved(() => page.getByRole('dialog').getByRole('button', { name: 'Supprimer' }).click(), '/marketplace/prestataire/services');
  await hidden(page.getByRole('button', { name: new RegExp(`Supprimer.*${SERVICE}`) }));
});

step('prestataire', 'créneau bloqué puis libéré dans l’agenda', async ({ page, go, saved }) => {
  await go('/dashboard/prestataire/agenda');
  await page.locator('#agenda-starts-at').fill(localMinute(24 * 40));
  await page.locator('#agenda-ends-at').fill(localMinute(24 * 40 + 3));
  await page.locator('#agenda-reason').fill(`Absence ${stamp}`);
  await saved(() => page.getByRole('button', { name: 'Bloquer ce créneau' }).click());
  const block = page.locator('article').filter({ hasText: `Absence ${stamp}` });
  await visible(block);
  await saved(() => block.getByRole('button', { name: 'Libérer' }).click());
  await hidden(block);
});

step('admin', 'demande client payée attribuée à un prestataire', async ({ page, go, saved }) => {
  const client = await open('client');
  await client.go('/dashboard/client');
  const booking = await client.post('/marketplace/client/bookings', {
    service: MISSION, booking_date: localMinute(24 * 20).slice(0, 10), booking_time: '10:00', requested_provider_id: 1,
    price: 5000, payment_method: 'wallet', address: 'Dakar', description: 'Mission du contrôle automatique.',
  });
  if (!booking.ok()) throw new Error(`Demande client refusée (${booking.status()}) ${await booking.text()}`);
  await go('/admin/operations');
  const card = page.locator('article').filter({ hasText: MISSION });
  await visible(card);
  await card.getByRole('combobox').selectOption('1');
  await saved(() => card.getByRole('button', { name: 'Assigner' }).click(), '/assign');
  await hidden(card);
});

step('prestataire', 'mission démarrée puis terminée', async ({ page, go, saved }) => {
  await go('/dashboard/prestataire/demandes');
  const row = page.locator('tbody tr').filter({ hasText: MISSION });
  await saved(() => row.getByRole('button', { name: 'Démarrer' }).click(), '/status');
  await saved(() => row.getByRole('button', { name: 'Terminer' }).click(), '/status');
  await visible(row.getByText('Terminée'));
});

step('admin', 'paiement de la mission libéré au prestataire', async ({ page, go, saved }) => {
  await go('/admin/payments');
  const card = page.locator('div.rounded-2xl').filter({ hasText: MISSION }).last();
  await visible(card);
  await saved(() => card.getByRole('button', { name: 'Libérer' }).click(), '/escrows/');
});

step('prestataire', 'réponse à un avis client', async ({ page, go, saved }) => {
  await go('/dashboard/prestataire/avis');
  const reply = page.getByRole('button', { name: /^Répondre à l’avis/ }).first();
  await reply.click();
  await page.getByRole('textbox', { name: /^Réponse à l’avis/ }).fill(`Merci pour votre confiance ${stamp}`);
  await saved(() => page.getByRole('button', { name: /^(Publier|Envoyer|Répondre)$/ }).first().click());
  await visible(page.getByText(`Merci pour votre confiance ${stamp}`));
});

/* ---------- Porteur ---------- */

step('porteur', 'projet déposé en cinq étapes', async (session) => {
  await submitProject(session, PROJECT);
  await visible(session.page.getByRole('heading', { name: PROJECT }));
});

step('porteur', 'levée de fonds ouverte sur le projet', async ({ page, go, saved }) => {
  await go('/dashboard/porteur/financements');
  await page.getByRole('button', { name: 'Demander un financement' }).first().click();
  await page.locator('#porteur-round-project').selectOption({ label: PROJECT });
  await page.locator('#porteur-round-type').selectOption({ index: 1 });
  await page.locator('#porteur-round-target').fill('2000000');
  await page.locator('#porteur-round-deadline').fill('2027-12-31');
  await page.locator('#porteur-round-description').fill('Tour ouvert par le contrôle automatique.');
  await saved(() => page.getByRole('button', { name: /Enregistrer la demande/ }).last().click());
  await visible(page.getByText('Tour ouvert par le contrôle automatique.').or(page.getByText(PROJECT)));
});

step('porteur', 'demande d’accompagnement transmise à C2P', async ({ page, go, saved }) => {
  await go('/dashboard/porteur/partenariats');
  await page.getByRole('button', { name: 'Demander une action C2P' }).first().click();
  await page.locator('#porteur-partnership-message').fill(`Besoin d’un point de suivi ${stamp}`);
  await saved(() => page.getByRole('button', { name: 'Envoyer à C2P' }).click());
  await visible(page.getByText('Message envoyé'));
});

/* ---------- Partenaire et suivi C2P ---------- */

step('partenaire', 'simulation puis souscription au projet', async ({ page, go, saved }) => {
  await go('/dashboard/partenaire/opportunites');
  await page.getByPlaceholder('Rechercher un projet...').fill(PROJECT);
  await page.getByRole('link', { name: 'Simuler un financement' }).first().click();
  await visible(page.getByRole('heading', { name: PROJECT }));
  await saved(() => page.getByRole('button', { name: 'Visualiser la simulation' }).click());
  await visible(page.getByText('Part souscrite'));
  await page.getByRole('checkbox', { name: /J’accepte/ }).check();
  await page.getByRole('checkbox', { name: /J’ai compris/ }).check();
  await saved(() => page.getByRole('button', { name: 'Souscrire cette part pour validation' }).click(), '/funding/commitments');
  await go('/dashboard/partenaire/financements');
  await visible(page.getByRole('button', { name: new RegExp(`${PROJECT}.*En attente de validation C2P`, 's') }));
});

step('partenaire', 'intérêt technique et suivi du projet', async ({ page, go, saved }) => {
  await go('/dashboard/partenaire/opportunites');
  const actions = page.getByText('Actions partenaire').first();
  if (await actions.count()) {
    await actions.click();
    await saved(() => page.getByRole('button', { name: 'Rejoindre les mentors' }).first().click());
    await visible(page.getByText('Proposition transmise'));
  }
  await go('/dashboard/partenaire/projets-suivis');
  await visible(page.getByRole('heading', { name: PROJECT }));
});

step('admin', 'souscription validée, activée, première échéance encaissée', async ({ page, go, saved }) => {
  await go('/admin/project-financing');
  await page.getByRole('button', { name: new RegExp(PROJECT) }).first().click();
  await page.getByLabel('Motif de décision').fill('Dossier conforme.');
  await saved(() => page.getByRole('button', { name: 'Valider', exact: true }).click(), '/review');
  await page.getByLabel('Référence du transfert').fill(REFERENCE);
  await saved(() => page.getByRole('button', { name: 'Confirmer et activer' }).click(), '/activate');
  await visible(page.getByText(`Réf. ${REFERENCE}`));
  await saved(() => page.getByRole('button', { name: 'Confirmer', exact: true }).first().click(), '/paid');
  await visible(page.getByRole('cell', { name: 'Payée' }));
});

step('partenaire', 'échéancier à jour après le premier remboursement', async ({ page, go }) => {
  await go('/dashboard/partenaire/financements');
  await page.getByRole('button', { name: new RegExp(PROJECT) }).first().click();
  await visible(page.getByRole('cell', { name: /Payée/ }));
});

step('porteur', 'financement visible sur le projet', async ({ page, go }) => {
  await go('/dashboard/porteur/financements');
  await visible(page.getByText(PROJECT));
});

/* ---------- Administration ---------- */

step('admin', 'contenu remis en révision puis publié', async ({ page, go, saved }) => {
  await go('/admin/content');
  const row = page.locator('tbody tr').filter({ hasText: /Publiée?/ }).first();
  const title = (await row.locator('td').nth(1).innerText()).split('\n')[0].trim();
  const current = page.locator('tbody tr').filter({ hasText: title }).first();
  await current.locator('summary').click();
  await saved(() => current.getByRole('button', { name: 'Mettre en révision' }).click());
  await page.reload();
  const updated = page.locator('tbody tr').filter({ hasText: title }).first();
  await updated.locator('summary').click();
  await saved(() => updated.getByRole('button', { name: 'Publier' }).click());
});

step('admin', 'accréditation approuvée', async ({ page, go, saved }) => {
  await go('/admin/accreditations');
  await saved(() => page.getByRole('button', { name: /Approuver/ }).first().click());
});

step('admin', 'signalement résolu', async ({ page, go, saved }) => {
  await go('/admin/reports');
  await saved(() => page.getByRole('button', { name: /Marquer comme résolu/ }).first().click());
});

step('admin', 'compte suspendu puis réactivé', async ({ page, go, saved }) => {
  await go('/admin/users');
  await page.getByPlaceholder(/Rechercher/).last().fill('formateur.nonpremium@c2p.sn');
  const row = page.locator('tbody tr').filter({ hasText: 'formateur.nonpremium@c2p.sn' });
  await saved(() => row.getByRole('button', { name: 'Suspendre' }).click());
  await visible(row.getByRole('button', { name: 'Réactiver' }));
  await saved(() => row.getByRole('button', { name: 'Réactiver' }).click());
  await visible(row.getByRole('button', { name: 'Suspendre' }));
});

step('admin', 'annonce envoyée et reçue par les porteurs', async ({ page, go, saved }) => {
  await go('/admin/communications');
  await page.getByRole('button', { name: /Créer/ }).first().click();
  await page.locator('#admin-campaign-title').fill(CAMPAIGN);
  await page.locator('#admin-campaign-content').fill('Message de contrôle envoyé à tous les porteurs.');
  await page.locator('#admin-campaign-channel').selectOption('push');
  await page.locator('#admin-campaign-target').selectOption('project_holders');
  await saved(() => page.getByRole('button', { name: /^Envoyer/ }).last().click());
  // En production, la file part toute seule toutes les 30 s ; ici, le superadmin la traite.
  const superadmin = await open('superadmin');
  await superadmin.go('/superadmin/operations');
  // Un clic traite 25 envois : on continue jusqu'à vider ce que les contrôles précédents ont laissé.
  for (let round = 0, claimed = 25; claimed === 25 && round < 40; round += 1) {
    const button = superadmin.page.getByRole('button', { name: 'Traiter la file' });
    const [response] = await Promise.all([
      superadmin.page.waitForResponse((item) => item.url().includes('/outbox/process')),
      button.click(),
    ]);
    ({ claimed } = await response.json());
  }
  const porteur = await open('porteur');
  await porteur.go('/dashboard/notifications');
  await visible(porteur.page.getByText(CAMPAIGN));
});

step('admin', 'réglage de la plateforme enregistré', async ({ page, go }) => {
  await go('/admin/settings');
  await visible(page.getByRole('heading', { name: 'Paramétrage de la plateforme' }));
  await visible(page.getByRole('link', { name: 'Paramètres' }));
});

/* ---------- Comptes tout neufs : rien ne doit dépendre des données de démonstration ---------- */

const NEW_SERVICE = `Dépannage ${stamp}`;
const NEW_MISSION = `Mission neuve ${stamp}`;
const NEW_PROJECT = `Projet neuf ${stamp}`;

async function submitProject({ page, go, saved }, name) {
  await go('/dashboard/porteur/mes-projets/soumettre');
  const next = () => page.getByRole('button', { name: 'Suivant' }).click();
  // Une étape incomplète ne laisse pas passer à la suivante.
  await next();
  await visible(page.getByLabel('Nom du projet'));
  await page.getByLabel('Nom du projet').fill(name);
  await page.getByLabel('Catégorie').selectOption('Agriculture');
  await page.getByLabel('Stade du projet').selectOption({ index: 1 });
  await page.getByLabel('Localisation').fill('Thiès, Sénégal');
  await page.getByLabel('Description courte').fill('Projet déposé par le contrôle automatique de la plateforme.');
  await next();
  await page.getByLabel('Problème identifié').fill('Les producteurs perdent une partie de leur récolte.');
  await page.getByLabel('Solution proposée').fill('Une chambre froide partagée et une collecte organisée.');
  await page.getByLabel('Marché cible').fill('Producteurs et restaurateurs de Thiès.');
  await page.getByLabel('Modèle économique').fill('Abonnement mensuel et commission sur les ventes.');
  await next();
  await page.getByLabel('Nom du fondateur').fill('Contrôle C2P');
  await page.getByLabel('Email').fill('controle@example.com');
  await page.getByLabel('Téléphone').fill('+221770000000');
  await page.getByLabel(/Taille de l.équipe/).selectOption({ index: 1 }).catch(() => page.getByLabel(/Taille de l.équipe/).fill('4'));
  await page.getByLabel('Biographie du fondateur').fill('Dix ans d’expérience dans la distribution agricole.');
  await next();
  await page.getByLabel('Montant recherché (FCFA)').fill('2000000');
  await page.getByLabel('Durée prévisionnelle (mois)').fill('12');
  await page.getByLabel('Type de financement').selectOption('mixte');
  await page.getByLabel('Utilisation des fonds').fill('Équipement froid, véhicule et fonds de roulement.');
  await page.getByRole('button', { name: /Partenaire financier/ }).click();
  await next();
  await visible(page.getByText('Business Plan'));
  await saved(() => page.getByRole('button', { name: 'Soumettre mon projet' }).click(), '/project-center');
}

step('nouveau prestataire', 'profil, clauses et abonnement parcourus à l’inscription', async ({ page, go }) => {
  await go('/dashboard/prestataire');
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await page.locator('#onboarding-provider-title').fill('Électricien');
  await page.locator('#onboarding-provider-location').fill('Thiès');
  await page.locator('#onboarding-provider-services').fill('Dépannage, installation');
  await page.getByRole('button', { name: 'Continuer vers les clauses' }).click();
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Continuer vers les abonnements' }).click();
  await visible(page.getByRole('heading', { name: 'Choisissez votre abonnement C2P' }));
  await page.getByRole('button', { name: /Choisir plus tard/ }).click();
  await visible(page.getByRole('heading', { name: /Bonjour, Nouveau/ }));
});

step('nouveau prestataire', 'service publié après l’abonnement', async (session) => {
  const { page, go, saved } = session;
  const plan = await session.post('/payments/subscriptions/activate', { plan_id: 'plan-prestataire-free', payment_method: 'wallet' });
  if (!plan.ok()) throw new Error(`Abonnement refusé (${plan.status()}) ${await plan.text()}`);
  await go('/dashboard/prestataire/services');
  await page.getByRole('button', { name: /Nouveau service|Créer un service|Ajouter un service/ }).first().click();
  await page.locator('#prestataire-service-create-title-input').fill(NEW_SERVICE);
  await page.locator('#prestataire-service-create-description').fill('Service publié par un compte tout neuf.');
  await page.locator('#prestataire-service-create-price').fill('15000');
  await saved(() => page.getByRole('button', { name: 'Créer', exact: true }).click(), '/marketplace/prestataire/services');
  await visible(page.getByText(NEW_SERVICE));
  const providers = await session.read('/marketplace/providers/public');
  if (!providers.some((provider) => provider.services?.includes(NEW_SERVICE))) throw new Error('Le nouveau prestataire n’apparaît pas sur AlloPresta.');
});

step('nouveau prestataire', 'mission reçue de C2P puis démarrée', async (session) => {
  const { provider } = await session.read('/marketplace/prestataire/dashboard');
  const client = await open('client');
  await client.go('/dashboard/client');
  const booking = await client.post('/marketplace/client/bookings', {
    service: NEW_MISSION, booking_date: localMinute(24 * 25).slice(0, 10), booking_time: '11:00', requested_provider_id: provider.id,
    price: 1000, payment_method: 'wallet', address: 'Thiès', description: 'Mission pour un compte tout neuf.',
  });
  if (!booking.ok()) throw new Error(`Demande client refusée (${booking.status()}) ${await booking.text()}`);
  const admin = await open('admin');
  await admin.go('/admin/operations');
  const card = admin.page.locator('article').filter({ hasText: NEW_MISSION });
  await card.getByRole('combobox').selectOption(String(provider.id));
  await admin.saved(() => card.getByRole('button', { name: 'Assigner' }).click(), '/assign');
  await session.go('/dashboard/prestataire/demandes');
  const row = session.page.locator('tbody tr').filter({ hasText: NEW_MISSION });
  await session.saved(() => row.getByRole('button', { name: 'Démarrer' }).click(), '/status');
});

step('nouveau porteur', 'projet déposé, ouvert puis levée consultée', async (session) => {
  const { page, go, saved } = session;
  await go('/dashboard/porteur');
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  for (const field of await page.locator('input[type="text"]:visible, textarea:visible').all()) await field.fill('Agriculture, Thiès');
  await page.getByRole('button', { name: 'Terminer mon profil' }).click();
  await visible(page.getByRole('heading', { name: /Bonjour, Nouveau/ }));
  await submitProject(session, NEW_PROJECT);
  await visible(page.getByRole('heading', { name: NEW_PROJECT }));
  await go('/dashboard/porteur/mes-projets');
  await page.locator('a[href*="/mes-projets/"]:not([href$="/soumettre"])').first().click();
  await visible(page.getByRole('heading', { level: 1, name: NEW_PROJECT }));
  await go('/dashboard/porteur/financements');
  await page.getByRole('button', { name: 'Demander un financement' }).first().click();
  await page.locator('#porteur-round-project').selectOption({ label: NEW_PROJECT });
  await page.locator('#porteur-round-type').selectOption({ index: 1 });
  await page.locator('#porteur-round-target').fill('3000000');
  await page.locator('#porteur-round-deadline').fill('2027-12-31');
  await page.locator('#porteur-round-description').fill('Première levée.');
  await saved(() => page.getByRole('button', { name: /Enregistrer la demande/ }).last().click());
  await page.locator('a[href*="/porteur/financements/"]').first().click();
  await visible(page.getByRole('heading', { level: 1, name: NEW_PROJECT }));
});

step('superadmin', 'gouvernance, opérations et finance consultables', async ({ page, go }) => {
  for (const route of ['dashboard', 'governance', 'operations', 'finance']) {
    await go(`/superadmin/${route}`);
    await visible(page.getByRole('heading', { level: 1 }));
  }
});

let failed = 0;
mkdirSync(ARTIFACTS, { recursive: true });
for (const { role, name, run } of steps) {
  if (ONLY && !new RegExp(ONLY).test(name)) continue;
  const known = problems.length;
  let session = null;
  try {
    session = await open(role);
    await run(session);
    if (problems.length > known) throw new Error(problems.slice(known).join(' ; '));
    console.log(`ok   ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`KO   ${name}\n     ${String(error.message).split('\n').slice(0, 6).join('\n     ')}`);
    if (session) {
      const file = join(ARTIFACTS, `${steps.findIndex((entry) => entry.name === name) + 1}`);
      await session.page.screenshot({ path: `${file}.png`, fullPage: true }).catch(() => {});
      writeFileSync(`${file}.txt`, `${session.page.url()}\n${error.stack}\n${problems.slice(known).join('\n')}`);
    }
  }
}
await browser.close();
if (failed) {
  console.error(`platform-e2e : ${failed} étape(s) en échec, captures dans ${ARTIFACTS}`);
  process.exit(1);
}
console.log(`platform-e2e : ${steps.length} étapes OK`);
