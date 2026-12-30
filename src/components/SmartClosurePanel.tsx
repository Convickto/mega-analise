import React, { useMemo, useState, useEffect } from 'react';
import {
  Layers,
  RefreshCw,
  Copy,
  Check,
  Share2,
  BookmarkPlus,
  BarChart3,
  ShieldCheck,
  SlidersHorizontal,
  Info,
  Target,
  ChevronRight,
  AlertCircle,
  CheckCircle2,
  Shuffle,
} from 'lucide-react';
import { Concurso, TipoLoteria } from '../types/lottery';
import { LOTERIAS_CONFIG } from '../data/lotteryConstants';
import { BetEngine } from '../services/betEngine';
import { UserBetsService } from '../services/userBetsService';
import {
  EscopoConcursosFechamento,
  EstrategiaFechamento,
  diagnosticarPadroesFechamento,
  gerarFechamentoInteligente,
  analisarDuplaComTernosESoltas,
  analisarTernoComDuplasESoltas,
  formatarDezena,
  formatarListaDezenas,
} from '../services/smartClosureEngine';

interface SmartClosurePanelProps {
  concursos: Concurso[];
  loteriaAtual: TipoLoteria;
  dezenasFixasGlobais?: number[];
  dezenasExcluidasGlobais?: number[];
  onNavigateToMyBets?: () => void;
}

const ESTRATEGIAS_INFO: Array<{
  id: EstrategiaFechamento;
  titulo: string;
  descricao: string;
}> = [
  {
    id: 'dupla_com_ternos_pagantes',
    titulo: 'Dupla + Ternos Pagantes',
    descricao: 'Fixa uma dupla forte e cerca com os ternos e dezenas soltas que mais saíram juntos.',
  },
  {
    id: 'terno_com_duplas_pagantes',
    titulo: 'Terno + Duplas Pagantes',
    descricao: 'Fixa um terno (3 dezenas) e combina com as duplas e soltas que mais acompanharam.',
  },
  {
    id: 'hibrido_equilibrado',
    titulo: 'Híbrido Equilibrado',
    descricao: 'Mistura top duplas e ternos pagantes, respeita paridade das soltas e bloqueia frias.',
  },
  {
    id: 'cobertura_diversa',
    titulo: 'Cobertura Diversa',
    descricao: 'Maximiza pares únicos no pool quente com algoritmo guloso (Set-Cover).',
  },
];

