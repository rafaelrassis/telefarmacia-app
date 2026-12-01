import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Search, FileCode2, ArrowRight, X } from 'lucide-react';
import grafo from '../../content/docs/navegacao.graph.json';

const TIPO = {
  rota:    { label: 'rota',    classe: 'bg-brand-wash text-brand-deep' },
  tela:    { label: 'tela',    classe: 'bg-brand-wash text-brand-deep' },
  aba:     { label: 'aba',     classe: 'bg-surface text-muted border border-line' },
  modal:   { label: 'modal',   classe: 'bg-surface text-muted border border-line' },
  estado:  { label: 'estado',  classe: 'bg-surface text-muted border border-line' },
  gate:    { label: 'gate',    classe: 'bg-alert-wash text-alert' },
  orfa:    { label: 'órfã',    classe: 'bg-error-wash text-error' },
};

const LIGACAO = {
  guarda:      'guarda',
  ramificacao: 'ramificação',
  navegacao:   'navegação',
  modal:       'modal',
  aba:         'aba',
  estado:      'estado',
  backend:     'via backend',
  externo:     'link externo',
};

const Badge = ({ tipo }) => {
  const cfg = TIPO[tipo] ?? TIPO.estado;
  return <span className={`text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded ${cfg.classe}`}>{cfg.label}</span>;
};

/** Pastilha de uma tela vizinha (coluna "entram de" / "leva para"). */
const Pastilha = React.forwardRef(({ tela, gatilho, tipoLigacao, onClick, alinhar }, ref) => (
  <button
    ref={ref}
    onClick={onClick}
    className={`w-full text-left bg-surface border border-line rounded-xl px-3 py-2.5 hover:border-brand hover:bg-brand-wash transition ${alinhar === 'direita' ? 'text-right' : ''}`}
  >
    <span className="block text-sm font-semibold text-ink leading-snug">{tela.label}</span>
    {gatilho && <span className="block text-[11px] text-muted mt-0.5 leading-snug">{gatilho}</span>}
    {tipoLigacao && (
      <span className="block text-[10px] uppercase tracking-wide text-muted/80 mt-1">{LIGACAO[tipoLigacao] ?? tipoLigacao}</span>
    )}
  </button>
));
Pastilha.displayName = 'Pastilha';

