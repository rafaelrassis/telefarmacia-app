/**
 * Documentação markdown restrita a admin.
 *
 * Os arquivos em src/content/docs/ são cópias geradas por `node scripts/docs-sync.mjs`
 * a partir de docs/, especificacoes/, casos-de-uso/, specs/ e .specify/memory/.
 * A fonte de verdade continua sendo o arquivo original no repo.
 *
 * Por que passar pelo backend em vez de embutir no frontend: TECHNICAL.md e
 * OPERACOES.md descrevem variáveis de ambiente, modelo de segurança, colunas-sombra
 * e runbook de backup. Qualquer coisa no bundle do frontend é pública por definição.
 * Ver Constituição, Princípio VII.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '../content/docs');
const MANIFEST = path.join(DIR, 'manifest.json');

const lerManifest = () => {
  try {
    return JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
  } catch (err) {
    // Falha silenciosa é bug (Princípio VI): logar com contexto suficiente.
    console.error('[DocsMarkdown] manifest ausente ou inválido em', MANIFEST, '-', err.message);
    return null;
  }
};

export const listDocsMarkdown = (req, res) => {
  const manifest = lerManifest();
  if (!manifest) {
    return res.status(500).json({ error: 'Documentação indisponível: manifesto não encontrado no servidor.' });
  }
  res.set('Cache-Control', 'no-store');
  res.json({ documentos: manifest });
};

export const getDocMarkdown = (req, res) => {
  const manifest = lerManifest();
  if (!manifest) {
    return res.status(500).json({ error: 'Documentação indisponível: manifesto não encontrado no servidor.' });
  }

  // Allowlist pelo manifesto: o :id nunca vira caminho. Sem traversal possível.
  const doc = manifest.find((d) => d.id === req.params.id);
  if (!doc) return res.status(404).json({ error: 'Documento não encontrado.' });

  const arquivo = path.join(DIR, `${doc.id}.md`);
  if (!arquivo.startsWith(DIR + path.sep)) {
    console.error('[DocsMarkdown] caminho fora do diretório de docs:', arquivo);
    return res.status(400).json({ error: 'Documento inválido.' });
  }

  let markdown;
  try {
    markdown = fs.readFileSync(arquivo, 'utf8');
  } catch (err) {
    console.error('[DocsMarkdown] falha ao ler', arquivo, '-', err.message);
    return res.status(500).json({ error: 'Não foi possível ler o documento no servidor.' });
  }

  res.set('Cache-Control', 'no-store');
  res.json({ ...doc, markdown });
};
