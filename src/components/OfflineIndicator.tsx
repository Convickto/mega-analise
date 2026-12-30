import React, { useState, useEffect } from 'react';
import { WifiOff, Database, CheckCircle, ChevronRight, X } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

interface OfflineIndicatorProps {
  totalConcursos: number;
  loteriaNome: string;
}

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({
  totalConcursos,
  loteriaNome
}) => {
  const isOnline = useOnlineStatus();
  const [minimizado, setMinimizado] = useState(false);
  const [mostrarVoltouOnline, setMostrarVoltouOnline] = useState(false);
  const [estavaOffline, setEstavaOffline] = useState(false);

  useEffect(() => {
    if (!isOnline) {
      setEstavaOffline(true);
      setMinimizado(false);
    } else if (estavaOffline) {
      // Notifica brevemente que a conexão retornou
      setMostrarVoltouOnline(true);
      const timer = setTimeout(() => {
        setMostrarVoltouOnline(false);
        setEstavaOffline(false);
      }, 4000);
      return () => clearTimeout(timer);
    }
  }, [isOnline, estavaOffline]);

  // Se a conexão retornou recentemente
  if (mostrarVoltouOnline) {
    return (
      <aside aria-label="Status de conectividade" className="fixed bottom-4 left-4 z-50 flex items-center gap-2.5 rounded-xl bg-emerald-600 text-white px-3.5 py-2 text-xs font-semibold shadow-xl border border-emerald-400/40 animate-slideUp">
        <CheckCircle className="w-4 h-4 shrink-0 text-emerald-200" />
        <span>Conexão restabelecida! Acesso à API liberado.</span>
      </aside>
    );
  }

  // Se está online normalmente, nada precisa ser exibido
  if (isOnline) {
    return null;
  }

  // Se minimizado pelo usuário
  if (minimizado) {
    return (
      <aside aria-label="Status de conectividade" className="fixed bottom-4 left-4 z-50">
        <button
          type="button"
          onClick={() => setMinimizado(false)}
          className="flex items-center gap-1.5 rounded-full bg-amber-600/95 text-white px-3 py-1.5 text-xs font-semibold shadow-lg hover:bg-amber-500 transition-all tap-press border border-amber-400/30"
          title="Clique para ver detalhes do modo offline"
        >
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>Offline</span>
          <ChevronRight className="w-3.5 h-3.5 text-amber-200" />
        </button>
      </aside>
    );
  }

  return (
    <aside aria-label="Status de conectividade" className="fixed bottom-4 left-4 right-4 sm:right-auto sm:max-w-md z-50 rounded-2xl bg-slate-900/95 backdrop-blur-md border border-amber-500/40 p-3.5 shadow-2xl text-white animate-slideUp">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0 mt-0.5">
            <WifiOff className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-xs text-amber-300 uppercase tracking-wider">
                Modo Offline Ativo
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
              Você está sem sinal de internet, mas todas as funções estatísticas continuam operantes com{' '}
              <strong className="text-white">{totalConcursos.toLocaleString('pt-BR')}</strong> concursos salvos na base persistente de {loteriaNome}.
            </p>
            <div className="flex items-center gap-2 mt-2 text-[11px] text-amber-200/90 font-mono">
              <Database className="w-3 h-3 text-amber-400 shrink-0" />
              <span>Armazenamento local persistente 100% ativo</span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setMinimizado(true)}
          className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          title="Minimizar aviso"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </aside>
  );
};
