// Camada de storage — driver local (o usado em dev/teste).
// O driver S3 não é exercitado aqui: depende de credencial real e de rede.
import { describe, it, expect, afterAll } from 'vitest';
import { rm } from 'fs/promises';
import path from 'path';
import { Writable } from 'stream';
import {
  UPLOAD_DIR,
  storageDriver,
  putObject,
  getObject,
  objectExists,
  deleteObject,
  pipeObject,
  keyFromUploadUrl,
} from '../src/utils/storage.js';

const PREFIX = '__test_storage__';
const key = (name) => `${PREFIX}/${name}`;

afterAll(async () => {
  await rm(path.join(UPLOAD_DIR, PREFIX), { recursive: true, force: true });
});

// `res` mínimo o suficiente para pipeObject.
function fakeRes() {
  const chunks  = [];
  const headers = {};
  const res = new Writable({ write(c, _e, cb) { chunks.push(c); cb(); } });
  return Object.assign(res, {
    headers,
    statusCode: null,
    body: null,
    headersSent: false,
    setHeader(k, v) { headers[k] = v; },
    status(c) { this.statusCode = c; return this; },
    json(o) { this.body = o; return this; },
    read: () => Buffer.concat(chunks),
    done: () => new Promise((r) => res.on('finish', r)),
  });
}

describe('storage (driver local)', () => {
  it('sem S3_BUCKET usa o driver de disco', () => {
    expect(storageDriver).toBe('local');
  });

  it('grava, lê e apaga um objeto, criando subdiretório', async () => {
    const k = key('receitas/receita-abc.pdf');
    await putObject(k, Buffer.from('conteudo-pdf'), 'application/pdf');

    expect(await objectExists(k)).toBe(true);

    const obj = await getObject(k);
    expect(obj).not.toBeNull();

    await deleteObject(k);
    expect(await objectExists(k)).toBe(false);
  });

  it('getObject devolve null para key inexistente', async () => {
    expect(await getObject(key('nao-existe.pdf'))).toBeNull();
  });

  it('rejeita path traversal e key absoluta', async () => {
    await expect(getObject('../../etc/passwd')).rejects.toThrow(/key inválida/);
    await expect(getObject('/etc/passwd')).rejects.toThrow(/key inválida/);
    await expect(putObject('', Buffer.from('x'))).rejects.toThrow(/key vazia/);
  });

  it('pipeObject envia os bytes e o Content-Type', async () => {
    const k = key('foto.jpg');
    await putObject(k, Buffer.from('bytes-da-foto'), 'image/jpeg');

    const res = fakeRes();
    const ok  = await pipeObject(res, k, { contentType: 'image/jpeg' });
    await res.done();

    expect(ok).toBe(true);
    expect(res.headers['Content-Type']).toBe('image/jpeg');
    expect(res.read().toString()).toBe('bytes-da-foto');
  });

  it('pipeObject responde 404 quando o objeto não existe', async () => {
    const res = fakeRes();
    const ok  = await pipeObject(res, key('fantasma.pdf'), { contentType: 'application/pdf' });

    expect(ok).toBe(false);
    expect(res.statusCode).toBe(404);
    expect(res.body).toEqual({ error: 'Arquivo não encontrado.' });
  });

  it('pipeObject define Content-Disposition quando recebe filename', async () => {
    const k = key('receita-dl.pdf');
    await putObject(k, Buffer.from('x'), 'application/pdf');

    const res = fakeRes();
    await pipeObject(res, k, { contentType: 'application/pdf', filename: 'receita-1.pdf' });
    await res.done();

    expect(res.headers['Content-Disposition']).toBe('attachment; filename="receita-1.pdf"');
  });

  it('keyFromUploadUrl converte a URL persistida no banco em key', () => {
    expect(keyFromUploadUrl('/uploads/receitas/receita-1.pdf')).toBe('receitas/receita-1.pdf');
    expect(keyFromUploadUrl('/uploads/anexos/anexo-receita-1.jpg')).toBe('anexos/anexo-receita-1.jpg');
    expect(keyFromUploadUrl('/uploads/foto.png')).toBe('foto.png');
    expect(() => keyFromUploadUrl('/uploads/../../etc/passwd')).toThrow(/key inválida/);
  });
});
