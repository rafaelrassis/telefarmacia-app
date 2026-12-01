#!/usr/bin/env node
/**
 * docs-sync — distribui a documentação markdown do repo para os dois destinos
 * que a servem em /documentacao:
 *
 *   acesso 'publico' → frontend/src/content/docs/   (entra no bundle, lazy chunk)
 *   acesso 'admin'   → backend/src/content/docs/    (servido por GET /api/admin/docs-md, só admin)
 *
 * A fonte de verdade continua sendo o arquivo original (docs/, especificacoes/,
 * casos-de-uso/, specs/, .specify/memory/). Este script só copia.
 *
 * Uso:
 *   node scripts/docs-sync.mjs           # sincroniza
 *   node scripts/docs-sync.mjs --check   # falha (exit 1) se estiver dessincronizado — gate de CI
 *
 * REGRA DE SEGURANÇA: nada marcado 'admin' pode ir para frontend/ — o bundle é
 * público. Ver Constituição, Princípio VII (privacidade por padrão).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEST_PUBLICO = path.join(RAIZ, 'frontend/src/content/docs');
const DEST_ADMIN = path.join(RAIZ, 'backend/src/content/docs');

/** Documentos fixos, na ordem em que aparecem na página. */
const FIXOS = [
  {
    id: 'navegacao',
    titulo: 'Mapa de navegação',
    resumo: 'Rotas, guardas, abas, modais e fluxos ponta a ponta, com grafos.',
    arquivo: 'docs/NAVEGACAO.md',
    acesso: 'publico',
    grupo: 'Plataforma',
  },
  {
    id: 'design',
    titulo: 'Sistema de design',
    resumo: 'Cor, tipografia, espaçamento, acessibilidade e componentes base.',
    arquivo: 'docs/DESIGN.md',
    acesso: 'publico',
    grupo: 'Plataforma',
  },
  {
    id: 'tecnico',
    titulo: 'Documentação técnica',
    resumo: 'Arquitetura, backend, schema, fluxos de dados, segurança, env vars.',
    arquivo: 'docs/TECHNICAL.md',
    acesso: 'admin',
    grupo: 'Engenharia',
  },
  {
    id: 'operacoes',
    titulo: 'Operações',
    resumo: 'Backup, restauração, rotação de segredos, checklist de deploy.',
    arquivo: 'docs/OPERACOES.md',
    acesso: 'admin',
    grupo: 'Engenharia',
  },
  {
    id: 'constituicao',
    titulo: 'Constituição do projeto',
    resumo: 'Princípios invioláveis — autoridade máxima sobre specs e PRs.',
    arquivo: '.specify/memory/constitution.md',
    acesso: 'admin',
    grupo: 'Engenharia',
  },
];

