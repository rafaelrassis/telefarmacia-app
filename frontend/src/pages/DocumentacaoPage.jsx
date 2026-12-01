import React, { Suspense, lazy, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BookOpen, Share2, Library, FileText } from 'lucide-react';
import ProdutoDoc, { SECOES_PRODUTO } from '../components/docs/ProdutoDoc.jsx';

// Explorador de navegação e leitor de markdown ficam em chunks próprios:
// quem só lê a doc de produto não baixa mermaid nem react-markdown.
const NavegacaoExplorer = lazy(() => import('../components/docs/NavegacaoExplorer.jsx'));
const BibliotecaDocs = lazy(() => import('../components/docs/BibliotecaDocs.jsx'));

const SECOES = [
  { id: 'produto', label: 'Produto', icone: FileText, descricao: 'Como a plataforma funciona, por perfil.' },
  { id: 'navegacao', label: 'Mapa de navegação', icone: Share2, descricao: 'Telas, ligações e fluxos.' },
  { id: 'biblioteca', label: 'Biblioteca', icone: Library, descricao: 'Todos os documentos do repositório.' },
];

const Carregando = () => <p className="text-sm text-muted">Carregando…</p>;

const DocumentacaoPage = () => {
  const [params, setParams] = useSearchParams();
  const secao = SECOES.some((s) => s.id === params.get('secao')) ? params.get('secao') : 'produto';
  const doc = params.get('doc');

  const irPara = useCallback((id) => {
    const novo = new URLSearchParams(params);
    novo.set('secao', id);
    novo.delete('doc');
    setParams(novo, { replace: false });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [params, setParams]);

  const selecionarDoc = useCallback((id) => {
    const novo = new URLSearchParams(params);
    novo.set('secao', 'biblioteca');
    id ? novo.set('doc', id) : novo.delete('doc');
    setParams(novo, { replace: false });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [params, setParams]);

  return (
    <div className="bg-canvas min-h-[calc(100vh-64px)]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <header className="mb-8">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-xl bg-brand-wash border border-brand/20 flex items-center justify-center">
              <BookOpen className="w-5 h-5 text-brand-deep" />
            </div>
            <p className="font-body font-semibold text-xs uppercase tracking-wide text-brand-deep">Documentação</p>
          </div>
          <h1 className="font-heading font-extrabold text-[27px] text-ink">Como o FarmaConsulta funciona</h1>
          <p className="text-muted mt-2 max-w-2xl">
            Ponto único de documentação da plataforma: funcionalidades por perfil, mapa de navegação entre telas,
            e a biblioteca com todos os documentos do repositório.
          </p>
        </header>

        {/* Seletor de seção */}
        <div className="grid sm:grid-cols-3 gap-3 mb-10">
          {SECOES.map(({ id, label, icone: Icone, descricao }) => {
            const ativa = secao === id;
            return (
              <button
                key={id}
                onClick={() => irPara(id)}
                aria-current={ativa ? 'page' : undefined}
                className={`text-left rounded-2xl p-4 border transition ${
                  ativa ? 'bg-brand-wash border-brand' : 'bg-surface border-line hover:border-brand/50'
                }`}
              >
                <span className="flex items-center gap-2 mb-1">
                  <Icone className={`w-4 h-4 ${ativa ? 'text-brand-deep' : 'text-muted'}`} />
                  <span className={`font-semibold text-sm ${ativa ? 'text-brand-deep' : 'text-ink'}`}>{label}</span>
                </span>
                <span className="block text-[12px] text-muted">{descricao}</span>
              </button>
            );
          })}
        </div>

        {secao === 'produto' && (
          <div className="lg:grid lg:grid-cols-[220px_1fr] lg:gap-10">
            <nav className="mb-8 lg:mb-0">
              <div className="lg:sticky lg:top-24 bg-surface border border-line rounded-2xl p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted mb-2">Nesta página</p>
                <ul className="space-y-1 text-sm">
                  {SECOES_PRODUTO.map(([id, label]) => (
                    <li key={id}>
                      <a href={`#${id}`} className="block px-2 py-1 rounded-lg text-ink hover:bg-brand-wash hover:text-brand-deep transition">
                        {label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            </nav>
            <main className="min-w-0"><ProdutoDoc /></main>
          </div>
        )}

        {secao === 'navegacao' && (
          <main className="min-w-0">
            <Suspense fallback={<Carregando />}><NavegacaoExplorer /></Suspense>
          </main>
        )}

        {secao === 'biblioteca' && (
          <main className="min-w-0">
            <Suspense fallback={<Carregando />}>
              <BibliotecaDocs docInicial={doc} onSelecionar={selecionarDoc} />
            </Suspense>
          </main>
        )}
      </div>
    </div>
  );
};

export default DocumentacaoPage;
