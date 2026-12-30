import React from 'react';
import { RefreshCw, CheckCircle2, X, Download } from 'lucide-react';
import { LOTERIAS_CONFIG } from '../data/lotteryConstants';
import { AtualizacaoLoteriaDisponivel } from '../services/dbService';
import { TipoLoteria } from '../types/lottery';

interface DailySyncBannerProps {
  pendentes: AtualizacaoLoteriaDisponivel[];
  loteriaPreferida: TipoLoteria;
  onChangeLoteriaPreferida: (loteria: TipoLoteria) => void;
  sincronizando: boolean;
  progressoTexto: string | null;
  mensagemSucesso: string | null;
  erroTexto: string | null;
  onSincronizarPreferida: () => void;
  onSincronizarTodas: () => void;
  onDispensarHoje: () => void;
}

export const DailySyncBanner: React.FC<DailySyncBannerProps> = ({
  pendentes,
  loteriaPreferida,
  onChangeLoteriaPreferida,
  sincronizando,
  progressoTexto,
  mensagemSucesso,
  erroTexto,
  onSincronizarPreferida,
  onSincronizarTodas,
  onDispensarHoje,
}) => {
  if (pendentes.length === 0 && !mensagemSucesso) {
    return null;
  }

  const tipos = Object.keys(LOTERIAS_CONFIG) as TipoLoteria[];
  const configPreferida = LOTERIAS_CONFIG[loteriaPreferida] || LOTERIAS_CONFIG.megasena;
  const pendentePreferida = pendentes.find(p => p.loteria === loteriaPreferida);

  // Estado de conclusão após sincronizar tudo
  if (pendentes.length === 0 && mensagemSucesso) {
    return (
      <section
        aria-live="polite"
        className="mb-5 rounded-2xl border border-emerald-200 bg-emerald-50/90 px-4 py-3.5 shadow-sm"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm font-medium text-emerald-950">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
            <span>{mensagemSucesso}</span>
          </div>
          <button
            type="button"
            onClick={onDispensarHoje}
            aria-label="Fechar aviso"
            className="rounded-lg p-1 text-emerald-700 hover:bg-emerald-100 transition-colors shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </section>
    );
  }

  const totalNovosConcursos = pendentes.reduce((acc, item) => acc + item.novosConcursos, 0);

  return (
    <section
      aria-label="Atualização diária de resultados oficiais"
      className="mb-5 rounded-2xl border border-slate-200 bg-white px-4 py-4 sm:px-5 shadow-sm"
    >
      <div className="flex flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between">
        {/* Texto principal e lista limpa de pendências */}
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-slate-900">
              <Download className="h-4 w-4 shrink-0 text-emerald-700" />
              <h2 className="text-sm font-bold tracking-tight">
                Novos resultados oficiais disponíveis hoje
              </h2>
            </div>

            <button
              type="button"
              onClick={onDispensarHoje}
              disabled={sincronizando}
              aria-label="Fechar aviso por hoje"
              className="lg:hidden rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors shrink-0 disabled:opacity-50"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <p className="text-xs text-slate-600 leading-relaxed tabular-nums">
            <span className="font-semibold text-slate-800">
              {totalNovosConcursos} {totalNovosConcursos === 1 ? 'novo concurso' : 'novos concursos'}
            </span>{' '}
            em{' '}
            {pendentes.map((item, idx) => (
              <React.Fragment key={item.loteria}>
                {idx > 0 && <span className="text-slate-400"> · </span>}
                <span className="font-medium text-slate-800">
                  {item.nome} #{item.ultimoRemoto}
                </span>{' '}
                <span className="text-slate-500">
                  ({item.novosConcursos === 1 ? '+1' : `+${item.novosConcursos}`})
                </span>
              </React.Fragment>
            ))}
          </p>

          {progressoTexto && (
            <p className="text-xs font-medium text-emerald-800 flex items-center gap-1.5 pt-0.5">
              <RefreshCw className="h-3.5 w-3.5 animate-spin shrink-0" />
              <span>{progressoTexto}</span>
            </p>
          )}

          {mensagemSucesso && !progressoTexto && (
            <p className="text-xs font-medium text-emerald-800 flex items-center gap-1.5 pt-0.5">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span>{mensagemSucesso}</span>
            </p>
          )}

          {erroTexto && (
            <p className="text-xs font-medium text-rose-700 pt-0.5">
              {erroTexto}
            </p>
          )}
        </div>

        {/* Controles: seleção da modalidade preferida + botões de sincronização */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 shrink-0">
          <label className="flex items-center gap-1.5 text-xs text-slate-600">
            <span className="whitespace-nowrap">Preferida:</span>
            <select
              value={loteriaPreferida}
              disabled={sincronizando}
              onChange={(e) => onChangeLoteriaPreferida(e.target.value as TipoLoteria)}
              aria-label="Selecionar modalidade preferida para sincronização"
              className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none disabled:opacity-60"
            >
              {tipos.map(lot => {
                const pend = pendentes.find(p => p.loteria === lot);
                return (
                  <option key={lot} value={lot}>
                    {LOTERIAS_CONFIG[lot].nome}
                    {pend ? ` (+${pend.novosConcursos})` : ' (em dia)'}
                  </option>
                );
              })}
            </select>
          </label>

          {pendentePreferida ? (
            <button
              type="button"
              onClick={onSincronizarPreferida}
              disabled={sincronizando}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${sincronizando ? 'animate-spin' : ''}`} />
              <span>
                Sincronizar {configPreferida.nome}
              </span>
            </button>
          ) : (
            <span className="text-xs font-medium text-emerald-800 whitespace-nowrap shrink-0 px-1">
              ✓ {configPreferida.nome} já em dia
            </span>
          )}

          {(pendentes.length > 1 || !pendentePreferida) && (
            <button
              type="button"
              onClick={onSincronizarTodas}
              disabled={sincronizando}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 ${
                !pendentePreferida
                  ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                  : 'border border-slate-300 bg-white hover:bg-slate-50 text-slate-800'
              }`}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${sincronizando ? 'animate-spin' : ''}`} />
              <span>Sincronizar Tudo ({pendentes.length})</span>
            </button>
          )}

          <button
            type="button"
            onClick={onDispensarHoje}
            disabled={sincronizando}
            className="hidden lg:inline-flex items-center rounded-xl px-2.5 py-2 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            Agora não
          </button>
        </div>
      </div>
    </section>
  );
};
