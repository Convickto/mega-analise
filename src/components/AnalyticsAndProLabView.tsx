import React, { useState } from 'react';
import { TipoLoteria, Concurso, DezenaEstatistica } from '../types/lottery';
import { LOTERIAS_CONFIG } from '../data/lotteryConstants';
import {
  BarChart3,
  Layers,
  Sparkles,
  Grid,
  Scale,
  Database,
  Filter,
  Sliders,
  Award,
  HelpCircle,
  ShieldCheck,
  RefreshCw
} from 'lucide-react';
import { NumberFrequencyView } from './NumberFrequencyView';
import { DistributionAnalysisView } from './DistributionAnalysisView';
import { CombinationsView } from './CombinationsView';
import { CooccurrenceMatrixView } from './CooccurrenceMatrixView';
import { ConditionalAnalysisView } from './ConditionalAnalysisView';
import { ContestsDatabaseView } from './ContestsDatabaseView';

export type SubAbaAnalise =
  | 'frequencies'   // Frequência das dezenas e atrasos
  | 'distributions' // Pares/ímpares, somas e quadrantes
  | 'combinations'  // Duplas e triplas mais frequentes
  | 'matrix'        // Matriz de coocorrência NxN
  | 'conditional'   // Comparativo de cenários (acumulados vs premiados)
  | 'database'      // Todos os resultados e manutenção
;

interface AnalyticsAndProLabViewProps {
  loteriaAtual: TipoLoteria;
  onLoteriaChange: (loteria: TipoLoteria) => void;
  concursos: Concurso[];
  concursosTotais: Concurso[];
  estatisticasDezenas: DezenaEstatistica[];
  onOpenAudit: () => void;
  onOpenMethodology: () => void;
  onOpenApiSync?: () => void;
  onAtualizarBase: () => void;
}

export const AnalyticsAndProLabView: React.FC<AnalyticsAndProLabViewProps> = ({
  loteriaAtual,
  onLoteriaChange,
  concursos,
  concursosTotais,
  estatisticasDezenas,
  onOpenAudit,
  onOpenMethodology,
  onOpenApiSync,
  onAtualizarBase,
}) => {
  const [subAba, setSubAba] = useState<SubAbaAnalise>('frequencies');
  const config = LOTERIAS_CONFIG[loteriaAtual] || LOTERIAS_CONFIG.megasena;

  const abas = [
    { id: 'frequencies' as SubAbaAnalise, label: 'Frequência & Atrasos', icon: BarChart3 },
    { id: 'distributions' as SubAbaAnalise, label: 'Pares, Ímpares & Somas', icon: Layers },
    { id: 'combinations' as SubAbaAnalise, label: 'Duplas & Triplas', icon: Sparkles },
    { id: 'matrix' as SubAbaAnalise, label: 'Matriz Coocorrência', icon: Grid },
    { id: 'conditional' as SubAbaAnalise, label: 'Comparativo Condicional', icon: Scale },
    { id: 'database' as SubAbaAnalise, label: 'Base de Resultados', icon: Database },
  ];

  return (
    <div className="space-y-6 pb-20">
      {/* Cabeçalho da Central de Análises & Laboratório Pro */}
      <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span
              className="w-3.5 h-3.5 rounded-full inline-block shadow-xs"
              style={{ backgroundColor: config.corTema.primaryHex }}
            />
            <h1 className="text-lg font-bold text-slate-900 tracking-tight">
              Central de Análises & Laboratório Pro · {config.nome}
            </h1>
            <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
              {concursos.length.toLocaleString('pt-BR')} concursos
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Ferramentas estatísticas profundas, distribuições matemáticas e investigação combinatória.
          </p>
        </div>

        {/* Ações de Cabeçalho */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={loteriaAtual}
            onChange={e => onLoteriaChange(e.target.value as TipoLoteria)}
            className="bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-800 focus:ring-2 focus:ring-emerald-500/30"
          >
            {Object.keys(LOTERIAS_CONFIG).map(k => (
              <option key={k} value={k}>
                {LOTERIAS_CONFIG[k as TipoLoteria].nome}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onOpenMethodology}
            className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors tap-press flex items-center gap-1.5 border border-slate-200/80"
          >
            <HelpCircle className="w-3.5 h-3.5 text-slate-500" />
            <span>Como Funciona</span>
          </button>

          <button
            type="button"
            onClick={onOpenAudit}
            className="px-3 py-1.5 text-xs font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 rounded-xl transition-colors tap-press flex items-center gap-1.5 border border-amber-200"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-amber-700" />
            <span>Conferir Dados</span>
          </button>
        </div>
      </div>

      {/* Menu Segmentado Horizontal de Ferramentas Analíticas */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-1.5 shadow-2xs overflow-x-auto scrollbar-none">
        <div className="flex items-center gap-1 min-w-max">
          {abas.map(a => {
            const Icon = a.icon;
            const ativa = subAba === a.id;
            return (
              <button
                key={a.id}
                type="button"
                onClick={() => setSubAba(a.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all tap-press flex items-center gap-2 whitespace-nowrap ${
                  ativa
                    ? 'bg-emerald-800 text-white shadow-xs font-bold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <Icon className={`w-4 h-4 ${ativa ? 'text-emerald-300' : 'text-slate-500'}`} />
                <span>{a.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Exibição da Ferramenta Selecionada */}
      <div>
        {subAba === 'frequencies' && (
          <NumberFrequencyView
            concursos={concursos}
            estatisticas={estatisticasDezenas}
            loteriaAtual={loteriaAtual}
            onSelectConcurso={() => setSubAba('database')}
          />
        )}

        {subAba === 'distributions' && (
          <DistributionAnalysisView
            concursos={concursos}
            loteriaAtual={loteriaAtual}
          />
        )}

        {subAba === 'combinations' && (
          <CombinationsView
            concursos={concursos}
            loteriaAtual={loteriaAtual}
            onSelectConcurso={() => setSubAba('database')}
          />
        )}

        {subAba === 'matrix' && (
          <CooccurrenceMatrixView
            concursos={concursos}
            loteriaAtual={loteriaAtual}
            onSelectDupla={() => setSubAba('combinations')}
          />
        )}

        {subAba === 'conditional' && (
          <ConditionalAnalysisView
            concursos={concursos}
            loteriaAtual={loteriaAtual}
          />
        )}

        {subAba === 'database' && (
          <ContestsDatabaseView
            concursos={concursosTotais}
            loteriaAtual={loteriaAtual}
            onAtualizarBase={onAtualizarBase}
            onOpenAudit={onOpenAudit}
            onOpenApiSync={onOpenApiSync}
          />
        )}
      </div>
    </div>
  );
};
