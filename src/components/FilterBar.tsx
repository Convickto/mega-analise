import React, { useState } from 'react';
import { Filter, RotateCcw, ChevronDown, Calendar, DollarSign, Binary, X } from 'lucide-react';
import { FiltrosConcurso, TipoLoteria } from '../types/lottery';
import { LOTERIAS_CONFIG, calcularParametrosTeoricosSoma } from '../data/lotteryConstants';

interface FilterBarProps {
  filtros: FiltrosConcurso;
  onFiltrosChange: (novosFiltros: FiltrosConcurso) => void;
  totalOriginal: number;
  totalFiltrado: number;
  anosDisponiveis: number[];
  loteriaAtual?: TipoLoteria;
}

export const FilterBar: React.FC<FilterBarProps> = ({
  filtros,
  onFiltrosChange,
  totalOriginal,
  totalFiltrado,
  anosDisponiveis,
  loteriaAtual = 'megasena'
}) => {
  const config = LOTERIAS_CONFIG[loteriaAtual] || LOTERIAS_CONFIG.megasena;
  const paramsSoma = calcularParametrosTeoricosSoma(config.totalNumeros, config.dezenasSorteadas);
  const [painelAberto, setPainelAberto] = useState(false);
  const [dezenaObrigInput, setDezenaObrigInput] = useState('');
  const [dezenaExclInput, setDezenaExclInput] = useState('');

  const aplicarPredefinido = (tipo: string) => {
    switch (tipo) {
      case 'todos':
        onFiltrosChange({ dezenasObrigatorias: [], dezenasExcluidas: [] });
        break;
      case 'ultimos10pct': {
        const dezPorCento = Math.max(10, Math.round(totalOriginal * 0.10));
        onFiltrosChange({ ...filtros, ultimosN: dezPorCento, ano: undefined, dataInicio: undefined, dataFim: undefined });
        break;
      }
      case 'virada':
        onFiltrosChange({ ...filtros, apenasEspeciais: true, ultimosN: undefined });
        break;
      case 'ultimos50':
        onFiltrosChange({ ...filtros, ultimosN: 50, ano: undefined, dataInicio: undefined, dataFim: undefined });
        break;
      case 'ultimos100':
        onFiltrosChange({ ...filtros, ultimosN: 100, ano: undefined, dataInicio: undefined, dataFim: undefined });
        break;
      case 'acumulados':
        onFiltrosChange({ ...filtros, apenasAcumulados: true, apenasPremiados: undefined });
        break;
      case 'premiados':
        onFiltrosChange({ ...filtros, apenasPremiados: true, apenasAcumulados: undefined });
        break;
      default:
        break;
    }
  };

  const limparFiltros = () => {
    onFiltrosChange({
      dezenasObrigatorias: [],
      dezenasExcluidas: []
    });
  };

  const temFiltrosAtivos = Boolean(
    filtros.ultimosN ||
    filtros.ano ||
    filtros.dataInicio ||
    filtros.dataFim ||
    filtros.apenasEspeciais ||
    filtros.apenasAcumulados ||
    filtros.apenasPremiados ||
    filtros.premioSenaMin ||
    filtros.paresExatos !== undefined ||
    filtros.somaMin ||
    filtros.somaMax ||
    filtros.dezenasObrigatorias.length > 0 ||
    filtros.dezenasExcluidas.length > 0
  );

  // Contagem de filtros ativos para badge
  const filtrosAtivosCount = [
    Boolean(filtros.ultimosN),
    Boolean(filtros.ano),
    Boolean(filtros.dataInicio || filtros.dataFim),
    Boolean(filtros.apenasEspeciais),
    Boolean(filtros.apenasAcumulados || filtros.apenasPremiados),
    Boolean(filtros.premioSenaMin),
    Boolean(filtros.paresExatos !== undefined),
    Boolean(filtros.somaMin || filtros.somaMax),
    filtros.dezenasObrigatorias.length > 0,
    filtros.dezenasExcluidas.length > 0
  ].filter(Boolean).length;

  const adicionarDezenaObrigatoria = () => {
    const num = parseInt(dezenaObrigInput, 10);
    if (!isNaN(num) && num >= 1 && num <= config.totalNumeros && !filtros.dezenasObrigatorias.includes(num)) {
      onFiltrosChange({
        ...filtros,
        dezenasObrigatorias: Array.from(new Set([...filtros.dezenasObrigatorias, num])),
        dezenasExcluidas: filtros.dezenasExcluidas.filter(d => d !== num)
      });
      setDezenaObrigInput('');
    }
  };

  const adicionarDezenaExcluida = () => {
    const num = parseInt(dezenaExclInput, 10);
    if (!isNaN(num) && num >= 1 && num <= config.totalNumeros && !filtros.dezenasExcluidas.includes(num)) {
      onFiltrosChange({
        ...filtros,
        dezenasExcluidas: Array.from(new Set([...filtros.dezenasExcluidas, num])),
        dezenasObrigatorias: filtros.dezenasObrigatorias.filter(d => d !== num)
      });
      setDezenaExclInput('');
    }
  };

  const percentualAmostra = ((totalFiltrado / (totalOriginal || 1)) * 100).toFixed(0);

  return (
    <div className="bg-white border-b border-slate-200/90 shadow-2xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5">
        {/* Linha Principal de Filtros Rápidos */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Segmented Controls / Presets */}
          <div className="flex items-center gap-1 overflow-x-auto py-0.5 text-xs">
            <span className="text-slate-400 font-medium whitespace-nowrap mr-1 hidden sm:inline-flex items-center gap-1">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              Recortes:
            </span>

            <div className="flex items-center gap-1 bg-slate-100/90 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => aplicarPredefinido('todos')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all tap-press whitespace-nowrap ${
                  !temFiltrosAtivos
                    ? 'bg-white text-slate-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                }`}
              >
                Todos ({totalOriginal})
              </button>
              <button
                type="button"
                onClick={() => aplicarPredefinido('ultimos10pct')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all tap-press whitespace-nowrap ${
                  filtros.ultimosN === Math.max(10, Math.round(totalOriginal * 0.10))
                    ? 'bg-white text-emerald-800 shadow-xs font-bold border border-emerald-300'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                }`}
                title={`Últimos 10% (${Math.max(10, Math.round(totalOriginal * 0.10))} concursos) salvos na base persistente offline`}
              >
                Últimos 10% ({Math.max(10, Math.round(totalOriginal * 0.10))})
              </button>
              <button
                type="button"
                onClick={() => aplicarPredefinido('ultimos50')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all tap-press whitespace-nowrap ${
                  filtros.ultimosN === 50
                    ? 'bg-white text-slate-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                }`}
              >
                Últimos 50
              </button>
              <button
                type="button"
                onClick={() => aplicarPredefinido('ultimos100')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all tap-press whitespace-nowrap ${
                  filtros.ultimosN === 100
                    ? 'bg-white text-slate-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                }`}
              >
                Últimos 100
              </button>
              <button
                type="button"
                onClick={() => aplicarPredefinido('virada')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all tap-press whitespace-nowrap ${
                  filtros.apenasEspeciais
                    ? 'bg-white text-slate-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                }`}
              >
                Especiais
              </button>
              <button
                type="button"
                onClick={() => aplicarPredefinido('acumulados')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all tap-press whitespace-nowrap ${
                  filtros.apenasAcumulados
                    ? 'bg-white text-slate-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                }`}
              >
                Acumulados
              </button>
              <button
                type="button"
                onClick={() => aplicarPredefinido('premiados')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all tap-press whitespace-nowrap ${
                  filtros.apenasPremiados
                    ? 'bg-white text-slate-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                }`}
              >
                Com Ganhador
              </button>
            </div>
          </div>

          {/* Status Amostral e Botão de Filtro Avançado */}
          <div className="flex items-center gap-2.5 shrink-0 ml-auto text-xs">
            <div className="text-slate-500 font-mono text-[11px] tabular-nums hidden sm:block">
              <span className="font-semibold text-slate-900">{totalFiltrado.toLocaleString('pt-BR')}</span> de{' '}
              <span>{totalOriginal.toLocaleString('pt-BR')}</span> concursos{' '}
              <span className="text-slate-400">({percentualAmostra}%)</span>
            </div>

            {temFiltrosAtivos && (
              <button
                type="button"
                onClick={limparFiltros}
                className="flex items-center gap-1 text-slate-500 hover:text-rose-600 transition-colors py-1.5 px-2 rounded-lg hover:bg-slate-100 tap-press"
                title="Limpar todos os filtros ativos"
              >
                <RotateCcw className="w-3 h-3" />
                <span className="text-xs">Limpar</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setPainelAberto(!painelAberto)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition-all tap-press border ${
                painelAberto || temFiltrosAtivos
                  ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                  : 'bg-slate-100/90 hover:bg-slate-200 text-slate-700 border-slate-200/80'
              }`}
            >
              <Filter className="w-3.5 h-3.5" />
              <span>Filtros Avançados</span>
              {filtrosAtivosCount > 0 && (
                <span className="w-4 h-4 rounded-full bg-emerald-500 text-slate-950 font-bold text-[10px] flex items-center justify-center font-mono">
                  {filtrosAtivosCount}
                </span>
              )}
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-200 ${
                  painelAberto ? 'rotate-180' : ''
                }`}
              />
            </button>
          </div>
        </div>

        {/* Painel Avançado Expansível */}
        {painelAberto && (
          <div className="mt-3 pt-3 border-t border-slate-200/90 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs animate-dialog">
            {/* Bloco 1: Temporal */}
            <div className="bg-slate-50/80 p-3.5 rounded-xl border border-slate-200/80">
              <div className="flex items-center gap-1.5 font-semibold text-slate-900 mb-3">
                <Calendar className="w-3.5 h-3.5 text-emerald-700" />
                <span>Recorte Temporal</span>
              </div>
              <div className="space-y-2.5">
                <div>
                  <label className="text-slate-600 block mb-1 text-[11px] font-medium">Ano do Sorteio:</label>
                  <select
                    value={filtros.ano || ''}
                    onChange={e =>
                      onFiltrosChange({
                        ...filtros,
                        ano: e.target.value ? Number(e.target.value) : undefined,
                        ultimosN: undefined
                      })
                    }
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-800 text-xs focus:ring-2 focus:ring-emerald-500/30"
                  >
                    <option value="">Todos os anos disponíveis</option>
                    {anosDisponiveis.map((a, aIdx) => (
                      <option key={`ano-${a}-${aIdx}`} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-slate-600 block mb-1 text-[11px] font-medium">A partir de:</label>
                    <input
                      type="date"
                      value={filtros.dataInicio || ''}
                      onChange={e =>
                        onFiltrosChange({
                          ...filtros,
                          dataInicio: e.target.value || undefined,
                          ultimosN: undefined
                        })
                      }
                      className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-slate-800 text-xs focus:ring-2 focus:ring-emerald-500/30 font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-slate-600 block mb-1 text-[11px] font-medium">Até data:</label>
                    <input
                      type="date"
                      value={filtros.dataFim || ''}
                      onChange={e =>
                        onFiltrosChange({
                          ...filtros,
                          dataFim: e.target.value || undefined,
                          ultimosN: undefined
                        })
                      }
                      className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-slate-800 text-xs focus:ring-2 focus:ring-emerald-500/30 font-mono"
                    />
                  </div>
                </div>
                <div className="pt-1">
                  <label className="flex items-center gap-2 text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={Boolean(filtros.apenasEspeciais)}
                      onChange={e =>
                        onFiltrosChange({
                          ...filtros,
                          apenasEspeciais: e.target.checked ? true : undefined
                        })
                      }
                      className="rounded text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>Apenas concursos especiais ({config.nomeConcursoEspecial})</span>
                  </label>
                </div>
              </div>
            </div>

            {/* Bloco 2: Financeiro & Premiação */}
            <div className="bg-slate-50/80 p-3.5 rounded-xl border border-slate-200/80">
              <div className="flex items-center gap-1.5 font-semibold text-slate-900 mb-3">
                <DollarSign className="w-3.5 h-3.5 text-emerald-700" />
                <span>Critérios Financeiros</span>
              </div>
              <div className="space-y-2.5">
                <div>
                  <label className="text-slate-600 block mb-1 text-[11px] font-medium">Prêmio Mínimo Principal (R$):</label>
                  <select
                    value={filtros.premioSenaMin || ''}
                    onChange={e =>
                      onFiltrosChange({
                        ...filtros,
                        premioSenaMin: e.target.value ? Number(e.target.value) : undefined
                      })
                    }
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-800 text-xs focus:ring-2 focus:ring-emerald-500/30"
                  >
                    <option value="">Qualquer montante</option>
                    <option value="10000000">Acima de R$ 10 Milhões</option>
                    <option value="30000000">Acima de R$ 30 Milhões</option>
                    <option value="50000000">Acima de R$ 50 Milhões</option>
                    <option value="100000000">Acima de R$ 100 Milhões</option>
                    <option value="200000000">Acima de R$ 200 Milhões</option>
                  </select>
                </div>
                <div className="pt-1 space-y-2">
                  <label className="flex items-center gap-2 text-slate-700 cursor-pointer select-none">
                    <input
                      type="radio"
                      name="tipoPremiacao"
                      checked={!filtros.apenasAcumulados && !filtros.apenasPremiados}
                      onChange={() =>
                        onFiltrosChange({
                          ...filtros,
                          apenasAcumulados: undefined,
                          apenasPremiados: undefined
                        })
                      }
                      className="text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>Ambos (Acumulados e Premiados)</span>
                  </label>
                  <label className="flex items-center gap-2 text-slate-700 cursor-pointer select-none">
                    <input
                      type="radio"
                      name="tipoPremiacao"
                      checked={Boolean(filtros.apenasAcumulados)}
                      onChange={() =>
                        onFiltrosChange({
                          ...filtros,
                          apenasAcumulados: true,
                          apenasPremiados: undefined
                        })
                      }
                      className="text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>Apenas Acumulados (0 na faixa principal)</span>
                  </label>
                  <label className="flex items-center gap-2 text-slate-700 cursor-pointer select-none">
                    <input
                      type="radio"
                      name="tipoPremiacao"
                      checked={Boolean(filtros.apenasPremiados)}
                      onChange={() =>
                        onFiltrosChange({
                          ...filtros,
                          apenasPremiados: true,
                          apenasAcumulados: undefined
                        })
                      }
                      className="text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>Apenas Premiados (≥ 1 na faixa principal)</span>
                  </label>
                </div>
              </div>
            </div>

            {/* Bloco 3: Combinatório & Dezenas */}
            <div className="bg-slate-50/80 p-3.5 rounded-xl border border-slate-200/80">
              <div className="flex items-center gap-1.5 font-semibold text-slate-900 mb-3">
                <Binary className="w-3.5 h-3.5 text-emerald-700" />
                <span>Padrões Combinatórios</span>
              </div>
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-slate-600 block mb-1 text-[11px] font-medium">Paridade:</label>
                    <select
                      value={filtros.paresExatos !== undefined ? filtros.paresExatos : ''}
                      onChange={e =>
                        onFiltrosChange({
                          ...filtros,
                          paresExatos: e.target.value !== '' ? Number(e.target.value) : undefined
                        })
                      }
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-800 text-xs focus:ring-2 focus:ring-emerald-500/30"
                    >
                      <option value="">Qualquer paridade</option>
                      {Array.from({ length: config.dezenasSorteadas + 1 }, (_, p) => {
                        const impares = config.dezenasSorteadas - p;
                        const ehPico = p === Math.floor(config.dezenasSorteadas / 2) || p === Math.ceil(config.dezenasSorteadas / 2);
                        return (
                          <option key={`par-${p}`} value={p}>
                            {p}P / {impares}I {ehPico ? '(Mais provável)' : ''}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                  <div>
                    <label className="text-slate-600 block mb-1 text-[11px] font-medium">Faixa de Soma:</label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        placeholder={`Mín (${paramsSoma.somaMinima})`}
                        value={filtros.somaMin || ''}
                        onChange={e =>
                          onFiltrosChange({
                            ...filtros,
                            somaMin: e.target.value ? Number(e.target.value) : undefined
                          })
                        }
                        className="w-1/2 bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-slate-800 font-mono text-xs focus:ring-2 focus:ring-emerald-500/30"
                      />
                      <span className="text-slate-400 font-mono">-</span>
                      <input
                        type="number"
                        placeholder={`Máx (${paramsSoma.somaMaxima})`}
                        value={filtros.somaMax || ''}
                        onChange={e =>
                          onFiltrosChange({
                            ...filtros,
                            somaMax: e.target.value ? Number(e.target.value) : undefined
                          })
                        }
                        className="w-1/2 bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-slate-800 font-mono text-xs focus:ring-2 focus:ring-emerald-500/30"
                      />
                    </div>
                  </div>
                </div>

                {/* Dezenas obrigatórias */}
                <div>
                  <label className="text-slate-600 block mb-1 text-[11px] font-medium">Dezena Obrigatória:</label>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <input
                      type="number"
                      min={1}
                      max={config.totalNumeros}
                      placeholder="Ex: 10"
                      value={dezenaObrigInput}
                      onChange={e => setDezenaObrigInput(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && adicionarDezenaObrigatoria()}
                      className="w-20 bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-slate-800 font-mono text-xs focus:ring-2 focus:ring-emerald-500/30"
                    />
                    <button
                      type="button"
                      onClick={adicionarDezenaObrigatoria}
                      className="px-2.5 py-1 bg-emerald-800 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold tap-press"
                    >
                      Incluir
                    </button>
                    <div className="flex flex-wrap gap-1 ml-1 overflow-x-auto max-w-full">
                      {filtros.dezenasObrigatorias.map((d, dIdx) => (
                        <button
                          key={`obrig-${d}-${dIdx}`}
                          type="button"
                          onClick={() =>
                            onFiltrosChange({
                              ...filtros,
                              dezenasObrigatorias: filtros.dezenasObrigatorias.filter(x => x !== d)
                            })
                          }
                          className="inline-flex items-center gap-1 bg-emerald-100/90 text-emerald-900 font-mono px-2 py-0.5 rounded-md hover:bg-emerald-200 transition-colors text-[11px]"
                          title="Clique para remover"
                        >
                          <span>{String(d).padStart(2, '0')}</span>
                          <X className="w-3 h-3 text-emerald-700" />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Dezenas excluídas */}
                <div>
                  <label className="text-slate-600 block mb-1 text-[11px] font-medium">Dezena Excluída:</label>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <input
                      type="number"
                      min={1}
                      max={config.totalNumeros}
                      placeholder="Ex: 53"
                      value={dezenaExclInput}
                      onChange={e => setDezenaExclInput(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && adicionarDezenaExcluida()}
                      className="w-20 bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-slate-800 font-mono text-xs focus:ring-2 focus:ring-rose-500/30"
                    />
                    <button
                      type="button"
                      onClick={adicionarDezenaExcluida}
                      className="px-2.5 py-1 bg-rose-700 hover:bg-rose-600 text-white rounded-lg text-xs font-semibold tap-press"
                    >
                      Excluir
                    </button>
                    <div className="flex flex-wrap gap-1 ml-1 overflow-x-auto max-w-full">
                      {filtros.dezenasExcluidas.map((d, dIdx) => (
                        <button
                          key={`excl-${d}-${dIdx}`}
                          type="button"
                          onClick={() =>
                            onFiltrosChange({
                              ...filtros,
                              dezenasExcluidas: filtros.dezenasExcluidas.filter(x => x !== d)
                            })
                          }
                          className="inline-flex items-center gap-1 bg-rose-100/90 text-rose-900 font-mono px-2 py-0.5 rounded-md hover:bg-rose-200 transition-colors text-[11px]"
                          title="Clique para remover"
                        >
                          <span>{String(d).padStart(2, '0')}</span>
                          <X className="w-3 h-3 text-rose-700" />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
