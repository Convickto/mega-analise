import React from 'react';
import { Home, Layers, CheckCircle2, Bookmark, Sparkles, BarChart3 } from 'lucide-react';

export type MainScreenId =
  | 'home'         // Tela 01: Home / Dashboard Multiloteria
  | 'modality'     // Tela 02: Central da Modalidade Atual
  | 'results'      // Tela 03: Resultados & Conferência
  | 'mybets'       // Tela 04: Minhas Apostas (Reais e Simuladas)
  | 'generator'    // Tela 07: Gerador de Apostas
  | 'analytics'    // Tela 05 & 06: Central de Análises e Laboratório Pro
;

interface MainNavBarProps {
  currentScreen: MainScreenId | 'landing';
  onScreenChange: (screen: MainScreenId | 'landing') => void;
  totalApostasSalvas?: number;
  loteriaNome: string;
  corTemaHex?: string;
}

/**
 * Função utilitária para encurtar nomes de loterias para caber perfeitamente
 * na barra inferior mobile de 6 colunas sem quebrar layout ou gerar rolagem.
 */
function obterLabelCurtoLoteria(nomeCompleto: string): string {
  if (!nomeCompleto) return 'Loteria';
  const limpo = nomeCompleto.trim().toLowerCase();
  if (limpo.includes('mega')) return 'Mega';
  if (limpo.includes('fácil') || limpo.includes('facil')) return 'Lotofácil';
  if (limpo.includes('quina')) return 'Quina';
  if (limpo.includes('time')) return 'Timemania';
  if (limpo.includes('sorte')) return 'Dia Sorte';
  if (limpo.includes('mania')) return 'Lotomania';
  if (limpo.includes('dupla')) return 'Dupla';
  if (limpo.includes('milionária') || limpo.includes('milionaria')) return '+Milionária';
  return nomeCompleto.split(' ')[0] || 'Loteria';
}

/**
 * Disparo seguro de vibração háptica tátil para sensação de aplicativo nativo (Android/iOS)
 */
function dispararFeedbackTátil() {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate(12);
    } catch {
      // Ignora caso permissão não concedida pelo navegador
    }
  }
}

/**
 * Componente Unificado de Navegação:
 * - Mobile (< md): Bottom Navigation Bar nativa de aplicativo, fixa no rodapé, sem rolagem, 100% ajustada à largura da tela e com safe-area.
 * - Desktop (>= md): Barra de navegação superior, elegante, fluida e ergonômica para mouse e telas grandes.
 */
