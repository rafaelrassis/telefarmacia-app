import React, { Suspense, lazy, useMemo } from 'react';

const MermaidDiagram = lazy(() => import('./MermaidDiagram.jsx'));

// react-markdown + remark-gfm entram no mesmo chunk desta rota (lazy em DocumentacaoPage).
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

/** Mapeia os elementos do markdown para o design system (nada de prose genérico). */
const componentes = {
  h1: ({ children }) => (
    <h1 className="font-heading text-2xl font-extrabold text-ink mt-8 mb-3 first:mt-0">{children}</h1>
  ),
  h2: ({ children }) => (
    <h2 className="font-heading text-xl font-bold text-ink mt-10 mb-3 pb-2 border-b border-line">{children}</h2>
  ),
  h3: ({ children }) => (
    <h3 className="font-heading text-base font-bold text-ink mt-6 mb-2">{children}</h3>
  ),
  h4: ({ children }) => (
    <h4 className="font-heading text-sm font-bold text-ink mt-5 mb-2">{children}</h4>
  ),
  p: ({ children }) => <p className="text-[15px] text-ink leading-relaxed my-3">{children}</p>,
  ul: ({ children }) => <ul className="list-disc pl-5 space-y-1.5 my-3 text-[15px] text-ink">{children}</ul>,
  ol: ({ children }) => <ol className="list-decimal pl-5 space-y-1.5 my-3 text-[15px] text-ink">{children}</ol>,
  li: ({ children }) => <li className="leading-relaxed">{children}</li>,
  a: ({ href, children }) => (
    <a
      href={href}
      className="text-brand-deep underline underline-offset-2 break-words"
      target={href?.startsWith('http') ? '_blank' : undefined}
      rel={href?.startsWith('http') ? 'noreferrer' : undefined}
    >
      {children}
    </a>
  ),
  blockquote: ({ children }) => (
    <blockquote className="border-l-4 border-brand/40 bg-brand-wash/40 rounded-r-xl px-4 py-2 my-4 text-[15px] text-ink">
      {children}
    </blockquote>
  ),
  hr: () => <hr className="my-8 border-line" />,
  table: ({ children }) => (
    <div className="overflow-x-auto rounded-xl border border-line my-4">
      <table className="w-full text-sm">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className="bg-surface">{children}</thead>,
  th: ({ children }) => (
    <th className="text-left font-semibold text-ink px-3 py-2 border-b border-line align-top">{children}</th>
  ),
  td: ({ children }) => <td className="px-3 py-2 text-muted align-top border-b border-line">{children}</td>,
  code: ({ inline, className, children }) => {
    const codigo = String(children).replace(/\n$/, '');

    if (!inline && /language-mermaid/.test(className || '')) {
      return (
        <div className="my-5">
          <Suspense fallback={<div className="rounded-xl border border-line bg-surface p-6 text-sm text-muted">Carregando diagrama…</div>}>
            <MermaidDiagram codigo={codigo} />
          </Suspense>
        </div>
      );
    }

    if (inline) {
      return <code className="text-[13px] bg-brand-wash text-brand-deep px-1.5 py-0.5 rounded break-words">{children}</code>;
    }

    return (
      <pre className="my-4 rounded-xl border border-line bg-surface p-4 overflow-x-auto">
        <code className="text-[12.5px] text-ink whitespace-pre">{codigo}</code>
      </pre>
    );
  },
  pre: ({ children }) => <>{children}</>,
};

/** Extrai os títulos h2 para o índice lateral. */
export const sumarioDe = (markdown) =>
  markdown
    .split('\n')
    .filter((l) => /^##\s+/.test(l))
    .map((l) => l.replace(/^##\s+/, '').trim());

const MarkdownDoc = ({ markdown }) => {
  const conteudo = useMemo(() => markdown ?? '', [markdown]);
  return (
    <div className="max-w-none">
      <Markdown remarkPlugins={[remarkGfm]} components={componentes}>
        {conteudo}
      </Markdown>
    </div>
  );
};

export default MarkdownDoc;
