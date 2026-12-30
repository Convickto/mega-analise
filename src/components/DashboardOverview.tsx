import React, { useState } from 'react';
import { Concurso, DezenaEstatistica, TipoLoteria } from '../types/lottery';
import { MathEngine } from '../services/mathEngine';
import { SOMA_TEORICA_MEDIA, LOTERIAS_CONFIG } from '../data/lotteryConstants';
import { CheckCircle2, Award, HelpCircle, RefreshCw, Download, Database, ChevronRight } from 'lucide-react';

interface DashboardOverviewProps {
  concursos: Concurso[];
  concursosTotais: Concurso[];
  estatisticasDezenas: DezenaEstatistica[];
  loteriaAtual?: TipoLoteria;
  onSelectDezena?: (numero: number) => void;
  onSelectConcurso?: (concurso: Concurso) => void;
  onOpenMethodology: () => void;
  onOpenApiSync?: () => void;
}

export const DashboardOverview: React.FC<DashboardOverviewProps> = ({
  concursos,
  concursosTotais,
  estatisticasDezenas,
  loteriaAtual = 'megasena',
  onSelectDezena,
  onSelectConcurso,
  onOpenMethodology,
  onOpenApiSync
}) => {
  const config = LOTERIAS_CONFIG[loteriaAtual] || LOTERIAS_CONFIG.megasena;
  if (concursos.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200/90 p-12 text-center text-slate-500 shadow-xs">
        <p className="text-sm font-medium">Nenhum concurso encontrado para os filtros selecionados.</p>
        <p className="text-xs text-slate-400 mt-1">Experimente redefinir os filtros na barra superior.</p>
      </div>
    );
  }

  // Estatísticas calculadas no recorte
  const sortedByFreq = [...estatisticasDezenas].sort((a, b) => b.frequenciaAbsoluta - a.frequenciaAbsoluta);
  const dezenaMaisFreq = sortedByFreq[0];
  const dezenaMenosFreq = sortedByFreq[sortedByFreq.length - 1];

  const sortedByAtraso = [...estatisticasDezenas].sort((a, b) => b.atrasoAtual - a.atrasoAtual);
  const maiorAtrasoAtual = sortedByAtraso[0];

  const [modoDuplaSena, setModoDuplaSena] = useState<'ambos_combinados' | '1_sorteio' | '2_sorteio' | 'unificados'>('ambos_combinados');
  const [mostrarApenasProvaveis, setMostrarApenasProvaveis] = useState(false);

  const isDuplaSena = config.id === 'duplasena';
  const dezenasEfetivasParidade = isDuplaSena && modoDuplaSena === 'ambos_combinados' ? 12 : config.dezenasSorteadas;
  const statSoma = MathEngine.calcularEstatisticasSoma(concursos, config.totalNumeros, config.dezenasSorteadas);
  const statParidade = MathEngine.calcularEstatisticasParidade(
    concursos,
    config.totalNumeros,
    config.dezenasSorteadas,
    isDuplaSena ? modoDuplaSena : undefined
  );
  const testeQui2 = MathEngine.testeQuiQuadradoUniformidade(concursos, config.totalNumeros, config.dezenasSorteadas);

  const picoPares = Math.floor(dezenasEfetivasParidade / 2);
  const picoImpares = dezenasEfetivasParidade - picoPares;
  const rotuloPicoParidade = picoPares === picoImpares
    ? `${picoPares}P/${picoImpares}I é o pico`
    : `${picoPares}P/${picoImpares}I / ${picoImpares}P/${picoPares}I`;

  // Concursos acumulados vs com ganhadores
  const acumuladosCount = concursos.filter(c => c.acumulado).length;
  const pctAcumulados = ((acumuladosCount / concursos.length) * 100).toFixed(1);

  const dataMaisRecente = concursos[0]?.data || '-';
  const dataMaisAntiga = concursos[concursos.length - 1]?.data || '-';

  return (
    <div className="space-y-6">
      {/* Banner de Rigor e Transparência: Jogo Limpo e Confiável */}
      <div className="bg-slate-900 text-slate-100 rounded-2xl p-4 sm:p-5 border border-slate-800 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="p-2 rounded-xl bg-slate-800 text-emerald-400 shrink-0 mt-0.5">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-white tracking-tight">
                Jogo Limpo & Confiável · {config.nome}
              </h2>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-slate-800 text-emerald-400 border border-slate-700/80 font-medium">
                Dados Oficiais CAIXA
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-1 max-w-3xl leading-relaxed">
              Aqui falamos a verdade: cada sorteio da {config.nome} é 100% independente. A chance física de acertar o prêmio máximo com um jogo simples é sempre de{' '}
              <strong className="text-white font-mono font-semibold">1 em {config.espacoAmostral.toLocaleString('pt-BR')}</strong> ({config.dezenasSorteadas} números de {config.totalNumeros}).
              O histórico mostra o que já aconteceu para ajudar você a equilibrar sua aposta, mas <span className="underline decoration-emerald-400/80 underline-offset-2">sorteio não tem memória</span>: toda bolinha tem a mesma chance em cada novo sorteio.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
          {onOpenApiSync && (
            <button
              type="button"
              onClick={onOpenApiSync}
              className="text-xs font-semibold text-white px-3 py-1.5 rounded-lg transition-all tap-press flex items-center gap-1.5 shadow-xs hover:brightness-110"
              style={{ backgroundColor: config.corTema.primaryHex }}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Atualizar Sorteios</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenMethodology}
            className="text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white px-3 py-1.5 rounded-lg border border-slate-700/80 transition-all tap-press flex items-center gap-1.5"
          >
            <HelpCircle className="w-3.5 h-3.5 text-slate-400" />
            <span>Como Funciona</span>
          </button>
        </div>
      </div>

      {/* Status da Base: Carga Completa / Amostra */}
      {concursosTotais.length <= 400 ? (
        <div className="bg-slate-900 border border-slate-800 text-white p-4 rounded-2xl shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400 shrink-0">
              <Download className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                  Carregar Histórico Completo
                </span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                  {concursosTotais.length} na memória inicial
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                Deseja sincronizar todos os milhares de concursos oficiais da história da {config.nome} no IndexedDB?
              </p>
            </div>
          </div>
          {onOpenApiSync && (
            <button
              type="button"
              onClick={onOpenApiSync}
              className="px-3.5 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs rounded-xl transition-all tap-press flex items-center gap-1.5 shrink-0 shadow-xs"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Baixar Todos da API</span>
            </button>
          )}
        </div>
      ) : (
        <div className="bg-emerald-50/70 border border-emerald-200/90 text-emerald-950 px-4 py-2.5 rounded-xl flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>
              <strong>Base Integral Ativa:</strong> Todos os <strong>{concursosTotais.length.toLocaleString('pt-BR')}</strong> concursos históricos da {config.nome} sincronizados via API e armazenados localmente.
            </span>
          </div>
          {onOpenApiSync && (
            <button
              type="button"
              onClick={onOpenApiSync}
              className="text-emerald-800 hover:text-emerald-950 font-semibold underline text-[11px] shrink-0"
            >
              Verificar Novos
            </button>
          )}
        </div>
      )}

      {/* Grid de Cartões de Métricas Principais (6 Indicadores Rápidos) */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
        {/* KPI 1: Concursos na Amostra */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs flex flex-col justify-between">
          <span className="text-xs font-medium text-slate-500">Sorteios Analisados</span>
          <div className="mt-3">
            <span className="text-2xl font-bold font-mono text-slate-900 tabular-nums">
              {concursos.length.toLocaleString('pt-BR')}
            </span>
            <span className="text-[11px] text-slate-500 block mt-0.5">
              concursos ({((concursos.length / (concursosTotais.length || 1)) * 100).toFixed(0)}% do histórico)
            </span>
          </div>
        </div>

        {/* KPI 2: Dezena Mais Frequente */}
        <div
          onClick={() => onSelectDezena && onSelectDezena(dezenaMaisFreq.numero)}
          className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs flex flex-col justify-between cursor-pointer hover:border-emerald-300 transition-all tap-press group"
          title="Clique para ver os detalhes deste número"
        >
          <span className="text-xs font-medium text-slate-500 group-hover:text-emerald-700 transition-colors">Mais Sorteado</span>
          <div className="mt-3 flex items-center gap-2.5">
            <span
              className="w-9 h-9 rounded-full text-white text-sm font-bold flex items-center justify-center font-mono lottery-ball shrink-0"
              style={{ backgroundColor: config.corTema.primaryHex }}
            >
              {String(dezenaMaisFreq.numero).padStart(2, '0')}
            </span>
            <div>
              <span className="text-lg font-bold text-slate-900 font-mono tabular-nums block leading-none">
                {dezenaMaisFreq.frequenciaAbsoluta}
              </span>
              <span className="text-[11px] text-slate-500 mt-1 block">
                saiu em {dezenaMaisFreq.frequenciaPercentual.toFixed(1)}% das vezes
              </span>
            </div>
          </div>
        </div>

        {/* KPI 3: Dezena Menos Frequente */}
        <div
          onClick={() => onSelectDezena && onSelectDezena(dezenaMenosFreq.numero)}
          className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs flex flex-col justify-between cursor-pointer hover:border-slate-400 transition-all tap-press group"
          title="Clique para ver os detalhes deste número"
        >
          <span className="text-xs font-medium text-slate-500 group-hover:text-slate-700 transition-colors">Menos Sorteado</span>
          <div className="mt-3 flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-full bg-slate-700 text-white text-sm font-bold flex items-center justify-center font-mono lottery-ball shrink-0">
              {String(dezenaMenosFreq.numero).padStart(2, '0')}
            </span>
            <div>
              <span className="text-lg font-bold text-slate-900 font-mono tabular-nums block leading-none">
                {dezenaMenosFreq.frequenciaAbsoluta}
              </span>
              <span className="text-[11px] text-slate-500 mt-1 block">
                saiu em {dezenaMenosFreq.frequenciaPercentual.toFixed(1)}% das vezes
              </span>
            </div>
          </div>
        </div>

        {/* KPI 4: Maior Atraso Atual */}
        <div
          onClick={() => onSelectDezena && onSelectDezena(maiorAtrasoAtual.numero)}
          className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs flex flex-col justify-between cursor-pointer hover:border-amber-300 transition-all tap-press group"
          title="Clique para ver os detalhes deste número"
        >
          <span className="text-xs font-medium text-slate-500 group-hover:text-amber-700 transition-colors">Mais "Dorminhoco"</span>
          <div className="mt-3 flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-full bg-amber-600 text-white text-sm font-bold flex items-center justify-center font-mono lottery-ball shrink-0">
              {String(maiorAtrasoAtual.numero).padStart(2, '0')}
            </span>
            <div>
              <span className="text-lg font-bold text-slate-900 font-mono tabular-nums block leading-none">
                {maiorAtrasoAtual.atrasoAtual}
              </span>
              <span className="text-[11px] text-slate-500 mt-1 block">
                sorteios sem aparecer
              </span>
            </div>
          </div>
        </div>

        {/* KPI 5: Média da Soma */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs flex flex-col justify-between">
          <span className="text-xs font-medium text-slate-500">Soma dos Números</span>
          <div className="mt-3">
            <span className="text-2xl font-bold font-mono text-slate-900 tabular-nums">
              {statSoma.media.toFixed(1)}
            </span>
            <span className="text-[11px] text-slate-500 block mt-0.5">
              Normal esperado: ~{statSoma.teoricaMedia}
            </span>
          </div>
        </div>

        {/* KPI 6: Taxa de Acumulação */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs flex flex-col justify-between">
          <span className="text-xs font-medium text-slate-500">Quantos Acumulam?</span>
          <div className="mt-3">
            <span className="text-2xl font-bold font-mono text-emerald-800 tabular-nums">
              {pctAcumulados}%
            </span>
            <span className="text-[11px] text-slate-500 block mt-0.5">
              {acumuladosCount} de {concursos.length} sorteios
            </span>
          </div>
        </div>
      </div>

      {/* Seção 2: Diagnóstico Estatístico de Uniformidade (Equilíbrio das Bolinhas) */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-emerald-700" />
            <h3 className="text-sm font-semibold text-slate-900">
              Conferência de Equilíbrio das Bolinhas (Teste Estatístico Qui-Quadrado)
            </h3>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <span className="text-slate-500 font-mono">χ² = {testeQui2.chi2}</span>
            <span className="text-slate-300">·</span>
            <span
              className={`px-2.5 py-0.5 rounded-full font-semibold text-xs ${
                testeQui2.uniforme
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border border-amber-200'
              }`}
            >
              {testeQui2.uniforme ? '✓ Bolinhas Equilibradas' : 'Variação Acima do Esperado'}
            </span>
          </div>
        </div>
        <div className="mt-3 text-xs text-slate-600 leading-relaxed space-y-1">
          <p className="font-medium text-slate-800">
            {testeQui2.uniforme
              ? 'Conclusão: Nenhuma bolinha está saindo de forma "viciada". Todas rolam com a mesma chance dentro do globo.'
              : 'Conclusão: Algumas dezenas tiveram pequenas variações temporárias na frequência observada.'}
          </p>
          <p className="text-slate-500 text-[11px]">
            {testeQui2.conclusao}
          </p>
        </div>
      </div>

      {/* Seção 3: Visualizações Comparativas Essenciais (Pares/Ímpares e Somas) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Gráfico 1: Paridade Observada vs Teórica Hipergeométrica */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Divisão de Pares e Ímpares</h3>
                <p className="text-xs text-slate-500">
                  {isDuplaSena
                    ? modoDuplaSena === 'ambos_combinados'
                      ? 'Concurso Completo: 12 dezenas sorteadas (6 no 1º + 6 no 2º sorteio)'
                      : modoDuplaSena === '1_sorteio'
                      ? 'Apenas 1º Sorteio da Dupla Sena (6 dezenas)'
                      : modoDuplaSena === '2_sorteio'
                      ? 'Apenas 2º Sorteio da Dupla Sena (6 dezenas)'
                      : 'Sorteios Unificados (Amostra dobrada: 1º e 2º sorteios)'
                    : `Veja quantos pares e ímpares saem juntos em ${config.dezenasSorteadas} números sorteados`}
                </p>
              </div>
              <span className="text-xs font-mono text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-lg border border-emerald-100 font-semibold shrink-0">
                {rotuloPicoParidade}
              </span>
            </div>

            {/* Controles para Dupla Sena */}
            {isDuplaSena && (
              <div className="mb-3 p-2 bg-slate-50 rounded-xl border border-slate-200/80">
                <div className="text-[11px] font-semibold text-slate-700 mb-1.5 flex items-center justify-between">
                  <span>Modo de Análise da Dupla Sena:</span>
                  <span className="text-[10px] text-emerald-700 font-medium">12 dezenas por concurso</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1">
                  <button
                    type="button"
                    onClick={() => setModoDuplaSena('ambos_combinados')}
                    className={`px-2 py-1 text-xs font-medium rounded-lg transition-colors text-center ${
                      modoDuplaSena === 'ambos_combinados'
                        ? 'bg-emerald-700 text-white shadow-2xs font-semibold'
                        : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    12 Dezenas (Ambos)
                  </button>
                  <button
                    type="button"
                    onClick={() => setModoDuplaSena('1_sorteio')}
                    className={`px-2 py-1 text-xs font-medium rounded-lg transition-colors text-center ${
                      modoDuplaSena === '1_sorteio'
                        ? 'bg-emerald-700 text-white shadow-2xs font-semibold'
                        : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    1º Sorteio (6)
                  </button>
                  <button
                    type="button"
                    onClick={() => setModoDuplaSena('2_sorteio')}
                    className={`px-2 py-1 text-xs font-medium rounded-lg transition-colors text-center ${
                      modoDuplaSena === '2_sorteio'
                        ? 'bg-emerald-700 text-white shadow-2xs font-semibold'
                        : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    2º Sorteio (6)
                  </button>
                  <button
                    type="button"
                    onClick={() => setModoDuplaSena('unificados')}
                    className={`px-2 py-1 text-xs font-medium rounded-lg transition-colors text-center ${
                      modoDuplaSena === 'unificados'
                        ? 'bg-emerald-700 text-white shadow-2xs font-semibold'
                        : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    Unificados (2N)
                  </button>
                </div>
              </div>
            )}

            {/* Alternador de densidade se houver muitas categorias (ex: Lotofácil 16, Lotomania 21) */}
            {statParidade.length > 8 && (
              <div className="flex items-center justify-between text-[11px] text-slate-500 mb-2 px-0.5">
                <span>{statParidade.length} divisões de paridade possíveis</span>
                <button
                  type="button"
                  onClick={() => setMostrarApenasProvaveis(!mostrarApenasProvaveis)}
                  className="text-emerald-700 hover:text-emerald-800 font-semibold underline underline-offset-2"
                >
                  {mostrarApenasProvaveis ? `Ver todas (${statParidade.length})` : 'Filtrar prováveis (acima de 1%)'}
                </button>
              </div>
            )}

            <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1.5 custom-scrollbar">
              {statParidade
                .filter(p => (!mostrarApenasProvaveis ? true : p.percentualTeorico >= 1.0 || p.contagem > 0))
                .map((p, pIdx) => {
                  const maxPct = Math.max(...statParidade.map(x => Math.max(x.percentualObservado, x.percentualTeorico)), 20) * 1.05;
                  const larguraObs = Math.min(100, (p.percentualObservado / maxPct) * 100);
                  const larguraTeo = Math.min(100, (p.percentualTeorico / maxPct) * 100);

                  return (
                    <div key={`paridade-${p.pares}-${pIdx}`} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-700">{p.rotulo}</span>
                        <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
                          <span className="text-emerald-800 font-semibold">
                            {p.percentualObservado}% ({p.contagem}x)
                          </span>
                          <span className="text-slate-400">esperado: {p.percentualTeorico}%</span>
                        </div>
                      </div>
                      <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden relative">
                        <div
                          className="bg-emerald-700 h-full rounded-full transition-all duration-300"
                          style={{ width: `${larguraObs}%` }}
                        />
                        <div
                          className="absolute top-0 bottom-0 w-1 bg-amber-500 z-10"
                          style={{ left: `${larguraTeo}%` }}
                          title={`Esperado matemático: ${p.percentualTeorico}%`}
                        />
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-500 mt-4 pt-3 border-t border-slate-100">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-emerald-700 rounded-xs inline-block" /> O que aconteceu na prática
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-1 h-3 bg-amber-500 inline-block" /> O que a matemática previa
            </span>
          </div>
        </div>

        {/* Gráfico 2: Histograma das Somas das Dezenas */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Faixa de Soma dos Números</h3>
                <p className="text-xs text-slate-500">Média real: {statSoma.media} · Centro equilibrado: ~{statSoma.teoricaMedia}</p>
              </div>
              <span className="text-xs font-mono text-slate-500">
                Menor: {statSoma.minima} · Maior: {statSoma.maxima}
              </span>
            </div>

            <div className="space-y-3">
              {statSoma.histograma.map((h, hIdx) => {
                const maxPct = Math.max(...statSoma.histograma.map(x => Math.max(x.percentual, x.teoricoNormalPct)), 25) * 1.05;
                const barWidth = Math.min(100, (h.percentual / maxPct) * 100);
                const theoWidth = Math.min(100, (h.teoricoNormalPct / maxPct) * 100);

                return (
                  <div key={`histograma-${h.faixa}-${hIdx}`} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700 font-mono">Soma de {h.faixa}</span>
                      <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
                        <span className="text-slate-900 font-semibold">{h.percentual}% ({h.contagem}x)</span>
                        <span className="text-slate-400">esperado: {h.teoricoNormalPct}%</span>
                      </div>
                    </div>
                    <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden relative">
                      <div
                        className="bg-emerald-800 h-full rounded-full transition-all duration-300"
                        style={{ width: `${barWidth}%` }}
                      />
                      <div
                        className="absolute top-0 bottom-0 w-1 bg-amber-500 z-10"
                        style={{ left: `${theoWidth}%` }}
                        title={`Esperado pela curva normal: ${h.teoricoNormalPct}%`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-500 mt-5 pt-3 border-t border-slate-100">
            <span>Diferença comum entre maior e menor número: <strong className="font-mono text-slate-800">{statSoma.amplitudeMedia}</strong></span>
            <span>Espalhamento: <strong className="font-mono text-slate-800">±{statSoma.desvioPadrao}</strong></span>
          </div>
        </div>
      </div>

      {/* Seção 4: Concursos Recentes no Recorte Selecionado */}
      <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-2xs">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200/80 flex items-center justify-between gap-2 bg-slate-50/60 min-w-0">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-slate-900">Concursos Recentes no Recorte</h3>
            <span className="text-xs text-slate-500 block truncate">De {dataMaisAntiga} até {dataMaisRecente}</span>
          </div>
          <span className="text-xs text-slate-400 font-mono whitespace-nowrap shrink-0">6 mais recentes</span>
        </div>

        <div className="divide-y divide-slate-100">
          {concursos.slice(0, 6).map((c, cIdx) => (
            <div
              key={`recente-${c.numero}-${cIdx}`}
              onClick={() => onSelectConcurso && onSelectConcurso(c)}
              className="px-4 sm:px-5 py-3.5 flex flex-col gap-3 md:grid md:grid-cols-[minmax(145px,1fr)_auto_auto] md:items-center md:gap-4 lg:gap-6 hover:bg-slate-50/80 transition-all cursor-pointer group"
            >
              {/* Coluna Esquerda: Número, Status e Data */}
              <div className="min-w-0 flex flex-col gap-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-bold text-sm text-slate-900 font-mono tabular-nums group-hover:text-emerald-800 transition-colors">
                    #{c.numero}
                  </span>
                  {c.especial && (
                    <span className="text-[11px] bg-amber-100 text-amber-900 font-semibold px-2 py-0.5 rounded-md whitespace-nowrap">
                      {c.nomeEspecial || 'Especial'}
                    </span>
                  )}
                  {c.acumulado ? (
                    <span className="text-[11px] bg-emerald-100 text-emerald-900 font-medium px-2 py-0.5 rounded-md whitespace-nowrap">
                      Acumulou
                    </span>
                  ) : (
                    <span className="text-[11px] bg-blue-100 text-blue-900 font-medium px-2 py-0.5 rounded-md whitespace-nowrap">
                      {c.ganhadoresSena} Ganhador(es)
                    </span>
                  )}
                </div>
                <span className="text-xs text-slate-500 font-mono tabular-nums">
                  {c.data}
                </span>
              </div>

              {/* Coluna Central-Direita: Bolas das Dezenas sempre alinhadas à direita */}
              <div className="flex flex-col gap-1.5 items-end justify-self-end w-full md:w-auto">
                <div className="flex flex-wrap items-center justify-end gap-1.5 max-w-full md:max-w-[300px] lg:max-w-[380px]">
                  {c.dezenas.map((num, nIdx) => (
                    <span
                      key={`recente-ball-${c.numero}-${nIdx}-${num}`}
                      className="w-7 h-7 lg:w-8 lg:h-8 rounded-full text-white font-mono font-bold text-[11px] lg:text-xs flex items-center justify-center lottery-ball shrink-0 tabular-nums"
                      style={{ backgroundColor: config.corTema.primaryHex }}
                    >
                      {String(num).padStart(2, '0')}
                    </span>
                  ))}
                </div>

                {/* Atributos Específicos da Modalidade */}
                {(c.timeCoracao || c.mesSorte || (c.trevos && c.trevos.length > 0)) && (
                  <div className="flex flex-wrap items-center justify-end gap-1.5 text-[10px] font-mono">
                    {c.timeCoracao && (
                      <span className="px-2 py-0.5 rounded font-bold bg-amber-100 text-amber-900 border border-amber-300 whitespace-nowrap">
                        ⚽ {c.timeCoracao}
                      </span>
                    )}
                    {c.mesSorte && (
                      <span className="px-2 py-0.5 rounded font-bold bg-orange-100 text-orange-900 border border-orange-300 whitespace-nowrap">
                        📅 {c.mesSorte}
                      </span>
                    )}
                    {c.trevos && c.trevos.length > 0 && (
                      <span className="px-2 py-0.5 rounded font-bold bg-emerald-100 text-emerald-900 border border-emerald-300 whitespace-nowrap">
                        🍀 Trevos: {c.trevos.join(', ')}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Coluna Direita Fixa: Indicadores Numéricos Alinhados à Direita */}
              <div className="grid grid-cols-3 md:grid-cols-[44px_66px_88px_16px] lg:grid-cols-[50px_72px_100px_16px] items-center gap-2 lg:gap-3 text-right font-mono text-xs text-slate-600 tabular-nums shrink-0 pt-2 border-t border-slate-100 md:pt-0 md:border-t-0">
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-sans">Soma</span>
                  <span className="font-semibold text-slate-900">{c.soma}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-sans">Par/Ímp</span>
                  <span className="font-semibold text-slate-900 whitespace-nowrap">{c.pares}P / {c.impares}I</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-sans">Prêmio</span>
                  <span className="font-semibold text-emerald-800 whitespace-nowrap">
                    {c.acumulado
                      ? (c.premioEstimado ? `R$ ${(c.premioEstimado / 1e6).toFixed(1)}M` : 'Acumulado')
                      : `R$ ${(c.rateioSena / 1e6).toFixed(2)}M`}
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-slate-500 transition-colors hidden md:block justify-self-end" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
