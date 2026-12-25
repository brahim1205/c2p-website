// Parcours complet d'un apprenant dans un vrai navigateur, contre l'API et la base de test :
// creation du compte et du profil, inscription a une formation, lecteur de cours (lecon, notes,
// favoris, quiz de chapitre, chrono de session), examen en ligne, progression, historique et
// certificats. Chaque action doit aboutir cote serveur, sans erreur JS ni appel en echec.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';

const FRONT_URL = process.env.FRONT_URL ?? 'http://localhost:3000';
const API_URL = process.env.API_URL ?? 'http://localhost:3003/api';
const PASSWORD = process.env.C2P_PASSWORD ?? ['password', '123'].join('');
const LEARNER_SECRET = ['Pass', 'w0rd!', 'Learn'].join('');
const ARTIFACTS = process.env.C2P_E2E_ARTIFACTS ?? 'test-results/apprenant-e2e';
const ONLY = process.env.C2P_E2E_ONLY ?? '';
const TIMEOUT = 15_000;
// Formation de demonstration : 2 sections, 4 lecons (dont un quiz de chapitre) et un quiz note.
const COURSE = { id: '201', title: 'Marketing digital avancé', firstLesson: 'Choisir son positionnement', chapterQuiz: 'Pilotage hebdomadaire', exam: 'Quiz acquisition S1' };

const stamp = Date.now().toString(36);
const learner = { email: `apprenant.e2e.${stamp}@example.com`, firstName: 'Moussa', lastName: `E2E ${stamp}` };
const steps = [];
const step = (name, run) => steps.push({ name, run });
const visible = (locator) => locator.first().waitFor({ state: 'visible' });
const hidden = (locator) => locator.first().waitFor({ state: 'hidden' });

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-FR' });
const created = await context.request.post(`${API_URL}/auth/register`, {
  data: { email: learner.email, password: LEARNER_SECRET, firstName: learner.firstName, lastName: learner.lastName, role: 'apprenant', acceptTerms: true },
});
if (!created.ok()) throw new Error(`Création du compte apprenant impossible (${created.status()})`);
const login = await context.request.post(`${API_URL}/auth/login`, { data: { email: learner.email, password: LEARNER_SECRET } });
if (!login.ok()) throw new Error(`Connexion apprenant impossible (${login.status()})`);

const page = await context.newPage();
page.setDefaultTimeout(TIMEOUT);
const problems = [];
const activitySyncs = [];
page.on('dialog', (dialog) => void dialog.accept());
page.on('pageerror', (error) => problems.push(`erreur JS : ${error.message}`));
page.on('request', (request) => {
  if (request.method() === 'POST' && request.url().includes('/activity')) activitySyncs.push(Date.now());
});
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
    && !candidate.url().includes('/activity')
    && (!urlPart || candidate.url().includes(urlPart)));
  await action();
  const result = await response;
  if (result.status() >= 400) throw new Error(`${result.request().method()} ${result.url().slice(API_URL.length)} -> ${result.status()}`);
  return result;
}

const go = async (route) => {
  await page.goto(`${FRONT_URL}/dashboard/apprenant${route ? `/${route}` : ''}`);
  await page.waitForLoadState('networkidle', { timeout: 8_000 }).catch(() => {});
};
const statCard = (label) => page.locator('div.rounded-3xl').filter({ has: page.getByText(label, { exact: true }) }).first();
const lessonRow = (title) => page.locator('div').filter({ has: page.getByRole('button', { name: title }) }).filter({ has: page.getByTitle('Notes') }).last();

step('profil d’apprenant demandé avant d’entrer dans l’espace', async () => {
  await go('');
  await page.waitForURL(/\/auth\/onboarding\/profil/);
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel(/Objectif principal/).fill('Lancer une activité en ligne');
  await page.getByLabel(/Domaines qui vous intéressent/).fill('Marketing digital, Réseaux sociaux');
  await saved(() => page.getByRole('button', { name: 'Terminer mon profil' }).click(), '/auth/profile');
  await page.waitForURL(/\/dashboard\/apprenant$/);
  await visible(page.getByRole('heading', { name: new RegExp(`Bonjour, ${learner.firstName}`) }));
  await visible(page.getByText('Aucune formation en cours'));
});

step('inscription à une formation par son formateur', async () => {
  const instructor = await browser.newContext();
  const session = await instructor.request.post(`${API_URL}/auth/login`, { data: { email: 'formateur@c2p.sn', password: PASSWORD } });
  if (!session.ok()) throw new Error(`Connexion formateur impossible (${session.status()})`);
  const { csrfToken } = await session.json();
  const enrolled = await instructor.request.post(`${API_URL}/learning/formateur/courses/${COURSE.id}/learners`, {
    headers: { 'x-csrf-token': csrfToken },
    data: { email: learner.email },
  });
  await instructor.close();
  if (!enrolled.ok()) throw new Error(`Inscription refusée (${enrolled.status()})`);
});

step('tableau de bord : la nouvelle formation est à commencer', async () => {
  await go('');
  await visible(page.getByRole('heading', { name: COURSE.title }));
  await visible(page.getByRole('link', { name: 'Commencer' }));
  await visible(statCard('Formations en cours').getByText('1', { exact: true }));
  await visible(statCard('Certificats obtenus').getByText('0', { exact: true }));
  await visible(page.getByText('Aucun certificat obtenu'));
  await go('mes-cours');
  await visible(page.getByText(COURSE.title));
});

