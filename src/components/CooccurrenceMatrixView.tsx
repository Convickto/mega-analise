import React, { useState, useMemo, useEffect } from 'react';
import { Concurso, TipoLoteria } from '../types/lottery';
import { MathEngine } from '../services/mathEngine';
import { LOTERIAS_CONFIG } from '../data/lotteryConstants';
import { AlertCircle, ArrowUpRight, ArrowDownRight, Layers } from 'lucide-react';

interface CooccurrenceMatrixViewProps {
  concursos: Concurso[];
  onSelectDupla?: (par: [number, number]) => void;
  loteriaAtual?: TipoLoteria;
}

export const CooccurrenceMatrixView: React.FC<CooccurrenceMatrixViewProps> = ({
  concursos,
  onSelectDupla,
  loteriaAtual = 'megasena'
}) => {
  const config = LOTERIAS_CONFIG[loteriaAtual] || LOTERIAS_CONFIG.megasena;
  const [celulaHover, setCelulaHover] = useState<{ i: number; j: number; freq: number } | null>(null);
  const [dezenaFoco, setDezenaFoco] = useState<number>(() => Math.min(10, config.totalNumeros));

  // Ajustar dezena em foco quando a modalidade mudar
  useEffect(() => {
    setDezenaFoco(prev => (prev > config.totalNumeros ? Math.min(10, config.totalNumeros) : prev));
  }, [loteriaAtual, config.totalNumeros]);

  const { matriz, topDuplas, maioresLifts, menoresLifts } = useMemo(() => {
    return MathEngine.calcularMatrizCoocorrencia(concursos, config.totalNumeros, config.dezenasSorteadas);
  }, [concursos, config.totalNumeros, config.dezenasSorteadas]);

  const N = concursos.length;
  const probTeoricaDupla = (config.totalNumeros > 1 && config.dezenasSorteadas > 1)
    ? (config.dezenasSorteadas * (config.dezenasSorteadas - 1)) / (config.totalNumeros * (config.totalNumeros - 1))
    : 15 / 590;
  const esperancaTeoricaPar = N * probTeoricaDupla;

  let maxCoocorrencia = 1;
  for (let i = 1; i <= config.totalNumeros; i++) {
    for (let j = 1; j <= config.totalNumeros; j++) {
      if (i !== j && matriz[i] && matriz[i][j] > maxCoocorrencia) {
        maxCoocorrencia = matriz[i][j];
      }
    }
  }

  // Dezenas associadas à dezena em foco
  const associadosFoco = useMemo(() => {
    const lista: { numero: number; freq: number; lift: number; probCond: number }[] = [];
    const freqFoco = concursos.filter(c => c.dezenas.includes(dezenaFoco)).length;

    for (let d = 1; d <= config.totalNumeros; d++) {
      if (d === dezenaFoco) continue;
      const freqConjunta = (matriz[dezenaFoco] && matriz[dezenaFoco][d]) || 0;
      const freqD = concursos.filter(c => c.dezenas.includes(d)).length;
      const pConjunta = N > 0 ? freqConjunta / N : 0;
      const pFoco = N > 0 ? freqFoco / N : 0;
      const pD = N > 0 ? freqD / N : 0;
      const lift = (pFoco > 0 && pD > 0) ? pConjunta / (pFoco * pD) : 1;
      const probCond = freqFoco > 0 ? (freqConjunta / freqFoco) * 100 : 0;

      lista.push({
        numero: d,
        freq: freqConjunta,
        lift: parseFloat(lift.toFixed(3)),
        probCond: parseFloat(probCond.toFixed(1))
      });
    }

    return lista.sort((a, b) => b.freq - a.freq);
  }, [dezenaFoco, matriz, concursos, N, config.totalNumeros]);

  const totalParesPossiveis = Math.round((config.totalNumeros * (config.totalNumeros - 1)) / 2);

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 tracking-tight">
            Matriz de Coocorrência {config.totalNumeros}×{config.totalNumeros} & Lift de Associação · {config.nome}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Cruzamento par a par ({totalParesPossiveis.toLocaleString('pt-BR')} pares possíveis), cálculo de frequência conjunta e indicador Lift.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono">
          <span className="text-slate-400">Média teórica por par:</span>
          <span className="px-2.5 py-1 bg-slate-100 rounded-lg font-semibold text-slate-800 tabular-nums">
            {esperancaTeoricaPar.toFixed(1)} saídas
          </span>
        </div>
      </div>

      {/* Alerta Estatístico sobre Múltiplas Comparações */}
      <div className="bg-amber-50/70 border border-amber-200/80 rounded-2xl p-4 text-xs text-amber-950 flex items-start gap-3">
        <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
        <div className="leading-relaxed">
          <strong className="font-semibold">Cuidado com Múltiplas Comparações (Look-Elsewhere Effect):</strong> Devido à existência de{' '}
          <span className="font-mono font-bold">{totalParesPossiveis.toLocaleString('pt-BR')} pares</span>, é matematicamente garantido que pares aleatórios apresentem Lift elevado apenas pela dispersão amostral. <strong>O Lift não comprova atração física entre bolas nem prediz resultados futuros.</strong>
        </div>
      </div>

      {/* Heatmap e Inspetor Lateral */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Heatmap Interativo */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs max-w-full overflow-hidden">
          <div className="flex items-center justify-between mb-3 text-xs">
            <span className="font-semibold text-slate-800">Mapa de Calor Bidimensional ({config.totalNumeros}×{config.totalNumeros})</span>
            <div className="flex items-center gap-2 font-mono text-[11px] text-slate-500">
              <span className="w-2.5 h-2.5 bg-slate-100 border border-slate-200 rounded-xs inline-block" /> 0
              <span className="w-2.5 h-2.5 bg-emerald-400 rounded-xs inline-block ml-1" /> Médio
              <span className="w-2.5 h-2.5 bg-emerald-900 rounded-xs inline-block ml-1" /> Máx ({maxCoocorrencia}x)
            </div>
          </div>

          {/* Grid Interativo com rolagem suave */}
          <div className="overflow-x-auto p-1 scrollbar-none flex justify-start sm:justify-center max-w-full">
            <div className="inline-block border border-slate-200/80 rounded-xl bg-slate-50/50 p-2 max-w-full">
              <div
                className="grid"
                style={{
                  gridTemplateColumns: `repeat(${config.totalNumeros}, minmax(8px, 1fr))`,
                  width: `${Math.min(620, Math.max(300, config.totalNumeros * 9.5))}px`,
                  height: `${Math.min(620, Math.max(300, config.totalNumeros * 9.5))}px`
                }}
              >
                {Array.from({ length: config.totalNumeros }, (_, row) => row + 1).flatMap(i =>
                  Array.from({ length: config.totalNumeros }, (_, col) => col + 1).map(j => {
                    const ehDiagonal = i === j;
                    const freq = ehDiagonal ? 0 : (matriz[i] ? matriz[i][j] : 0);
                    const intensidade = ehDiagonal ? 0 : freq / maxCoocorrencia;

                    let bg = 'bg-slate-100';
                    if (!ehDiagonal) {
                      if (intensidade > 0.75) bg = 'bg-emerald-900';
                      else if (intensidade > 0.55) bg = 'bg-emerald-800';
                      else if (intensidade > 0.35) bg = 'bg-emerald-600';
                      else if (intensidade > 0.15) bg = 'bg-emerald-400';
                      else if (freq > 0) bg = 'bg-emerald-200';
                    } else {
                      bg = 'bg-slate-200';
                    }

                    const isSelected = celulaHover && (celulaHover.i === i && celulaHover.j === j);

                    return (
                      <div
                        key={`${i}-${j}`}
                        onMouseEnter={() => setCelulaHover({ i, j, freq })}
                        onClick={() => {
                          setDezenaFoco(i);
                          if (!ehDiagonal && onSelectDupla) onSelectDupla([Math.min(i, j), Math.max(i, j)]);
                        }}
                        className={`${bg} cursor-pointer transition-all duration-75 relative group hover:ring-2 hover:ring-amber-400 hover:z-20 ${
                          isSelected ? 'ring-2 ring-amber-500 z-10' : ''
                        }`}
                        title={ehDiagonal ? `Dezena ${i}` : `Par (${String(i).padStart(2, '0')}, ${String(j).padStart(2, '0')}): ${freq} saídas`}
                      />
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* Dica da Célula Hover */}
          <div className="mt-3 p-3 bg-slate-50/80 rounded-xl border border-slate-200/80 flex items-center justify-between text-xs font-mono">
            {celulaHover && celulaHover.i !== celulaHover.j ? (
              <div className="flex items-center gap-3">
                <span className="text-slate-600">
                  Par: <strong className="text-slate-900 font-bold">({String(celulaHover.i).padStart(2, '0')}, {String(celulaHover.j).padStart(2, '0')})</strong>
                </span>
                <span className="text-emerald-800 font-semibold">
                  {celulaHover.freq} saídas conjuntas ({((celulaHover.freq / N) * 100).toFixed(1)}%)
                </span>
                <span className="text-slate-400">Teórico: {esperancaTeoricaPar.toFixed(1)}</span>
              </div>
            ) : (
              <span className="text-slate-400">
                Passe o cursor sobre qualquer ponto para inspecionar os detalhes do par.
              </span>
            )}
            <span className="text-slate-400 text-[11px] hidden sm:inline">Clique para fixar no painel</span>
          </div>
        </div>

        {/* Inspetor Condicional da Dezena Focada */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <span
                  className="w-8 h-8 rounded-full text-white font-mono text-xs flex items-center justify-center font-bold lottery-ball"
                  style={{ backgroundColor: config.corTema.primaryHex }}
                >
                  {String(dezenaFoco).padStart(2, '0')}
                </span>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Frequência Condicional
                  </h3>
                  <span className="text-[11px] text-slate-500 font-mono">
                    P(Dezena B | Dezena {String(dezenaFoco).padStart(2, '0')})
                  </span>
                </div>
              </div>

              {/* Seletor rápido de dezena foco */}
              <select
                value={dezenaFoco}
                onChange={e => setDezenaFoco(Number(e.target.value))}
                className="text-xs bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono text-slate-800 focus:ring-2 focus:ring-emerald-500/30"
              >
                {Array.from({ length: config.totalNumeros }, (_, i) => i + 1).map(n => (
                  <option key={`foco-opt-${n}`} value={n}>Dezena {String(n).padStart(2, '0')}</option>
                ))}
              </select>
            </div>

            <p className="text-xs text-slate-600 mt-3 mb-2 leading-relaxed">
              Quando a dezena <strong className="font-mono text-emerald-800 font-bold">{String(dezenaFoco).padStart(2, '0')}</strong> é sorteada, quais dezenas aparecem com mais frequência?
            </p>

            {/* Lista dos maiores parceiros */}
            <div className="space-y-2 mt-3 overflow-y-auto max-h-[380px] pr-1">
              {associadosFoco.slice(0, 10).map((item, idx) => (
                <div
                  key={`foco-${item.numero}-${idx}`}
                  className="p-2.5 bg-slate-50/80 rounded-xl border border-slate-200/80 flex items-center justify-between text-xs font-mono hover:bg-emerald-50/40 transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="text-[10px] text-slate-400">#{idx + 1}</span>
                    <span
                      className="w-6 h-6 rounded-full text-white flex items-center justify-center font-bold text-[11px] lottery-ball"
                      style={{ backgroundColor: config.corTema.primaryHex }}
                    >
                      {String(item.numero).padStart(2, '0')}
                    </span>
                    <span className="text-slate-800 font-semibold">{item.freq}x juntas</span>
                  </div>

                  <div className="text-right">
                    <span className="text-emerald-800 font-bold block">{item.probCond}%</span>
                    <span className="text-[10px] text-slate-500">Lift: {item.lift}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Tabelas de Maiores e Menores Lifts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Maiores Lifts */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs">
          <div className="flex items-center gap-2 mb-2">
            <ArrowUpRight className="w-4 h-4 text-emerald-700" />
            <h3 className="text-sm font-semibold text-slate-900">Pares com Maior Lift (Associação Positiva Amostral)</h3>
          </div>
          <p className="text-xs text-slate-500 mb-3">Lift &gt; 1: frequência observada superior à esperada sob independência.</p>

          <div className="space-y-2">
            {maioresLifts.slice(0, 6).map((p, pIdx) => (
              <div key={`lift-pos-${p.par[0]}-${p.par[1]}-${pIdx}`} className="p-2.5 bg-slate-50/80 rounded-xl border border-slate-200/80 flex items-center justify-between text-xs font-mono">
                <div className="flex items-center gap-2">
                  <span
                    className="w-6 h-6 rounded-full text-white flex items-center justify-center font-bold text-[11px] lottery-ball"
                    style={{ backgroundColor: config.corTema.primaryHex }}
                  >
                    {String(p.par[0]).padStart(2, '0')}
                  </span>
                  <span className="text-slate-400 text-xs">+</span>
                  <span
                    className="w-6 h-6 rounded-full text-white flex items-center justify-center font-bold text-[11px] lottery-ball"
                    style={{ backgroundColor: config.corTema.primaryHex }}
                  >
                    {String(p.par[1]).padStart(2, '0')}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-slate-700">{p.frequencia}x ({p.percentual}%)</span>
                  <span className="px-2 py-0.5 bg-emerald-100 text-emerald-900 font-bold rounded-md">
                    Lift: {p.lift}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Menores Lifts */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs">
          <div className="flex items-center gap-2 mb-2">
            <ArrowDownRight className="w-4 h-4 text-slate-500" />
            <h3 className="text-sm font-semibold text-slate-900">Pares com Menor Lift (Baixa Coocorrência Observada)</h3>
          </div>
          <p className="text-xs text-slate-500 mb-3">Lift &lt; 1: menor coocorrência na amostra histórica.</p>

          <div className="space-y-2">
            {menoresLifts.slice(0, 6).map((p, pIdx) => (
              <div key={`lift-neg-${p.par[0]}-${p.par[1]}-${pIdx}`} className="p-2.5 bg-slate-50/80 rounded-xl border border-slate-200/80 flex items-center justify-between text-xs font-mono">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-slate-600 text-white flex items-center justify-center font-bold text-[11px] lottery-ball">
                    {String(p.par[0]).padStart(2, '0')}
                  </span>
                  <span className="text-slate-400 text-xs">+</span>
                  <span className="w-6 h-6 rounded-full bg-slate-600 text-white flex items-center justify-center font-bold text-[11px] lottery-ball">
                    {String(p.par[1]).padStart(2, '0')}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-slate-700">{p.frequencia}x ({p.percentual}%)</span>
                  <span className="px-2 py-0.5 bg-slate-100 text-slate-700 font-bold rounded-md">
                    Lift: {p.lift}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
