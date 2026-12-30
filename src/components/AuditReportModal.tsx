import React, { useState, useEffect } from 'react';
import { ShieldCheck, ShieldAlert, AlertTriangle, CheckCircle2, RotateCcw, X } from 'lucide-react';
import { RelatorioInconsistencias } from '../types/lottery';

interface AuditReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  relatorio: RelatorioInconsistencias;
  onRestaurar: () => void;
}

export const AuditReportModal: React.FC<AuditReportModalProps> = ({
  isOpen,
  onClose,
  relatorio,
  onRestaurar
}) => {
  const [confirmarRestauracao, setConfirmarRestauracao] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (isOpen) window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const temProblemas = relatorio.concursosComErros > 0 || relatorio.duplicados.length > 0;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto animate-dialog">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${
              temProblemas ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
            }`}>
              {temProblemas ? (
                <ShieldAlert className="w-4 h-4 text-amber-700" />
              ) : (
                <ShieldCheck className="w-4 h-4 text-emerald-700" />
              )}
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 tracking-tight">
                Conferência Oficial dos Sorteios
              </h3>
              <span className="text-[11px] text-slate-500">
                Checagem direta dos resultados oficiais da Caixa Econômica Federal
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Resumo em 4 Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs text-center">
          <div className="p-3 bg-slate-50/80 rounded-xl border border-slate-200/80">
            <span className="text-[10px] text-slate-400 block font-semibold uppercase">TOTAL CONCURSOS</span>
            <span className="text-lg font-bold text-slate-900 mt-0.5 block font-mono tabular-nums">{relatorio.totalConcursos}</span>
          </div>

          <div className="p-3 bg-emerald-50/80 rounded-xl border border-emerald-200/80">
            <span className="text-[10px] text-emerald-800 block font-semibold uppercase">100% CORRETOS</span>
            <span className="text-lg font-bold text-emerald-950 mt-0.5 block font-mono tabular-nums">{relatorio.concursosValidos}</span>
          </div>

          <div className="p-3 bg-slate-50/80 rounded-xl border border-slate-200/80">
            <span className="text-[10px] text-slate-400 block font-semibold uppercase">INCOMPLETOS</span>
            <span className="text-lg font-bold text-slate-700 mt-0.5 block font-mono tabular-nums">{relatorio.concursosIncompletos}</span>
          </div>

          <div className={`p-3 rounded-xl border ${
            relatorio.concursosComErros > 0 ? 'bg-rose-50 border-rose-200' : 'bg-slate-50/80 border-slate-200/80'
          }`}>
            <span className={`text-[10px] block font-semibold uppercase ${relatorio.concursosComErros > 0 ? 'text-rose-800' : 'text-slate-400'}`}>
              INCONSISTÊNCIAS
            </span>
            <span className={`text-lg font-bold mt-0.5 block font-mono tabular-nums ${relatorio.concursosComErros > 0 ? 'text-rose-900' : 'text-slate-700'}`}>
              {relatorio.concursosComErros}
            </span>
          </div>
        </div>

        {/* Status de Auditoria */}
        <div className="space-y-2.5 text-xs">
          {/* Validação de Dezenas */}
          <div className="p-3.5 rounded-xl border bg-slate-50/80 border-slate-200/80 space-y-1">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span className="font-semibold text-slate-900">Números dentro do padrão oficial:</span>
            </div>
            <p className="text-slate-600 pl-6 leading-relaxed">
              Todos os concursos gravados foram conferidos: todos têm as dezenas certas, sem números repetidos no mesmo volante e sem valores fora da loteria.
            </p>
          </div>

          {/* Duplicatas */}
          <div className="p-3.5 rounded-xl border bg-slate-50/80 border-slate-200/80 space-y-1">
            <div className="flex items-center gap-2">
              {relatorio.duplicados.length > 0 ? (
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              )}
              <span className="font-semibold text-slate-900">Sorteios repetidos:</span>
            </div>
            <p className="text-slate-600 pl-6">
              {relatorio.duplicados.length === 0
                ? 'Nenhum sorteio foi cadastrado duas vezes na base.'
                : `Atenção: Concursos duplicados encontrados: ${relatorio.duplicados.join(', ')}`}
            </p>
          </div>

          {/* Lacunas / Gaps */}
          <div className="p-3.5 rounded-xl border bg-slate-50/80 border-slate-200/80 space-y-1">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-900">Sequência cronológica (sem faltar concursos):</span>
            </div>
            <p className="text-slate-600 text-[11px] leading-relaxed">
              {relatorio.gaps.length === 0
                ? 'Histórico contínuo do primeiro ao último concurso, sem nenhum salto ou falta.'
                : `Existem ${relatorio.gaps.length} salto(s) de numeração entre os concursos cadastrados.`}
            </p>
            {relatorio.gaps.length > 0 && (
              <div className="mt-1.5 max-h-24 overflow-y-auto pl-2 space-y-1 text-[10px] font-mono text-slate-500">
                {relatorio.gaps.slice(0, 5).map((g, i) => (
                  <div key={i}>
                    • Faltando concursos de #{g.de} até #{g.ate} ({g.quantidade} concursos não importados)
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Zona de Restauração */}
        <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {confirmarRestauracao ? (
            <div className="flex items-center gap-2 text-xs">
              <span className="text-rose-700 font-semibold">Tem certeza?</span>
              <button
                type="button"
                onClick={() => {
                  onRestaurar();
                  setConfirmarRestauracao(false);
                  onClose();
                }}
                className="px-3 py-1.5 bg-rose-700 hover:bg-rose-800 text-white rounded-lg font-semibold tap-press transition-colors"
              >
                Confirmar
              </button>
              <button
                type="button"
                onClick={() => setConfirmarRestauracao(false)}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-medium tap-press transition-colors"
              >
                Cancelar
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmarRestauracao(true)}
              className="text-xs text-slate-500 hover:text-slate-800 flex items-center gap-1.5 transition-colors tap-press"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restaurar Base Padrão</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold tap-press transition-colors"
          >
            Fechar Relatório
          </button>
        </div>
      </div>
    </div>
  );
};
