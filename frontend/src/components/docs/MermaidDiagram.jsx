import React, { useEffect, useRef, useState } from 'react';

// mermaid só é baixado quando um diagrama entra em tela — import dinâmico,
// fora do bundle principal (Princípio VIII: mobile é requisito).
let mermaidPromise = null;
const carregarMermaid = () => {
  if (!mermaidPromise) {
    mermaidPromise = import('mermaid').then(({ default: mermaid }) => {
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        fontFamily: 'inherit',
        theme: 'base',
        themeVariables: {
          primaryColor: '#E8F2FB',
          primaryTextColor: '#13212E',
          primaryBorderColor: '#3B9FE0',
          lineColor: '#7C8DA0',
          secondaryColor: '#F3F6F9',
          tertiaryColor: '#FFFFFF',
        },
      });
      return mermaid;
    });
  }
  return mermaidPromise;
};

let seq = 0;

const MermaidDiagram = ({ codigo }) => {
  const ref = useRef(null);
  const [erro, setErro] = useState(null);
  const [svg, setSvg] = useState(null);

  useEffect(() => {
    let vivo = true;
    setErro(null);
    setSvg(null);

    carregarMermaid()
      .then((mermaid) => mermaid.render(`mmd-${++seq}`, codigo))
      .then(({ svg: out }) => { if (vivo) setSvg(out); })
      .catch((err) => {
        console.error('[Mermaid] falha ao renderizar diagrama:', err);
        if (vivo) setErro(err?.message || 'Não foi possível renderizar o diagrama.');
      });

    return () => { vivo = false; };
  }, [codigo]);

  if (erro) {
    return (
      <div className="rounded-xl border border-line bg-surface p-4">
        <p className="text-sm text-error mb-2">Não foi possível renderizar este diagrama.</p>
        <pre className="text-[12px] text-muted overflow-x-auto whitespace-pre">{codigo}</pre>
      </div>
    );
  }

  if (!svg) {
    return (
      <div className="rounded-xl border border-line bg-surface p-6 text-sm text-muted">
        Carregando diagrama…
      </div>
    );
  }

  return (
    <div
      ref={ref}
      className="rounded-xl border border-line bg-canvas p-4 overflow-x-auto [&_svg]:max-w-none [&_svg]:h-auto"
      // SVG vem do mermaid com securityLevel 'strict' (sanitiza HTML do diagrama).
      // O markdown de origem é versionado no repo, não é entrada de usuário.
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
};

export default MermaidDiagram;