/** Primeiro heading markdown do arquivo, usado como título dos documentos descobertos. */
const tituloDoArquivo = (abs, fallback) => {
  const linha = fs.readFileSync(abs, 'utf8').split('\n').find((l) => l.startsWith('# '));
  return linha ? linha.replace(/^#\s+/, '').trim() : fallback;
};

const slug = (s) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Descobre coleções inteiras de markdown (sempre acesso admin). */
const descobrir = () => {
  const achados = [];

  const colecoes = [
    { dir: 'especificacoes', prefixo: 'spec', grupo: 'Especificações' },
    { dir: 'casos-de-uso', prefixo: 'uc', grupo: 'Casos de uso' },
  ];

  for (const { dir, prefixo, grupo } of colecoes) {
    const abs = path.join(RAIZ, dir);
    if (!fs.existsSync(abs)) continue;
    for (const nome of fs.readdirSync(abs).sort()) {
      if (!nome.endsWith('.md') || nome === 'README.md') continue;
      const arquivo = `${dir}/${nome}`;
      achados.push({
        id: `${prefixo}-${slug(nome.replace(/\.md$/, ''))}`,
        titulo: tituloDoArquivo(path.join(abs, nome), nome),
        resumo: arquivo,
        arquivo,
        acesso: 'admin',
        grupo,
      });
    }
  }

  // specs/<nnn-slug>/spec.md — formato Spec Kit (SDD)
  const specsDir = path.join(RAIZ, 'specs');
  if (fs.existsSync(specsDir)) {
    for (const nome of fs.readdirSync(specsDir).sort()) {
      const abs = path.join(specsDir, nome, 'spec.md');
      if (!fs.existsSync(abs)) continue;
      achados.push({
        id: `sdd-${slug(nome)}`,
        titulo: tituloDoArquivo(abs, nome),
        resumo: `specs/${nome}/spec.md`,
        arquivo: `specs/${nome}/spec.md`,
        acesso: 'admin',
        grupo: 'Especificações SDD',
      });
    }
  }

  return achados;
};

const montar = () => {
  const todos = [...FIXOS, ...descobrir()];

  const faltando = todos.filter((d) => !fs.existsSync(path.join(RAIZ, d.arquivo)));
  if (faltando.length) {
    console.error('docs-sync: arquivos do registro não existem:');
    faltando.forEach((d) => console.error(`  - ${d.arquivo} (id ${d.id})`));
    process.exit(1);
  }

  const ids = todos.map((d) => d.id);
  const dup = ids.find((id, i) => ids.indexOf(id) !== i);
  if (dup) {
    console.error(`docs-sync: id duplicado "${dup}" — ajuste o registro.`);
    process.exit(1);
  }

  return todos;
};

/** Mapa destino → { 'arquivo.md': conteudo, 'manifest.json': ... } */
/** Valida o grafo de navegação e devolve o JSON normalizado. */
const grafoNavegacao = () => {
  const abs = path.join(RAIZ, 'docs/navegacao.graph.json');
  const grafo = JSON.parse(fs.readFileSync(abs, 'utf8'));

  const ids = new Set(grafo.telas.map((t) => t.id));
  const dominios = new Set(grafo.dominios.map((d) => d.id));
  const erros = [];

  for (const t of grafo.telas) {
    if (!dominios.has(t.dominio)) erros.push(`tela "${t.id}" usa domínio inexistente "${t.dominio}"`);
    if (!fs.existsSync(path.join(RAIZ, t.arquivo))) erros.push(`tela "${t.id}" aponta para arquivo inexistente ${t.arquivo}`);
  }
  for (const l of grafo.ligacoes) {
    if (!ids.has(l.de)) erros.push(`ligação com origem inexistente "${l.de}"`);
    if (!ids.has(l.para)) erros.push(`ligação com destino inexistente "${l.para}"`);
  }

  if (erros.length) {
    console.error('docs-sync: grafo de navegação inválido:');
    erros.forEach((e) => console.error(`  - ${e}`));
    process.exit(1);
  }

  return JSON.stringify(grafo, null, 2) + '\n';
};

const gerar = (todos) => {
  const saida = { [DEST_PUBLICO]: {}, [DEST_ADMIN]: {} };
  saida[DEST_PUBLICO]['navegacao.graph.json'] = grafoNavegacao();

  for (const doc of todos) {
    const destino = doc.acesso === 'publico' ? DEST_PUBLICO : DEST_ADMIN;
    saida[destino][`${doc.id}.md`] = fs.readFileSync(path.join(RAIZ, doc.arquivo), 'utf8');
  }

  const manifest = (acesso) => JSON.stringify(
    todos
      .filter((d) => d.acesso === acesso)
      .map(({ id, titulo, resumo, arquivo, acesso: a, grupo }) => ({ id, titulo, resumo, arquivo, acesso: a, grupo })),
    null, 2,
  ) + '\n';

  saida[DEST_PUBLICO]['manifest.json'] = manifest('publico');
  saida[DEST_ADMIN]['manifest.json'] = manifest('admin');

  // Guardrail: nenhum doc admin pode acabar no destino público.
  const idsAdmin = new Set(todos.filter((d) => d.acesso === 'admin').map((d) => d.id));
  for (const nome of Object.keys(saida[DEST_PUBLICO])) {
    if (idsAdmin.has(nome.replace(/\.md$/, ''))) {
      console.error(`docs-sync: ABORTADO — doc admin "${nome}" iria para o bundle público.`);
      process.exit(1);
    }
  }

  return saida;
};

const escrever = (saida, checar) => {
  let divergencias = [];

  for (const [dir, arquivos] of Object.entries(saida)) {
    if (!checar) fs.mkdirSync(dir, { recursive: true });

    const existentes = fs.existsSync(dir)
      ? fs.readdirSync(dir).filter((f) => f.endsWith('.md') || f.endsWith('.json'))
      : [];

    for (const [nome, conteudo] of Object.entries(arquivos)) {
      const abs = path.join(dir, nome);
      const atual = fs.existsSync(abs) ? fs.readFileSync(abs, 'utf8') : null;
      if (atual === conteudo) continue;
      divergencias.push(path.relative(RAIZ, abs));
      if (!checar) fs.writeFileSync(abs, conteudo);
    }

    for (const nome of existentes) {
      if (arquivos[nome] !== undefined) continue;
      divergencias.push(`${path.relative(RAIZ, path.join(dir, nome))} (sobrando)`);
      if (!checar) fs.unlinkSync(path.join(dir, nome));
    }
  }

  return divergencias;
};

const checar = process.argv.includes('--check');
const todos = montar();
const divergencias = escrever(gerar(todos), checar);

if (checar) {
  if (divergencias.length) {
    console.error('docs-sync: documentação dessincronizada. Rode `node scripts/docs-sync.mjs` e commite.');
    divergencias.forEach((d) => console.error(`  - ${d}`));
    process.exit(1);
  }
  console.log(`docs-sync: OK — ${todos.length} documentos em sincronia.`);
} else {
  const pub = todos.filter((d) => d.acesso === 'publico').length;
  console.log(`docs-sync: ${todos.length} documentos (${pub} públicos, ${todos.length - pub} admin).`);
  divergencias.length
    ? divergencias.forEach((d) => console.log(`  atualizado: ${d}`))
    : console.log('  nada a fazer.');
}
