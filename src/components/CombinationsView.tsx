import React, { useState, useMemo, useEffect } from 'react';
import { Concurso, CombinacaoBuscaResultado, TipoLoteria } from '../types/lottery';
import { MathEngine } from '../services/mathEngine';
import { LOTERIAS_CONFIG } from '../data/lotteryConstants';
import { Sparkles, Calendar, ChevronRight } from 'lucide-react';

interface CombinationsViewProps {
  concursos: Concurso[];
  onSelectConcurso?: (concurso: Concurso) => void;
  loteriaAtual?: TipoLoteria;
}

export const CombinationsView: React.FC<CombinationsViewProps> = ({
  concursos,
  onSelectConcurso,
  loteriaAtual = 'megasena'
}) => {
  const config = LOTERIAS_CONFIG[loteriaAtual] || LOTERIAS_CONFIG.megasena;
  const [dezenasBusca, setDezenasBusca] = useState<number[]>(() => {
    return [Math.min(10, config.totalNumeros), Math.min(25, config.totalNumeros)];
  });
  const [subAba, setSubAba] = useState<'buscador' | 'topDuplas' | 'topTriplas'>('buscador');

  // Atualizar e validar dezenas de busca quando a modalidade mudar
  useEffect(() => {
    setDezenasBusca(prev => {
      const maxSelecao = Math.min(6, config.dezenasSorteadas);
      const validos = prev.filter(d => d >= 1 && d <= config.totalNumeros).slice(0, maxSelecao);
      if (validos.length >= 2) return validos;
      const d1 = Math.min(5, config.totalNumeros);
      const d2 = Math.min(10, config.totalNumeros);
      return d1 !== d2 ? [d1, d2] : [1, Math.min(2, config.totalNumeros)];
    });
  }, [loteriaAtual, config.totalNumeros, config.dezenasSorteadas]);

  // Coocorrência e Top Duplas
  const { topDuplas } = useMemo(() => {
    return MathEngine.calcularMatrizCoocorrencia(concursos, config.totalNumeros, config.dezenasSorteadas);
  }, [concursos, config.totalNumeros, config.dezenasSorteadas]);

  // Top Triplas mais frequentes
  const topTriplas = useMemo(() => {
    const mapaTriplas = new Map<string, { tripla: [number, number, number]; count: number; concursos: number[] }>();

    for (const c of concursos) {
      const d = c.dezenas;
      for (let i = 0; i < d.length; i++) {
        for (let j = i + 1; j < d.length; j++) {
          for (let k = j + 1; k < d.length; k++) {
            const key = `${d[i]}-${d[j]}-${d[k]}`;
            const item = mapaTriplas.get(key);
            if (item) {
              item.count++;
              item.concursos.push(c.numero);
            } else {
              mapaTriplas.set(key, {
                tripla: [d[i], d[j], d[k]],
                count: 1,
                concursos: [c.numero]
              });
            }
          }
        }
      }
    }

    return Array.from(mapaTriplas.values())
      .filter(t => t.count >= 2)
      .sort((a, b) => b.count - a.count)
      .slice(0, 30);
  }, [concursos]);

  // Resultado da busca customizada
  const resultadoBusca: CombinacaoBuscaResultado = useMemo(() => {
    return MathEngine.pesquisarCombinacao(dezenasBusca, concursos, config.totalNumeros, config.dezenasSorteadas);
  }, [dezenasBusca, concursos, config.totalNumeros, config.dezenasSorteadas]);

  const alternarDezenaBusca = (num: number) => {
    if (dezenasBusca.includes(num)) {
      if (dezenasBusca.length > 2) {
        setDezenasBusca(dezenasBusca.filter(d => d !== num));
      }
    } else {
      const maxSelecao = Math.min(6, config.dezenasSorteadas);
      if (dezenasBusca.length < maxSelecao) {
        setDezenasBusca([...dezenasBusca, num].sort((a, b) => a - b));
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* Cabeçalho e Sub-Abas Segmentadas */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 tracking-tight">
            Duplas, Triplas e Grupos que Saem Juntos · {config.nome}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Descubra quais números costumam sair no mesmo sorteio e teste seus números da sorte de 2 a {Math.min(6, config.dezenasSorteadas)} dezenas.
          </p>
        </div>

        {/* Abas Internas Segmentadas */}
        <div className="flex items-center p-1 bg-slate-100 rounded-xl text-xs overflow-x-auto max-w-full scrollbar-none shrink-0">
          <button
            type="button"
            onClick={() => setSubAba('buscador')}
            className={`px-3 py-1.5 rounded-lg font-medium transition-all tap-press whitespace-nowrap ${
              subAba === 'buscador' ? 'bg-white text-slate-900 shadow-xs font-semibold' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Testar Meus Números
          </button>
          <button
            type="button"
            onClick={() => setSubAba('topDuplas')}
            className={`px-3 py-1.5 rounded-lg font-medium transition-all tap-press whitespace-nowrap ${
              subAba === 'topDuplas' ? 'bg-white text-slate-900 shadow-xs font-semibold' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Duplas Campeãs ({topDuplas.length})
          </button>
          <button
            type="button"
            onClick={() => setSubAba('topTriplas')}
            className={`px-3 py-1.5 rounded-lg font-medium transition-all tap-press whitespace-nowrap ${
              subAba === 'topTriplas' ? 'bg-white text-slate-900 shadow-xs font-semibold' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Triplas Mais Repetidas
          </button>
        </div>
      </div>

      {/* Explicação de Raridade Teórica */}
      <div className="bg-slate-900 text-slate-100 rounded-2xl p-4 sm:p-5 border border-slate-800 shadow-sm flex items-start gap-3.5">
        <Sparkles className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
        <div className="text-xs space-y-1">
          <h3 className="font-semibold text-white tracking-tight">Quantos Jogos Podem Ser Formados na {config.nome}?</h3>
          <p className="text-slate-300 leading-relaxed">
            Existem exatamente <strong className="text-emerald-300 font-mono font-semibold">{config.espacoAmostral.toLocaleString('pt-BR')}</strong> combinações diferentes para a faixa principal ({config.dezenasSorteadas} números de {config.totalNumeros}). Cada sorteio é uma nova chance independente!
          </p>
        </div>
      </div>

      {/* SUB-ABA 1: BUSCADOR PERSONALIZADO */}
      {subAba === 'buscador' && (
        <div className="space-y-6">
          {/* Volante Interativo */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Selecione de 2 a {Math.min(6, config.dezenasSorteadas)} dezenas</h3>
                <p className="text-xs text-slate-500">
                  Clique nas dezenas do volante abaixo ({dezenasBusca.length} selecionadas):
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {dezenasBusca.map((d, dIdx) => (
                  <span
                    key={`busca-ball-${d}-${dIdx}`}
                    className="w-8 h-8 rounded-full text-white font-mono font-bold text-xs flex items-center justify-center lottery-ball"
                    style={{ backgroundColor: config.corTema.primaryHex }}
                  >
                    {String(d).padStart(2, '0')}
                  </span>
                ))}
              </div>
            </div>

            {/* Matriz Tátil do Volante */}
            <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5 max-w-2xl mx-auto py-2">
              {Array.from({ length: config.totalNumeros }, (_, i) => i + 1).map(num => {
                const selecionado = dezenasBusca.includes(num);
                return (
                  <button
                    key={num}
                    type="button"
                    onClick={() => alternarDezenaBusca(num)}
                    className={`h-9 sm:h-10 rounded-xl font-mono text-xs font-semibold transition-all tap-press flex items-center justify-center ${
                      selecionado
                        ? 'text-white shadow-xs font-bold ring-2 ring-emerald-400'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                    style={selecionado ? { backgroundColor: config.corTema.primaryHex } : undefined}
                  >
                    {String(num).padStart(2, '0')}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Resultado Detalhado da Combinação Selecionada */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <span className="text-xs uppercase tracking-wider font-semibold text-slate-400">
                  Resultado para {resultadoBusca.tipo.toUpperCase()}:
                </span>
                <div className="flex items-center gap-1">
                  {resultadoBusca.dezenas.map((d, dIdx) => (
                    <span
                      key={`res-dez-${d}-${dIdx}`}
                      className="w-7 h-7 rounded-full text-white font-mono text-xs flex items-center justify-center font-bold lottery-ball"
                      style={{ backgroundColor: config.corTema.primaryHex }}
                    >
                      {String(d).padStart(2, '0')}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-3 text-xs font-mono">
                <span className="text-slate-500">
                  Probabilidade Teórica: <strong className="text-emerald-800 font-bold">{resultadoBusca.probabilidadeFormatada}</strong>
                </span>
              </div>
            </div>

            {/* Estatísticas da Combinação (4 KPIs) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="bg-slate-50/80 p-3.5 rounded-xl border border-slate-200/80">
                <span className="text-slate-500 block text-[11px]">Total de Ocorrências</span>
                <span className="text-xl font-bold font-mono text-slate-900 block mt-1 tabular-nums">
                  {resultadoBusca.frequenciaTotal} vezes
                </span>
                <span className="text-[11px] text-slate-500 block mt-0.5">
                  {resultadoBusca.percentualObservado}% dos sorteios
                </span>
              </div>

              <div className="bg-slate-50/80 p-3.5 rounded-xl border border-slate-200/80">
                <span className="text-slate-500 block text-[11px]">Atraso Atual</span>
                <span className="text-xl font-bold font-mono text-slate-900 block mt-1 tabular-nums">
                  {resultadoBusca.atrasoAtual} conc.
                </span>
                <span className="text-[11px] text-slate-500 block mt-0.5">
                  desde a última saída
                </span>
              </div>

              <div className="bg-slate-50/80 p-3.5 rounded-xl border border-slate-200/80">
                <span className="text-slate-500 block text-[11px]">Maior Atraso Histórico</span>
                <span className="text-xl font-bold font-mono text-slate-900 block mt-1 tabular-nums">
                  {resultadoBusca.maiorAtrasoHistorico} conc.
                </span>
                <span className="text-[11px] text-slate-500 block mt-0.5">
                  maior janela sem saída
                </span>
              </div>

              <div className="bg-slate-50/80 p-3.5 rounded-xl border border-slate-200/80">
                <span className="text-slate-500 block text-[11px]">Intervalo Médio</span>
                <span className="text-xl font-bold font-mono text-slate-900 block mt-1 tabular-nums">
                  {resultadoBusca.intervaloMedio} conc.
                </span>
                <span className="text-[11px] text-slate-500 block mt-0.5">
                  entre ocorrências
                </span>
              </div>
            </div>

            {/* Concursos Onde Ocorreu */}
            <div className="pt-2">
              <h4 className="text-xs font-semibold text-slate-800 mb-2.5">
                Concursos em que estas dezenas foram sorteadas juntas ({resultadoBusca.concursos.length}):
              </h4>
              {resultadoBusca.concursos.length === 0 ? (
                <div className="p-6 bg-slate-50 text-slate-500 rounded-xl text-xs text-center border border-slate-200/80">
                  Esta combinação nunca foi sorteada em conjunto nos {concursos.length.toLocaleString('pt-BR')} concursos analisados.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200/90 rounded-xl overflow-hidden max-h-72 overflow-y-auto">
                  {resultadoBusca.concursos.map((c, cIdx) => (
                    <div
                      key={`res-conc-${c.numero}-${cIdx}`}
                      onClick={() => {
                        if (onSelectConcurso) {
                          const conc = concursos.find(item => item.numero === c.numero);
                          if (conc) onSelectConcurso(conc);
                        }
                      }}
                      className="p-3 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50 text-xs font-mono cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <span className="font-bold text-slate-900">#{c.numero}</span>
                        <span className="text-slate-500 text-[11px]">{c.data}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {c.dezenas.map((d, dIdx) => {
                          const ehBuscada = resultadoBusca.dezenas.includes(d);
                          return (
                            <span
                              key={`res-ball-${c.numero}-${dIdx}-${d}`}
                              className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-[11px] lottery-ball ${
                                ehBuscada
                                  ? 'text-white ring-2 ring-emerald-400'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                              style={ehBuscada ? { backgroundColor: config.corTema.primaryHex } : undefined}
                            >
                              {String(d).padStart(2, '0')}
                            </span>
                          );
                        })}
                      </div>
                      <div className="text-slate-600 text-[11px]">
                        {c.ganhadoresSena > 0 ? (
                          <span className="text-emerald-800 font-semibold">{c.ganhadoresSena} ganhador(es)</span>
                        ) : (
                          <span className="text-amber-700 font-medium">Acumulou</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SUB-ABA 2: TOP DUPLAS */}
      {subAba === 'topDuplas' && (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Top 50 Duplas Mais Frequentes</h3>
              <p className="text-xs text-slate-500">
                Pares ordenados por coocorrência absoluta na amostra analisada.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
            {topDuplas.map((p, idx) => (
              <div
                key={`${p.par[0]}-${p.par[1]}`}
                onClick={() => {
                  setDezenasBusca(p.par);
                  setSubAba('buscador');
                }}
                className="p-3.5 bg-slate-50/80 hover:bg-emerald-50/50 rounded-xl border border-slate-200/80 hover:border-emerald-300 transition-all cursor-pointer group tap-press"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-mono text-slate-400 group-hover:text-emerald-800">
                    #{idx + 1}
                  </span>
                  <span className="text-xs font-bold font-mono text-emerald-800">
                    {p.frequencia}x saídas
                  </span>
                </div>
                <div className="flex items-center gap-2 justify-center py-1">
                  <span
                    className="w-8 h-8 rounded-full text-white font-mono font-bold text-xs flex items-center justify-center lottery-ball"
                    style={{ backgroundColor: config.corTema.primaryHex }}
                  >
                    {String(p.par[0]).padStart(2, '0')}
                  </span>
                  <span className="text-slate-400 font-bold text-xs">+</span>
                  <span
                    className="w-8 h-8 rounded-full text-white font-mono font-bold text-xs flex items-center justify-center lottery-ball"
                    style={{ backgroundColor: config.corTema.primaryHex }}
                  >
                    {String(p.par[1]).padStart(2, '0')}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 mt-2 pt-2 border-t border-slate-200/80">
                  <span>Presença: {p.percentual}%</span>
                  <span className="text-emerald-800 font-semibold">Lift: {p.lift}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SUB-ABA 3: TOP TRIPLAS */}
      {subAba === 'topTriplas' && (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Triplas com Múltiplas Ocorrências</h3>
              <p className="text-xs text-slate-500">
                Agrupamentos de 3 dezenas sorteadas conjuntamente em 2 ou mais concursos.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {topTriplas.map((t, idx) => (
              <div
                key={`${t.tripla.join('-')}`}
                onClick={() => {
                  setDezenasBusca(t.tripla);
                  setSubAba('buscador');
                }}
                className="p-3.5 bg-slate-50/80 hover:bg-emerald-50/50 rounded-xl border border-slate-200/80 hover:border-emerald-300 transition-all cursor-pointer group tap-press"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-mono text-slate-400 group-hover:text-emerald-800">
                    #{idx + 1}
                  </span>
                  <span className="text-xs font-bold font-mono text-emerald-800">
                    {t.count}x sorteadas
                  </span>
                </div>
                <div className="flex items-center gap-1.5 justify-center py-1">
                  {t.tripla.map((d, dIdx) => (
                    <span
                      key={`tripla-${t.tripla.join('-')}-${dIdx}-${d}`}
                      className="w-7 h-7 rounded-full text-white font-mono font-bold text-xs flex items-center justify-center lottery-ball"
                      style={{ backgroundColor: config.corTema.primaryHex }}
                    >
                      {String(d).padStart(2, '0')}
                    </span>
                  ))}
                </div>
                <div className="text-[10px] font-mono text-slate-500 mt-2 pt-2 border-t border-slate-200/80 truncate">
                  Concursos: {t.concursos.slice(0, 4).map(c => `#${c}`).join(', ')}
                  {t.concursos.length > 4 ? '...' : ''}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
