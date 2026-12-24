#!/usr/bin/env node
// Copie hors serveur des sauvegardes PostgreSQL vers un bucket S3 compatible (Cloudflare R2).
// Aucune dependance : signature AWS SigV4 avec node:crypto.
//
// Variables (les BACKUP_S3_* priment, sinon reprise des UPLOAD_S3_* pour endpoint, region et cles) :
//   BACKUP_S3_ENDPOINT, BACKUP_S3_REGION, BACKUP_S3_ACCESS_KEY_ID, BACKUP_S3_SECRET_ACCESS_KEY
//   BACKUP_S3_BUCKET (obligatoire, bucket PRIVE distinct du bucket public des uploads)
//   BACKUP_S3_KEY_PREFIX (defaut: postgres)
//
// Usage :
//   node postgres-backup-offsite.mjs --ensure-bucket            cree le bucket s'il n'existe pas
//   node postgres-backup-offsite.mjs <fichier> [<fichier>...]   envoie les fichiers (ignore ceux deja presents)
//   node postgres-backup-offsite.mjs --verify <fichier>...       compare la copie distante au fichier local (sha256)
//   node postgres-backup-offsite.mjs --download <nom> <dest>     rapatrie une sauvegarde (restauration)
import { createHash, createHmac } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const env = process.env;
const config = {
  endpoint: (env.BACKUP_S3_ENDPOINT || env.UPLOAD_S3_ENDPOINT || '').replace(/\/+$/, ''),
  region: env.BACKUP_S3_REGION || env.UPLOAD_S3_REGION || 'auto',
  accessKeyId: env.BACKUP_S3_ACCESS_KEY_ID || env.UPLOAD_S3_ACCESS_KEY_ID || '',
  secretAccessKey: env.BACKUP_S3_SECRET_ACCESS_KEY || env.UPLOAD_S3_SECRET_ACCESS_KEY || '',
  bucket: env.BACKUP_S3_BUCKET || '',
  prefix: (env.BACKUP_S3_KEY_PREFIX ?? 'postgres').replace(/^\/+|\/+$/g, ''),
};

for (const [name, value] of Object.entries(config)) {
  if (!value && name !== 'prefix') {
    console.error(`Configuration manquante : ${name}`);
    process.exit(2);
  }
}
if (config.bucket === env.UPLOAD_S3_BUCKET) {
  console.error('BACKUP_S3_BUCKET doit etre distinct du bucket des uploads (qui est servi publiquement).');
  process.exit(2);
}

const sha256Hex = (data) => createHash('sha256').update(data).digest('hex');
const hmac = (key, data) => createHmac('sha256', key).update(data).digest();
const encodeKey = (key) => key.split('/').map(encodeURIComponent).join('/');

async function s3Request(method, objectKey, body = Buffer.alloc(0)) {
  const url = new URL(`${config.endpoint}/${config.bucket}${objectKey ? `/${encodeKey(objectKey)}` : ''}`);
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256Hex(body);
  const headers = {
    host: url.host,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  };
  const signedHeaders = Object.keys(headers).sort().join(';');
  const canonicalHeaders = Object.keys(headers).sort().map((name) => `${name}:${headers[name]}\n`).join('');
  const canonicalRequest = [method, url.pathname, '', canonicalHeaders, signedHeaders, payloadHash].join('\n');
  const scope = `${dateStamp}/${config.region}/s3/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256Hex(canonicalRequest)].join('\n');
  const signingKey = hmac(hmac(hmac(hmac(`AWS4${config.secretAccessKey}`, dateStamp), config.region), 's3'), 'aws4_request');
  const signature = createHmac('sha256', signingKey).update(stringToSign).digest('hex');

  const response = await fetch(url, {
    method,
    headers: {
      ...headers,
      authorization: `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
    },
    body: body.length > 0 ? body : undefined,
  });
  const buffer = Buffer.from(await response.arrayBuffer());
  return { status: response.status, text: buffer.toString('utf8'), buffer };
}

function errorCode(text) {
  return /<Code>([^<]+)<\/Code>/.exec(text)?.[1] ?? text.slice(0, 200);
}

async function ensureBucket() {
  const head = await s3Request('HEAD', '');
  if (head.status === 200) {
    console.log(`Bucket ${config.bucket} : present`);
    return;
  }
  const created = await s3Request('PUT', '');
  if (created.status === 200 || errorCode(created.text) === 'BucketAlreadyOwnedByYou') {
    console.log(`Bucket ${config.bucket} : cree`);
    return;
  }
  throw new Error(`Creation du bucket refusee (HTTP ${created.status}) : ${errorCode(created.text)}`);
}

async function uploadFile(filePath) {
  const objectKey = objectKeyFor(filePath);
  const head = await s3Request('HEAD', objectKey);
  if (head.status === 200) {
    console.log(`Deja present : ${objectKey}`);
    return;
  }
  const body = await readFile(filePath);
  const put = await s3Request('PUT', objectKey, body);
  if (put.status !== 200) {
    throw new Error(`Envoi refuse pour ${objectKey} (HTTP ${put.status}) : ${errorCode(put.text)}`);
  }
  console.log(`Envoye : ${objectKey} (${body.length} octets)`);
}

const objectKeyFor = (filePath) => [config.prefix, path.basename(filePath)].filter(Boolean).join('/');

async function verifyFile(filePath) {
  const objectKey = objectKeyFor(filePath);
  const remote = await s3Request('GET', objectKey);
  if (remote.status !== 200) {
    throw new Error(`Copie distante introuvable : ${objectKey} (HTTP ${remote.status})`);
  }
  if (sha256Hex(remote.buffer) !== sha256Hex(await readFile(filePath))) {
    throw new Error(`Copie distante differente du fichier local : ${objectKey}`);
  }
  console.log(`Verifie : ${objectKey}`);
}

async function downloadFile(name, destination) {
  const objectKey = objectKeyFor(name);
  const remote = await s3Request('GET', objectKey);
  if (remote.status !== 200) {
    throw new Error(`Telechargement impossible : ${objectKey} (HTTP ${remote.status})`);
  }
  await writeFile(destination, remote.buffer, { mode: 0o600 });
  console.log(`Telecharge : ${objectKey} -> ${destination}`);
}

const args = process.argv.slice(2);
try {
  if (args[0] === '--download') {
    await downloadFile(args[1], args[2]);
    process.exit(0);
  }
  if (args[0] === '--verify') {
    for (const file of args.slice(1)) {
      await verifyFile(file);
    }
    process.exit(0);
  }
  if (args.includes('--ensure-bucket')) {
    await ensureBucket();
  }
  for (const file of args.filter((arg) => !arg.startsWith('--'))) {
    await uploadFile(file);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
