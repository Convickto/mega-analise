import React, { useState } from 'react';
import { TipoLoteria, Concurso, DezenaEstatistica } from '../types/lottery';
import { LOTERIAS_CONFIG } from '../data/lotteryConstants';
import {
  Layers,
  Sparkles,
  CheckCircle2,
  BarChart3,
  FlaskConical,
  ArrowRight,
  TrendingUp,
  Award,
  Calendar,
  Eye,
  Copy,
  Check
} from 'lucide-react';
import { DashboardOverview } from './DashboardOverview';

interface ModalityHubViewProps {
  loteriaAtual: TipoLoteria;
  onLoteriaChange: (novaLoteria: TipoLoteria) => void;
  concursos: Concurso[];
  concursosTotais: Concurso[];
  estatisticasDezenas: DezenaEstatistica[];
  onNavigateToGenerator: () => void;
  onNavigateToChecker: () => void;
  onNavigateToAnalytics: () => void;
  onNavigateToLaboratorioPro: () => void;
  onOpenMethodology: () => void;
  onOpenApiSync?: () => void;
}

export const ModalityHubView: React.FC<ModalityHubViewProps> = ({
  loteriaAtual,
  onLoteriaChange,
  concursos,
  concursosTotais,
  estatisticasDezenas,
  onNavigateToGenerator,
  onNavigateToChecker,
  onNavigateToAnalytics,
  onNavigateToLaboratorioPro,
  onOpenMethodology,
  onOpenApiSync,
}) => {
  const [modoPerfil, setModoPerfil] = useState<'casual' | 'pro'>('casual');
  const [copiadoUltimo, setCopiadoUltimo] = useState(false);
  const config = LOTERIAS_CONFIG[loteriaAtual] || LOTERIAS_CONFIG.megasena;
  const ultimoConcurso = concursos[0];

  const handleCopiarUltimo = async () => {
    if (!ultimoConcurso) return;
    const txt = ultimoConcurso.dezenas.map(n => String(n).padStart(2, '0')).join(' - ');
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(txt);
      }
      setCopiadoUltimo(true);
      setTimeout(() => setCopiadoUltimo(false), 2000);
    } catch {
      // Silencioso
    }
  };

  // Métricas rápidas da modalidade
  const sortedByFreq = [...estatisticasDezenas].sort((a, b) => b.frequenciaAbsoluta - a.frequenciaAbsoluta);
  const maisFreq = sortedByFreq[0];
  const sortedByAtraso = [...estatisticasDezenas].sort((a, b) => b.atrasoAtual - a.atrasoAtual);
  const maisAtrasado = sortedByAtraso[0];

  const premioFormatado = ultimoConcurso
    ? ultimoConcurso.acumulado
      ? ultimoConcurso.premioEstimado
        ? `R$ ${(ultimoConcurso.premioEstimado / 1e6).toFixed(1)} Milhões`
        : 'Acumulado'
      : ultimoConcurso.rateioSena > 0
      ? `R$ ${(ultimoConcurso.rateioSena / 1e6).toFixed(2)} Milhões`
      : 'Premiado'
    : 'Aguardando Sorteio';

  return (
    <div className="space-y-6 pb-20">
      {/* Cabeçalho da Central com Troca Rápida e Perfil Casual / Pro */}
      <div className="bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-6 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span
            className="w-12 h-12 rounded-2xl flex items-center justify-center text-white font-bold text-lg shadow-md shrink-0"
            style={{ backgroundColor: config.corTema.primaryHex }}
          >
            {config.nome.substring(0, 2).toUpperCase()}
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-slate-900 tracking-tight">
                Central da {config.nome}
              </h1>
              <span className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                {concursos.length.toLocaleString('pt-BR')} concursos
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Aposta mínima de {config.minAposta} dezenas · R$ {config.precoBase.toFixed(2).replace('.', ',')} por aposta simples
            </p>
          </div>
        </div>

        {/* Alternador de Perfil Casual / Pro */}
        <div className="flex items-center gap-2 self-start md:self-center">
          <div className="flex items-center p-1 bg-slate-100 rounded-2xl text-xs font-semibold">
            <button
              type="button"
              onClick={() => setModoPerfil('casual')}
              className={`px-3 py-1.5 rounded-xl transition-all tap-press flex items-center gap-1.5 ${
                modoPerfil === 'casual'
                  ? 'bg-white text-slate-900 shadow-xs font-bold'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Modo Casual</span>
            </button>
            <button
              type="button"
              onClick={() => setModoPerfil('pro')}
              className={`px-3 py-1.5 rounded-xl transition-all tap-press flex items-center gap-1.5 ${
                modoPerfil === 'pro'
                  ? 'bg-slate-900 text-white shadow-xs font-bold'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <FlaskConical className="w-3.5 h-3.5 text-amber-400" />
              <span>Laboratório Pro</span>
            </button>
          </div>
        </div>
      </div>

      {/* MODO CASUAL (Padrão do Usuário) */}
      {modoPerfil === 'casual' ? (
        <div className="space-y-6">
          {/* Card Heroico do Último Concurso */}
          {ultimoConcurso && (
            <div className="bg-gradient-to-br from-slate-900 to-slate-950 text-white rounded-3xl p-6 sm:p-7 border border-slate-800 shadow-xl space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-800/80">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-md bg-slate-800 text-emerald-400 border border-slate-700">
                    ÚLTIMO SORTEIO OFICIAL
                  </span>
                  <span className="font-bold text-sm text-slate-200">
                    Concurso #{ultimoConcurso.numero}
                  </span>
                </div>
                <div className="flex items-center gap-3 text-xs text-slate-400">
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" />
                    {ultimoConcurso.data}
                  </span>
                  <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                    ultimoConcurso.acumulado ? 'bg-amber-500/20 text-amber-300' : 'bg-emerald-500/20 text-emerald-300'
                  }`}>
                    {ultimoConcurso.acumulado ? 'Acumulado!' : `${ultimoConcurso.ganhadoresSena} Ganhador(es)`}
                  </span>
                </div>
              </div>

              {/* Bolinhas das Dezenas */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-400 font-medium">Números Sorteados:</span>
                  <button
                    type="button"
                    onClick={handleCopiarUltimo}
                    className="text-xs font-semibold text-slate-300 hover:text-white inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800/80 hover:bg-slate-800 transition-colors"
                  >
                    {copiadoUltimo ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiadoUltimo ? 'Copiado!' : 'Copiar dezenas'}</span>
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {ultimoConcurso.dezenas.map((num, idx) => (
                    <span
                      key={`hub-ball-${num}-${idx}`}
                      className="w-10 sm:w-11 h-10 sm:h-11 rounded-full text-white font-mono font-bold text-sm flex items-center justify-center lottery-ball shadow-md"
                      style={{ backgroundColor: config.corTema.primaryHex }}
                    >
                      {String(num).padStart(2, '0')}
                    </span>
                  ))}
                </div>
              </div>

              {/* Premiação Estimada e Atalhos Imediatos */}
              <div className="pt-3 border-t border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="text-[11px] text-slate-400 block">Prêmio Principal:</span>
                  <span className="text-lg font-bold font-mono text-emerald-400">
                    {premioFormatado}
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={onNavigateToChecker}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-bold text-xs rounded-xl transition-all tap-press flex items-center gap-1.5 shadow-sm"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Conferir meu Bilhete</span>
                  </button>
                  <button
                    type="button"
                    onClick={onNavigateToGenerator}
                    className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs rounded-xl transition-all tap-press flex items-center gap-1.5 border border-slate-700"
                  >
                    <Sparkles className="w-4 h-4 text-amber-400" />
                    <span>Gerar Jogo de Ouro</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 3 Cartões de Ação Visualmente Ricos */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div
              onClick={onNavigateToGenerator}
              className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-2xs hover:border-amber-300 hover:shadow-md transition-all cursor-pointer tap-press group flex flex-col justify-between"
            >
              <div>
                <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
                  <Sparkles className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-bold text-slate-900 group-hover:text-amber-800 transition-colors">
                  Gerar Jogos & Bolão
                </h3>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Gere palpites prontos para copiar ou calcule o rateio da turma na {config.nome}.
                </p>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-amber-700">
                <span>Monte seus Jogos</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </div>
            </div>

            <div
              onClick={onNavigateToChecker}
              className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-2xs hover:border-emerald-300 hover:shadow-md transition-all cursor-pointer tap-press group flex flex-col justify-between"
            >
              <div>
                <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-bold text-slate-900 group-hover:text-emerald-800 transition-colors">
                  Conferir Bilhetes & Resultados
                </h3>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Marque seus números na tela e saiba se foi premiado. Veja ganhadores da Sena, Quina e Quadra.
                </p>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-emerald-700">
                <span>Verificar Acertos</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </div>
            </div>

            <div
              onClick={onNavigateToAnalytics}
              className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-2xs hover:border-purple-300 hover:shadow-md transition-all cursor-pointer tap-press group flex flex-col justify-between"
            >
              <div>
                <div className="w-10 h-10 rounded-2xl bg-purple-50 text-purple-700 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
                  <BarChart3 className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-bold text-slate-900 group-hover:text-purple-800 transition-colors">
                  Estatísticas Essenciais
                </h3>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Descubra as dezenas que mais saem, os números que estão demorando a aparecer e a divisão ideal entre pares e ímpares.
                </p>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-purple-700">
                <span>Explorar Números</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </div>
            </div>
          </div>

          {/* Destaques Rápidos da Sorte */}
          <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-2xs space-y-3">
            <h3 className="text-sm font-bold text-slate-900">
              Resumo Rápido da {config.nome}
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Mais Sorteado</span>
                <div className="flex items-center gap-2 mt-1">
                  <span
                    className="w-7 h-7 rounded-full text-white font-mono font-bold text-xs flex items-center justify-center lottery-ball"
                    style={{ backgroundColor: config.corTema.primaryHex }}
                  >
                    {maisFreq ? String(maisFreq.numero).padStart(2, '0') : '-'}
                  </span>
                  <span className="font-mono font-bold text-slate-800">
                    {maisFreq ? `${maisFreq.frequenciaAbsoluta}x` : '-'}
                  </span>
                </div>
              </div>

              <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Mais Dorminhoco</span>
                <div className="flex items-center gap-2 mt-1">
                  <span className="w-7 h-7 rounded-full bg-amber-600 text-white font-mono font-bold text-xs flex items-center justify-center lottery-ball">
                    {maisAtrasado ? String(maisAtrasado.numero).padStart(2, '0') : '-'}
                  </span>
                  <span className="font-mono font-bold text-slate-800">
                    {maisAtrasado ? `${maisAtrasado.atrasoAtual} sem sair` : '-'}
                  </span>
                </div>
              </div>

              <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Paridade Típica</span>
                <span className="font-bold text-slate-800 text-sm mt-1 block">
                  {Math.floor(config.dezenasSorteadas / 2)}P / {config.dezenasSorteadas - Math.floor(config.dezenasSorteadas / 2)}I
                </span>
                <span className="text-[10px] text-slate-400 block mt-0.5">mais frequente</span>
              </div>

              <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Chances Físicas</span>
                <span className="font-mono font-bold text-slate-800 text-xs mt-1 block">
                  1 em {(config.espacoAmostral / 1e6).toFixed(1)}M
                </span>
                <span className="text-[10px] text-slate-400 block mt-0.5">jogo simples</span>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* MODO ANALISTA PRO: Renders DashboardOverview com todas as análises profundas */
        <div className="space-y-4">
          <div className="bg-slate-900 text-white p-4 rounded-2xl flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FlaskConical className="w-5 h-5 text-amber-400" />
              <span className="text-xs font-bold">Laboratório Analítico Ativo</span>
            </div>
            <button
              type="button"
              onClick={onNavigateToLaboratorioPro}
              className="text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-1.5 rounded-xl border border-slate-700 font-semibold tap-press transition-colors"
            >
              Abrir Ferramentas Pro Completas
            </button>
          </div>

          <DashboardOverview
            concursos={concursos}
            concursosTotais={concursosTotais}
            estatisticasDezenas={estatisticasDezenas}
            loteriaAtual={loteriaAtual}
            onSelectDezena={() => onNavigateToAnalytics()}
            onSelectConcurso={() => onNavigateToChecker()}
            onOpenMethodology={onOpenMethodology}
            onOpenApiSync={onOpenApiSync}
          />
        </div>
      )}
    </div>
  );
};
