import React, { useState, useMemo, useEffect } from 'react';
import { Concurso, DezenaEstatistica, TipoLoteria } from '../types/lottery';
import { LOTERIAS_CONFIG } from '../data/lotteryConstants';
import { ArrowUpDown, Search, Info, X, ChevronRight } from 'lucide-react';

interface NumberFrequencyViewProps {
  concursos: Concurso[];
  estatisticas: DezenaEstatistica[];
  onSelectConcurso?: (concurso: Concurso) => void;
  loteriaAtual?: TipoLoteria;
}

type SortField =
  | 'numero'
  | 'frequenciaAbsoluta'
  | 'frequenciaPercentual'
  | 'atrasoAtual'
  | 'maiorAtrasoHistorico'
  | 'intervaloMedio'
  | 'desvioTeoricoPercentual'
  | 'frequenciaRecente50';

export const NumberFrequencyView: React.FC<NumberFrequencyViewProps> = ({
  concursos,
  estatisticas,
  onSelectConcurso,
  loteriaAtual = 'megasena'
}) => {
  const config = LOTERIAS_CONFIG[loteriaAtual] || LOTERIAS_CONFIG.megasena;
  const [sortField, setSortField] = useState<SortField>('frequenciaAbsoluta');
  const [sortAsc, setSortAsc] = useState<boolean>(false);
  const [buscaTexto, setBuscaTexto] = useState<string>('');
  const [visualizacaoModo, setVisualizacaoModo] = useState<'tabela' | 'grafico'>('grafico');
  const [dezenaSelecionadaModal, setDezenaSelecionadaModal] = useState<DezenaEstatistica | null>(null);

  // Fechar modal ao pressionar ESC
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDezenaSelecionadaModal(null);
    };
    if (dezenaSelecionadaModal) window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [dezenaSelecionadaModal]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(field === 'numero' || field === 'atrasoAtual');
    }
  };

  const estatisticasFiltradas = useMemo(() => {
    let lista = [...estatisticas];

    if (buscaTexto.trim()) {
      const termo = buscaTexto.trim();
      lista = lista.filter(item => String(item.numero).includes(termo));
    }

    lista.sort((a, b) => {
      let valA = a[sortField];
      let valB = b[sortField];
      if (valA < valB) return sortAsc ? -1 : 1;
      if (valA > valB) return sortAsc ? 1 : -1;
      return 0;
    });

    return lista;
  }, [estatisticas, sortField, sortAsc, buscaTexto]);

  const N = concursos.length;
  const probTeoricaDezena = config.dezenasSorteadas / config.totalNumeros;
  const freqEsperada = N * probTeoricaDezena;
  const maxFreqAbs = Math.max(...estatisticas.map(e => e.frequenciaAbsoluta), 1);

  return (
    <div className="space-y-6">
      {/* Cabeçalho e Controles */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 tracking-tight">
            Números que Mais Saem e os Mais Atrasados · {config.nome}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Pela matemática pura, cada número deveria sair em média <strong className="font-mono text-slate-800">{freqEsperada.toFixed(1)}</strong> vezes ({(probTeoricaDezena * 100).toFixed(1)}% dos sorteios). Veja abaixo a lista real!
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Alternador de Modo Segmentado */}
          <div className="flex items-center p-1 bg-slate-100 rounded-xl text-xs">
            <button
              type="button"
              onClick={() => setVisualizacaoModo('grafico')}
              className={`px-3 py-1.5 rounded-lg font-medium transition-all tap-press ${
                visualizacaoModo === 'grafico'
                  ? 'bg-white text-slate-900 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Ver em Gráfico
            </button>
            <button
              type="button"
              onClick={() => setVisualizacaoModo('tabela')}
              className={`px-3 py-1.5 rounded-lg font-medium transition-all tap-press ${
                visualizacaoModo === 'tabela'
                  ? 'bg-white text-slate-900 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Ver em Tabela
            </button>
          </div>

          {/* Busca Rápida */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Buscar número..."
              value={buscaTexto}
              onChange={e => setBuscaTexto(e.target.value)}
              className="text-xs pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 w-32 focus:w-40 transition-all focus:bg-white"
            />
          </div>
        </div>
      </div>

      {/* Nota Metodológica Explicativa sobre Atrasos */}
      <div className="bg-amber-50/70 border border-amber-200/80 rounded-2xl p-4 text-xs text-amber-950 flex items-start gap-3">
        <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
        <div className="leading-relaxed">
          <strong className="font-semibold">Independência Estocástica:</strong> Uma dezena em atraso (muitos concursos sem ser sorteada){' '}
          <strong>não possui probabilidade física aumentada</strong> no próximo sorteio. O mecanismo dos globos não armazena memória do passado. A probabilidade para qualquer número é invariavelmente{' '}
          <span className="font-mono font-bold">{config.dezenasSorteadas} em {config.totalNumeros} = {(probTeoricaDezena * 100).toFixed(1)}%</span>.
        </div>
      </div>

      {/* Visualização 1: Gráfico Interativo de Barras */}
      {visualizacaoModo === 'grafico' && (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="font-semibold text-slate-800">Frequência Observada vs Linha Média Teórica</span>
            <div className="flex items-center gap-4 text-slate-500 font-mono text-[11px]">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 bg-emerald-700 rounded-xs inline-block" /> Observado
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-amber-500 inline-block" /> Esperado Teórico ({freqEsperada.toFixed(1)})
              </span>
            </div>
          </div>

          {/* Gráfico SVG/Barras Responsivo */}
          <div className="w-full overflow-x-auto pt-3 pb-2 scrollbar-none">
            <div className="min-w-[850px] h-64 flex items-end gap-1 px-2 border-b border-slate-200/80 relative">
              {/* Linha de Referência Teórica Esperada */}
              {maxFreqAbs > 0 && (
                <div
                  className="absolute left-0 right-0 border-t-2 border-dashed border-amber-500/80 z-10 pointer-events-none"
                  style={{ bottom: `${(freqEsperada / (maxFreqAbs * 1.15)) * 100}%` }}
                >
                  <span className="absolute -top-4 right-2 text-[10px] font-mono text-amber-800 font-semibold bg-white/95 px-1.5 py-0.5 rounded shadow-2xs border border-amber-200">
                    Teórico: {freqEsperada.toFixed(1)}
                  </span>
                </div>
              )}

              {estatisticas.map(e => {
                const alturaPct = maxFreqAbs > 0 ? (e.frequenciaAbsoluta / (maxFreqAbs * 1.15)) * 100 : 0;
                const desvio = e.desvioTeoricoPercentual;
                const corBarra =
                  desvio > 10
                    ? 'bg-emerald-700 hover:bg-emerald-600'
                    : desvio < -10
                    ? 'bg-slate-400 hover:bg-slate-500'
                    : 'bg-emerald-800/80 hover:bg-emerald-700';

                return (
                  <div
                    key={`freq-bar-${e.numero}`}
                    onClick={() => setDezenaSelecionadaModal(e)}
                    className="flex-1 flex flex-col items-center h-full justify-end group cursor-pointer relative"
                    title={`Dezena ${String(e.numero).padStart(2, '0')}: ${e.frequenciaAbsoluta} vezes (${e.frequenciaPercentual.toFixed(1)}%). Atraso atual: ${e.atrasoAtual} conc.`}
                  >
                    {/* Tooltip Hover Moderno */}
                    <div className="hidden group-hover:flex absolute -top-14 left-1/2 -translate-x-1/2 bg-slate-900 text-white text-[10px] rounded-lg px-2.5 py-1.5 flex-col items-center whitespace-nowrap z-30 shadow-xl pointer-events-none font-mono">
                      <span className="font-bold text-emerald-400">Dezena {String(e.numero).padStart(2, '0')}</span>
                      <span>{e.frequenciaAbsoluta} saídas ({e.frequenciaPercentual.toFixed(1)}%)</span>
                      <span className="text-amber-300">Atraso: {e.atrasoAtual} conc.</span>
                    </div>

                    <span className="text-[9px] font-mono text-slate-400 mb-1 group-hover:text-emerald-800 transition-colors hidden sm:block tabular-nums">
                      {e.frequenciaAbsoluta}
                    </span>
                    <div
                      className={`w-full ${corBarra} rounded-t-sm transition-all duration-150 min-h-[4px]`}
                      style={{ height: `${alturaPct}%` }}
                    />
                    <span className="text-[10px] font-mono font-semibold text-slate-700 mt-1.5 group-hover:text-emerald-800 transition-colors">
                      {String(e.numero).padStart(2, '0')}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
          <p className="text-[11px] text-slate-400 text-center font-mono">
            Clique em qualquer coluna para abrir o dossiê detalhado da dezena
          </p>
        </div>
      )}

      {/* Visualização 2: Tabela Analítica Completa */}
      {visualizacaoModo === 'tabela' && (
        <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50/80 border-b border-slate-200/80 text-slate-500 font-semibold uppercase text-[11px]">
                <tr>
                  <th
                    onClick={() => handleSort('numero')}
                    className="px-4 py-3 cursor-pointer hover:bg-slate-100 transition-colors whitespace-nowrap"
                  >
                    <div className="flex items-center gap-1">
                      <span>Dezena</span>
                      <ArrowUpDown className="w-3 h-3 text-slate-400" />
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort('frequenciaAbsoluta')}
                    className="px-4 py-3 cursor-pointer hover:bg-slate-100 transition-colors whitespace-nowrap text-right"
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>Frequência</span>
                      <ArrowUpDown className="w-3 h-3 text-slate-400" />
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort('frequenciaPercentual')}
                    className="px-4 py-3 cursor-pointer hover:bg-slate-100 transition-colors whitespace-nowrap text-right"
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>% Saídas</span>
                      <ArrowUpDown className="w-3 h-3 text-slate-400" />
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort('desvioTeoricoPercentual')}
                    className="px-4 py-3 cursor-pointer hover:bg-slate-100 transition-colors whitespace-nowrap text-right"
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>Desvio Teórico</span>
                      <ArrowUpDown className="w-3 h-3 text-slate-400" />
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort('atrasoAtual')}
                    className="px-4 py-3 cursor-pointer hover:bg-slate-100 transition-colors whitespace-nowrap text-right"
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>Atraso Atual</span>
                      <ArrowUpDown className="w-3 h-3 text-slate-400" />
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort('maiorAtrasoHistorico')}
                    className="px-4 py-3 cursor-pointer hover:bg-slate-100 transition-colors whitespace-nowrap text-right"
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>Maior Atraso</span>
                      <ArrowUpDown className="w-3 h-3 text-slate-400" />
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort('intervaloMedio')}
                    className="px-4 py-3 cursor-pointer hover:bg-slate-100 transition-colors whitespace-nowrap text-right"
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>Intervalo Médio</span>
                      <ArrowUpDown className="w-3 h-3 text-slate-400" />
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort('frequenciaRecente50')}
                    className="px-4 py-3 cursor-pointer hover:bg-slate-100 transition-colors whitespace-nowrap text-right"
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>Últimos 50</span>
                      <ArrowUpDown className="w-3 h-3 text-slate-400" />
                    </div>
                  </th>
                  <th className="px-4 py-3 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono">
                {estatisticasFiltradas.map((d, dIdx) => {
                  const desvioPositivo = d.desvioTeoricoPercentual >= 0;
                  return (
                    <tr
                      key={`freq-row-${d.numero}-${dIdx}`}
                      className="hover:bg-slate-50/80 transition-colors cursor-pointer group"
                      onClick={() => setDezenaSelecionadaModal(d)}
                    >
                      <td className="px-4 py-2.5 font-bold text-slate-900">
                        <span
                          className="w-7 h-7 rounded-full text-white flex items-center justify-center font-bold text-xs lottery-ball"
                          style={{ backgroundColor: config.corTema.primaryHex }}
                        >
                          {String(d.numero).padStart(2, '0')}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-slate-900 font-semibold tabular-nums text-right">
                        {d.frequenciaAbsoluta}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600 tabular-nums text-right">
                        {d.frequenciaPercentual.toFixed(1)}%
                      </td>
                      <td className="px-4 py-2.5 tabular-nums text-right">
                        <span
                          className={`inline-block px-1.5 py-0.5 rounded text-[11px] font-semibold ${
                            desvioPositivo ? 'text-emerald-800 bg-emerald-50' : 'text-slate-600 bg-slate-100'
                          }`}
                        >
                          {desvioPositivo ? `+${d.desvioTeoricoPercentual.toFixed(1)}%` : `${d.desvioTeoricoPercentual.toFixed(1)}%`}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 tabular-nums text-right">
                        <span className={`font-semibold ${d.atrasoAtual > 20 ? 'text-amber-700' : 'text-slate-800'}`}>
                          {d.atrasoAtual} conc.
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-slate-600 tabular-nums text-right">
                        {d.maiorAtrasoHistorico} conc.
                      </td>
                      <td className="px-4 py-2.5 text-slate-600 tabular-nums text-right">
                        {d.intervaloMedio} (±{d.desvioPadraoIntervalo})
                      </td>
                      <td className="px-4 py-2.5 text-slate-700 tabular-nums text-right">
                        {d.frequenciaRecente50}
                      </td>
                      <td className="px-4 py-2.5 text-right font-sans">
                        <span className="text-xs text-emerald-800 group-hover:underline font-medium inline-flex items-center gap-0.5">
                          Detalhes
                          <ChevronRight className="w-3 h-3" />
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal de Detalhe Individual da Dezena (Dossiê Apple-style) */}
      {dezenaSelecionadaModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto animate-dialog">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <span
                  className="w-10 h-10 rounded-full text-white flex items-center justify-center font-bold text-base font-mono lottery-ball shrink-0"
                  style={{ backgroundColor: config.corTema.primaryHex }}
                >
                  {String(dezenaSelecionadaModal.numero).padStart(2, '0')}
                </span>
                <div>
                  <h3 className="text-base font-bold text-slate-900 tracking-tight">
                    Dossiê da Dezena {String(dezenaSelecionadaModal.numero).padStart(2, '0')} · {config.nome}
                  </h3>
                  <span className="text-xs text-slate-500 font-mono">
                    Amostra de {N.toLocaleString('pt-BR')} sorteios
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDezenaSelecionadaModal(null)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors tap-press"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="bg-slate-50/80 p-3.5 rounded-xl border border-slate-200/80">
                <span className="text-slate-500 block text-[11px]">Frequência Absoluta</span>
                <span className="text-xl font-bold font-mono text-slate-900 block mt-1 tabular-nums">
                  {dezenaSelecionadaModal.frequenciaAbsoluta}
                </span>
                <span className="text-[11px] text-slate-500 block mt-0.5">
                  {dezenaSelecionadaModal.frequenciaPercentual.toFixed(2)}% de presença
                </span>
              </div>

              <div className="bg-slate-50/80 p-3.5 rounded-xl border border-slate-200/80">
                <span className="text-slate-500 block text-[11px]">Expectativa Teórica</span>
                <span className="text-xl font-bold font-mono text-slate-900 block mt-1 tabular-nums">
                  {dezenaSelecionadaModal.frequenciaEsperadaTeorica.toFixed(1)}
                </span>
                <span className="text-[11px] text-emerald-800 block mt-0.5 font-semibold">
                  Desvio: {dezenaSelecionadaModal.desvioTeoricoPercentual >= 0 ? '+' : ''}
                  {dezenaSelecionadaModal.desvioTeoricoPercentual.toFixed(1)}%
                </span>
              </div>

              <div className="bg-slate-50/80 p-3.5 rounded-xl border border-slate-200/80">
                <span className="text-slate-500 block text-[11px]">Atraso Atual</span>
                <span className="text-xl font-bold font-mono text-slate-900 block mt-1 tabular-nums">
                  {dezenaSelecionadaModal.atrasoAtual}
                </span>
                <span className="text-[11px] text-slate-500 block mt-0.5">
                  Maior histórico: {dezenaSelecionadaModal.maiorAtrasoHistorico} conc.
                </span>
              </div>

              <div className="bg-slate-50/80 p-3.5 rounded-xl border border-slate-200/80">
                <span className="text-slate-500 block text-[11px]">Intervalo Médio</span>
                <span className="text-xl font-bold font-mono text-slate-900 block mt-1 tabular-nums">
                  {dezenaSelecionadaModal.intervaloMedio}
                </span>
                <span className="text-[11px] text-slate-500 block mt-0.5">
                  Desvio padrão: ±{dezenaSelecionadaModal.desvioPadraoIntervalo}
                </span>
              </div>
            </div>

            {/* Janelas Recentes */}
            <div className="bg-slate-50/80 p-3.5 rounded-xl border border-slate-200/80 text-xs">
              <span className="font-semibold text-slate-800 block mb-2.5">Frequência por Janelas Recentes:</span>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center font-mono">
                <div className="bg-white p-2 rounded-lg border border-slate-200/80">
                  <span className="text-[10px] text-slate-400 block">Últimos 10</span>
                  <span className="font-bold text-slate-900 text-sm">{dezenaSelecionadaModal.frequenciaRecente10}</span>
                </div>
                <div className="bg-white p-2 rounded-lg border border-slate-200/80">
                  <span className="text-[10px] text-slate-400 block">Últimos 25</span>
                  <span className="font-bold text-slate-900 text-sm">{dezenaSelecionadaModal.frequenciaRecente25}</span>
                </div>
                <div className="bg-white p-2 rounded-lg border border-slate-200/80">
                  <span className="text-[10px] text-slate-400 block">Últimos 50</span>
                  <span className="font-bold text-slate-900 text-sm">{dezenaSelecionadaModal.frequenciaRecente50}</span>
                </div>
                <div className="bg-white p-2 rounded-lg border border-slate-200/80">
                  <span className="text-[10px] text-slate-400 block">Últimos 100</span>
                  <span className="font-bold text-slate-900 text-sm">{dezenaSelecionadaModal.frequenciaRecente100}</span>
                </div>
                <div className="bg-white p-2 rounded-lg border border-slate-200/80">
                  <span className="text-[10px] text-slate-400 block">Últimos 250</span>
                  <span className="font-bold text-slate-900 text-sm">{dezenaSelecionadaModal.frequenciaRecente250}</span>
                </div>
                <div className="bg-white p-2 rounded-lg border border-slate-200/80">
                  <span className="text-[10px] text-slate-400 block">Últimos 500</span>
                  <span className="font-bold text-slate-900 text-sm">{dezenaSelecionadaModal.frequenciaRecente500}</span>
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setDezenaSelecionadaModal(null)}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold tap-press transition-colors"
              >
                Fechar Dossiê
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