export const MainNavBar: React.FC<MainNavBarProps> = ({
  currentScreen,
  onScreenChange,
  totalApostasSalvas = 0,
  loteriaNome,
  corTemaHex = '#0b5e34',
}) => {
  const labelCurto = obterLabelCurtoLoteria(loteriaNome);

  const handleMudarTela = (screenId: MainScreenId | 'landing') => {
    dispararFeedbackTátil();
    onScreenChange(screenId);
    // Rolagem suave ao topo ao transitar entre telas
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const tabs = [
    {
      id: 'home' as MainScreenId,
      shortLabel: 'Início',
      fullLabel: 'Início & Números',
      icon: Home,
      shortcut: '1',
    },
    {
      id: 'generator' as MainScreenId,
      shortLabel: 'Gerar',
      fullLabel: 'Gerar Jogos & Bolão',
      icon: Sparkles,
      shortcut: '2',
    },
    {
      id: 'results' as MainScreenId,
      shortLabel: 'Conferir',
      fullLabel: 'Conferir Resultados',
      icon: CheckCircle2,
      shortcut: '3',
    },
    {
      id: 'mybets' as MainScreenId,
      shortLabel: 'Apostas',
      fullLabel: 'Minhas Apostas',
      icon: Bookmark,
      badge: totalApostasSalvas > 0 ? totalApostasSalvas : undefined,
      shortcut: '4',
    },
    {
      id: 'modality' as MainScreenId,
      shortLabel: labelCurto,
      fullLabel: `Resumo ${loteriaNome || 'Loteria'}`,
      icon: Layers,
      shortcut: '5',
    },
    {
      id: 'analytics' as MainScreenId,
      shortLabel: 'Avançado',
      fullLabel: 'Análises Avançadas',
      icon: BarChart3,
      shortcut: '6',
    },
  ];

  return (
    <>
      {/* ============================================================== */}
      {/* 1. VERSÃO DESKTOP & TABLET (Telas >= 768px / md+)             */}
      {/* ============================================================== */}
      <nav
        aria-label="Navegação Principal Desktop"
        className="hidden md:block sticky top-14 sm:top-16 z-30 w-full bg-slate-900/95 backdrop-blur-md border-b border-slate-800 shadow-md text-white transition-all"
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-6 overflow-x-auto scrollbar-none">
          <div className="flex items-center justify-center gap-1 lg:gap-1.5 py-2">
            {tabs.map(tab => {
              const Icon = tab.icon;
              const isActive = currentScreen === tab.id;

              return (
                <button
                  key={tab.id}
                  type="button"
                  data-active={isActive ? 'true' : 'false'}
                  onClick={() => handleMudarTela(tab.id)}
                  className={`flex items-center gap-1.5 lg:gap-2 px-3 lg:px-4 py-2 min-h-[40px] text-xs font-semibold rounded-xl transition-all duration-150 relative tap-press whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'text-white shadow-md font-bold'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/80 font-medium'
                  }`}
                  style={
                    isActive
                      ? {
                          backgroundColor: corTemaHex,
                          boxShadow: `0 4px 14px -2px ${corTemaHex}80`,
                        }
                      : undefined
                  }
                >
                  <div className="relative flex items-center shrink-0">
                    <Icon
                      className={`w-4 h-4 transition-transform ${
                        isActive ? 'stroke-[2.4]' : 'stroke-[1.8]'
                      }`}
                    />
                    {tab.badge !== undefined && (
                      <span className="absolute -top-2 -right-2 bg-emerald-500 text-white text-[9px] font-extrabold px-1 rounded-full min-w-[15px] text-center shadow-xs tabular-nums">
                        {tab.badge > 99 ? '99+' : tab.badge}
                      </span>
                    )}
                  </div>
                  <span className="lg:hidden">{tab.shortLabel}</span>
                  <span className="hidden lg:inline">{tab.fullLabel}</span>
                </button>
              );
            })}
          </div>
        </div>
      </nav>

      {/* ============================================================== */}
      {/* 2. VERSÃO MOBILE (Telas < 768px / Celular Android e iOS)       */}
      {/* ============================================================== */}
      <nav
        aria-label="Barra de Navegação Móvel"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-slate-950/98 backdrop-blur-xl border-t border-slate-800/90 shadow-[0_-6px_25px_rgba(0,0,0,0.45)] text-white safe-area-pb select-none transition-transform"
      >
        <div className="w-full max-w-lg mx-auto">
          <div className="grid grid-cols-6 items-center px-1 py-1 gap-0.5">
            {tabs.map(tab => {
              const Icon = tab.icon;
              const isActive = currentScreen === tab.id;

              return (
                <button
                  key={tab.id}
                  type="button"
                  data-active={isActive ? 'true' : 'false'}
                  onClick={() => handleMudarTela(tab.id)}
                  className={`flex flex-col items-center justify-center min-h-[48px] py-1.5 px-0.5 rounded-xl transition-all duration-150 relative tap-press ${
                    isActive
                      ? 'text-white'
                      : 'text-slate-400 hover:text-slate-200 active:text-slate-100'
                  }`}
                  style={{
                    WebkitTapHighlightColor: 'transparent',
                  }}
                >
                  <div
                    className={`relative flex items-center justify-center w-10 h-7 rounded-xl transition-all duration-200 ${
                      isActive ? 'shadow-sm' : 'bg-transparent'
                    }`}
                    style={
                      isActive
                        ? {
                            backgroundColor: `${corTemaHex}35`,
                            color: '#ffffff',
                          }
                        : undefined
                    }
                  >
                    <Icon
                      className={`w-4 h-4 transition-transform duration-150 ${
                        isActive
                          ? 'stroke-[2.5] scale-110'
                          : 'stroke-[1.8] opacity-80'
                      }`}
                      style={isActive ? { color: '#ffffff' } : undefined}
                    />

                    {tab.badge !== undefined && (
                      <span className="absolute -top-1.5 -right-1 bg-emerald-500 text-white text-[9px] font-extrabold px-1.5 py-0.2 rounded-full min-w-[15px] h-[15px] flex items-center justify-center shadow-xs tabular-nums">
                        {tab.badge > 99 ? '99+' : tab.badge}
                      </span>
                    )}
                  </div>

                  <span
                    className={`text-[10px] tracking-tight leading-tight mt-0.5 whitespace-nowrap truncate max-w-full px-0.5 transition-colors ${
                      isActive
                        ? 'font-bold text-white'
                        : 'font-medium text-slate-400'
                    }`}
                  >
                    {tab.shortLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </nav>
    </>
  );
};

// Aliases para máxima compatibilidade no codebase
export const BottomNavBar = MainNavBar;