const NavegacaoExplorer = () => {
  const telas = grafo.telas;
  const porId = useMemo(() => Object.fromEntries(telas.map((t) => [t.id, t])), [telas]);

  const [selecionada, setSelecionada] = useState('dashboard');
  const [dominioAberto, setDominioAberto] = useState('sessao');
  const [busca, setBusca] = useState('');

  const atual = porId[selecionada] ?? telas[0];

  const entram = useMemo(
    () => grafo.ligacoes.filter((l) => l.para === atual.id),
    [atual.id],
  );
  const levamPara = useMemo(
    () => grafo.ligacoes.filter((l) => l.de === atual.id),
    [atual.id],
  );

  const resultados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    if (!q) return null;
    return telas.filter((t) =>
      `${t.label} ${t.rota ?? ''} ${t.arquivo} ${t.resumo ?? ''}`.toLowerCase().includes(q),
    );
  }, [busca, telas]);

  const selecionar = useCallback((id) => {
    const tela = porId[id];
    if (!tela) return;
    setSelecionada(id);
    setDominioAberto(tela.dominio);
    setBusca('');
  }, [porId]);

  // ── Linhas de ligação (só no layout de 3 colunas) ──────────────────────────
  const areaRef = useRef(null);
  const centroRef = useRef(null);
  const entradaRefs = useRef({});
  const saidaRefs = useRef({});
  const [linhas, setLinhas] = useState([]);
  const [caixa, setCaixa] = useState({ w: 0, h: 0 });

  const recalcular = useCallback(() => {
    const area = areaRef.current;
    const centro = centroRef.current;
    if (!area || !centro) return;
    if (window.matchMedia('(max-width: 1023px)').matches) { setLinhas([]); return; }

    const base = area.getBoundingClientRect();
    const c = centro.getBoundingClientRect();
    const novas = [];

    const curva = (x1, y1, x2, y2) => {
      const dx = Math.max(32, (x2 - x1) / 2);
      return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
    };

    for (const [id, el] of Object.entries(entradaRefs.current)) {
      if (!el) continue;
      const r = el.getBoundingClientRect();
      novas.push({
        chave: `in-${id}`,
        d: curva(r.right - base.left, r.top + r.height / 2 - base.top, c.left - base.left, c.top + c.height / 2 - base.top),
      });
    }
    for (const [id, el] of Object.entries(saidaRefs.current)) {
      if (!el) continue;
      const r = el.getBoundingClientRect();
      novas.push({
        chave: `out-${id}`,
        d: curva(c.right - base.left, c.top + c.height / 2 - base.top, r.left - base.left, r.top + r.height / 2 - base.top),
      });
    }

    setCaixa({ w: base.width, h: base.height });
    setLinhas(novas);
  }, []);

  useEffect(() => {
    const id = requestAnimationFrame(recalcular);
    const obs = new ResizeObserver(recalcular);
    if (areaRef.current) obs.observe(areaRef.current);
    window.addEventListener('resize', recalcular);
    return () => {
      cancelAnimationFrame(id);
      obs.disconnect();
      window.removeEventListener('resize', recalcular);
    };
  }, [recalcular, atual.id, entram.length, levamPara.length]);

  const porDominio = (dominioId) => telas.filter((t) => t.dominio === dominioId);

  return (
    <div>
      <p className="text-sm text-muted mb-4">
        <strong className="text-ink">{telas.length} telas</strong>, {grafo.dominios.length} domínios e{' '}
        {grafo.ligacoes.length} ligações. Auditado do código em {grafo.auditadoEm}. Clique em qualquer
        tela para ver de onde se chega nela e para onde ela leva.
      </p>

      <div className="relative mb-5">
        <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar tela, rota ou arquivo…"
          className="w-full bg-canvas border border-line rounded-xl pl-9 pr-9 py-2.5 text-sm text-ink placeholder:text-muted focus:outline-none focus:border-brand"
        />
        {busca && (
          <button onClick={() => setBusca('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-ink" aria-label="Limpar busca">
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {resultados && (
        <div className="mb-6 border border-line rounded-2xl divide-y divide-line overflow-hidden">
          {resultados.length === 0 && <p className="text-sm text-muted p-4">Nenhuma tela encontrada.</p>}
          {resultados.map((t) => (
            <button key={t.id} onClick={() => selecionar(t.id)} className="w-full text-left px-4 py-3 hover:bg-brand-wash transition">
              <span className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-semibold text-ink">{t.label}</span>
                <Badge tipo={t.tipo} />
                {t.rota && <code className="text-[12px] text-brand-deep">{t.rota}</code>}
              </span>
              <span className="block text-[11px] text-muted mt-0.5">{t.arquivo}</span>
            </button>
          ))}
        </div>
      )}

      <div className="lg:grid lg:grid-cols-[240px_1fr] lg:gap-8">
        {/* Sidebar de domínios */}
        <nav className="mb-6 lg:mb-0">
          <div className="lg:sticky lg:top-24 border border-line rounded-2xl overflow-hidden bg-surface">
            {grafo.dominios.map((d) => {
              const lista = porDominio(d.id);
              const aberto = dominioAberto === d.id;
              return (
                <div key={d.id} className="border-b border-line last:border-0">
                  <button
                    onClick={() => setDominioAberto(aberto ? null : d.id)}
                    className="w-full flex items-center justify-between gap-2 px-4 py-3 text-left hover:bg-brand-wash transition"
                  >
                    <span className={`text-sm font-semibold ${aberto ? 'text-brand-deep' : 'text-ink'}`}>{d.label}</span>
                    <span className="text-[11px] font-bold text-muted tabular-nums">{lista.length}</span>
                  </button>
                  {aberto && (
                    <ul className="pb-2">
                      {lista.map((t) => (
                        <li key={t.id}>
                          <button
                            onClick={() => selecionar(t.id)}
                            className={`w-full text-left px-4 py-1.5 text-[13px] transition ${
                              t.id === atual.id ? 'text-brand-deep font-semibold bg-brand-wash' : 'text-muted hover:text-ink'
                            }`}
                          >
                            {t.label}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </nav>

        {/* Detalhe da tela */}
        <div>
          <div className="flex items-baseline gap-3 flex-wrap mb-1">
            <h3 className="font-heading text-xl font-bold text-ink">{atual.label}</h3>
            <code className="text-[12px] text-muted">{atual.arquivo}</code>
          </div>
          {atual.resumo && <p className="text-sm text-muted mb-5 max-w-2xl">{atual.resumo}</p>}

          <div ref={areaRef} className="relative">
            {linhas.length > 0 && (
              <svg
                className="hidden lg:block absolute inset-0 pointer-events-none"
                width={caixa.w}
                height={caixa.h}
                aria-hidden="true"
              >
                {linhas.map((l) => (
                  <path key={l.chave} d={l.d} fill="none" stroke="currentColor" className="text-line" strokeWidth="1.5" />
                ))}
              </svg>
            )}

            <div className="relative lg:grid lg:grid-cols-[1fr_minmax(200px,1.1fr)_1fr] lg:gap-8 space-y-6 lg:space-y-0">
              {/* Entram de */}
              <div>
                <p className="text-[11px] font-bold tracking-wider uppercase text-muted mb-2">Entram de</p>
                <div className="space-y-2">
                  {entram.length === 0 && <p className="text-sm text-muted">Nenhuma tela leva até aqui — ponto de entrada.</p>}
                  {entram.map((l) => (
                    <Pastilha
                      key={`${l.de}-${l.gatilho}`}
                      ref={(el) => {
                        const chave = `${l.de}-${l.gatilho}`;
                        if (el) entradaRefs.current[chave] = el;
                        else delete entradaRefs.current[chave];
                      }}
                      tela={porId[l.de]}
                      gatilho={l.gatilho}
                      tipoLigacao={l.tipo}
                      onClick={() => selecionar(l.de)}
                    />
                  ))}
                </div>
              </div>

              {/* Tela atual */}
              <div className="lg:self-start lg:sticky lg:top-24">
                <div ref={centroRef} className="bg-canvas border-2 border-brand rounded-2xl p-4 shadow-sm">
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <Badge tipo={atual.tipo} />
                    <span className="text-[11px] text-muted">{grafo.dominios.find((d) => d.id === atual.dominio)?.label}</span>
                  </div>
                  <p className="font-heading font-bold text-ink leading-snug">{atual.label}</p>
                  {atual.rota
                    ? <code className="block text-[13px] text-brand-deep mt-1 break-all">{atual.rota}</code>
                    : <p className="text-[11px] text-muted mt-1">sem rota — estado interno</p>}
                  <p className="flex items-start gap-1.5 text-[11px] text-muted mt-2 break-all">
                    <FileCode2 className="w-3.5 h-3.5 shrink-0 mt-px" />
                    {atual.arquivo}
                  </p>
                  <p className="text-[11px] text-muted mt-2">
                    acesso: <span className="text-ink font-semibold">{atual.acesso}</span>
                  </p>
                </div>
                <p className="text-[11px] text-muted text-center mt-2">
                  {entram.length} entradas · {levamPara.length} saídas
                </p>
              </div>

              {/* Leva para */}
              <div>
                <p className="text-[11px] font-bold tracking-wider uppercase text-muted mb-2 lg:text-right">Leva para</p>
                <div className="space-y-2">
                  {levamPara.length === 0 && <p className="text-sm text-muted lg:text-right">Tela terminal — não leva a nenhuma outra.</p>}
                  {levamPara.map((l) => (
                    <Pastilha
                      key={`${l.para}-${l.gatilho}`}
                      ref={(el) => {
                        const chave = `${l.para}-${l.gatilho}`;
                        if (el) saidaRefs.current[chave] = el;
                        else delete saidaRefs.current[chave];
                      }}
                      tela={porId[l.para]}
                      gatilho={l.gatilho}
                      tipoLigacao={l.tipo}
                      onClick={() => selecionar(l.para)}
                      alinhar="direita"
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>

          <p className="flex items-center gap-1.5 text-[11px] text-muted mt-6">
            <ArrowRight className="w-3.5 h-3.5" />
            Grafo gerado de <code>docs/navegacao.graph.json</code>, validado no CI contra os arquivos reais do repo.
          </p>
        </div>
      </div>
    </div>
  );
};

export default NavegacaoExplorer;
