import React, { useState } from 'react';
import { Concurso, TipoLoteria } from '../types/lottery';
import { MathEngine } from '../services/mathEngine';
import { LOTERIAS_CONFIG, PRIMOS_ATE_100, FIBONACCI_ATE_100, QUADRADOS_PERFEITOS_ATE_100 } from '../data/lotteryConstants';
import { Binary, Table as TableIcon, BarChart2, Layers, CheckCircle2 } from 'lucide-react';

interface DistributionAnalysisViewProps {
  concursos: Concurso[];
  loteriaAtual?: TipoLoteria;
}

export const DistributionAnalysisView: React.FC<DistributionAnalysisViewProps> = ({
  concursos,
  loteriaAtual = 'megasena'
}) => {
  const N = concursos.length;
  if (N === 0) return null;

  const config = LOTERIAS_CONFIG[loteriaAtual] || LOTERIAS_CONFIG.megasena;
  const isDuplaSena = config.id === 'duplasena';
  const pontoMedio = Math.floor(config.totalNumeros / 2);

  // Estados locais para controle de visualização
  const [modoDuplaSena, setModoDuplaSena] = useState<'ambos_combinados' | '1_sorteio' | '2_sorteio' | 'unificados'>('ambos_combinados');
  const [visualizacaoParidade, setVisualizacaoParidade] = useState<'barras' | 'tabela'>('barras');
  const [apenasProvaveisParidade, setApenasProvaveisParidade] = useState(false);

  // Estatísticas de Paridade dinâmicas
  const dezenasEfetivasParidade = isDuplaSena && modoDuplaSena === 'ambos_combinados' ? 12 : config.dezenasSorteadas;
  const statParidade = MathEngine.calcularEstatisticasParidade(
    concursos,
    config.totalNumeros,
    config.dezenasSorteadas,
    isDuplaSena ? modoDuplaSena : undefined
  );

  const repeticoes = MathEngine.calcularRepeticaoEntreConcursos(concursos, config.totalNumeros, config.dezenasSorteadas);

  // Métricas sumárias de paridade
  const modaParidade = [...statParidade].sort((a, b) => b.contagem - a.contagem)[0];
  const modaTeoricaParidade = [...statParidade].sort((a, b) => b.percentualTeorico - a.percentualTeorico)[0];
  
  // Média ponderada de pares observada
  const mediaParesObservada = statParidade.reduce((acc, p) => acc + (p.pares * p.contagem), 0) / (
    isDuplaSena && modoDuplaSena === 'unificados' ? N * 2 : N
  );
  const mediaParesTeorica = dezenasEfetivasParidade * (Math.floor(config.totalNumeros / 2) / config.totalNumeros);

  // Baixas vs Altas distribuídas
  const contagemBaixasDist: Record<number, number> = {};
  for (let i = 0; i <= config.dezenasSorteadas; i++) {
    contagemBaixasDist[i] = 0;
  }

  // Faixas Decendiais baseadas no total de dezenas
  const totalFaixas = Math.ceil(config.totalNumeros / 10);
  const faixasDef = Array.from({ length: totalFaixas }, (_, idx) => {
    const min = idx * 10 + 1;
    const max = Math.min(config.totalNumeros, (idx + 1) * 10);
    return {
      idx,
      min,
      max,
      faixa: `${String(min).padStart(2, '0')} a ${String(max).padStart(2, '0')}`
    };
  });

  const somaFaixas = new Array(totalFaixas).fill(0);
  const contagemConsecutivas: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };

  // Volante físico
  const linhasVolante = config.volante.linhas;
  const colunasVolante = config.volante.colunas;
  const contagemLinhas = new Array(linhasVolante).fill(0);
  const contagemColunas = new Array(colunasVolante).fill(0);

  let totalPrimos = 0;
  let totalFibonacci = 0;
  let totalQuadrados = 0;

  const primosDaLoteria = PRIMOS_ATE_100.filter(p => p <= config.totalNumeros);
  const fibonacciDaLoteria = FIBONACCI_ATE_100.filter(f => f <= config.totalNumeros);
  const quadradosDaLoteria = QUADRADOS_PERFEITOS_ATE_100.filter(q => q <= config.totalNumeros);

  for (const c of concursos) {
    contagemBaixasDist[c.baixas] = (contagemBaixasDist[c.baixas] || 0) + 1;

    for (const d of c.dezenas) {
      if (d <= config.totalNumeros) {
        const faixaIdx = Math.floor((d - 1) / 10);
        if (faixaIdx >= 0 && faixaIdx < totalFaixas) {
          somaFaixas[faixaIdx]++;
        }

        const linha = Math.floor((d - 1) / colunasVolante);
        if (linha >= 0 && linha < linhasVolante) {
          contagemLinhas[linha]++;
        }
        const coluna = (d - 1) % colunasVolante;
        if (coluna >= 0 && coluna < colunasVolante) {
          contagemColunas[coluna]++;
        }
      }
    }

    const consec = Math.min(6, Math.max(1, c.consecutivasMax || 1));
    contagemConsecutivas[consec] = (contagemConsecutivas[consec] || 0) + 1;

    totalPrimos += (c.primos || 0);
    totalFibonacci += (c.fibonacci || 0);
    totalQuadrados += (c.quadradosPerfeitos || 0);
  }

  const mediaPrimos = (totalPrimos / N).toFixed(2);
  const mediaFibonacci = (totalFibonacci / N).toFixed(2);
  const totalDezenasSorteadasHistorico = N * config.dezenasSorteadas;

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs">
        <h2 className="text-base font-bold text-slate-900 tracking-tight flex items-center gap-2">
          <Binary className="w-5 h-5 text-emerald-700" />
          <span>Distribuições Numéricas, Volante & Relações Estruturais · {config.nome}</span>
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Padrões combinatórios oficiais para {config.nome}: Paridade (Pares vs Ímpares calibrada para {dezenasEfetivasParidade} dezenas),
          proporção baixas/altas, faixas decendiais, sequências consecutivas e geometria da cartela.
        </p>
      </div>

      {/* SEÇÃO PRINCIPAL: Distribuição de Paridade (Pares vs Ímpares) */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                Distribuição de Paridade (Pares vs Ímpares) · {dezenasEfetivasParidade} Dezenas Sorteadas
              </h3>
              <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-900 border border-emerald-200">
                Hipergeométrica Exata
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {isDuplaSena
                ? modoDuplaSena === 'ambos_combinados'
                  ? 'Concurso Completo da Dupla Sena: soma dos 2 sorteios independentes (6 + 6 = 12 dezenas no total)'
                  : modoDuplaSena === '1_sorteio'
                  ? 'Apenas 1º Sorteio da Dupla Sena (6 dezenas sorteadas)'
                  : modoDuplaSena === '2_sorteio'
                  ? 'Apenas 2º Sorteio da Dupla Sena (6 dezenas sorteadas)'
                  : 'Sorteios Unificados da Dupla Sena (Amostra dobrada 2N com cada sorteio independente)'
                : `Frequência empírica vs probabilidade combinatória exata em ${config.dezenasSorteadas} dezenas sorteadas`}
            </p>
          </div>

          <div className="flex items-center gap-2 self-start md:self-center">
            {/* Alternador Visualização Barras vs Tabela */}
            <div className="flex items-center bg-slate-100 rounded-lg p-0.5 border border-slate-200 text-xs">
              <button
                type="button"
                onClick={() => setVisualizacaoParidade('barras')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors ${
                  visualizacaoParidade === 'barras' ? 'bg-white text-slate-900 shadow-2xs font-semibold' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <BarChart2 className="w-3.5 h-3.5" />
                <span>Gráfico</span>
              </button>
              <button
                type="button"
                onClick={() => setVisualizacaoParidade('tabela')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors ${
                  visualizacaoParidade === 'tabela' ? 'bg-white text-slate-900 shadow-2xs font-semibold' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <TableIcon className="w-3.5 h-3.5" />
                <span>Tabela</span>
              </button>
            </div>
          </div>
        </div>

        {/* Se for Dupla Sena: Seletor Interativo dos Sorteios */}
        {isDuplaSena && (
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-xs font-bold text-slate-900 block">Sorteios da Dupla Sena:</span>
              <span className="text-[11px] text-slate-500">
                A Dupla Sena tem 2 sorteios por concurso (total de 12 dezenas). Escolha como deseja inspecionar a paridade:
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setModoDuplaSena('ambos_combinados')}
                className={`px-3 py-1.5 text-xs rounded-lg transition-all text-center ${
                  modoDuplaSena === 'ambos_combinados'
                    ? 'bg-emerald-700 text-white shadow-xs font-bold'
                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100 font-medium'
                }`}
              >
                Ambos (12 Dezenas)
              </button>
              <button
                type="button"
                onClick={() => setModoDuplaSena('1_sorteio')}
                className={`px-3 py-1.5 text-xs rounded-lg transition-all text-center ${
                  modoDuplaSena === '1_sorteio'
                    ? 'bg-emerald-700 text-white shadow-xs font-bold'
                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100 font-medium'
                }`}
              >
                1º Sorteio (6)
              </button>
              <button
                type="button"
                onClick={() => setModoDuplaSena('2_sorteio')}
                className={`px-3 py-1.5 text-xs rounded-lg transition-all text-center ${
                  modoDuplaSena === '2_sorteio'
                    ? 'bg-emerald-700 text-white shadow-xs font-bold'
                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100 font-medium'
                }`}
              >
                2º Sorteio (6)
              </button>
              <button
                type="button"
                onClick={() => setModoDuplaSena('unificados')}
                className={`px-3 py-1.5 text-xs rounded-lg transition-all text-center ${
                  modoDuplaSena === 'unificados'
                    ? 'bg-emerald-700 text-white shadow-xs font-bold'
                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100 font-medium'
                }`}
              >
                Unificados (2N)
              </button>
            </div>
          </div>
        )}

        {/* Indicadores rápidos de paridade */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <div className="bg-slate-50/80 p-3 rounded-xl border border-slate-200/80">
            <span className="text-[10px] text-slate-400 block font-sans">MÉDIA DE PARES/SORTEIO</span>
            <span className="text-base font-bold text-slate-900 block mt-0.5 font-mono">
              {mediaParesObservada.toFixed(2)}
            </span>
            <span className="text-[10px] text-slate-500 block">
              Esperado teórico: {mediaParesTeorica.toFixed(2)}
            </span>
          </div>

          <div className="bg-slate-50/80 p-3 rounded-xl border border-slate-200/80">
            <span className="text-[10px] text-slate-400 block font-sans">PICO EMPÍRICO (MODA)</span>
            <span className="text-base font-bold text-emerald-800 block mt-0.5 font-mono">
              {modaParidade?.rotulo || '-'}
            </span>
            <span className="text-[10px] text-slate-500 block">
              {modaParidade?.contagem} concursos ({modaParidade?.percentualObservado}%)
            </span>
          </div>

          <div className="bg-slate-50/80 p-3 rounded-xl border border-slate-200/80">
            <span className="text-[10px] text-slate-400 block font-sans">PICO TEÓRICO ESPERADO</span>
            <span className="text-base font-bold text-slate-900 block mt-0.5 font-mono">
              {modaTeoricaParidade?.rotulo || '-'}
            </span>
            <span className="text-[10px] text-slate-500 block">
              Probabilidade combinatória: {modaTeoricaParidade?.percentualTeorico}%
            </span>
          </div>

          <div className="bg-slate-50/80 p-3 rounded-xl border border-slate-200/80">
            <span className="text-[10px] text-slate-400 block font-sans">CATEGORIAS DE PARIDADE</span>
            <span className="text-base font-bold text-slate-900 block mt-0.5 font-mono">
              {statParidade.length} divisões
            </span>
            <span className="text-[10px] text-slate-500 block">
              De 0P a {dezenasEfetivasParidade}P
            </span>
          </div>
        </div>

        {/* Alternador de filtro para modalidades com muitos bins */}
        {statParidade.length > 8 && (
          <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
            <span>
              Mostrando {apenasProvaveisParidade ? 'apenas faixas prováveis (> 1%)' : `todas as ${statParidade.length} faixas de paridade`}
            </span>
            <button
              type="button"
              onClick={() => setApenasProvaveisParidade(!apenasProvaveisParidade)}
              className="text-emerald-700 hover:text-emerald-800 font-semibold underline underline-offset-2"
            >
              {apenasProvaveisParidade ? `Exibir todas (${statParidade.length})` : 'Filtrar mais prováveis (teo > 1%)'}
            </button>
          </div>
        )}

        {/* Visualização em Barras */}
        {visualizacaoParidade === 'barras' ? (
          <div className="space-y-3 max-h-[420px] overflow-y-auto pr-2 custom-scrollbar">
            {statParidade
              .filter(p => (!apenasProvaveisParidade ? true : p.percentualTeorico >= 1.0 || p.contagem > 0))
              .map((p, pIdx) => {
                const maxPct = Math.max(...statParidade.map(x => Math.max(x.percentualObservado, x.percentualTeorico)), 20) * 1.05;
                const larguraObs = Math.min(100, (p.percentualObservado / maxPct) * 100);
                const larguraTeo = Math.min(100, (p.percentualTeorico / maxPct) * 100);
                const desvio = p.desvio;
                const desvioPositivo = desvio > 0;

                return (
                  <div key={`paridade-view-${p.pares}-${pIdx}`} className="space-y-1 bg-slate-50/50 p-2.5 rounded-xl border border-slate-100">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-800">{p.rotulo}</span>
                        {p.percentualTeorico === modaTeoricaParidade?.percentualTeorico && (
                          <span className="text-[10px] bg-amber-100 text-amber-800 px-1.5 py-0.2 rounded font-medium">
                            Pico Teórico
                          </span>
                        )}
                        {p.contagem === modaParidade?.contagem && (
                          <span className="text-[10px] bg-emerald-100 text-emerald-800 px-1.5 py-0.2 rounded font-medium">
                            Pico Empírico
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2.5 font-mono text-[11px] tabular-nums">
                        <span className="text-emerald-800 font-bold">
                          {p.percentualObservado}% ({p.contagem}x)
                        </span>
                        <span className="text-slate-400">/ teo: {p.percentualTeorico}%</span>
                        <span className={`text-[10px] ${Math.abs(desvio) < 0.05 ? 'text-slate-400' : desvioPositivo ? 'text-emerald-700' : 'text-rose-600'}`}>
                          ({desvioPositivo ? '+' : ''}{desvio.toFixed(2)}%)
                        </span>
                      </div>
                    </div>
                    <div className="w-full bg-slate-200/80 h-3 rounded-full overflow-hidden relative">
                      <div
                        className="bg-emerald-700 h-full rounded-full transition-all duration-300"
                        style={{ width: `${larguraObs}%` }}
                      />
                      <div
                        className="absolute top-0 bottom-0 w-1 bg-amber-500 z-10"
                        style={{ left: `${larguraTeo}%` }}
                        title={`Referência Hipergeométrica: ${p.percentualTeorico}%`}
                      />
                    </div>
                  </div>
                );
              })}
          </div>
        ) : (
          /* Visualização em Tabela */
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-700 font-semibold border-b border-slate-200">
                <tr>
                  <th className="px-3.5 py-2.5">Divisão</th>
                  <th className="px-3.5 py-2.5 text-right">Ocorrências</th>
                  <th className="px-3.5 py-2.5 text-right">% Empírico</th>
                  <th className="px-3.5 py-2.5 text-right">% Hipergeométrico</th>
                  <th className="px-3.5 py-2.5 text-right">Desvio</th>
                  <th className="px-3.5 py-2.5 text-right">Chances Teóricas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono">
                {statParidade.map((p, idx) => {
                  const prob = p.percentualTeorico / 100;
                  const ratio = prob > 0 ? `1 em ${(1 / prob).toFixed(1).replace('.', ',')}` : 'Impossível';
                  const desvio = p.desvio;

                  return (
                    <tr key={`tab-par-${p.pares}-${idx}`} className="hover:bg-slate-50/70">
                      <td className="px-3.5 py-2 font-sans font-semibold text-slate-900">{p.rotulo}</td>
                      <td className="px-3.5 py-2 text-right tabular-nums text-slate-800 font-bold">{p.contagem}</td>
                      <td className="px-3.5 py-2 text-right tabular-nums text-emerald-800 font-bold">{p.percentualObservado}%</td>
                      <td className="px-3.5 py-2 text-right tabular-nums text-slate-600">{p.percentualTeorico}%</td>
                      <td className={`px-3.5 py-2 text-right tabular-nums ${desvio > 0 ? 'text-emerald-700 font-semibold' : desvio < 0 ? 'text-rose-600' : 'text-slate-400'}`}>
                        {desvio > 0 ? '+' : ''}{desvio.toFixed(2)}%
                      </td>
                      <td className="px-3.5 py-2 text-right tabular-nums text-slate-500">{ratio}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between text-[11px] text-slate-500 pt-2 border-t border-slate-100 gap-2">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-emerald-700 rounded-xs inline-block" /> Frequência Observada
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-1 h-3 bg-amber-500 inline-block" /> Probabilidade Combinatória Exata
            </span>
          </div>
          <span className="text-slate-400">
            Conforme a Lei Forte dos Grandes Números, a frequência observada converge ao modelo teórico.
          </span>
        </div>
      </div>

      {/* Grid: Baixas vs Altas & Faixas Numéricas */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Baixas vs Altas */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Baixas (01 a {String(pontoMedio).padStart(2, '0')}) vs Altas ({String(pontoMedio + 1).padStart(2, '0')} a {config.totalNumeros})
              </h3>
              <p className="text-xs text-slate-500">
                Distribuição combinatória em {config.dezenasSorteadas} dezenas sorteadas
              </p>
            </div>
            <span className="text-xs font-mono text-slate-600 bg-slate-100 px-2 py-0.5 rounded-lg">
              {N.toLocaleString('pt-BR')} sorteios
            </span>
          </div>

          <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
            {Array.from({ length: config.dezenasSorteadas + 1 }, (_, b) => {
              const altas = config.dezenasSorteadas - b;
              const contagem = contagemBaixasDist[b] || 0;
              const pct = ((contagem / N) * 100).toFixed(1);
              const teorico = statParidade[b]?.percentualTeorico ?? 0;
              const barWidth = Math.min(100, (Number(pct) / 35) * 100);

              return (
                <div key={`baixas-${b}`} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700">
                      {b} Baixas / {altas} Altas
                    </span>
                    <span className="font-mono text-slate-700 tabular-nums text-[11px]">
                      {pct}% ({contagem}x) · teo: {teorico}%
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                    <div
                      className="bg-emerald-700 h-full rounded-full transition-all duration-200"
                      style={{ width: `${barWidth}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Distribuição por Faixas de Dezenas */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Distribuição por Faixas ({totalFaixas} Grupos)</h3>
              <p className="text-xs text-slate-500">Dezenas sorteadas em cada conjunto decendial</p>
            </div>
            <span className="text-xs font-mono text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-lg font-semibold">
              Teórica: {(config.dezenasSorteadas / totalFaixas).toFixed(1)}/sorteio
            </span>
          </div>

          <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
            {faixasDef.map(f => {
              const totalDez = somaFaixas[f.idx] || 0;
              const mediaPorConcurso = (totalDez / N).toFixed(2);
              const pctTotal = ((totalDez / (totalDezenasSorteadasHistorico || 1)) * 100).toFixed(1);
              const barWidth = Math.min(100, (Number(pctTotal) / (100 / totalFaixas * 1.8)) * 100);

              return (
                <div key={`faixa-${f.faixa}-${f.idx}`} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700 font-mono">{f.faixa}</span>
                    <span className="font-mono text-slate-700 tabular-nums text-[11px]">
                      {totalDez} saídas ({pctTotal}%) · Média: {mediaPorConcurso}/sorteio
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                    <div
                      className="bg-emerald-800 h-full rounded-full transition-all duration-200"
                      style={{ width: `${barWidth}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Cartela Oficial e Geometria do Volante */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4 pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Mapeamento Espacial no Volante Oficial ({linhasVolante} Linhas × {colunasVolante} Colunas) · {config.nome}
            </h3>
            <p className="text-xs text-slate-500">
              Distribuição acumulada das dezenas na grade do bilhete físico oficial da loteria
            </p>
          </div>
          <div className="text-xs font-mono text-slate-500">
            {totalDezenasSorteadasHistorico.toLocaleString('pt-BR')} dezenas sorteadas no histórico
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-1">
          {/* Linhas */}
          <div>
            <h4 className="text-xs font-semibold text-slate-700 mb-2.5">Por Linha do Volante:</h4>
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {contagemLinhas.map((count, lIdx) => {
                const pct = ((count / (totalDezenasSorteadasHistorico || 1)) * 100).toFixed(1);
                const inicioLinha = lIdx * colunasVolante + 1;
                const fimLinha = Math.min(config.totalNumeros, (lIdx + 1) * colunasVolante);
                return (
                  <div key={lIdx} className="flex items-center gap-2 text-xs font-mono">
                    <span className="w-24 text-slate-500 shrink-0 text-[11px]">
                      L{lIdx + 1} ({String(inicioLinha).padStart(2, '0')}-{String(fimLinha).padStart(2, '0')})
                    </span>
                    <div className="flex-1 bg-slate-100 h-2 rounded-full overflow-hidden">
                      <div
                        className="bg-emerald-700 h-full rounded-full"
                        style={{ width: `${Math.min(100, (Number(pct) / (100 / linhasVolante * 1.8)) * 100)}%` }}
                      />
                    </div>
                    <span className="w-20 text-right text-slate-800 font-semibold tabular-nums text-[11px]">
                      {count} ({pct}%)
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Colunas */}
          <div>
            <h4 className="text-xs font-semibold text-slate-700 mb-2.5">Por Coluna do Volante / Dígito Final:</h4>
            <div className="grid grid-cols-5 gap-2 max-h-60 overflow-y-auto pr-1">
              {contagemColunas.map((count, cIdx) => {
                const pct = ((count / (totalDezenasSorteadasHistorico || 1)) * 100).toFixed(1);
                return (
                  <div key={cIdx} className="bg-slate-50/80 p-2.5 rounded-xl border border-slate-200/80 text-center font-mono text-xs">
                    <span className="text-[10px] text-slate-400 block font-sans">Col {cIdx + 1}</span>
                    <span className="font-bold text-slate-900 text-sm block mt-0.5">{count}</span>
                    <span className="text-[10px] text-emerald-800 font-semibold">{pct}%</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Sequências Consecutivas, Repetições e Aritmética */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Dezenas Consecutivas */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs">
          <h3 className="text-sm font-semibold text-slate-900 mb-1">Dezenas Consecutivas</h3>
          <p className="text-xs text-slate-500 mb-3">Tamanho da maior sequência no mesmo sorteio</p>

          <div className="space-y-2">
            {[
              { tam: 1, rotulo: 'Nenhuma consecutiva (todas isoladas)' },
              { tam: 2, rotulo: 'Ao menos 1 par consecutivo (ex: 14, 15)' },
              { tam: 3, rotulo: 'Ao menos 1 trinca consecutiva' },
              { tam: 4, rotulo: '4 ou mais consecutivas' }
            ].map(c => {
              const count = c.tam === 4
                ? (contagemConsecutivas[4] || 0) + (contagemConsecutivas[5] || 0) + (contagemConsecutivas[6] || 0)
                : (contagemConsecutivas[c.tam] || 0);
              const pct = ((count / N) * 100).toFixed(1);

              return (
                <div key={`consec-${c.tam}`} className="bg-slate-50/80 p-2.5 rounded-xl border border-slate-200/80">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700">{c.rotulo}</span>
                    <span className="font-mono font-bold text-slate-900 tabular-nums">{pct}% ({count})</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Repetição do Concurso Anterior */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs">
          <h3 className="text-sm font-semibold text-slate-900 mb-1">Repetição do Concurso Anterior</h3>
          <p className="text-xs text-slate-500 mb-3">Dezenas repetidas imediatamente do sorteio precedente</p>

          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            {repeticoes.map((r, rIdx) => (
              <div key={`rep-${r.repeticoes}-${rIdx}`} className="bg-slate-50/80 p-2.5 rounded-xl border border-slate-200/80">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700">{r.repeticoes} repetidas</span>
                  <span className="font-mono text-slate-800 text-[11px] tabular-nums">
                    <strong className="text-emerald-800">{r.percentualObservado}%</strong> (teo: {r.percentualTeorico}%)
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Propriedades Aritméticas */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs">
          <h3 className="text-sm font-semibold text-slate-900 mb-1">Propriedades Aritméticas</h3>
          <p className="text-xs text-slate-500 mb-3">Frequência média por concurso sorteado</p>

          <div className="space-y-2.5 text-xs">
            <div className="bg-slate-50/80 p-3 rounded-xl border border-slate-200/80">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-800">Primos ({primosDaLoteria.length} no universo)</span>
                <span className="font-mono font-bold text-emerald-800 text-sm">{mediaPrimos} / concurso</span>
              </div>
              <span className="text-[10px] text-slate-500 block mt-1 font-mono truncate" title={primosDaLoteria.join(', ')}>
                {primosDaLoteria.slice(0, 15).map(n => String(n).padStart(2, '0')).join(', ')}
                {primosDaLoteria.length > 15 ? '...' : ''}
              </span>
            </div>

            <div className="bg-slate-50/80 p-3 rounded-xl border border-slate-200/80">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-800">Fibonacci ({fibonacciDaLoteria.length} no universo)</span>
                <span className="font-mono font-bold text-slate-800 text-sm">{mediaFibonacci} / concurso</span>
              </div>
              <span className="text-[10px] text-slate-500 block mt-1 font-mono">
                {fibonacciDaLoteria.map(n => String(n).padStart(2, '0')).join(', ')}
              </span>
            </div>

            <div className="bg-slate-50/80 p-3 rounded-xl border border-slate-200/80">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-800">Quadrados ({quadradosDaLoteria.length} no universo)</span>
                <span className="font-mono font-bold text-slate-800 text-sm">{(totalQuadrados / N).toFixed(2)} / concurso</span>
              </div>
              <span className="text-[10px] text-slate-500 block mt-1 font-mono">
                {quadradosDaLoteria.map(n => String(n).padStart(2, '0')).join(', ')}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
