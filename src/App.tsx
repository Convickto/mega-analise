import React, { useState, useMemo, useEffect, Suspense, lazy } from 'react';
import { MotionConfig } from 'motion/react';
import { Concurso, FiltrosConcurso, RelatorioInconsistencias, TipoLoteria } from './types/lottery';
import { AtualizacaoLoteriaDisponivel, DbService } from './services/dbService';
import { MathEngine } from './services/mathEngine';
import { UserBetsService } from './services/userBetsService';
import { garantirImportacaoLoteViradaFamilia2027 } from './data/importedViradaBets';
import { MuralDoacoesService } from './services/muralDoacoesService';
import { validarConexaoFirestore } from './services/firebaseConfig';
import { LOTERIAS_CONFIG } from './data/lotteryConstants';
import { TopNavigation, TabId } from './components/TopNavigation';
import { FilterBar } from './components/FilterBar';
import { MainNavBar, MainScreenId } from './components/BottomNavBar';
import { HomeDashboardView } from './components/HomeDashboardView';
import { ModalityHubView } from './components/ModalityHubView';
import { ResultsAndCheckerView } from './components/ResultsAndCheckerView';
import { MyBetsView } from './components/MyBetsView';
import { BetGeneratorAndBacktest } from './components/BetGeneratorAndBacktest';
import { AnalyticsAndProLabView } from './components/AnalyticsAndProLabView';
import { MethodologyModal } from './components/MethodologyModal';
import { AuditReportModal } from './components/AuditReportModal';
import { ApiSyncModal } from './components/ApiSyncModal';
import { DonationModal } from './components/DonationModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { DailySyncBanner } from './components/DailySyncBanner';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { useSeoMetadata } from './hooks/useSeoMetadata';

const TELAS_VALIDAS: ReadonlySet<string> = new Set([
  'landing',
  'home',
  'modality',
  'results',
  'mybets',
  'generator',
  'analytics',
]);

function lerEstadoInicialDaUrl(): {
  tela: MainScreenId | 'landing';
  loteria: TipoLoteria;
} {
  if (typeof window === 'undefined') {
    return { tela: 'home', loteria: 'megasena' };
  }
  const params = new URLSearchParams(window.location.search);
  const lotParam = params.get('loteria');
  const telaParam = params.get('tela');

  const loteria: TipoLoteria =
    lotParam && lotParam in LOTERIAS_CONFIG ? (lotParam as TipoLoteria) : 'megasena';

  const tela: MainScreenId | 'landing' =
    telaParam && TELAS_VALIDAS.has(telaParam)
      ? (telaParam as MainScreenId | 'landing')
      : lotParam && lotParam in LOTERIAS_CONFIG
        ? 'modality'
        : 'home';

  return { tela, loteria };
}

const Carousel3DShowcase = lazy(() =>
  import('./components/Carousel3DShowcase').then(m => ({ default: m.Carousel3DShowcase }))
);

