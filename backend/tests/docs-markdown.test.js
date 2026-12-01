import { describe, it, expect } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { registerPaciente, getAdminToken } from './helpers.js';

describe('documentação markdown — /api/admin/docs-md', () => {
  it('sem token → 401', async () => {
    const res = await request(app).get('/api/admin/docs-md');
    expect(res.status).toBe(401);
  });

  it('paciente comum → 403 (doc técnica não vaza para usuário logado)', async () => {
    const paciente = await registerPaciente(app);
    const lista = await request(app)
      .get('/api/admin/docs-md')
      .set('Authorization', `Bearer ${paciente.token}`);
    expect(lista.status).toBe(403);

    const item = await request(app)
      .get('/api/admin/docs-md/tecnico')
      .set('Authorization', `Bearer ${paciente.token}`);
    expect(item.status).toBe(403);
  });

  it('admin lista documentos e lê o conteúdo markdown', async () => {
    const adminToken = await getAdminToken(app);

    const lista = await request(app)
      .get('/api/admin/docs-md')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(lista.status).toBe(200);
    expect(Array.isArray(lista.body.documentos)).toBe(true);
    expect(lista.body.documentos.length).toBeGreaterThan(0);
    expect(lista.body.documentos.map((d) => d.id)).toContain('tecnico');
    // Nenhum documento público deve ser servido por aqui.
    expect(lista.body.documentos.every((d) => d.acesso === 'admin')).toBe(true);

    const doc = await request(app)
      .get('/api/admin/docs-md/tecnico')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(doc.status).toBe(200);
    expect(doc.body.id).toBe('tecnico');
    expect(doc.body.markdown).toContain('# Documentação Técnica');
  });

  it('id fora do manifesto → 404, inclusive tentativa de path traversal', async () => {
    const adminToken = await getAdminToken(app);

    const inexistente = await request(app)
      .get('/api/admin/docs-md/nao-existe')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(inexistente.status).toBe(404);

    const traversal = await request(app)
      .get(`/api/admin/docs-md/${encodeURIComponent('../../../package.json')}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect([400, 404]).toContain(traversal.status);
  });
});
