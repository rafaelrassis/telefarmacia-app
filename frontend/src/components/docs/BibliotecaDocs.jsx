import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Lock, FileText, ChevronLeft } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useAuthedFetch } from '../../hooks/useAuthedFetch.js';
import MarkdownDoc from './MarkdownDoc.jsx';
import manifestoPublico from '../../content/docs/manifest.json';

// Cada .md público vira um chunk próprio — nada entra no bundle até ser aberto.
const ARQUIVOS_PUBLICOS = import.meta.glob('../../content/docs/*.md', { query: '?raw', import: 'default' });

const carregarPublico = (id) => {
  const chave = Object.keys(ARQUIVOS_PUBLICOS).find((k) => k.endsWith(`/${id}.md`));
  if (!chave) return Promise.reject(new Error(`Documento público "${id}" não encontrado no bundle.`));
  return ARQUIVOS_PUBLICOS[chave]();
};

const BibliotecaDocs = ({ docInicial, onSelecionar }) => {
  const { token, user } = useAuth();
  const isAdmin = !!user?.isAdmin;
  const api = useAuthedFetch(token);

  const [manifestoAdmin, setManifestoAdmin] = useState([]);
  const [erroAdmin, setErroAdmin] = useState(null);
  const [aberto, setAberto] = useState(docInicial || null);
  const [markdown, setMarkdown] = useState(null);
  const [erroDoc, setErroDoc] = useState(null);

  useEffect(() => {
    if (!isAdmin || !token) return;
    let vivo = true;
    api('/api/admin/docs-md')
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((d) => vivo && setManifestoAdmin(d.documentos || []))
      .catch((s) => {
        console.error('[Documentação] falha ao listar docs restritos:', s);
        if (vivo) setErroAdmin(`Não foi possível carregar a documentação restrita (${s}).`);
      });
    return () => { vivo = false; };
  }, [api, isAdmin, token]);

  const todos = useMemo(
    () => [...manifestoPublico, ...manifestoAdmin],
    [manifestoAdmin],
  );

  const grupos = useMemo(() => {
    const mapa = new Map();
    for (const doc of todos) {
      if (!mapa.has(doc.grupo)) mapa.set(doc.grupo, []);
      mapa.get(doc.grupo).push(doc);
    }
    return [...mapa.entries()];
  }, [todos]);

  const docAberto = todos.find((d) => d.id === aberto) || null;

  const abrir = useCallback((id) => {
    setAberto(id);
    onSelecionar?.(id);
  }, [onSelecionar]);

  useEffect(() => { setAberto(docInicial || null); }, [docInicial]);

  useEffect(() => {
    if (!docAberto) { setMarkdown(null); return; }
    let vivo = true;
    setMarkdown(null);
    setErroDoc(null);

    const promessa = docAberto.acesso === 'publico'
      ? carregarPublico(docAberto.id)
      : api(`/api/admin/docs-md/${docAberto.id}`)
          .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
          .then((d) => d.markdown);

    promessa
      .then((texto) => vivo && setMarkdown(texto))
      .catch((err) => {
        console.error('[Documentação] falha ao abrir', docAberto.id, err);
        if (vivo) setErroDoc('Não foi possível carregar este documento.');
      });

    return () => { vivo = false; };
  }, [docAberto, api]);

  if (docAberto) {
    return (
      <div>
        <button
          onClick={() => abrir(null)}
          className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink transition mb-4"
        >
          <ChevronLeft className="w-4 h-4" /> Todos os documentos
        </button>

        <div className="flex items-center gap-2 flex-wrap mb-1">
          <h3 className="font-heading text-xl font-bold text-ink">{docAberto.titulo}</h3>
          {docAberto.acesso === 'admin' && (
            <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide bg-error-wash text-error px-1.5 py-0.5 rounded">
              <Lock className="w-3 h-3" /> restrito
            </span>
          )}
        </div>
        <code className="block text-[12px] text-muted mb-6">{docAberto.arquivo}</code>

        {erroDoc && <p className="text-sm text-error">{erroDoc}</p>}
        {!erroDoc && !markdown && <p className="text-sm text-muted">Carregando documento…</p>}
        {markdown && <MarkdownDoc markdown={markdown} />}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <p className="text-sm text-muted">
        Todo documento do repositório aparece aqui. Os marcados como <strong className="text-ink">restrito</strong> descrevem
        implementação, infraestrutura e operação — só carregam para administradores, nunca ficam no bundle público.
      </p>

      {!isAdmin && (
        <div className="flex gap-3 items-start bg-surface border border-line rounded-2xl p-4 text-sm text-muted">
          <Lock className="w-4 h-4 mt-0.5 shrink-0" />
          <p>Documentação técnica, de operação e as especificações exigem acesso de administrador.</p>
        </div>
      )}
      {erroAdmin && <p className="text-sm text-error">{erroAdmin}</p>}

      {grupos.map(([grupo, docs]) => (
        <section key={grupo}>
          <p className="text-[11px] font-bold tracking-wider uppercase text-muted mb-3">{grupo}</p>
          <div className="grid sm:grid-cols-2 gap-3">
            {docs.map((doc) => (
              <button
                key={doc.id}
                onClick={() => abrir(doc.id)}
                className="text-left bg-surface border border-line rounded-2xl p-4 hover:border-brand hover:bg-brand-wash transition"
              >
                <span className="flex items-start gap-2">
                  <FileText className="w-4 h-4 text-brand-deep mt-0.5 shrink-0" />
                  <span className="min-w-0">
                    <span className="block font-semibold text-sm text-ink leading-snug">{doc.titulo}</span>
                    <span className="block text-[12px] text-muted mt-0.5 break-words">{doc.resumo}</span>
                  </span>
                  {doc.acesso === 'admin' && <Lock className="w-3.5 h-3.5 text-muted shrink-0 ml-auto mt-0.5" />}
                </span>
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
};

export default BibliotecaDocs;