export default function App() {
  const estadoInicialUrl = useMemo(() => lerEstadoInicialDaUrl(), []);

  // Navegação Principal: Entrada na Experiência de Descoberta ('landing') + 6 Telas da Plataforma
  const [currentScreen, setCurrentScreen] = useState<MainScreenId | 'landing'>(estadoInicialUrl.tela);
  const [activeLegacyTab, setActiveLegacyTab] = useState<TabId>('overview');
  const [loteriaAtual, setLoteriaAtual] = useState<TipoLoteria>(estadoInicialUrl.loteria);
  const [concursos, setConcursos] = useState<Concurso[]>(() => DbService.getConcursos(estadoInicialUrl.loteria));
  const [filtros, setFiltros] = useState<FiltrosConcurso>({
    dezenasObrigatorias: [],
    dezenasExcluidas: []
  });

  // Quantidade de Apostas Salvas pelo Usuário (para badge do BottomNavBar)
  const [totalApostasSalvas, setTotalApostasSalvas] = useState<number>(() => UserBetsService.listarApostas().length);

  // Modais Globais
  const [modalMetodologiaAberta, setModalMetodologiaAberta] = useState(false);
  const [modalAuditoriaAberta, setModalAuditoriaAberta] = useState(false);
  const [modalApiSyncAberta, setModalApiSyncAberta] = useState(false);
  const [modalDonationAberta, setModalDonationAberta] = useState(false);
  const [relatorioAuditoria, setRelatorioAuditoria] = useState<RelatorioInconsistencias>(() =>
    DbService.auditarIntegridade(estadoInicialUrl.loteria)
  );

  // Verificação e Sincronização Diária (1ª entrada do dia)
  const isOnline = useOnlineStatus();
  const [dbRevision, setDbRevision] = useState(0);
  const [pendentesSyncDia, setPendentesSyncDia] = useState<AtualizacaoLoteriaDisponivel[]>([]);
  const [loteriaPreferida, setLoteriaPreferida] = useState<TipoLoteria>(() => DbService.getLoteriaPreferida());
  const [bannerDispensadoHoje, setBannerDispensadoHoje] = useState<boolean>(() =>
    DbService.isBannerDiarioDispensadoHoje()
  );
  const [sincronizandoDia, setSincronizandoDia] = useState(false);
  const [progressoSyncDia, setProgressoSyncDia] = useState<string | null>(null);
  const [mensagemSucessoSyncDia, setMensagemSucessoSyncDia] = useState<string | null>(null);
  const [erroSyncDia, setErroSyncDia] = useState<string | null>(null);

  const config = LOTERIAS_CONFIG[loteriaAtual] || LOTERIAS_CONFIG.megasena;

  // SEO dinâmico (Title, Meta Description, OpenGraph, Twitter e Canonical)
  useSeoMetadata(currentScreen, loteriaAtual, concursos.length);

  // Sincronização limpa de parâmetros na URL para compartilhamento e deep links indexáveis
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const isRootHome = currentScreen === 'home' && loteriaAtual === 'megasena';
    const nextSearch = isRootHome ? '' : `?loteria=${loteriaAtual}&tela=${currentScreen}`;
    if (window.location.search !== nextSearch) {
      const nextUrl = `${window.location.pathname}${nextSearch}${window.location.hash}`;
      window.history.replaceState(null, '', nextUrl);
    }
  }, [currentScreen, loteriaAtual]);

  // Ouvinte reativo para apostas do usuário e inicialização do Firestore
  useEffect(() => {
    // Inicializar sincronização do Mural da Sorte com o Cloud Firestore
    MuralDoacoesService.inicializarSincronizacaoFirestore();
    validarConexaoFirestore().catch(() => {});

    const unsubscribe = UserBetsService.addChangeListener(() => {
      setTotalApostasSalvas(UserBetsService.listarApostas().length);
    });
    // Importa uma única vez o lote conferido do Bolão da Família sem apagar apostas existentes
    garantirImportacaoLoteViradaFamilia2027();
    setTotalApostasSalvas(UserBetsService.listarApostas().length);
    return () => unsubscribe();
  }, []);

  // Verificação automática na primeira entrada do dia quando online
  useEffect(() => {
    if (!isOnline) return;
    let cancelado = false;

    DbService.verificarNovosResultadosDiarios()
      .then(res => {
        if (!cancelado) {
          setPendentesSyncDia(res.pendentes);
        }
      })
      .catch(() => {
        // Silencioso em erro de rede transitório; usuário ainda pode sincronizar manualmente
      });

    return () => {
      cancelado = true;
    };
  }, [isOnline]);

  // Neutralização de badges e propagandas flutuantes injetadas por provedores (Netlify Badge, etc.)
  useEffect(() => {
    const ocultarBadgesExternos = () => {
      const seletores = [
        '#netlify-badge',
        '.netlify-badge',
        '[id*="netlify-badge"]',
        '[class*="netlify-badge"]',
        'iframe[src*="netlify"]',
        'div[data-netlify-deploy-id]',
      ];
      seletores.forEach(sel => {
        document.querySelectorAll(sel).forEach(el => {
          (el as HTMLElement).style.setProperty('display', 'none', 'important');
          (el as HTMLElement).style.setProperty('visibility', 'hidden', 'important');
          (el as HTMLElement).style.setProperty('z-index', '-99999', 'important');
        });
      });

      // Busca qualquer link com 'netlify.com' flutuando na tela
      document.querySelectorAll('a[href*="netlify.com"]').forEach(a => {
        const parent = a.closest('div');
        if (parent && parent !== document.body && !parent.id.includes('root')) {
          parent.style.setProperty('display', 'none', 'important');
          parent.style.setProperty('z-index', '-99999', 'important');
        } else {
          (a as HTMLElement).style.setProperty('display', 'none', 'important');
        }
      });
    };

    ocultarBadgesExternos();
    const interval = setInterval(ocultarBadgesExternos, 1000);
    const observer = new MutationObserver(ocultarBadgesExternos);
    observer.observe(document.body, { childList: true, subtree: true });

    return () => {
      clearInterval(interval);
      observer.disconnect();
    };
  }, []);

  // Carregar dados completos do IndexedDB na inicialização e na troca de modalidade
  useEffect(() => {
    let cancelado = false;
    DbService.carregarLoteriaAsync(loteriaAtual).then(dados => {
      if (!cancelado && dados) {
        setConcursos(dados);
        setRelatorioAuditoria(DbService.auditarIntegridade(loteriaAtual));
      }
    });

    const unsubscribe = DbService.addChangeListener(() => {
      if (!cancelado) {
        const atualizados = DbService.getConcursos(loteriaAtual);
        setConcursos(atualizados);
        setRelatorioAuditoria(DbService.auditarIntegridade(loteriaAtual));
        setDbRevision(rev => rev + 1);
        setPendentesSyncDia(DbService.calcularPendentesDeHojeCached());
      }
    });

    return () => {
      cancelado = true;
      unsubscribe();
    };
  }, [loteriaAtual]);

  // Troca de Loteria (Mega-Sena, Lotofácil, Quina, Timemania, etc.)
  const handleTrocarLoteria = (novaLoteria: TipoLoteria) => {
    setLoteriaAtual(novaLoteria);
    const dados = DbService.getConcursos(novaLoteria);
    setConcursos(dados);
    setRelatorioAuditoria(DbService.auditarIntegridade(novaLoteria));
    setFiltros({
      dezenasObrigatorias: [],
      dezenasExcluidas: []
    });
    DbService.carregarLoteriaAsync(novaLoteria).then(dadosCompletos => {
      setConcursos(dadosCompletos);
      setRelatorioAuditoria(DbService.auditarIntegridade(novaLoteria));
    });
  };

  // Atualizar auditoria quando concursos mudam
  const recarregarBase = () => {
    const atualizados = DbService.getConcursos(loteriaAtual);
    setConcursos(atualizados);
    setRelatorioAuditoria(DbService.auditarIntegridade(loteriaAtual));
  };

  const restaurarPadrao = () => {
    const padrao = DbService.restaurarBasePadrao(loteriaAtual);
    setConcursos(padrao);
    setRelatorioAuditoria(DbService.auditarIntegridade(loteriaAtual));
  };

  // Anos disponíveis na modalidade ativa
  const anosDisponiveis = useMemo(() => {
    const anos = new Set<number>();
    for (const c of concursos) {
      if (c.data) {
        const ano = parseInt(c.data.substring(0, 4), 10);
        if (!isNaN(ano) && ano > 1990) anos.add(ano);
      }
    }
    return Array.from(anos).sort((a, b) => b - a);
  }, [concursos]);

  // Aplicação dos Filtros Compostos
  const concursosFiltrados = useMemo(() => {
    let lista = [...concursos];

    // Recorte de últimos N concursos
    if (filtros.ultimosN && filtros.ultimosN > 0) {
      lista = lista.slice(0, filtros.ultimosN);
    }

    // Ano específico
    if (filtros.ano) {
      lista = lista.filter(c => c.data.startsWith(String(filtros.ano)));
    }

    // Intervalo de Datas
    if (filtros.dataInicio) {
      lista = lista.filter(c => c.data >= filtros.dataInicio!);
    }
    if (filtros.dataFim) {
      lista = lista.filter(c => c.data <= filtros.dataFim!);
    }

    // Especiais (ex: Mega da Virada, Lotofácil da Independência, Quina de São João)
    if (filtros.apenasEspeciais) {
      lista = lista.filter(c => c.especial);
    }

    // Acumulados / Premiados
    if (filtros.apenasAcumulados) {
      lista = lista.filter(c => c.acumulado);
    } else if (filtros.apenasPremiados) {
      lista = lista.filter(c => !c.acumulado && c.ganhadoresSena > 0);
    }

    // Prêmio mínimo da Sena / faixa principal
    if (filtros.premioSenaMin) {
      lista = lista.filter(c => (c.premioEstimado || c.rateioSena) >= filtros.premioSenaMin!);
    }

    // Paridade exata
    if (filtros.paresExatos !== undefined) {
      lista = lista.filter(c => c.pares === filtros.paresExatos);
    }

    // Faixa de Soma
    if (filtros.somaMin !== undefined) {
      lista = lista.filter(c => c.soma >= filtros.somaMin!);
    }
    if (filtros.somaMax !== undefined) {
      lista = lista.filter(c => c.soma <= filtros.somaMax!);
    }

    // Dezenas Obrigatórias
    if (filtros.dezenasObrigatorias.length > 0) {
      lista = lista.filter(c =>
        filtros.dezenasObrigatorias.every(d => c.dezenas.includes(d))
      );
    }

    // Dezenas Excluídas
    if (filtros.dezenasExcluidas.length > 0) {
      lista = lista.filter(c =>
        !filtros.dezenasExcluidas.some(d => c.dezenas.includes(d))
      );
    }

    return lista;
  }, [concursos, filtros]);

  // Estatísticas das Dezenas calculadas sobre os concursos filtrados de acordo com a modalidade
  const estatisticasDezenas = useMemo(() => {
    return MathEngine.calcularEstatisticasDezenas(concursosFiltrados, config.totalNumeros, config.dezenasSorteadas);
  }, [concursosFiltrados, config.totalNumeros, config.dezenasSorteadas]);

  const handleEntrarPlataforma = (destino: MainScreenId = 'home', loteria?: TipoLoteria) => {
    if (loteria && loteria !== loteriaAtual) {
      handleTrocarLoteria(loteria);
    }
    setCurrentScreen(destino);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleChangeLoteriaPreferida = (novaPreferida: TipoLoteria) => {
    setLoteriaPreferida(novaPreferida);
    DbService.setLoteriaPreferida(novaPreferida);
    setErroSyncDia(null);
  };

  const handleSincronizarPreferida = async () => {
    setSincronizandoDia(true);
    setErroSyncDia(null);
    setMensagemSucessoSyncDia(null);
    const nome = LOTERIAS_CONFIG[loteriaPreferida].nome;
    setProgressoSyncDia(`Sincronizando ${nome}...`);

    try {
      const res = await DbService.sincronizarNovosConcursosViaApi(loteriaPreferida, (msg) => {
        setProgressoSyncDia(msg);
      });
      const restantes = DbService.calcularPendentesDeHojeCached();
      setPendentesSyncDia(restantes);
      setProgressoSyncDia(null);
      setMensagemSucessoSyncDia(
        `${nome} atualizada até o concurso #${res.ultimoNumero}.`
      );
      if (restantes.length === 0) {
        setTimeout(() => {
          setMensagemSucessoSyncDia(null);
        }, 4000);
      }
    } catch (err: any) {
      setProgressoSyncDia(null);
      setErroSyncDia(err?.message || `Não foi possível sincronizar ${nome}. Tente novamente.`);
    } finally {
      setSincronizandoDia(false);
    }
  };

  const handleSincronizarTodasDia = async () => {
    if (pendentesSyncDia.length === 0) return;
    setSincronizandoDia(true);
    setErroSyncDia(null);
    setMensagemSucessoSyncDia(null);

    const loteriasAlvo = pendentesSyncDia.map(p => p.loteria);
    setProgressoSyncDia(`Sincronizando ${loteriasAlvo.length} modalidades...`);

    try {
      const { atualizadas, falhas } = await DbService.sincronizarPendentesViaApi(
        loteriasAlvo,
        (_lot, msg) => {
          setProgressoSyncDia(msg);
        }
      );
      const restantes = DbService.calcularPendentesDeHojeCached();
      setPendentesSyncDia(restantes);
      setProgressoSyncDia(null);

      if (falhas.length > 0) {
        setErroSyncDia(
          `Atualizadas ${atualizadas.length} modalidade(s); ${falhas.length} falharam por instabilidade de rede.`
        );
      } else {
        setMensagemSucessoSyncDia(
          `Todas as ${atualizadas.length} modalidades foram atualizadas com sucesso.`
        );
        setTimeout(() => {
          setMensagemSucessoSyncDia(null);
        }, 4000);
      }
    } catch (err: any) {
      setProgressoSyncDia(null);
      setErroSyncDia(err?.message || 'Erro ao sincronizar as modalidades pendentes.');
    } finally {
      setSincronizandoDia(false);
    }
  };

  const handleDispensarBannerHoje = () => {
    DbService.dispensarBannerDiarioHoje();
    setBannerDispensadoHoje(true);
    setMensagemSucessoSyncDia(null);
  };

  return (
    <MotionConfig reducedMotion="user">
      {currentScreen === 'landing' ? (
        <Suspense
          fallback={
            <div className="min-h-screen bg-slate-950 text-slate-200 flex items-center justify-center text-sm font-sans">
              Carregando apresentação...
            </div>
          }
        >
          <Carousel3DShowcase
            loteriaAtual={loteriaAtual}
            totalConcursos={concursos.length}
            onEntrarPlataforma={destino => handleEntrarPlataforma(destino || 'home')}
          />
        </Suspense>
      ) : (
        <div className="min-h-screen bg-slate-50 flex flex-col text-slate-900 font-sans overflow-x-hidden w-full">
          {/* Top Navigation Bar com Logo, Seletor, Apoiar Pix, e Sincronização */}
          <TopNavigation
            activeTab={activeLegacyTab}
            onTabChange={setActiveLegacyTab}
            totalConcursos={concursos.length}
            loteriaAtual={loteriaAtual}
            onLoteriaChange={handleTrocarLoteria}
            onOpenAudit={() => {
              setRelatorioAuditoria(DbService.auditarIntegridade(loteriaAtual));
              setModalAuditoriaAberta(true);
            }}
            onOpenMethodology={() => setModalMetodologiaAberta(true)}
            onOpenApiSync={() => setModalApiSyncAberta(true)}
            onOpenDonation={() => setModalDonationAberta(true)}
            onNavigateHome={() => setCurrentScreen('home')}
            showTabs={false}
          />

          {/* Menu Principal de Navegação (Posicionado no Topo, abaixo do Cabeçalho) */}
          <MainNavBar
            currentScreen={currentScreen}
            onScreenChange={setCurrentScreen}
            totalApostasSalvas={totalApostasSalvas}
            loteriaNome={config.nome}
            corTemaHex={config.corTema.primaryHex}
          />

          {/* Barra de Filtros Contextuais Globais (Exibida apenas em Análises Avançadas) */}
          {currentScreen === 'analytics' && (
            <FilterBar
              filtros={filtros}
              onFiltrosChange={setFiltros}
              totalOriginal={concursos.length}
              totalFiltrado={concursosFiltrados.length}
              anosDisponiveis={anosDisponiveis}
              loteriaAtual={loteriaAtual}
            />
          )}

          {/* Conteúdo Principal Dinâmico por Tela da Nova Arquitetura */}
          <main className="flex-1 min-w-0 max-w-7xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-6 pb-24 md:pb-8">
            {!bannerDispensadoHoje && (pendentesSyncDia.length > 0 || mensagemSucessoSyncDia !== null) && (
              <DailySyncBanner
                pendentes={pendentesSyncDia}
                loteriaPreferida={loteriaPreferida}
                onChangeLoteriaPreferida={handleChangeLoteriaPreferida}
                sincronizando={sincronizandoDia}
                progressoTexto={progressoSyncDia}
                mensagemSucesso={mensagemSucessoSyncDia}
                erroTexto={erroSyncDia}
                onSincronizarPreferida={handleSincronizarPreferida}
                onSincronizarTodas={handleSincronizarTodasDia}
                onDispensarHoje={handleDispensarBannerHoje}
              />
            )}

            <div key={currentScreen} className="animate-screen-enter">
              {/* TELA 01 — HOME / DASHBOARD PRINCIPAL */}
              {currentScreen === 'home' && (
                <HomeDashboardView
                  onSelectLoteria={(loteria, destino) => {
                    handleTrocarLoteria(loteria);
                    setCurrentScreen(destino || 'modality');
                  }}
                  onOpenDonation={() => setModalDonationAberta(true)}
                  onOpenMethodology={() => setModalMetodologiaAberta(true)}
                  onOpenLanding={() => {
                    setCurrentScreen('landing');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  totalApostasSalvas={totalApostasSalvas}
                  dbRevision={dbRevision}
                />
              )}

          {/* TELA 02 — CENTRAL DA MODALIDADE (Casual + Laboratório Pro) */}
          {currentScreen === 'modality' && (
            <ModalityHubView
              loteriaAtual={loteriaAtual}
              onLoteriaChange={handleTrocarLoteria}
              concursos={concursosFiltrados}
              concursosTotais={concursos}
              estatisticasDezenas={estatisticasDezenas}
              onNavigateToGenerator={() => setCurrentScreen('generator')}
              onNavigateToChecker={() => setCurrentScreen('results')}
              onNavigateToAnalytics={() => setCurrentScreen('analytics')}
              onNavigateToLaboratorioPro={() => setCurrentScreen('analytics')}
              onOpenMethodology={() => setModalMetodologiaAberta(true)}
              onOpenApiSync={() => setModalApiSyncAberta(true)}
            />
          )}

          {/* TELA 03 — RESULTADOS E CONFERÊNCIA */}
          {currentScreen === 'results' && (
            <ResultsAndCheckerView
              concursos={concursos}
              loteriaAtual={loteriaAtual}
              onLoteriaChange={handleTrocarLoteria}
              onNavigateToMyBets={() => setCurrentScreen('mybets')}
            />
          )}

          {/* TELA 04 — MINHAS APOSTAS (Reais e Simuladas) */}
          {currentScreen === 'mybets' && (
            <MyBetsView
              loteriaAtual={loteriaAtual}
              onLoteriaChange={handleTrocarLoteria}
              onNavigateToGenerator={() => setCurrentScreen('generator')}
              onNavigateToChecker={() => setCurrentScreen('results')}
            />
          )}

          {/* TELA 07 — GERADOR DE APOSTAS & BOLÃO DA TURMA */}
          {currentScreen === 'generator' && (
            <BetGeneratorAndBacktest
              concursos={concursos}
              loteriaAtual={loteriaAtual}
              onLoteriaChange={handleTrocarLoteria}
              onNavigateToMyBets={() => setCurrentScreen('mybets')}
            />
          )}

          {/* TELA 05 & 06 — CENTRAL DE ANÁLISES & LABORATÓRIO PRO */}
          {currentScreen === 'analytics' && (
            <AnalyticsAndProLabView
              loteriaAtual={loteriaAtual}
              onLoteriaChange={handleTrocarLoteria}
              concursos={concursosFiltrados}
              concursosTotais={concursos}
              estatisticasDezenas={estatisticasDezenas}
              onOpenAudit={() => {
                setRelatorioAuditoria(DbService.auditarIntegridade(loteriaAtual));
                setModalAuditoriaAberta(true);
              }}
              onOpenMethodology={() => setModalMetodologiaAberta(true)}
              onOpenApiSync={() => setModalApiSyncAberta(true)}
              onAtualizarBase={recarregarBase}
            />
          )}
        </div>
      </main>

      {/* Rodapé Discreto & Rigor Científico com margem inferior para o bottom menu mobile */}
      <footer className="border-t border-slate-200/90 bg-white py-6 text-xs text-slate-500 mt-8 mb-16 md:mb-0">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 sm:gap-4">
            <div className="flex items-center gap-2">
              <span
                className="w-2.5 h-2.5 rounded-full inline-block shrink-0"
                style={{ backgroundColor: config.corTema.primaryHex }}
              />
              <span className="font-semibold text-slate-700">{config.nome} Analytics</span>
              <span>·</span>
              <span className="text-slate-400">Projeto Independente</span>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 text-[11px]">
              <button
                type="button"
                onClick={() => {
                  setCurrentScreen('landing');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="text-slate-600 hover:text-slate-900 transition-colors"
              >
                Início
              </button>
              <span>·</span>
              <button
                type="button"
                onClick={() => setCurrentScreen('home')}
                className="text-slate-600 hover:text-slate-900 transition-colors"
              >
                Todas as Loterias
              </button>
              <span>·</span>
              <button
                type="button"
                onClick={() => setModalDonationAberta(true)}
                className="text-rose-700 font-semibold hover:underline flex items-center gap-1"
              >
                <span>Apoiar Projeto Pix ☺️</span>
              </button>
              <span>·</span>
              <button
                type="button"
                onClick={() => setModalMetodologiaAberta(true)}
                className="text-slate-600 hover:text-slate-900 transition-colors"
              >
                Postulados & Metodologia
              </button>
              <span>·</span>
              <button
                type="button"
                onClick={() => {
                  setRelatorioAuditoria(DbService.auditarIntegridade(loteriaAtual));
                  setModalAuditoriaAberta(true);
                }}
                className="text-slate-600 hover:text-slate-900 transition-colors"
              >
                Auditoria da Base
              </button>
              <span>·</span>
              <button
                type="button"
                onClick={() => setModalApiSyncAberta(true)}
                className="text-emerald-800 font-semibold hover:underline"
              >
                Sincronizar API
              </button>
              <span>·</span>
              <span className="font-mono text-slate-400 tabular-nums">
                C({config.totalNumeros},{config.dezenasSorteadas}) = {config.espacoAmostral.toLocaleString('pt-BR')}
              </span>
            </div>
          </div>

          <div className="border-t border-slate-100 pt-3 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-500 text-center sm:text-left">
            <p>
              <strong className="text-slate-700 font-semibold">Aviso de Independência:</strong> Esta plataforma é um projeto independente e precisa do apoio dos usuários para se manter ativa. Não é filiada, vinculada, autorizada ou patrocinada de maneira alguma pela Caixa Econômica Federal.
            </p>
            <button
              type="button"
              onClick={() => setModalDonationAberta(true)}
              className="text-rose-700 font-semibold hover:underline whitespace-nowrap shrink-0"
            >
              Contribuir para manter o projeto ativo
            </button>
          </div>
        </div>
      </footer>

          {/* Indicador Flutuante de Modo Offline */}
          <OfflineIndicator
            totalConcursos={concursos.length}
            loteriaNome={config.nome}
          />
        </div>
      )}

      {/* Modal de Doações Pix ☺️ */}
      <DonationModal
        isOpen={modalDonationAberta}
        onClose={() => setModalDonationAberta(false)}
      />

      {/* Modais Globais de Informação e Auditoria */}
      <MethodologyModal
        isOpen={modalMetodologiaAberta}
        onClose={() => setModalMetodologiaAberta(false)}
      />

      <AuditReportModal
        isOpen={modalAuditoriaAberta}
        onClose={() => setModalAuditoriaAberta(false)}
        relatorio={relatorioAuditoria}
        onRestaurar={restaurarPadrao}
      />

      <ApiSyncModal
        isOpen={modalApiSyncAberta}
        onClose={() => setModalApiSyncAberta(false)}
        loteriaAtual={loteriaAtual}
        onLoteriaChange={handleTrocarLoteria}
        onSincronizacaoConcluida={recarregarBase}
      />
    </MotionConfig>
  );
}
