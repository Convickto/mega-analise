import React, { useState, useMemo } from 'react';
import { Concurso, TipoLoteria } from '../types/lottery';
import { MathEngine } from '../services/mathEngine';
import { LOTERIAS_CONFIG } from '../data/lotteryConstants';
import { Scale, Download } from 'lucide-react';

interface ConditionalAnalysisViewProps {
  concursos: Concurso[];
  loteriaAtual?: TipoLoteria;
}

export const ConditionalAnalysisView: React.FC<ConditionalAnalysisViewProps> = ({
  concursos,
  loteriaAtual = 'megasena'
}) => {
  const config = LOTERIAS_CONFIG[loteriaAtual] || LOTERIAS_CONFIG.megasena;

  // Corte padrão ajustado à magnitude de prêmios da modalidade
  const cortePadrao = useMemo(() => {
    if (loteriaAtual === 'lotofacil' || loteriaAtual === 'diadesorte') return 2_000_000;
    if (loteriaAtual === 'quina' || loteriaAtual === 'lotomania' || loteriaAtual === 'duplasena' || loteriaAtual === 'timemania') return 5_000_000;
    if (loteriaAtual === 'maismilionaria') return 50_000_000;
    return 30_000_000;
  }, [loteriaAtual]);

  const [condicaoTipo, setCondicaoTipo] = useState<'acumulados_vs_premiados' | 'premio_alto_vs_baixo' | 'multi_ganhadores'>('acumulados_vs_premiados');
  const [cortePremio, setCortePremio] = useState<number>(cortePadrao);

  React.useEffect(() => {
    setCortePremio(cortePadrao);
  }, [cortePadrao]);

  // Divisão em dois subgrupos para comparação
  const { grupoA, grupoB, rotuloA, rotuloB } = useMemo(() => {
    let gA: Concurso[] = [];
    let gB: Concurso[] = [];
    let rA = '';
    let rB = '';

    if (condicaoTipo === 'acumulados_vs_premiados') {
      gA = concursos.filter(c => c.acumulado);
      gB = concursos.filter(c => !c.acumulado && c.ganhadoresSena > 0);
      rA = `Concursos Acumulados (0 na faixa ${config.faixaPrincipal})`;
      rB = `Concursos Premiados (≥ 1 na faixa ${config.faixaPrincipal})`;
    } else if (condicaoTipo === 'premio_alto_vs_baixo') {
      gA = concursos.filter(c => (c.premioEstimado || c.rateioSena) >= cortePremio);
      gB = concursos.filter(c => (c.premioEstimado || c.rateioSena) < cortePremio);
      const milhoes = cortePremio >= 1e6 ? `${(cortePremio / 1e6).toFixed(0)}M` : `${(cortePremio / 1e3).toFixed(0)}K`;
      rA = `Prêmios ≥ R$ ${milhoes}`;
      rB = `Prêmios < R$ ${milhoes}`;
    } else {
      gA = concursos.filter(c => c.ganhadoresSena > 1);
      gB = concursos.filter(c => c.ganhadoresSena === 1);
      rA = `Múltiplos Ganhadores (2 ou mais na faixa ${config.faixaPrincipal})`;
      rB = `Ganhador Único (exatamente 1 na faixa ${config.faixaPrincipal})`;
    }

    return { grupoA: gA, grupoB: gB, rotuloA: rA, rotuloB: rB };
  }, [concursos, condicaoTipo, cortePremio, config.faixaPrincipal]);

  // Testes de hipótese paramétricos (Welch's t-test)
  const testeSoma = useMemo(() => {
    return MathEngine.testeComparacaoCondicional(grupoA, grupoB, 'soma');
  }, [grupoA, grupoB]);

  const testePares = useMemo(() => {
    return MathEngine.testeComparacaoCondicional(grupoA, grupoB, 'pares');
  }, [grupoA, grupoB]);

  const testePrimos = useMemo(() => {
    return MathEngine.testeComparacaoCondicional(grupoA, grupoB, 'primos');
  }, [grupoA, grupoB]);

  const testeAmplitude = useMemo(() => {
    return MathEngine.testeComparacaoCondicional(grupoA, grupoB, 'amplitude');
  }, [grupoA, grupoB]);

  // Frequência das dezenas nos dois grupos calculada com parâmetros da loteria ativa
  const comparativoDezenas = useMemo(() => {
    const statsA = MathEngine.calcularEstatisticasDezenas(grupoA, config.totalNumeros, config.dezenasSorteadas);
    const statsB = MathEngine.calcularEstatisticasDezenas(grupoB, config.totalNumeros, config.dezenasSorteadas);

    const mapB = new Map(statsB.map(s => [s.numero, s]));

    const diffs = statsA.map(a => {
      const b = mapB.get(a.numero);
      const pctA = a.frequenciaPercentual;
      const pctB = b ? b.frequenciaPercentual : 0;
      const diffPct = pctA - pctB;

      return {
        numero: a.numero,
        freqA: a.frequenciaAbsoluta,
        pctA,
        freqB: b ? b.frequenciaAbsoluta : 0,
        pctB,
        diffPct: parseFloat(diffPct.toFixed(2))
      };
    });

    return diffs.sort((a, b) => Math.abs(b.diffPct) - Math.abs(a.diffPct));
  }, [grupoA, grupoB]);

  const exportarComparativoCSV = () => {
    const cabecalho = 'Dezena;Freq_GrupoA;Pct_GrupoA;Freq_GrupoB;Pct_GrupoB;Diferenca_Pontos_Pct';
    const linhas = comparativoDezenas.map(d =>
      `${d.numero};${d.freqA};${d.pctA};${d.freqB};${d.pctB};${d.diffPct}`
    );
    const blob = new Blob([cabecalho + '\n' + linhas.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `comparativo_condicional_${condicaoTipo}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 tracking-tight">
            Se Sair Um, Quem Vem Junto? · Comparativo de Sorteios
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Descubra se sorteios que acumulam ou sorteios com prêmios gigantes têm algum comportamento diferente nos números.
          </p>
        </div>

        <button
          type="button"
          onClick={exportarComparativoCSV}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all tap-press shrink-0 border border-slate-200/80"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Salvar em Planilha (CSV)</span>
        </button>
      </div>

      {/* Seletor de Condição */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <span className="text-xs font-semibold text-slate-700">Escolha o que deseja comparar:</span>

          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs overflow-x-auto max-w-full scrollbar-none shrink-0">
            <button
              type="button"
              onClick={() => setCondicaoTipo('acumulados_vs_premiados')}
              className={`px-3 py-1.5 rounded-lg font-medium transition-all tap-press whitespace-nowrap ${
                condicaoTipo === 'acumulados_vs_premiados' ? 'bg-white text-slate-900 shadow-xs font-semibold' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Acumulados vs Com Ganhador
            </button>
            <button
              type="button"
              onClick={() => setCondicaoTipo('premio_alto_vs_baixo')}
              className={`px-3 py-1.5 rounded-lg font-medium transition-all tap-press whitespace-nowrap ${
                condicaoTipo === 'premio_alto_vs_baixo' ? 'bg-white text-slate-900 shadow-xs font-semibold' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Prêmios Altos vs Normais
            </button>
            <button
              type="button"
              onClick={() => setCondicaoTipo('multi_ganhadores')}
              className={`px-3 py-1.5 rounded-lg font-medium transition-all tap-press whitespace-nowrap ${
                condicaoTipo === 'multi_ganhadores' ? 'bg-white text-slate-900 shadow-xs font-semibold' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Ganhador Único vs Múltiplos
            </button>
          </div>
        </div>

        {/* Parâmetro customizável para faixa de prêmio */}
        {condicaoTipo === 'premio_alto_vs_baixo' && (
          <div className="flex items-center gap-3 text-xs bg-slate-50/80 p-3 rounded-xl border border-slate-200/80">
            <span className="text-slate-700 font-medium">Linha de Corte Financeira:</span>
            <select
              value={cortePremio}
              onChange={e => setCortePremio(Number(e.target.value))}
              className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-800 font-mono text-xs focus:ring-2 focus:ring-emerald-500/30"
            >
              {[0.5, 1, 1.5, 2.5, 5].map((mult, mIdx) => {
                const val = Math.round(cortePadrao * mult);
                const formatado = val >= 1e6 ? `${(val / 1e6).toFixed(1).replace('.0', '')} Milhões` : `${(val / 1e3).toFixed(0)} Mil`;
                return (
                  <option key={`corte-${val}-${mIdx}`} value={val}>
                    R$ {formatado}
                  </option>
                );
              })}
            </select>
          </div>
        )}

        {/* Resumo Amostral dos Dois Grupos */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
          <div className="p-4 bg-emerald-50/70 border border-emerald-200/90 rounded-2xl">
            <span className="text-xs font-semibold text-emerald-950 block">{rotuloA}</span>
            <div className="flex items-baseline gap-2 mt-1.5">
              <span className="text-2xl font-bold font-mono text-emerald-950 tabular-nums">{grupoA.length}</span>
              <span className="text-xs text-emerald-800 font-mono">
                sorteios ({((grupoA.length / (concursos.length || 1)) * 100).toFixed(1)}% da amostra)
              </span>
            </div>
          </div>

          <div className="p-4 bg-slate-100/80 border border-slate-200/90 rounded-2xl">
            <span className="text-xs font-semibold text-slate-900 block">{rotuloB}</span>
            <div className="flex items-baseline gap-2 mt-1.5">
              <span className="text-2xl font-bold font-mono text-slate-950 tabular-nums">{grupoB.length}</span>
              <span className="text-xs text-slate-600 font-mono">
                sorteios ({((grupoB.length / (concursos.length || 1)) * 100).toFixed(1)}% da amostra)
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Resultados dos Testes de Hipótese (Welch's t-test) */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
        <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
          <Scale className="w-4 h-4 text-emerald-700" />
          <h3 className="text-sm font-semibold text-slate-900">
            Validação Matemática de Diferenças (Teste t de Welch, Bicaudal, α = 0.05)
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Teste 1: Soma */}
          <div className="p-3.5 bg-slate-50/80 rounded-xl border border-slate-200/80 space-y-1 text-xs">
            <span className="text-slate-400 font-medium block">Soma das Dezenas</span>
            <div className="flex items-center justify-between font-mono py-1">
              <span className="font-semibold text-slate-800">{testeSoma.mediaA} vs {testeSoma.mediaB}</span>
              <span className="text-[11px] text-slate-400">t = {testeSoma.tScore}</span>
            </div>
            <div
              className={`p-1.5 rounded-lg font-semibold text-[11px] ${
                testeSoma.diferencaSignificativa
                  ? 'bg-amber-100 text-amber-900 border border-amber-200'
                  : 'bg-emerald-100/90 text-emerald-900 border border-emerald-200'
              }`}
            >
              p = {testeSoma.pValue} ({testeSoma.diferencaSignificativa ? 'Significativo' : 'Não Significativo'})
            </div>
          </div>

          {/* Teste 2: Pares */}
          <div className="p-3.5 bg-slate-50/80 rounded-xl border border-slate-200/80 space-y-1 text-xs">
            <span className="text-slate-400 font-medium block">Quantidade de Pares</span>
            <div className="flex items-center justify-between font-mono py-1">
              <span className="font-semibold text-slate-800">{testePares.mediaA} vs {testePares.mediaB}</span>
              <span className="text-[11px] text-slate-400">t = {testePares.tScore}</span>
            </div>
            <div
              className={`p-1.5 rounded-lg font-semibold text-[11px] ${
                testePares.diferencaSignificativa
                  ? 'bg-amber-100 text-amber-900 border border-amber-200'
                  : 'bg-emerald-100/90 text-emerald-900 border border-emerald-200'
              }`}
            >
              p = {testePares.pValue} ({testePares.diferencaSignificativa ? 'Significativo' : 'Não Significativo'})
            </div>
          </div>

          {/* Teste 3: Primos */}
          <div className="p-3.5 bg-slate-50/80 rounded-xl border border-slate-200/80 space-y-1 text-xs">
            <span className="text-slate-400 font-medium block">Números Primos</span>
            <div className="flex items-center justify-between font-mono py-1">
              <span className="font-semibold text-slate-800">{testePrimos.mediaA} vs {testePrimos.mediaB}</span>
              <span className="text-[11px] text-slate-400">t = {testePrimos.tScore}</span>
            </div>
            <div
              className={`p-1.5 rounded-lg font-semibold text-[11px] ${
                testePrimos.diferencaSignificativa
                  ? 'bg-amber-100 text-amber-900 border border-amber-200'
                  : 'bg-emerald-100/90 text-emerald-900 border border-emerald-200'
              }`}
            >
              p = {testePrimos.pValue} ({testePrimos.diferencaSignificativa ? 'Significativo' : 'Não Significativo'})
            </div>
          </div>

          {/* Teste 4: Amplitude */}
          <div className="p-3.5 bg-slate-50/80 rounded-xl border border-slate-200/80 space-y-1 text-xs">
            <span className="text-slate-400 font-medium block">Amplitude (Máx - Mín)</span>
            <div className="flex items-center justify-between font-mono py-1">
              <span className="font-semibold text-slate-800">{testeAmplitude.mediaA} vs {testeAmplitude.mediaB}</span>
              <span className="text-[11px] text-slate-400">t = {testeAmplitude.tScore}</span>
            </div>
            <div
              className={`p-1.5 rounded-lg font-semibold text-[11px] ${
                testeAmplitude.diferencaSignificativa
                  ? 'bg-amber-100 text-amber-900 border border-amber-200'
                  : 'bg-emerald-100/90 text-emerald-900 border border-emerald-200'
              }`}
            >
              p = {testeAmplitude.pValue} ({testeAmplitude.diferencaSignificativa ? 'Significativo' : 'Não Significativo'})
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-600 leading-relaxed bg-slate-50/80 p-3.5 rounded-xl border border-slate-200/80">
          <strong>Conclusão Epistemológica:</strong> {testeSoma.interpretacao}{' '}
          <span className="text-slate-500">
            A física mecânica dos sorteios da Caixa opera independentemente do valor da premiação ou do volume de apostas. As divergências observadas permanecem congruentes com a flutuação natural de amostras estocásticas finitas.
          </span>
        </p>
      </div>

      {/* Tabela de Divergências de Frequência entre Subgrupos */}
      <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-2xs">
        <div className="px-5 py-3.5 border-b border-slate-200/80 bg-slate-50/60 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            Dezenas com Maior Diferença Amostral entre Subgrupos
          </h3>
          <span className="text-xs text-slate-400 font-mono">
            Ordenado por magnitude (|Δ%|)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50/80 border-b border-slate-200/80 text-slate-500 font-semibold uppercase text-[11px]">
              <tr>
                <th className="px-4 py-3">Dezena</th>
                <th className="px-4 py-3">{rotuloA}</th>
                <th className="px-4 py-3">{rotuloB}</th>
                <th className="px-4 py-3 text-right">Diferença de Pontos %</th>
                <th className="px-4 py-3">Interpretação Amostral</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono">
              {comparativoDezenas.slice(0, 15).map((item, idx) => (
                <tr key={`comp-${item.numero}-${idx}`} className="hover:bg-slate-50/80 transition-colors">
                  <td className="px-4 py-2.5 font-bold text-slate-900">
                    <span className="w-7 h-7 rounded-full bg-slate-800 text-white flex items-center justify-center font-bold text-xs lottery-ball">
                      {String(item.numero).padStart(2, '0')}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-slate-800 tabular-nums">
                    {item.freqA}x ({item.pctA.toFixed(1)}%)
                  </td>
                  <td className="px-4 py-2.5 text-slate-800 tabular-nums">
                    {item.freqB}x ({item.pctB.toFixed(1)}%)
                  </td>
                  <td className="px-4 py-2.5 font-semibold text-right tabular-nums">
                    <span className={item.diffPct > 0 ? 'text-emerald-800' : 'text-slate-600'}>
                      {item.diffPct > 0 ? `+${item.diffPct}%` : `${item.diffPct}%`}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-slate-500 font-sans text-[11px]">
                    {Math.abs(item.diffPct) > 8 ? 'Desvio amostral moderado no recorte' : 'Compatível com flutuação aleatória'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
