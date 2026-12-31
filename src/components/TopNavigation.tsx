import React, { useState, useRef, useEffect } from 'react';
import {
  BarChart3,
  Database,
  Dice5,
  Grid,
  Layers,
  PieChart,
  SlidersHorizontal,
  Scale,
  RefreshCw,
  ChevronDown,
  Check,
  Heart
} from 'lucide-react';
import { TipoLoteria } from '../types/lottery';
import { LOTERIAS_CONFIG } from '../data/lotteryConstants';
import { PWAInstallButton } from './PWAInstallButton';
import brandIcon from '../assets/brand-icon.png';

export type TabId =
  | 'overview'
  | 'frequencies'
  | 'combinations'
  | 'distributions'
  | 'matrix'
  | 'conditional'
  | 'simulator'
  | 'database';

interface TopNavigationProps {
  activeTab?: TabId;
  onTabChange?: (tab: TabId) => void;
  totalConcursos?: number;
  loteriaAtual: TipoLoteria;
  onLoteriaChange: (loteria: TipoLoteria) => void;
  onOpenAudit?: () => void;
  onOpenMethodology?: () => void;
  onOpenApiSync: () => void;
  onOpenDonation?: () => void;
  onNavigateHome?: () => void;
  showTabs?: boolean;
}

export const TopNavigation: React.FC<TopNavigationProps> = ({
  activeTab = 'overview',
  onTabChange,
  loteriaAtual,
  onLoteriaChange,
  onOpenApiSync,
  onOpenDonation,
  onNavigateHome,
  showTabs = true,
}) => {
  const [menuLoteriaAberto, setMenuLoteriaAberto] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const tabsContainerRef = useRef<HTMLDivElement>(null);
  const config = LOTERIAS_CONFIG[loteriaAtual] || LOTERIAS_CONFIG.megasena;

  // Fechar dropdown ao clicar fora ou pressionar Escape
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setMenuLoteriaAberto(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuLoteriaAberto(false);
      }
    };

    if (menuLoteriaAberto) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuLoteriaAberto]);

  // Rolar suavemente para a aba ativa quando ela mudar no modo mobile/scroll
  useEffect(() => {
    if (tabsContainerRef.current) {
      const activeEl = tabsContainerRef.current.querySelector('[data-active="true"]') as HTMLElement | null;
      if (activeEl) {
        activeEl.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
      }
    }
  }, [activeTab]);

  const tabs: { id: TabId; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: 'Resumo dos Sorteios', icon: <BarChart3 className="w-4 h-4 shrink-0" /> },
    { id: 'simulator', label: 'Gerador & Simulador de Ganhos', icon: <Dice5 className="w-4 h-4 shrink-0" /> },
    { id: 'frequencies', label: 'Números que Mais Saem', icon: <SlidersHorizontal className="w-4 h-4 shrink-0" /> },
    { id: 'combinations', label: 'Duplas e Triplas', icon: <Layers className="w-4 h-4 shrink-0" /> },
    { id: 'distributions', label: 'Pares, Ímpares e Somas', icon: <PieChart className="w-4 h-4 shrink-0" /> },
    { id: 'matrix', label: `Tabela de Saídas Juntas`, icon: <Grid className="w-4 h-4 shrink-0" /> },
    { id: 'conditional', label: 'Se Sair Um, Quem Vem Junto?', icon: <Scale className="w-4 h-4 shrink-0" /> },
    { id: 'database', label: 'Todos os Resultados', icon: <Database className="w-4 h-4 shrink-0" /> },
  ];

  return (
    <header className="sticky top-0 z-40 w-full max-w-full bg-slate-900/95 backdrop-blur-md border-b border-slate-800 text-white shadow-md">
      {/* Nível 1: Barra Principal (Brand, Seletor e Ações Globais) */}
      <div className="max-w-7xl mx-auto px-2.5 sm:px-4 lg:px-6 w-full">
        <div className="flex items-center justify-between h-14 sm:h-16 gap-1.5 sm:gap-3 min-w-0">
          
          {/* Zona 1: Brand & Seletor de Modalidade */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 flex-1 sm:flex-initial" ref={dropdownRef}>
            <button
              type="button"
              onClick={onNavigateHome}
              className="flex items-center gap-1.5 sm:gap-2 shrink-0 text-left hover:opacity-90 transition-opacity"
              title="Ir para a Tela Inicial / Todas as Loterias"
            >
              <img
                src={brandIcon}
                alt="Mega Sena Analytics"
                className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg shrink-0 object-cover shadow-xs ring-1 ring-amber-400/25"
              />
              <span className="text-xs sm:text-sm md:text-base font-bold tracking-tight text-white whitespace-nowrap">
                <span className="inline md:hidden">Loterias</span>
                <span className="hidden md:inline">Loterias Analytics</span>
              </span>
            </button>

            {/* Seletor Dropdown de Modalidades */}
            <div className="relative min-w-0">
              <button
                type="button"
                onClick={() => setMenuLoteriaAberto(!menuLoteriaAberto)}
                aria-expanded={menuLoteriaAberto}
                aria-label="Selecionar modalidade de loteria"
                className="flex items-center gap-1 sm:gap-1.5 px-2.5 py-1.5 min-h-[36px] text-xs font-semibold rounded-lg bg-slate-800/90 hover:bg-slate-800 border border-slate-700/80 text-slate-200 hover:text-white transition-all tap-press focus-visible:ring-1 focus-visible:ring-emerald-400 max-w-full"
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: config.corTema.primaryHex }}
                />
                <span className="font-semibold truncate max-w-[110px] sm:max-w-[160px] md:max-w-none">{config.nome}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-200 ${
                    menuLoteriaAberto ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {/* Popover de Modalidades */}
              {menuLoteriaAberto && (
                <div className="absolute left-0 top-full mt-1.5 w-60 sm:w-64 max-w-[calc(100vw-1.5rem)] bg-slate-900 border border-slate-700/90 rounded-xl shadow-2xl p-1.5 z-50 animate-dialog">
                  <div className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-400 border-b border-slate-800 mb-1">
                    Escolha a Loteria
                  </div>
                  <div className="max-h-72 overflow-y-auto space-y-0.5 custom-scrollbar">
                    {(Object.keys(LOTERIAS_CONFIG) as TipoLoteria[]).map(tipo => {
                      const item = LOTERIAS_CONFIG[tipo];
                      const ehAtiva = tipo === loteriaAtual;
                      return (
                        <button
                          key={tipo}
                          type="button"
                          onClick={() => {
                            onLoteriaChange(tipo);
                            setMenuLoteriaAberto(false);
                          }}
                          className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs transition-colors ${
                            ehAtiva
                              ? 'bg-slate-800 text-white font-semibold'
                              : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
                          }`}
                        >
                          <div className="flex items-center gap-2 truncate">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: item.corTema.primaryHex }}
                            />
                            <span className="truncate">{item.nome}</span>
                          </div>
                          {ehAtiva && <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 ml-1" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Zona 2: Ações Essenciais (Sem poluição técnica) */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {onOpenDonation && (
              <button
                type="button"
                onClick={onOpenDonation}
                className="flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] text-xs font-semibold text-rose-200 bg-rose-950/60 hover:bg-rose-900/80 border border-rose-800/70 rounded-lg transition-all tap-press shrink-0 whitespace-nowrap"
                title="Apoie o projeto com qualquer valor Pix"
                aria-label="Apoiar Projeto via Pix"
              >
                <Heart className="w-3.5 h-3.5 text-rose-400 fill-rose-400/40 shrink-0" />
                <span className="hidden sm:inline">Apoiar</span>
              </button>
            )}

            <PWAInstallButton variant="navbar" className="hidden sm:flex" />

            <button
              type="button"
              onClick={onOpenApiSync}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 min-h-[36px] text-xs font-semibold text-white rounded-lg transition-all tap-press shadow-xs hover:brightness-110 focus-visible:ring-2 focus-visible:ring-emerald-400 shrink-0 whitespace-nowrap"
              style={{ backgroundColor: config.corTema.primaryHex }}
              title="Atualizar resultados dos sorteios"
              aria-label="Atualizar resultados"
            >
              <RefreshCw className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Atualizar</span>
            </button>
          </div>
        </div>
      </div>

      {/* Nível 2: Faixa de Navegação por Abas (Segmented Tab Bar Dedicada quando ativa) */}
      {showTabs && onTabChange && (
        <div className="border-t border-slate-800/80 bg-slate-950/60 backdrop-blur-sm">
          <div className="max-w-7xl mx-auto px-3 sm:px-6">
            <nav
              ref={tabsContainerRef}
              aria-label="Abas de análise da aplicação"
              className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto py-1.5 scrollbar-none min-w-0"
            >
              {tabs.map(tab => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    data-active={isActive ? 'true' : 'false'}
                    onClick={() => onTabChange(tab.id)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap transition-all duration-150 shrink-0 tap-press ${
                      isActive
                        ? 'text-white shadow-xs font-bold'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                    }`}
                    style={isActive ? { backgroundColor: config.corTema.primaryHex } : undefined}
                  >
                    {tab.icon}
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      )}
    </header>
  );
};