export const SmartClosurePanel: React.FC<SmartClosurePanelProps> = ({
  concursos,
  loteriaAtual,
  dezenasFixasGlobais = [],
  dezenasExcluidasGlobais = [],
  onNavigateToMyBets,
}) => {
  const config = LOTERIAS_CONFIG[loteriaAtual] || LOTERIAS_CONFIG.megasena;

  // Parâmetros do algoritmo
  const [escopo, setEscopo] = useState<EscopoConcursosFechamento>('pagantes');
  const [estrategia, setEstrategia] = useState<EstrategiaFechamento>('dupla_com_ternos_pagantes');
  const [quantidadeJogos, setQuantidadeJogos] = useState<number>(6);
  const [tamanhoJogo, setTamanhoJogo] = useState<number>(() => config.minAposta);
  const [evitarDuplasRaras, setEvitarDuplasRaras] = useState<boolean>(true);
  const [evitarTernosRaros, setEvitarTernosRaros] = useState<boolean>(true);
  const [respeitarParidadeSoltas, setRespeitarParidadeSoltas] = useState<boolean>(true);
  const [evitarResultadosHistoricos, setEvitarResultadosHistoricos] = useState<boolean>(true);
  const [duplaAncora, setDuplaAncora] = useState<[number, number] | undefined>(undefined);
  const [ternoAncora, setTernoAncora] = useState<[number, number, number] | undefined>(undefined);
  const [semente, setSemente] = useState<number>(2026);

  // Sub-aba da coluna direita
  const [abaResultado, setAbaResultado] = useState<'jogos' | 'raiox' | 'regras'>('jogos');
  const [tipoRaioX, setTipoRaioX] = useState<'duplas' | 'ternos'>('duplas');
  const [duplaInspecao, setDuplaInspecao] = useState<[number, number] | null>(null);
  const [ternoInspecao, setTernoInspecao] = useState<[number, number, number] | null>(null);

  // Feedbacks e Backtest opcional
  const [backtestAberto, setBacktestAberto] = useState<boolean>(false);
  const [copiadoId, setCopiadoId] = useState<string | null>(null);
  const [copiadoTodos, setCopiadoTodos] = useState<boolean>(false);
  const [salvoMsg, setSalvoMsg] = useState<string | null>(null);

  // Reinicia tamanhos e âncoras ao trocar de loteria
  useEffect(() => {
    setTamanhoJogo(config.minAposta);
    setDuplaAncora(undefined);
    setTernoAncora(undefined);
    setDuplaInspecao(null);
    setTernoInspecao(null);
    setBacktestAberto(false);
    setSalvoMsg(null);
  }, [loteriaAtual, config.minAposta]);

  // 1. Diagnóstico estatístico memoizado (duplas/ternos mais e menos frequentes + soltas)
  const diagnostico = useMemo(
    () => diagnosticarPadroesFechamento(concursos, loteriaAtual, escopo),
    [concursos, loteriaAtual, escopo]
  );

  const duplaAtivaParaInspecao = useMemo<[number, number] | null>(() => {
    if (duplaInspecao) return duplaInspecao;
    return diagnostico.duplasMaisFrequentes[0]?.dezenas || null;
  }, [duplaInspecao, diagnostico.duplasMaisFrequentes]);

  const ternoAtivoParaInspecao = useMemo<[number, number, number] | null>(() => {
    if (ternoInspecao) return ternoInspecao;
    return diagnostico.ternosMaisFrequentes[0]?.dezenas || null;
  }, [ternoInspecao, diagnostico.ternosMaisFrequentes]);

  // Base filtrada pelo escopo para o drilldown ao vivo no Raio-X
  const concursosEscopoEfetivo = useMemo(() => {
    if (diagnostico.escopoEfetivo === 'pagantes') {
      return concursos.filter(c => c.ganhadoresSena > 0);
    }
    if (diagnostico.escopoEfetivo === 'acumulados') {
      return concursos.filter(c => c.acumulado || c.ganhadoresSena === 0);
    }
    return concursos;
  }, [concursos, diagnostico.escopoEfetivo]);

  const detalheRaioXDupla = useMemo(() => {
    if (!duplaAtivaParaInspecao) return null;
    return analisarDuplaComTernosESoltas(duplaAtivaParaInspecao, concursosEscopoEfetivo, config.totalNumeros);
  }, [duplaAtivaParaInspecao, concursosEscopoEfetivo, config.totalNumeros]);

  const detalheRaioXTerno = useMemo(() => {
    if (!ternoAtivoParaInspecao) return null;
    return analisarTernoComDuplasESoltas(ternoAtivoParaInspecao, concursosEscopoEfetivo, config.totalNumeros);
  }, [ternoAtivoParaInspecao, concursosEscopoEfetivo, config.totalNumeros]);

  // 2. Execução do Fechamento Inteligente
  const resultado = useMemo(
    () =>
      gerarFechamentoInteligente(
        concursos,
        {
          loteria: loteriaAtual,
          escopo,
          estrategia,
          quantidadeJogos,
          tamanhoJogo,
          duplaAncora,
          ternoAncora,
          evitarDuplasRaras,
          evitarTernosRaros,
          respeitarParidadeSoltas,
          evitarResultadosHistoricos,
          dezenasFixas: dezenasFixasGlobais,
          dezenasExcluidas: dezenasExcluidasGlobais,
          semente,
        },
        diagnostico
      ),
    [
      concursos,
      loteriaAtual,
      escopo,
      estrategia,
      quantidadeJogos,
      tamanhoJogo,
      duplaAncora,
      ternoAncora,
      evitarDuplasRaras,
      evitarTernosRaros,
      respeitarParidadeSoltas,
      evitarResultadosHistoricos,
      dezenasFixasGlobais,
      dezenasExcluidasGlobais,
      semente,
      diagnostico,
    ]
  );

  // 3. Backtest sob demanda contra o histórico
  const backtestConsolidado = useMemo(() => {
    if (!backtestAberto || resultado.jogos.length === 0) return null;
    const comBacktest = resultado.jogos.map(j => BetEngine.executarBacktest(j, concursos, loteriaAtual));
    const resumo = BetEngine.calcularResumoFinanceiroLote(comBacktest, loteriaAtual, {
      considerarCustoPorConcurso: true,
      totalConcursosSimulados: concursos.length,
    });
    return { jogos: comBacktest, resumo };
  }, [backtestAberto, resultado.jogos, concursos, loteriaAtual]);

  const copiarTexto = async (texto: string, onDone: () => void) => {
    try {
      await navigator.clipboard.writeText(texto);
    } catch {
      const area = document.createElement('textarea');
      area.value = texto;
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
    }
    onDone();
  };

  const textoCompartilhamento = useMemo(() => {
    const linhas = resultado.jogos.map(
      (j, i) => `Jogo ${i + 1}: ${j.dezenas.map(formatarDezena).join(' - ')}`
    );
    return `Fechamento Inteligente ${config.nome} (${resultado.jogos.length} jogos · R$ ${resultado.metricas.custoTotal
      .toFixed(2)
      .replace('.', ',')}) — ${resultado.metricas.ancoraPrincipalRotulo}:\n\n${linhas.join('\n')}`;
  }, [resultado, config.nome]);

  const handleSalvarFechamento = () => {
    const salvos = UserBetsService.salvarLoteApostas(
      resultado.jogos.map((j, i) => ({
        dezenas: j.dezenas,
        nomeRotulo: `Fechamento #${i + 1} (${resultado.metricas.ancoraPrincipalRotulo})`,
      })),
      loteriaAtual,
      false,
      concursos[0]?.numero ? concursos[0].numero + 1 : undefined
    );
    setSalvoMsg(`${salvos.length} jogos do fechamento salvos em Minhas Apostas!`);
    setTimeout(() => setSalvoMsg(null), 5000);
  };

  const usarDuplaComoAncora = (dupla: [number, number]) => {
    setDuplaAncora(dupla);
    setEstrategia('dupla_com_ternos_pagantes');
    setAbaResultado('jogos');
  };

  const usarTernoComoAncora = (terno: [number, number, number]) => {
    setTernoAncora(terno);
    setEstrategia('terno_com_duplas_pagantes');
    setAbaResultado('jogos');
  };

  const rotuloEscopo =
    diagnostico.escopoEfetivo === 'pagantes'
      ? 'Sorteios Pagantes'
      : diagnostico.escopoEfetivo === 'acumulados'
        ? 'Acumulados'
        : 'Todos os Sorteios';

  const perfilResumo =
    estrategia === 'dupla_com_ternos_pagantes' && resultado.detalheDupla
      ? resultado.detalheDupla.perfilSoltas
      : estrategia === 'terno_com_duplas_pagantes' && resultado.detalheTerno
        ? resultado.detalheTerno.perfilSoltas
        : diagnostico.perfilSoltasDuplasTop;

  const rotuloKpiSoltas =
    estrategia === 'dupla_com_ternos_pagantes' || estrategia === 'terno_com_duplas_pagantes'
      ? 'Soltas da Âncora'
      : 'Soltas (Par vs Ímpar)';

  const anchorSet = useMemo(() => {
    if (estrategia === 'dupla_com_ternos_pagantes') {
      return new Set<number>(resultado.detalheDupla?.dupla || []);
    }
    if (estrategia === 'terno_com_duplas_pagantes') {
      return new Set<number>(resultado.detalheTerno?.terno || []);
    }
    return new Set<number>();
  }, [estrategia, resultado.detalheDupla, resultado.detalheTerno]);

  return (
    <div className="space-y-5">
      {/* Feedback de salvamento */}
      {salvoMsg && (
        <div
          role="status"
          className="bg-emerald-900 text-white px-4 py-3 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm shadow-sm animate-dialog"
        >
          <span className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
            {salvoMsg}
          </span>
          {onNavigateToMyBets && (
            <button
              type="button"
              onClick={onNavigateToMyBets}
              className="underline font-bold text-emerald-200 hover:text-white whitespace-nowrap"
            >
              Ver minhas apostas
            </button>
          )}
        </div>
      )}

      {/* Aviso se a amostra de pagantes for pequena */}
      {diagnostico.avisoAmostra && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-start gap-2.5 text-xs text-amber-900">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>{diagnostico.avisoAmostra}</span>
        </div>
      )}

      {/* Faixa de KPIs do Diagnóstico & Cobertura */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
            Base ({rotuloEscopo})
          </span>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-xl font-extrabold text-slate-900 font-mono tabular-nums">
              {diagnostico.totalConcursosAnalisados}
            </span>
            <span className="text-xs text-slate-500">
              de {diagnostico.totalConcursosBase} concursos
            </span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
            Cobertura Única
          </span>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-xl font-extrabold text-emerald-800 font-mono tabular-nums">
              {resultado.metricas.totalDuplasUnicas}
            </span>
            <span className="text-xs text-slate-500">
              duplas · {resultado.metricas.totalDezenasUnicas} dez.
            </span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
            {rotuloKpiSoltas}
          </span>
          <div className="mt-1.5">
            <div className="flex items-center justify-between text-[11px] font-mono font-bold text-slate-700 mb-1">
              <span>{perfilResumo.pctPares}% Par</span>
              <span>{perfilResumo.pctImpares}% Ímpar</span>
            </div>
            <div className="h-2 rounded-full bg-amber-100 overflow-hidden flex">
              <div
                className="bg-emerald-600 h-full transition-all"
                style={{ width: `${perfilResumo.pctPares}%` }}
              />
              <div
                className="bg-amber-500 h-full transition-all"
                style={{ width: `${perfilResumo.pctImpares}%` }}
              />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
            Investimento Total
          </span>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-xl font-extrabold text-slate-900 font-mono tabular-nums">
              R$ {resultado.metricas.custoTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            </span>
            <span className="text-xs text-slate-500">
              {resultado.metricas.totalJogos} jogos
            </span>
          </div>
        </div>
      </div>

      {/* Área Principal: Controles (4 cols) + Resultados / Raio-X (8 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* COLUNA ESQUERDA: Parâmetros do Algoritmo */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4 text-xs">
            <div className="flex items-center gap-2 pb-2.5 border-b border-slate-100">
              <SlidersHorizontal className="w-4 h-4 text-emerald-700 shrink-0" />
              <h2 className="text-sm font-bold text-slate-900">
                Configurar Fechamento
              </h2>
            </div>

            {/* Escopo de Sorteios */}
            <div>
              <label className="text-slate-700 font-semibold block mb-1.5">
                Analisar quais sorteios:
              </label>
              <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-xl">
                {(
                  [
                    { id: 'pagantes', label: 'Pagantes' },
                    { id: 'todos', label: 'Todos' },
                    { id: 'acumulados', label: 'Acumulados' },
                  ] as const
                ).map(item => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setEscopo(item.id)}
                    className={`py-2 px-1.5 rounded-lg font-semibold transition-all tap-press ${
                      escopo === item.id
                        ? 'bg-white text-slate-900 shadow-xs font-bold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Pagantes = concursos em que houve ganhadores da faixa principal ({diagnostico.totalConcursosPagantes} na base).
              </p>
            </div>

            {/* Estratégia Combinatória */}
            <div className="space-y-1.5">
              <label className="text-slate-700 font-semibold block">
                Estratégia do algoritmo:
              </label>
              <div className="space-y-1.5">
                {ESTRATEGIAS_INFO.map(est => {
                  const ativa = estrategia === est.id;
                  return (
                    <button
                      key={est.id}
                      type="button"
                      onClick={() => setEstrategia(est.id)}
                      className={`w-full text-left p-2.5 rounded-xl border transition-all tap-press ${
                        ativa
                          ? 'bg-emerald-50 border-emerald-500 ring-1 ring-emerald-500/20'
                          : 'bg-slate-50/70 hover:bg-slate-100 border-slate-200'
                      }`}
                    >
                      <div className="font-bold text-slate-900 text-xs">{est.titulo}</div>
                      <div className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                        {est.descricao}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Seleção rápida de âncora quando estratégia usa Dupla ou Terno */}
            {estrategia === 'dupla_com_ternos_pagantes' && diagnostico.duplasMaisFrequentes.length > 0 && (
              <div>
                <label className="text-slate-700 font-semibold block mb-1.5">
                  Dupla âncora ({formatarListaDezenas(duplaAncora || diagnostico.duplasMaisFrequentes[0].dezenas)}):
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {diagnostico.duplasMaisFrequentes.slice(0, 6).map(d => {
                    const ativa =
                      (duplaAncora || diagnostico.duplasMaisFrequentes[0].dezenas).join('-') === d.chave;
                    return (
                      <button
                        key={`anc-d-${d.chave}`}
                        type="button"
                        onClick={() => setDuplaAncora(d.dezenas)}
                        className={`px-2.5 py-1.5 rounded-lg font-mono text-[11px] font-bold border transition-all tap-press ${
                          ativa
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-400'
                        }`}
                      >
                        {formatarListaDezenas(d.dezenas)} <span className="opacity-70">({d.frequencia}x)</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {estrategia === 'terno_com_duplas_pagantes' && diagnostico.ternosMaisFrequentes.length > 0 && (
              <div>
                <label className="text-slate-700 font-semibold block mb-1.5">
                  Terno âncora ({formatarListaDezenas(ternoAncora || diagnostico.ternosMaisFrequentes[0].dezenas)}):
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {diagnostico.ternosMaisFrequentes.slice(0, 5).map(t => {
                    const ativa =
                      (ternoAncora || diagnostico.ternosMaisFrequentes[0].dezenas).join('-') === t.chave;
                    return (
                      <button
                        key={`anc-t-${t.chave}`}
                        type="button"
                        onClick={() => setTernoAncora(t.dezenas)}
                        className={`px-2.5 py-1.5 rounded-lg font-mono text-[11px] font-bold border transition-all tap-press ${
                          ativa
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-400'
                        }`}
                      >
                        {formatarListaDezenas(t.dezenas)} <span className="opacity-70">({t.frequencia}x)</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Quantidade de jogos e tamanho */}
            <div className="grid grid-cols-1 gap-3">
              <div>
                <label className="text-slate-700 font-semibold block mb-1.5">
                  Quantos jogos na sequência:
                </label>
                <div className="grid grid-cols-6 gap-1 bg-slate-100 p-1 rounded-xl">
                  {[4, 6, 8, 10, 12, 15].map(q => (
                    <button
                      key={`fc-q-${q}`}
                      type="button"
                      onClick={() => setQuantidadeJogos(q)}
                      className={`py-1.5 rounded-lg font-mono font-bold transition-all tap-press ${
                        quantidadeJogos === q
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="tamanho-jogo-fechamento" className="text-slate-700 font-semibold block mb-1.5">
                  Dezenas por jogo:
                </label>
                <select
                  id="tamanho-jogo-fechamento"
                  value={tamanhoJogo}
                  onChange={e => setTamanhoJogo(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-mono text-xs text-slate-800 focus:ring-2 focus:ring-emerald-500/30"
                >
                  {Object.keys(config.tabelaApostas).map(k => {
                    const info = config.tabelaApostas[Number(k)];
                    return (
                      <option key={`fc-t-${k}`} value={k}>
                        {k} dezenas — R$ {info.custo.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            {/* Filtros e Regras */}
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <span className="text-slate-700 font-semibold block">Regras de filtragem:</span>
              <label className="flex items-start gap-2 cursor-pointer text-slate-700">
                <input
                  type="checkbox"
                  checked={evitarDuplasRaras}
                  onChange={e => setEvitarDuplasRaras(e.target.checked)}
                  className="mt-0.5 accent-emerald-700 rounded"
                />
                <span>Evitar duplas que menos saem ({diagnostico.chavesDuplasRaras.size} bloqueadas)</span>
              </label>
              <label className="flex items-start gap-2 cursor-pointer text-slate-700">
                <input
                  type="checkbox"
                  checked={evitarTernosRaros}
                  onChange={e => setEvitarTernosRaros(e.target.checked)}
                  className="mt-0.5 accent-emerald-700 rounded"
                />
                <span>Evitar ternos que menos saem ({diagnostico.chavesTernosRaros.size} bloqueados)</span>
              </label>
              <label className="flex items-start gap-2 cursor-pointer text-slate-700">
                <input
                  type="checkbox"
                  checked={respeitarParidadeSoltas}
                  onChange={e => setRespeitarParidadeSoltas(e.target.checked)}
                  className="mt-0.5 accent-emerald-700 rounded"
                />
                <span>Respeitar proporção par/ímpar das dezenas soltas</span>
              </label>
              <label className="flex items-start gap-2 cursor-pointer text-slate-700">
                <input
                  type="checkbox"
                  checked={evitarResultadosHistoricos}
                  onChange={e => setEvitarResultadosHistoricos(e.target.checked)}
                  className="mt-0.5 accent-emerald-700 rounded"
                />
                <span>Garantir apenas combinações inéditas</span>
              </label>
            </div>

            {/* Botões de Ação */}
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setSemente(prev => prev + 1)}
                className="flex-1 py-3 px-4 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all tap-press shadow-sm"
              >
                <Shuffle className="w-4 h-4 shrink-0" />
                <span>Gerar Variação</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSemente(2026);
                  setDuplaAncora(undefined);
                  setTernoAncora(undefined);
                }}
                title="Restaurar semente padrão determinística"
                className="py-3 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold text-xs inline-flex items-center justify-center transition-colors tap-press"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* COLUNA DIREITA: Jogos Gerados, Raio-X e Regras */}
        <div className="lg:col-span-8 space-y-4">
          {/* Sub-navegação */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-1.5 flex items-center gap-1 shadow-2xs text-xs font-semibold">
            <button
              type="button"
              onClick={() => setAbaResultado('jogos')}
              className={`flex-1 py-2 px-3 rounded-xl transition-all tap-press inline-flex items-center justify-center gap-1.5 ${
                abaResultado === 'jogos'
                  ? 'bg-slate-900 text-white shadow-xs font-bold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span>Sequência ({resultado.jogos.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setAbaResultado('raiox')}
              className={`flex-1 py-2 px-3 rounded-xl transition-all tap-press inline-flex items-center justify-center gap-1.5 ${
                abaResultado === 'raiox'
                  ? 'bg-slate-900 text-white shadow-xs font-bold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <Target className="w-3.5 h-3.5 shrink-0" />
              <span>Raio-X Duplas & Ternos</span>
            </button>
            <button
              type="button"
              onClick={() => setAbaResultado('regras')}
              className={`flex-1 py-2 px-3 rounded-xl transition-all tap-press inline-flex items-center justify-center gap-1.5 ${
                abaResultado === 'regras'
                  ? 'bg-slate-900 text-white shadow-xs font-bold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <Info className="w-3.5 h-3.5 shrink-0" />
              <span>Lógica Aplicada</span>
            </button>
          </div>

          {/* SUB-ABA 1: SEQUÊNCIA DE JOGOS */}
          {abaResultado === 'jogos' && (
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {resultado.metricas.ancoraPrincipalRotulo} · {resultado.jogos.length} bilhetes
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Cobre {resultado.metricas.totalDuplasUnicas} duplas e {resultado.metricas.totalTernosUnicos} ternos distintos ({resultado.metricas.coberturaDuplasPoolPct}% das duplas do pool utilizado). Soltas geradas: {resultado.metricas.mediaParesSoltas}% pares / {resultado.metricas.mediaImparesSoltas}% ímpares.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      copiarTexto(textoCompartilhamento, () => {
                        setCopiadoTodos(true);
                        setTimeout(() => setCopiadoTodos(false), 2000);
                      })
                    }
                    className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 tap-press"
                  >
                    {copiadoTodos ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiadoTodos ? 'Copiado!' : 'Copiar Todos'}</span>
                  </button>

                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(textoCompartilhamento)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 tap-press"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </a>

                  <button
                    type="button"
                    onClick={handleSalvarFechamento}
                    className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 tap-press"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" />
                    <span>Salvar</span>
                  </button>
                </div>
              </div>

              {/* Lista dos Jogos */}
              <div className="space-y-2.5">
                {resultado.jogos.map((jogo, idx) => (
                  <div
                    key={jogo.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white hover:border-slate-300 transition-all p-3.5 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-bold font-mono text-slate-500 w-14">
                          Jogo {String(idx + 1).padStart(2, '0')}
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {jogo.dezenas.map(num => {
                            const ehAncora = anchorSet.has(num);
                            return (
                              <span
                                key={`${jogo.id}-${num}`}
                                title={ehAncora ? 'Dezena âncora' : 'Dezena complementar / solta'}
                                className={`lottery-ball w-8 h-8 text-xs font-bold ${
                                  ehAncora
                                    ? 'bg-amber-500 text-slate-950 ring-2 ring-amber-300'
                                    : `${config.corTema.ball}`
                                }`}
                              >
                                {formatarDezena(num)}
                              </span>
                            );
                          })}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          copiarTexto(
                            jogo.dezenas.map(formatarDezena).join(' - '),
                            () => {
                              setCopiadoId(jogo.id);
                              setTimeout(() => setCopiadoId(null), 1500);
                            }
                          )
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 tap-press"
                      >
                        {copiadoId === jogo.id ? (
                          <Check className="w-3 h-3 text-emerald-700" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiadoId === jogo.id ? 'OK' : 'Copiar'}</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 pt-1 border-t border-slate-200/70">
                      <span className="font-medium text-slate-700 truncate max-w-full">
                        {jogo.origemAncora}
                      </span>
                      <div className="flex flex-wrap items-center gap-2 font-mono shrink-0">
                        <span className="text-emerald-800 font-semibold">
                          +{jogo.duplasNovasCobertas} duplas
                        </span>
                        <span className="text-slate-500">
                          {jogo.metricas.pares}P/{jogo.metricas.impares}I
                        </span>
                        <span className="text-slate-500">
                          Σ {jogo.metricas.soma}
                        </span>
                        {jogo.metricas.inedito && (
                          <span className="text-emerald-700 font-bold">Inédito</span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Backtest Rápido do Fechamento */}
              <div className="pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setBacktestAberto(!backtestAberto)}
                  className="text-xs font-bold text-slate-800 hover:text-emerald-800 inline-flex items-center gap-1.5 transition-colors"
                >
                  <BarChart3 className="w-4 h-4 text-emerald-700" />
                  <span>
                    {backtestAberto
                      ? 'Ocultar simulação contra histórico'
                      : `Testar este fechamento contra os ${concursos.length} concursos`}
                  </span>
                </button>

                {backtestAberto && backtestConsolidado && (
                  <div className="mt-3 rounded-xl bg-slate-900 text-white p-4 space-y-3 text-xs animate-dialog">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-amber-400">
                        Simulação Histórica Real ({concursos.length} concursos)
                      </span>
                      <span className="font-mono text-slate-300">
                        Custo recorrente: R${' '}
                        {(backtestConsolidado.resumo.custoTotalReal || 0).toLocaleString('pt-BR', {
                          minimumFractionDigits: 2,
                        })}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <div className="bg-white/10 rounded-lg p-2.5">
                        <span className="text-[10px] text-slate-300 block">Ganhos Totais</span>
                        <span className="font-mono font-bold text-emerald-300">
                          R${' '}
                          {backtestConsolidado.resumo.ganhosTotais.toLocaleString('pt-BR', {
                            minimumFractionDigits: 2,
                          })}
                        </span>
                      </div>
                      <div className="bg-white/10 rounded-lg p-2.5">
                        <span className="text-[10px] text-slate-300 block">Concursos Premiados</span>
                        <span className="font-mono font-bold text-white">
                          {backtestConsolidado.resumo.concursosComPremio || 0} (
                          {(backtestConsolidado.resumo.taxaConcursosPremiadosPct || 0).toFixed(1)}%)
                        </span>
                      </div>
                      <div className="bg-white/10 rounded-lg p-2.5">
                        <span className="text-[10px] text-slate-300 block">Total Premiações</span>
                        <span className="font-mono font-bold text-white">
                          {backtestConsolidado.resumo.totalPremiacoes}
                        </span>
                      </div>
                      <div className="bg-white/10 rounded-lg p-2.5">
                        <span className="text-[10px] text-slate-300 block">Retorno / R$ 1,00</span>
                        <span className="font-mono font-bold text-amber-300">
                          R$ {(backtestConsolidado.resumo.retornoPorRealInvestido || 0).toFixed(2)}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SUB-ABA 2: RAIO-X DUPLAS, TERNOS & SOLTAS */}
          {abaResultado === 'raiox' && (
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Raio-X Estatístico ({rotuloEscopo})
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Toque em qualquer dupla ou terno abaixo para ver com quem ele mais sai e se as dezenas soltas costumam ser pares ou ímpares.
                  </p>
                </div>
                <div className="flex items-center p-1 bg-slate-100 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setTipoRaioX('duplas')}
                    className={`px-3 py-1.5 rounded-lg font-semibold transition-all tap-press ${
                      tipoRaioX === 'duplas' ? 'bg-white text-slate-900 shadow-xs font-bold' : 'text-slate-600'
                    }`}
                  >
                    Duplas (2)
                  </button>
                  <button
                    type="button"
                    onClick={() => setTipoRaioX('ternos')}
                    className={`px-3 py-1.5 rounded-lg font-semibold transition-all tap-press ${
                      tipoRaioX === 'ternos' ? 'bg-white text-slate-900 shadow-xs font-bold' : 'text-slate-600'
                    }`}
                  >
                    Ternos (3)
                  </button>
                </div>
              </div>

              {tipoRaioX === 'duplas' ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Mais frequentes */}
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3 space-y-2">
                      <h4 className="font-bold text-emerald-950">Duplas que MAIS saem</h4>
                      <div className="space-y-1 max-h-56 overflow-y-auto pr-1">
                        {diagnostico.duplasMaisFrequentes.slice(0, 12).map(d => {
                          const ativa = duplaAtivaParaInspecao?.join('-') === d.chave;
                          return (
                            <button
                              key={`hot-d-${d.chave}`}
                              type="button"
                              onClick={() => setDuplaInspecao(d.dezenas)}
                              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg border transition-all text-left ${
                                ativa
                                  ? 'bg-emerald-700 text-white border-emerald-700'
                                  : 'bg-white text-slate-800 border-emerald-100 hover:border-emerald-400'
                              }`}
                            >
                              <span className="font-mono font-bold">
                                {formatarListaDezenas(d.dezenas)}
                              </span>
                              <span className={`font-mono text-[11px] ${ativa ? 'text-emerald-100' : 'text-slate-500'}`}>
                                {d.frequencia}x · lift {d.lift.toFixed(2)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Menos frequentes */}
                    <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-3 space-y-2">
                      <h4 className="font-bold text-rose-950">Duplas que MENOS saem (evitadas)</h4>
                      <div className="space-y-1 max-h-56 overflow-y-auto pr-1">
                        {diagnostico.duplasMenosFrequentes.slice(0, 12).map(d => {
                          const ativa = duplaAtivaParaInspecao?.join('-') === d.chave;
                          return (
                            <button
                              key={`cold-d-${d.chave}`}
                              type="button"
                              onClick={() => setDuplaInspecao(d.dezenas)}
                              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg border transition-all text-left ${
                                ativa
                                  ? 'bg-rose-700 text-white border-rose-700'
                                  : 'bg-white text-slate-800 border-rose-100 hover:border-rose-400'
                              }`}
                            >
                              <span className="font-mono font-bold">
                                {formatarListaDezenas(d.dezenas)}
                              </span>
                              <span className={`font-mono text-[11px] ${ativa ? 'text-rose-100' : 'text-slate-500'}`}>
                                {d.frequencia}x · atraso {d.atrasoAtual}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Painel de Drilldown da Dupla */}
                  {detalheRaioXDupla && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h4 className="font-bold text-slate-900 text-sm">
                            Quando a dupla{' '}
                            <span className="font-mono text-emerald-800">
                              {formatarListaDezenas(detalheRaioXDupla.dupla)}
                            </span>{' '}
                            saiu ({detalheRaioXDupla.totalOcorrencias}x em {rotuloEscopo})
                          </h4>
                          <p className="text-[11px] text-slate-600">
                            Paridade das dezenas soltas:{' '}
                            <strong>{detalheRaioXDupla.perfilSoltas.pctPares}% pares</strong> vs{' '}
                            <strong>{detalheRaioXDupla.perfilSoltas.pctImpares}% ímpares</strong>
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => usarDuplaComoAncora(detalheRaioXDupla.dupla)}
                          className="px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs inline-flex items-center gap-1 tap-press"
                        >
                          <span>Usar como Âncora</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-2">
                          <span className="font-bold text-slate-800 block">Ternos que mais saíram junto</span>
                          {detalheRaioXDupla.ternosAssociados.length === 0 ? (
                            <p className="text-[11px] text-slate-500">Nenhuma ocorrência com ternos adicionais neste recorte.</p>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {detalheRaioXDupla.ternosAssociados.slice(0, 8).map(t => (
                                <span
                                  key={`dt-${t.chave}`}
                                  className="px-2 py-1 rounded-lg bg-slate-100 text-slate-800 font-mono text-[11px] font-semibold"
                                >
                                  {formatarListaDezenas(t.dezenas)} ({t.frequencia}x)
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-2">
                          <span className="font-bold text-slate-800 block">Dezenas soltas mais frequentes</span>
                          {detalheRaioXDupla.perfilSoltas.topSoltas.length === 0 ? (
                            <p className="text-[11px] text-slate-500">Sem ocorrências neste recorte.</p>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {detalheRaioXDupla.perfilSoltas.topSoltas.slice(0, 10).map(s => (
                                <span
                                  key={`ds-${s.dezena}`}
                                  className={`px-2 py-1 rounded-lg font-mono text-[11px] font-bold border ${
                                    s.par
                                      ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                                      : 'bg-amber-50 text-amber-900 border-amber-200'
                                  }`}
                                >
                                  {formatarDezena(s.dezena)} ({s.par ? 'P' : 'I'} · {s.frequencia}x)
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3 space-y-2">
                      <h4 className="font-bold text-emerald-950">Ternos que MAIS saem</h4>
                      <div className="space-y-1 max-h-56 overflow-y-auto pr-1">
                        {diagnostico.ternosMaisFrequentes.slice(0, 12).map(t => {
                          const ativo = ternoAtivoParaInspecao?.join('-') === t.chave;
                          return (
                            <button
                              key={`hot-t-${t.chave}`}
                              type="button"
                              onClick={() => setTernoInspecao(t.dezenas)}
                              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg border transition-all text-left ${
                                ativo
                                  ? 'bg-emerald-700 text-white border-emerald-700'
                                  : 'bg-white text-slate-800 border-emerald-100 hover:border-emerald-400'
                              }`}
                            >
                              <span className="font-mono font-bold">
                                {formatarListaDezenas(t.dezenas)}
                              </span>
                              <span className={`font-mono text-[11px] ${ativo ? 'text-emerald-100' : 'text-slate-500'}`}>
                                {t.frequencia}x · {t.frequenciaPagantes} pag.
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-3 space-y-2">
                      <h4 className="font-bold text-rose-950">Ternos que MENOS saem (evitados)</h4>
                      <div className="space-y-1 max-h-56 overflow-y-auto pr-1">
                        {diagnostico.ternosMenosFrequentes.slice(0, 12).map(t => {
                          const ativo = ternoAtivoParaInspecao?.join('-') === t.chave;
                          return (
                            <button
                              key={`cold-t-${t.chave}`}
                              type="button"
                              onClick={() => setTernoInspecao(t.dezenas)}
                              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg border transition-all text-left ${
                                ativo
                                  ? 'bg-rose-700 text-white border-rose-700'
                                  : 'bg-white text-slate-800 border-rose-100 hover:border-rose-400'
                              }`}
                            >
                              <span className="font-mono font-bold">
                                {formatarListaDezenas(t.dezenas)}
                              </span>
                              <span className={`font-mono text-[11px] ${ativo ? 'text-rose-100' : 'text-slate-500'}`}>
                                {t.frequencia}x · atraso {t.atrasoAtual}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Painel de Drilldown do Terno */}
                  {detalheRaioXTerno && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h4 className="font-bold text-slate-900 text-sm">
                            Quando o terno{' '}
                            <span className="font-mono text-emerald-800">
                              {formatarListaDezenas(detalheRaioXTerno.terno)}
                            </span>{' '}
                            saiu ({detalheRaioXTerno.totalOcorrencias}x em {rotuloEscopo})
                          </h4>
                          <p className="text-[11px] text-slate-600">
                            Paridade das dezenas soltas:{' '}
                            <strong>{detalheRaioXTerno.perfilSoltas.pctPares}% pares</strong> vs{' '}
                            <strong>{detalheRaioXTerno.perfilSoltas.pctImpares}% ímpares</strong>
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => usarTernoComoAncora(detalheRaioXTerno.terno)}
                          className="px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs inline-flex items-center gap-1 tap-press"
                        >
                          <span>Usar como Âncora</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-2">
                          <span className="font-bold text-slate-800 block">Duplas que mais saíram junto</span>
                          {detalheRaioXTerno.duplasAssociadas.length === 0 ? (
                            <p className="text-[11px] text-slate-500">Nenhuma ocorrência com duplas adicionais neste recorte.</p>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {detalheRaioXTerno.duplasAssociadas.slice(0, 8).map(d => (
                                <span
                                  key={`td-${d.chave}`}
                                  className="px-2 py-1 rounded-lg bg-slate-100 text-slate-800 font-mono text-[11px] font-semibold"
                                >
                                  {formatarListaDezenas(d.dezenas)} ({d.frequencia}x)
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-2">
                          <span className="font-bold text-slate-800 block">Dezenas soltas mais frequentes</span>
                          {detalheRaioXTerno.perfilSoltas.topSoltas.length === 0 ? (
                            <p className="text-[11px] text-slate-500">Sem ocorrências neste recorte.</p>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {detalheRaioXTerno.perfilSoltas.topSoltas.slice(0, 10).map(s => (
                                <span
                                  key={`ts-${s.dezena}`}
                                  className={`px-2 py-1 rounded-lg font-mono text-[11px] font-bold border ${
                                    s.par
                                      ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                                      : 'bg-amber-50 text-amber-900 border-amber-200'
                                  }`}
                                >
                                  {formatarDezena(s.dezena)} ({s.par ? 'P' : 'I'} · {s.frequencia}x)
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* SUB-ABA 3: REGRAS DO ALGORITMO */}
          {abaResultado === 'regras' && (
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4 text-xs">
              <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                <h3 className="text-sm font-bold text-slate-900">
                  Passo a passo determinístico (sem IA)
                </h3>
              </div>

              <ol className="space-y-2 list-decimal list-inside text-slate-700 leading-relaxed">
                {resultado.explicacaoRegras.map((regra, idx) => (
                  <li key={`regra-${idx}`} className="bg-slate-50 rounded-xl px-3.5 py-2.5 border border-slate-200/80">
                    {regra}
                  </li>
                ))}
              </ol>

              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-amber-950 leading-relaxed">
                <strong>Nota de transparência estatística:</strong> este fechamento é 100% algorítmico e reproduzível (mesma semente = mesmos jogos). Ele organiza seus bilhetes com base na frequência observada e maximiza a cobertura de duplas/ternos distintos sem repetições desperdiçadas, mas resultados passados não garantem nem alteram as chances matemáticas de sorteios futuros independentes.
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
