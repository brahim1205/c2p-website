// Parcours complet du formateur dans un vrai navigateur, contre l'API et la base de test :
// creation d'un cours de A a Z, evaluations, classes virtuelles, apprenants, annonces, avis,
// communaute et revenus. Chaque action doit aboutir cote serveur, sans erreur JS ni appel en echec.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const FRONT_URL = process.env.FRONT_URL ?? 'http://localhost:3000';
const API_URL = process.env.API_URL ?? 'http://localhost:3003/api';
const PASSWORD = process.env.C2P_PASSWORD ?? ['password', '123'].join('');
const LEARNER_SECRET = ['Pass', 'w0rd!', 'E2e'].join('');
const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
const ARTIFACTS = process.env.C2P_E2E_ARTIFACTS ?? 'test-results/formateur-e2e';
const ONLY = process.env.C2P_E2E_ONLY ?? '';
const TIMEOUT = 15_000;

const stamp = Date.now().toString(36);
const state = {};
const steps = [];
const step = (name, run) => steps.push({ name, run });

const isoDay = (offsetDays) => {
  const date = new Date(Date.now() + offsetDays * 86_400_000);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};
const visible = (locator) => locator.first().waitFor({ state: 'visible' });
const hidden = (locator) => locator.first().waitFor({ state: 'hidden' });

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-FR' });
const login = await context.request.post(`${API_URL}/auth/login`, { data: { email: 'formateur@c2p.sn', password: PASSWORD } });
if (!login.ok()) throw new Error(`Connexion formateur impossible (${login.status()})`);

const page = await context.newPage();
page.setDefaultTimeout(TIMEOUT);
const problems = [];
// Les confirmations du navigateur (envoi d'annonce...) sont acceptees, comme le ferait le formateur.
page.on('dialog', (dialog) => void dialog.accept());
page.on('pageerror', (error) => problems.push(`erreur JS : ${error.message}`));
page.on('response', (response) => {
  const url = response.url();
  if (url.startsWith(API_URL) && response.status() >= 400) {
    problems.push(`API ${response.status()} ${response.request().method()} ${url.slice(API_URL.length)}`);
  }
});

/** Runs `action` and waits for the write request it triggers (POST/PUT/PATCH/DELETE) to succeed. */
async function saved(action, urlPart) {
  const response = page.waitForResponse((candidate) =>
    candidate.url().startsWith(API_URL)
    && candidate.request().method() !== 'GET'
    && !candidate.url().includes('/monitoring/')
    && (!urlPart || candidate.url().includes(urlPart)));
  await action();
  const result = await response;
  if (result.status() >= 400) throw new Error(`${result.request().method()} ${result.url().slice(API_URL.length)} -> ${result.status()}`);
  return result;
}

const go = async (route) => {
  await page.goto(`${FRONT_URL}/dashboard/formateur/${route}`);
  await page.waitForLoadState('networkidle', { timeout: 8_000 }).catch(() => {});
};
const studio = (panel) => page.goto(`${FRONT_URL}/dashboard/formateur/mes-cours/${state.courseId}/gerer/${panel}`);

step('création d’un cours avec l’assistant', async () => {
  await page.goto(`${FRONT_URL}/dashboard/formateur/mes-cours/nouveau`);
  await page.locator('button[aria-pressed]').first().click();
  await page.getByRole('button', { name: 'Continuer' }).click();
  state.title = `Cours E2E ${stamp}`;
  await page.getByLabel('Titre provisoire du cours').fill(state.title);
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.locator('button[aria-pressed]').first().click();
  await saved(() => page.getByRole('button', { name: 'Créer le cours' }).click());
  await page.waitForURL(/\/gerer\/objectifs$/);
  state.courseId = decodeURIComponent(page.url().match(/mes-cours\/([^/]+)\/gerer/)[1]);
});

step('objectifs et public cible', async () => {
  const objectives = page.getByRole('textbox', { name: /Que vont apprendre/ });
  for (const [index, text] of ['Construire un tableau de suivi', 'Calculer une marge', 'Automatiser un rapport', 'Présenter ses résultats'].entries()) {
    await objectives.nth(index).fill(text);
    await saved(() => objectives.nth(index).blur());
  }
  const audience = page.getByRole('textbox', { name: /À qui ce cours/ }).first();
  await audience.fill('Commerçants et gérants de PME');
  await saved(() => audience.blur());
});