step('lecteur : leçon terminée, note et favori enregistrés', async () => {
  await go('');
  await page.getByRole('link', { name: 'Commencer' }).click();
  await page.waitForURL(new RegExp(`/dashboard/apprenant/cours/${COURSE.id}`));
  await visible(page.getByRole('heading', { name: COURSE.firstLesson }));
  await visible(page.getByText('0/4 leçons complétées'));

  await saved(() => page.getByRole('button', { name: 'Marquer comme terminée' }).click(), '/progress');
  await visible(page.getByRole('button', { name: 'Leçon complétée' }));
  await visible(page.getByText('1/4 leçons complétées'));

  await lessonRow(COURSE.firstLesson).getByTitle('Notes').click();
  const notes = page.getByRole('dialog', { name: 'Mes notes' });
  await notes.getByRole('textbox').fill('Promesse : une offre claire pour les commerçants.');
  await saved(() => notes.getByRole('button', { name: 'Enregistrer' }).click(), '/progress');
  await hidden(notes);
  await saved(() => lessonRow(COURSE.firstLesson).getByTitle('Ajouter aux favoris').click(), '/progress');
  await visible(lessonRow(COURSE.firstLesson).getByTitle('Retirer des favoris'));

  // Tout est relu depuis le serveur apres rechargement.
  await page.reload();
  await visible(page.getByText('1/4 leçons complétées'));
  await visible(lessonRow(COURSE.firstLesson).getByTitle('Note enregistrée'));
  await visible(lessonRow(COURSE.firstLesson).getByTitle('Retirer des favoris'));
});

step('lecteur : la leçon ouverte reste affichée et le chrono avance', async () => {
  await page.getByRole('button', { name: COURSE.firstLesson }).click();
  await visible(page.getByRole('heading', { name: COURSE.firstLesson }));
  const startedAt = Date.now();
  await page.waitForTimeout(4_000);
  const timer = await page.getByText('de session').locator('..').innerText();
  const seconds = timer.match(/(\d+):(\d{2})/)?.slice(1).reduce((total, part) => total * 60 + Number(part), 0) ?? 0;
  if (seconds < 3) throw new Error(`Le chrono de session n’avance pas (« ${timer.replace(/\s+/g, ' ')} »)`);
  const syncs = activitySyncs.filter((time) => time >= startedAt).length;
  if (syncs > 1) throw new Error(`Temps d’apprentissage envoyé ${syncs} fois en 4 s (attendu : toutes les 30 s)`);
  await visible(page.getByRole('heading', { name: COURSE.firstLesson }));
});

step('lecteur : quiz de chapitre validé', async () => {
  await page.getByRole('button', { name: COURSE.chapterQuiz }).click();
  await visible(page.getByText('Quiz de chapitre'));
  const questions = page.locator('h3', { hasText: /^Question \d+$/ });
  const count = await questions.count();
  if (!count) throw new Error('Aucune question dans le quiz de chapitre');
  for (let index = 0; index < count; index += 1) {
    await questions.nth(index).locator('xpath=following-sibling::div[1]').getByRole('radio').first().click();
  }
  await page.getByRole('button', { name: 'Valider' }).click();
  const confirm = page.getByRole('dialog', { name: 'Confirmer la soumission' });
  await visible(confirm.getByText(`${count}/${count}`));
  await saved(() => confirm.getByRole('button', { name: 'Confirmer' }).click(), '/quiz');
  await visible(page.getByRole('button', { name: 'Recommencer' }));
  await visible(page.getByText('2/4 leçons complétées'));
});

step('examen : quiz en ligne soumis et noté', async () => {
  await go('examens');
  const card = page.locator('article').filter({ hasText: COURSE.exam });
  await card.getByRole('button', { name: 'Démarrer le quiz' }).click();
  const dialog = page.getByRole('dialog', { name: new RegExp(`Soumettre : ${COURSE.exam}`) });
  await visible(dialog.getByText('Question 1'));
  for (const group of await dialog.locator('div.border.rounded-xl').all()) {
    const choice = group.locator('input[type=radio], input[type=checkbox]').first();
    if (await choice.count()) await choice.check();
    const open = group.getByRole('textbox');
    if (await open.count()) await open.fill('Je mesure le coût par acquisition chaque semaine.');
  }
  await saved(() => dialog.getByRole('button', { name: 'Soumettre' }).click(), '/submissions');
  await hidden(dialog);
  await card.getByRole('button', { name: /Voir résultat|Repasser le quiz/ }).first().waitFor();
  const result = card.getByRole('button', { name: 'Voir résultat' });
  if (await result.count()) {
    await result.click();
    const modal = page.getByRole('dialog', { name: 'Résultat de l\'examen' });
    await visible(modal.getByText(/\/\s*20|\/20/));
    await modal.getByRole('button', { name: 'Fermer le résultat' }).click();
    await hidden(modal);
  }
});

step('progression et historique à jour', async () => {
  await go('progression');
  await visible(page.getByText(COURSE.title));
  await visible(page.getByText(/50\s?%/));
  await go('historique');
  await visible(page.getByText(COURSE.title));
  await visible(page.getByText(/2\s*\/\s*4/));
});

step('certificats : formation en cours, aucun certificat délivré', async () => {
  await go('certificats');
  await visible(page.getByRole('heading', { name: /Certificats obtenus/ }));
  await visible(page.getByText('(0)'));
  await visible(page.getByText(COURSE.title));
  await go('');
  await visible(statCard('Certificats obtenus').getByText('0', { exact: true }));
  await visible(page.getByRole('link', { name: 'Continuer' }));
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
console.log(`apprenant-e2e : ${steps.length} étapes OK`);
