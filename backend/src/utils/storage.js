// Camada de armazenamento de arquivos enviados/gerados (documentos de saúde e PII).
//
// Dois drivers:
//   • s3    — usado sempre que `S3_BUCKET` estiver definido (produção). Bucket
//             privado, Server-Side Encryption obrigatória, região sa-east-1 por
//             padrão (dado de saúde de paciente brasileiro — LGPD).
//             Fala o protocolo S3, não só a AWS: com `S3_ENDPOINT` apontando
//             para Cloudflare R2, Backblaze B2, Supabase Storage ou MinIO, o
//             resto do código não muda. Trocar de provedor é trocar env var.
//   • local — fallback em disco sob `UPLOAD_DIR`, para desenvolvimento e testes.
//
// As "keys" são sempre caminhos relativos e espelham exatamente o que já era
// gravado no volume (`receita-<id>.pdf`, `receitas/...`, `anexos/...`), de modo
// que as URLs `/uploads/...` persistidas no banco continuam válidas sem
// migração de dados.

import { createReadStream, existsSync, mkdirSync, promises as fsp } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, '../../../uploads');

const BUCKET   = (process.env.S3_BUCKET || '').trim();
const REGION   = (process.env.AWS_REGION || 'sa-east-1').trim();
const PREFIX   = (process.env.S3_PREFIX ?? 'uploads/').replace(/^\/+/, '');
const ENDPOINT = (process.env.S3_ENDPOINT || '').trim();

// Provedores S3-compatíveis que não são a AWS (R2, B2, MinIO) não suportam
// SSE por header nem virtual-hosted style de forma uniforme — a criptografia
// em repouso ali é configurada no bucket, não na requisição.
const IS_AWS = !ENDPOINT;

export const storageDriver = BUCKET ? 's3' : 'local';

// ── Validação de key ────────────────────────────────────────────────────────
// Nenhuma key vem direto do usuário (são todas montadas a partir de id de
// usuário/consulta), mas path traversal em dado de saúde não é algo que se
// confia à convenção — a checagem é explícita.

function assertKey(key) {
  if (typeof key !== 'string' || key.length === 0) throw new Error('storage: key vazia.');
  if (key.startsWith('/') || key.includes('\\') || key.split('/').includes('..')) {
    throw new Error('storage: key inválida.');
  }
  return key;
}

// ── Driver S3 (carregado sob demanda) ───────────────────────────────────────

let _s3 = null;

async function s3() {
  if (_s3) return _s3;
  const mod = await import('@aws-sdk/client-s3');
  _s3 = {
    mod,
    client: new mod.S3Client({
      region: REGION,
      ...(ENDPOINT ? { endpoint: ENDPOINT, forcePathStyle: true } : {}),
    }),
  };
  return _s3;
}

const s3Key = (key) => `${PREFIX}${key}`;

function isNotFound(err) {
  const code = err?.name || err?.Code;
  return code === 'NoSuchKey' || code === 'NotFound' || err?.$metadata?.httpStatusCode === 404;
}

// ── API pública ─────────────────────────────────────────────────────────────

/** Grava um Buffer. Em S3, sempre com SSE (AES256) e sem ACL pública. */
export async function putObject(key, body, contentType = 'application/octet-stream') {
  assertKey(key);

  if (storageDriver === 's3') {
    const { mod, client } = await s3();
    await client.send(new mod.PutObjectCommand({
      Bucket: BUCKET,
      Key: s3Key(key),
      Body: body,
      ContentType: contentType,
      ...(IS_AWS ? { ServerSideEncryption: 'AES256' } : {}),
    }));
    return key;
  }

  const filepath = path.join(UPLOAD_DIR, key);
  mkdirSync(path.dirname(filepath), { recursive: true });
  await fsp.writeFile(filepath, body);
  return key;
}

/**
 * Retorna `{ stream, contentType, contentLength }` ou `null` se não existir.
 * O chamador decide o Content-Type da resposta — o valor devolvido aqui é só
 * informativo.
 */
export async function getObject(key) {
  assertKey(key);

  if (storageDriver === 's3') {
    const { mod, client } = await s3();
    try {
      const out = await client.send(new mod.GetObjectCommand({ Bucket: BUCKET, Key: s3Key(key) }));
      return { stream: out.Body, contentType: out.ContentType, contentLength: out.ContentLength };
    } catch (err) {
      if (isNotFound(err)) return null;
      throw err;
    }
  }

  const filepath = path.join(UPLOAD_DIR, key);
  if (!existsSync(filepath)) return null;
  return { stream: createReadStream(filepath), contentType: undefined, contentLength: undefined };
}

export async function objectExists(key) {
  assertKey(key);

  if (storageDriver === 's3') {
    const { mod, client } = await s3();
    try {
      await client.send(new mod.HeadObjectCommand({ Bucket: BUCKET, Key: s3Key(key) }));
      return true;
    } catch (err) {
      if (isNotFound(err)) return false;
      throw err;
    }
  }

  return existsSync(path.join(UPLOAD_DIR, key));
}

export async function deleteObject(key) {
  assertKey(key);

  if (storageDriver === 's3') {
    const { mod, client } = await s3();
    await client.send(new mod.DeleteObjectCommand({ Bucket: BUCKET, Key: s3Key(key) }));
    return;
  }

  await fsp.rm(path.join(UPLOAD_DIR, key), { force: true });
}

/**
 * Envia o objeto na resposta HTTP. Centraliza o 404 e o tratamento de erro de
 * stream (um erro no meio do pipe não pode virar 500 com header já enviado).
 */
export async function pipeObject(res, key, { contentType, filename } = {}) {
  const obj = await getObject(key);
  if (!obj) {
    res.status(404).json({ error: 'Arquivo não encontrado.' });
    return false;
  }

  res.setHeader('Content-Type', contentType || obj.contentType || 'application/octet-stream');
  if (obj.contentLength != null) res.setHeader('Content-Length', String(obj.contentLength));
  if (filename) res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

  obj.stream.on('error', (err) => {
    console.error('pipeObject stream error:', key, err);
    if (!res.headersSent) res.status(500).json({ error: 'Erro ao ler arquivo.' });
    else res.destroy(err);
  });

  obj.stream.pipe(res);
  return true;
}

/** Converte uma URL `/uploads/<rel>` já persistida no banco na key de storage. */
export function keyFromUploadUrl(url) {
  return assertKey(String(url).replace(/^\/+uploads\/+/, ''));
}
