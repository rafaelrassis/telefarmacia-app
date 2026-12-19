#!/usr/bin/env node
// Copia os arquivos já existentes no volume persistente para o S3.
//
// Uso (rodar NO serviço que tem o volume montado, ex. `railway run` /
// Render Shell, com S3_BUCKET e credenciais no ambiente):
//
//   node scripts/copiar-uploads-s3.mjs            # executa
//   node scripts/copiar-uploads-s3.mjs --dry-run  # só lista
//   node scripts/copiar-uploads-s3.mjs --force    # reenvia o que já existe
//
// Idempotente: por padrão pula a key que já está no bucket. Não apaga nada do
// volume — a remoção é manual, depois de conferir.

import { readdir, readFile, stat } from 'fs/promises';
import path from 'path';
import { UPLOAD_DIR, storageDriver, putObject, objectExists } from '../src/utils/storage.js';

const DRY   = process.argv.includes('--dry-run');
const FORCE = process.argv.includes('--force');

const CONTENT_TYPE = {
  '.pdf':  'application/pdf',
  '.png':  'image/png',
  '.jpg':  'image/jpeg',
  '.jpeg': 'image/jpeg',
};

if (storageDriver !== 's3') {
  console.error('S3_BUCKET não está definido — nada a fazer (driver atual: local).');
  process.exit(1);
}

async function* walk(dir, base = '') {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch (err) {
    if (err.code === 'ENOENT') return;
    throw err;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    const rel  = base ? `${base}/${entry.name}` : entry.name;
    if (entry.isDirectory()) yield* walk(full, rel);
    else if (entry.isFile()) yield { full, rel };
  }
}

const counts = { enviados: 0, pulados: 0, erros: 0, bytes: 0 };

console.log(`Origem: ${UPLOAD_DIR}`);
console.log(`Destino: s3://${process.env.S3_BUCKET}/${process.env.S3_PREFIX ?? 'uploads/'}`);
console.log(DRY ? '\n-- DRY RUN --\n' : '');

for await (const { full, rel } of walk(UPLOAD_DIR)) {
  try {
    if (!FORCE && await objectExists(rel)) {
      counts.pulados++;
      console.log(`skip   ${rel}`);
      continue;
    }

    const { size } = await stat(full);

    if (DRY) {
      console.log(`would  ${rel} (${size} bytes)`);
      counts.enviados++;
      counts.bytes += size;
      continue;
    }

    const ext = path.extname(rel).toLowerCase();
    await putObject(rel, await readFile(full), CONTENT_TYPE[ext] || 'application/octet-stream');

    counts.enviados++;
    counts.bytes += size;
    console.log(`ok     ${rel} (${size} bytes)`);
  } catch (err) {
    counts.erros++;
    console.error(`ERRO   ${rel}: ${err.message}`);
  }
}

console.log(`\nenviados=${counts.enviados} pulados=${counts.pulados} erros=${counts.erros} total=${(counts.bytes / 1024).toFixed(1)} KiB`);
process.exit(counts.erros > 0 ? 1 : 0);