const addLesson = async (type, title) => {
  await page.getByRole('button', { name: 'Élément du programme' }).first().click();
  await page.getByRole('button', { name: new RegExp(`^${type}`) }).click();
  await page.getByPlaceholder(/Titre de la leçon/).fill(title);
  await saved(() => page.getByRole('button', { name: 'Ajouter la leçon' }).click());
  await visible(page.getByText(title));
  const row = page.locator('li, div').filter({ hasText: title }).filter({ has: page.getByRole('button', { name: 'Modifier le contenu' }) }).last();
  await row.getByRole('button', { name: 'Modifier le contenu' }).click();
};

step('programme : section, leçon vidéo en aperçu, article', async () => {
  await studio('programme');
  await page.getByRole('button', { name: 'Ajouter une section' }).click();
  await page.getByLabel('Nouvelle section').fill('Introduction');
  await saved(() => page.getByRole('button', { name: 'Ajouter la section' }).click());

  await addLesson('Vidéo', 'Bienvenue dans le cours');
  await saved(() => page.locator('input[type=file][accept*="video"]').first().setInputFiles(join(FIXTURES, 'sample.mp4')), '/uploads');
  await visible(page.getByRole('button', { name: 'Remplacer' }));
  await saved(() => page.getByLabel(/Aperçu gratuit/).check());

  await addLesson('Article', 'Les bases du tableur');
  const content = page.getByLabel("Contenu de l'article");
  await content.fill('Un tableur organise les données en lignes et en colonnes.');
  await saved(() => content.blur());
});

step('page d’accueil du cours', async () => {
  await studio('accueil');
  for (const [label, value] of [
    ['Sous-titre du cours', 'Maîtrisez les tableaux pour piloter votre activité'],
    ['Description du cours', 'Un cours pratique pour gérer son commerce avec un tableur, pas à pas.'],
  ]) {
    await page.getByLabel(label).fill(value);
    await saved(() => page.getByLabel(label).blur());
  }
  await visible(page.getByText(/Durée actuelle des leçons/));
  await saved(() => page.locator('input[type=file][accept*="image"]').first().setInputFiles(join(FIXTURES, 'cover.png')), '/uploads');
});

step('tarif payant', async () => {
  await studio('tarifs');
  await saved(() => page.getByRole('button', { name: /Payant/ }).click());
  const price = page.getByRole('textbox', { name: /^Prix/ });
  await price.fill('15000');
  await saved(() => price.blur());
  await visible(page.getByText('15 000 FCFA'));
});

step('soumission du cours pour validation', async () => {
  await page.getByRole('button', { name: 'Soumettre pour validation' }).click();
  await saved(() => page.getByRole('button', { name: 'Soumettre le cours' }).click());
  await visible(page.getByRole('button', { name: 'Retirer de la validation' }));
});

step('création d’un quiz', async () => {
  await go('evaluations');
  await page.getByRole('button', { name: 'Nouvel examen' }).click();
  state.exam = `Quiz E2E ${stamp}`;
  await page.getByLabel(/^Titre/).fill(state.exam);
  await page.getByLabel('Formation associée').selectOption({ label: 'React et interfaces modernes' });
  await page.getByLabel(/^Date/).fill(isoDay(21));
  await saved(() => page.getByRole('button', { name: 'Créer l’évaluation' }).click());
  await visible(page.getByText(state.exam));
});

step('classe virtuelle : programmer, démarrer, terminer', async () => {
  await go('classes-virtuelles/nouvelle');
  state.klass = `Classe E2E ${stamp}`;
  await page.getByLabel(/^Titre de la session/).fill(state.klass);
  await page.getByLabel('Formation associée').selectOption({ label: 'React et interfaces modernes' });
  await page.getByLabel(/^Date/).fill(isoDay(14));
  await page.getByLabel(/^Heure/).fill('10:00');
  await page.getByLabel(/^Durée/).selectOption({ label: '1 heure' });
  await saved(() => page.getByRole('button', { name: 'Programmer la classe' }).click());
  await page.waitForURL(/classes-virtuelles$/);

  const card = (button) => page.locator('article, li, div').filter({ hasText: state.klass }).filter({ has: page.getByRole('button', { name: button }) }).last();
  await saved(() => card('Démarrer').getByRole('button', { name: 'Démarrer' }).click());
  await saved(() => card('Terminer').getByRole('button', { name: 'Terminer' }).click());
  await page.getByRole('button', { name: 'Terminées' }).click();
  await visible(page.getByText(state.klass));
});

step('inscription d’un apprenant qui vient de créer son compte', async () => {
  state.learner = `e2e.${stamp}@example.com`;
  const anonymous = await browser.newContext();
  const created = await anonymous.request.post(`${API_URL}/auth/register`, {
    data: { email: state.learner, password: LEARNER_SECRET, firstName: 'Awa', lastName: `E2E ${stamp}`, role: 'apprenant', acceptTerms: true },
  });
  await anonymous.close();
  if (!created.ok()) throw new Error(`Création du compte apprenant impossible (${created.status()})`);

  await go('apprenants');
  await page.getByRole('button', { name: 'Inscrire un apprenant' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('select').selectOption({ label: 'React et interfaces modernes' });
  await dialog.locator('input[type=email]').fill(state.learner);
  await saved(() => dialog.getByRole('button', { name: 'Inscrire' }).click(), '/learners');
  await hidden(dialog);
  await visible(page.getByText(`Awa E2E ${stamp}`));
});

step('correction d’un rendu en retard', async () => {
  const learner = await browser.newContext();
  const session = await learner.request.post(`${API_URL}/auth/login`, { data: { email: state.learner, password: LEARNER_SECRET } });
  const { csrfToken } = await session.json();
  const snapshot = await (await learner.request.get(`${API_URL}/learning/apprenant/exams`)).json();
  const project = (snapshot.exams ?? snapshot).find((exam) => exam.type === 'project' && exam.status === 'ongoing');
  if (!project) throw new Error('Aucun projet ouvert pour l’apprenant');
  const sent = await learner.request.post(`${API_URL}/learning/apprenant/exams/${encodeURIComponent(project.id)}/submissions`, {
    headers: { 'x-csrf-token': csrfToken },
    data: { file_name: 'Réponse texte', file_url: `Rendu E2E ${stamp}` },
  });
  await learner.close();
  if (!sent.ok()) throw new Error(`Rendu apprenant refusé (${sent.status()})`);

  await go('evaluations');
  await page.getByRole('button', { name: /Soumissions à corriger/ }).click();
  const row = page.getByRole('row').filter({ hasText: `Awa E2E ${stamp}` });
  await row.getByRole('button', { name: 'Corriger', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(/^Note/).fill('15');
  await dialog.getByLabel(/^Commentaire pour/).fill('Bon travail, pensez à justifier vos choix.');
  await saved(() => dialog.getByRole('button', { name: 'Publier la correction' }).click());
  await hidden(dialog);
  await visible(row.getByText('15/20'));
});

step('annonce aux apprenants', async () => {
  await go('annonces');
  await page.getByLabel(/^Formation/).selectOption({ index: 1 });
  await page.getByLabel(/^Titre/).fill(`Annonce E2E ${stamp}`);
  await page.getByLabel(/^Message/).fill('La séance de vendredi est avancée à 9 h.');
  await saved(() => page.getByRole('button', { name: 'Envoyer' }).click());
  await visible(page.getByText(`Annonce E2E ${stamp}`));
});

step('réponse à un avis', async () => {
  await go('avis');
  await page.getByRole('button', { name: 'Sans réponse' }).click();
  state.reply = `Merci pour votre retour (${stamp})`;
  await page.getByRole('textbox', { name: /Votre réponse à/ }).first().fill(state.reply);
  await saved(() => page.getByRole('button', { name: 'Publier la réponse' }).first().click());
  await visible(page.getByText(state.reply));
});

step('réponse à une question de la communauté', async () => {
  await go('communaute');
  state.comment = `Réponse E2E ${stamp}`;
  const reply = page.getByPlaceholder('Répondre au commentaire...').first();
  await reply.fill(state.comment);
  await saved(() => reply.locator('xpath=following::button[normalize-space()="Répondre"][1]').click());
  await visible(page.getByText(state.comment));
});

step('compte de versement et demande de retrait', async () => {
  await go('revenus');
  await page.locator('select').first().selectOption({ label: 'Wave' });
  await page.getByPlaceholder('Nom du bénéficiaire').fill('Aminata Diop');
  await page.getByPlaceholder('IBAN, numéro ou identifiant').fill('+221770000000');
  await page.getByPlaceholder('Libellé interne').fill(`Wave E2E ${stamp}`);
  await saved(() => page.getByRole('button', { name: 'Ajouter le compte' }).click());
  await visible(page.getByText(`Wave E2E ${stamp}`));
  await page.locator('select').filter({ hasText: 'Sélectionner un compte' }).selectOption({ index: 1 });
  await page.getByPlaceholder('Montant à retirer (FCFA)').fill('1000');
  await saved(() => page.getByRole('button', { name: 'Envoyer la demande' }).click());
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
console.log(`formateur-e2e : ${steps.length} étapes OK`);
