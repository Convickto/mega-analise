import React, { useEffect, useState, useCallback, useRef } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { TipoLoteria } from '../types/lottery';
import { LOTERIAS_CONFIG } from '../data/lotteryConstants';
import { MainScreenId } from './BottomNavBar';
import brandIcon from '../assets/brand-icon.png';

import imgGloboReal from '../assets/images/globo_real_sorteio_1794569811284.jpg';
import imgMultiModalidades from '../assets/images/multimodalidades_globo_esferas_1794569814690.jpg';
import imgGraficosCalha from '../assets/images/calha_graficos_analise_1794569811120.jpg';
import imgMatrizCoocorrencia from '../assets/images/matriz_coocorrencia_esferas_1794570283563.jpg';
import imgVolanteGerador from '../assets/images/volante_esferas_gerador_1794569813206.jpg';
import imgBacktestRoi from '../assets/images/backtest_roi_financas_1794570283089.jpg';
import imgConferidorTrilho from '../assets/images/conferidor_trilho_resultados_1794569813604.jpg';
import imgFiltrosMural from '../assets/images/filtros_mural_comunidade_1794570284944.jpg';
import imgSincronizacaoCofre from '../assets/images/sincronizacao_offline_cofre_1794570284589.jpg';
import imgEsperancaAmanhecer from '../assets/images/esperanca_amanhecer_sorte_1794569814541.jpg';

interface Carousel3DShowcaseProps {
  loteriaAtual: TipoLoteria;
  totalConcursos: number;
  onEntrarPlataforma: (destino?: MainScreenId) => void;
}

type AtmosferaCor = 'esmeralda' | 'petroleo' | 'dourado';

interface SlideItem {
  id: string;
  imagem: string;
  alt: string;
  destaque: string;
  titulo: string;
  subtitulo: string;
  atmosfera: AtmosferaCor;
  driftDirecao: { x: number; y: number };
}

const DURACAO_SLIDE_MS = 8500;
const CURVA_120HZ: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const Carousel3DShowcase: React.FC<Carousel3DShowcaseProps> = ({
  loteriaAtual,
  totalConcursos,
  onEntrarPlataforma,
}) => {
  const config = LOTERIAS_CONFIG[loteriaAtual] || LOTERIAS_CONFIG.megasena;
  const prefersReducedMotion = useReducedMotion();

  const slides: SlideItem[] = [
    {
      id: 'resultados',
      imagem: imgGloboReal,
      alt: 'Globo acrílico real de sorteio com esferas numeradas girando e dezenas 04, 13, 27, 31, 48 e 52 alinhadas em trilho metálico',
      destaque: '01 · CONFERÊNCIA & RESULTADOS OFICIAIS',
      titulo: 'Resultados Oficiais e Volante Conferidor',
      subtitulo: `Consulte ${totalConcursos.toLocaleString('pt-BR')} concursos da ${config.nome}, rateios por faixa de prêmio e confira seus números direto no volante digital.`,
      atmosfera: 'esmeralda',
      driftDirecao: { x: -10, y: -5 },
    },
    {
      id: 'modalidades',
      imagem: imgMultiModalidades,
      alt: 'Trilhos metálicos escalonados com esferas coloridas numeradas de diferentes modalidades diante de globo giratório iluminado',
      destaque: '02 · 8 LOTERIAS DA CAIXA INTEGRADAS',
      titulo: 'Mega-Sena, Lotofácil, Quina, +Milionária e Mais 4',
      subtitulo: 'Suporte completo a Timemania, Dia de Sorte, Lotomania e Dupla Sena com 2º sorteio, trevos e tabelas oficiais de premiação.',
      atmosfera: 'petroleo',
      driftDirecao: { x: 9, y: -5 },
    },
    {
      id: 'frequencias',
      imagem: imgGraficosCalha,
      alt: 'Esferas numeradas 05, 10, 23, 37, 42 e 53 sobre trilho de aço com colunas estatísticas em vidro esmeralda e curva dourada',
      destaque: '03 · FREQUÊNCIA, ATRASOS & QUI-QUADRADO',
      titulo: 'Estatísticas Claras Para Entender Cada Dezena',
      subtitulo: 'Acompanhe números mais sorteados, atrasos atuais, paridade hipergeométrica e faixas de soma no Laboratório Pro.',
      atmosfera: 'esmeralda',
      driftDirecao: { x: -8, y: 6 },
    },
    {
      id: 'coocorrencia',
      imagem: imgMatrizCoocorrencia,
      alt: 'Pares de esferas numeradas sobre matriz em vidro escuro e esmeralda com globo transparente ao fundo',
      destaque: '04 · DUPLAS, TRIPLAS & MATRIZ N×N',
      titulo: 'Descubra Quais Dezenas Costumam Sair Juntas',
      subtitulo: 'Consulte a matriz de coocorrência completa, ranking de duplas e triplas históricas e comparativos entre acumulados e premiados.',
      atmosfera: 'petroleo',
      driftDirecao: { x: 8, y: 5 },
    },
    {
      id: 'gerador',
      imagem: imgVolanteGerador,
      alt: 'Esferas numeradas 06, 14, 22, 35, 44 e 58 ao lado de grade numérica de volante e caneta tinteiro sobre mesa escura',
      destaque: '05 · GERADOR CIENTÍFICO & PADRÕES DE OURO',
      titulo: 'Crie Jogos Inéditos Com Equilíbrio Matemático',
      subtitulo: 'Aplique paridade modal, divisão entre baixas e altas, dezenas fixas ou bloqueadas e evite repetir combinações já sorteadas.',
      atmosfera: 'dourado',
      driftDirecao: { x: -9, y: -4 },
    },
    {
      id: 'backtest',
      imagem: imgBacktestRoi,
      alt: 'Esferas esmeralda numeradas 08, 16, 29, 33, 47 e 59 em trilho metálico ao lado de moedas de ouro e barras ascendentes',
      destaque: '06 · BACKTEST HISTÓRICO & SIMULAÇÃO DE ROI',
      titulo: 'Teste Seus Palpites Contra Todo o Histórico',
      subtitulo: 'Veja quanto custa apostar de 6 a 20 dezenas na tabela da CAIXA e simule acertos, prêmios por faixa e retorno líquido retroativo.',
      atmosfera: 'dourado',
      driftDirecao: { x: 9, y: 5 },
    },
    {
      id: 'minhas-apostas',
      imagem: imgConferidorTrilho,
      alt: 'Calha transparente acrílica conduzindo esferas coloridas numeradas 02, 11, 25, 39, 50 e 60 sobre trilho duplo com globo ao fundo',
      destaque: '07 · MINHAS APOSTAS & CONFERÊNCIA EM LOTE',
      titulo: 'Controle Jogos Reais da Lotérica e Simulações',
      subtitulo: 'Gerencie seus bilhetes salvos, separe gastos reais de testes, confira tudo em um clique e exporte em Excel (CSV) ou JSON.',
      atmosfera: 'esmeralda',
      driftDirecao: { x: -7, y: 6 },
    },
    {
      id: 'filtros-mural',
      imagem: imgFiltrosMural,
      alt: 'Lente seletora em aço isolando esferas numeradas 03, 17, 26, 41, 51 e 57 diante de globo iluminado ao fundo',
      destaque: '08 · FILTROS COMPOSTOS, MODOS CASUAL/PRO & MURAL',
      titulo: 'Do Uso Simples ao Laboratório Analítico Avançado',
      subtitulo: 'Filtre por últimos sorteios, ano, concursos especiais, paridade ou soma, alterne entre Modo Casual e Pro e leia relatos no Mural da Sorte.',
      atmosfera: 'petroleo',
      driftDirecao: { x: 7, y: -6 },
    },
    {
      id: 'offline-sync',
      imagem: imgSincronizacaoCofre,
      alt: 'Globo acrílico de sorteio ao lado de bandeja organizadora em cristal com fileiras de esferas numeradas',
      destaque: '09 · SINCRONIZAÇÃO API CAIXA & USO OFFLINE',
      titulo: 'Base Persistente no Aparelho Com Auditoria Local',
      subtitulo: 'Baixe o histórico integral direto da API oficial para o IndexedDB, audite a integridade dos dados e analise mesmo sem internet.',
      atmosfera: 'esmeralda',
      driftDirecao: { x: -8, y: -5 },
    },
    {
      id: 'esperanca',
      imagem: imgEsperancaAmanhecer,
      alt: 'Esferas esmeralda e ouro numeradas 09, 18, 27, 36 e 45 com moedas douradas diante de ampla janela ao amanhecer',
      destaque: '10 · O SONHO QUE MOVE CADA APOSTA',
      titulo: 'Cada Sorteio Renova a Esperança de Um Novo Amanhã',
      subtitulo: 'Por trás de cada bilhete existe um plano para sua vida e sua família. Jogue com consciência, organize suas escolhas e acompanhe sua sorte.',
      atmosfera: 'dourado',
      driftDirecao: { x: 6, y: -7 },
    },
  ];

  // Atalhos temáticos da barra superior (5 links concisos de 1-2 palavras)
  const navAtalhos = [
    { label: 'Resultados', slideIndex: 0 },
    { label: '8 Loterias', slideIndex: 1 },
    { label: 'Análises', slideIndex: 2 },
    { label: 'Gerador', slideIndex: 4 },
    { label: 'Apostas', slideIndex: 6 },
  ];

  const [indiceAtivo, setIndiceAtivo] = useState(0);
  const [pausado, setPausado] = useState(false);
  const [imagensComErro, setImagensComErro] = useState<Record<string, boolean>>({});
  const touchStartX = useRef<number | null>(null);

  const totalSlides = slides.length;

  // Pré-decodificação das 10 imagens na GPU ao montar (elimina engasgo no momento da troca)
  useEffect(() => {
    const imgs = [
      imgGloboReal,
      imgMultiModalidades,
      imgGraficosCalha,
      imgMatrizCoocorrencia,
      imgVolanteGerador,
      imgBacktestRoi,
      imgConferidorTrilho,
      imgFiltrosMural,
      imgSincronizacaoCofre,
      imgEsperancaAmanhecer,
    ];
    imgs.forEach(src => {
      const loader = new Image();
      loader.src = src;
      if (typeof loader.decode === 'function') {
        loader.decode().catch(() => {});
      }
    });
  }, []);

  const avancar = useCallback(() => {
    setIndiceAtivo(prev => (prev + 1) % totalSlides);
  }, [totalSlides]);

  const voltar = useCallback(() => {
    setIndiceAtivo(prev => (prev - 1 + totalSlides) % totalSlides);
  }, [totalSlides]);

  // Rotação automática suave
  useEffect(() => {
    if (pausado || prefersReducedMotion) return;
    const timer = setInterval(avancar, DURACAO_SLIDE_MS);
    return () => clearInterval(timer);
  }, [pausado, prefersReducedMotion, avancar]);

  // Navegação por teclado (Setas e Espaço)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') avancar();
      else if (e.key === 'ArrowLeft') voltar();
      else if (e.key === ' ') {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag !== 'BUTTON' && tag !== 'A') {
          e.preventDefault();
          setPausado(p => !p);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [avancar, voltar]);

  const getOffsetCircular = (index: number) => {
    let diff = index - indiceAtivo;
    if (diff > totalSlides / 2) diff -= totalSlides;
    if (diff < -totalSlides / 2) diff += totalSlides;
    return diff;
  };

  // Palco 3D único otimizado para 120Hz (somente transformações GPU)
  const getPalco3D = (offset: number) => {
    const ehAtivo = offset === 0;
    const abs = Math.abs(offset);

    if (ehAtivo) {
      return {
        x: '0%',
        z: 0,
        rotateY: 0,
        scale: 1,
        opacity: 1,
        zIndex: 35,
      };
    }

    if (abs === 1) {
      const dir = offset > 0 ? 1 : -1;
      return {
        x: `${dir * 45}%`,
        z: -200,
        rotateY: prefersReducedMotion ? 0 : dir * -22,
        scale: 0.82,
        opacity: 0.56,
        zIndex: 22,
      };
    }

    if (abs === 2) {
      const dir = offset > 0 ? 1 : -1;
      return {
        x: `${dir * 70}%`,
        z: -360,
        rotateY: prefersReducedMotion ? 0 : dir * -32,
        scale: 0.64,
        opacity: 0.14,
        zIndex: 12,
      };
    }

    const dir = offset > 0 ? 1 : -1;
    return {
      x: `${dir * 82}%`,
      z: -480,
      rotateY: prefersReducedMotion ? 0 : dir * -36,
      scale: 0.54,
      opacity: 0,
      zIndex: 4,
    };
  };

  const slideAtual = slides[indiceAtivo];

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col font-sans overflow-hidden select-none relative">
      {/* Camadas atmosféricas fixas com transição exclusiva de OPACITY (0 repaint de gradiente na CPU) */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none transition-opacity duration-[2200ms] ease-linear will-change-[opacity]"
        style={{
          opacity: slideAtual.atmosfera === 'esmeralda' ? 1 : 0,
          background:
            'radial-gradient(ellipse at 50% 45%, rgba(16,142,79,0.28) 0%, rgba(6,43,25,0.45) 45%, transparent 78%)',
        }}
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none transition-opacity duration-[2200ms] ease-linear will-change-[opacity]"
        style={{
          opacity: slideAtual.atmosfera === 'petroleo' ? 1 : 0,
          background:
            'radial-gradient(ellipse at 52% 45%, rgba(20,184,166,0.24) 0%, rgba(15,23,42,0.5) 48%, transparent 78%)',
        }}
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none transition-opacity duration-[2200ms] ease-linear will-change-[opacity]"
        style={{
          opacity: slideAtual.atmosfera === 'dourado' ? 1 : 0,
          background:
            'radial-gradient(ellipse at 50% 44%, rgba(245,158,11,0.24) 0%, rgba(6,78,59,0.32) 48%, transparent 78%)',
        }}
      />

      {/* Top Bar Limpa */}
      <header className="relative z-40 border-b border-white/10 bg-slate-950/75 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-8">
          <span className="flex items-center gap-2.5 text-base sm:text-lg font-extrabold tracking-tight text-white whitespace-nowrap shrink-0">
            <img
              src={brandIcon}
              alt="Mega Sena Analytics"
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg shrink-0 object-cover shadow-md ring-1 ring-amber-300/30"
            />
            <span>Loterias Analytics</span>
          </span>

          <nav
            aria-label="Funcionalidades da plataforma"
            className="hidden md:flex items-center gap-6 text-xs font-semibold text-slate-300"
          >
            {navAtalhos.map(item => {
              const ativo =
                indiceAtivo === item.slideIndex ||
                (item.slideIndex === 2 && indiceAtivo === 3) ||
                (item.slideIndex === 4 && indiceAtivo === 5) ||
                (item.slideIndex === 6 && indiceAtivo >= 7);
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => setIndiceAtivo(item.slideIndex)}
                  className={`transition-colors duration-300 whitespace-nowrap shrink-0 py-1 border-b-2 ${
                    ativo
                      ? 'text-amber-400 border-amber-400'
                      : 'text-slate-400 border-transparent hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <span className="text-[11px] font-mono text-slate-400 tabular-nums whitespace-nowrap shrink-0">
            {String(indiceAtivo + 1).padStart(2, '0')} / {String(totalSlides).padStart(2, '0')}
          </span>
        </div>
      </header>

      {/* Palco Principal do Carrossel 3D 120Hz */}
      <main className="flex-1 flex flex-col items-center justify-center px-3 sm:px-6 py-4 sm:py-6 relative">
        <div
          className="relative w-full max-w-6xl h-[370px] sm:h-[460px] lg:h-[520px] flex items-center justify-center"
          style={{
            perspective: '1450px',
            transformStyle: 'preserve-3d',
          }}
          onMouseEnter={() => setPausado(true)}
          onMouseLeave={() => setPausado(false)}
          onTouchStart={e => {
            setPausado(true);
            touchStartX.current = e.touches[0].clientX;
          }}
          onTouchEnd={e => {
            if (touchStartX.current !== null) {
              const delta = e.changedTouches[0].clientX - touchStartX.current;
              if (delta > 45) voltar();
              else if (delta < -45) avancar();
            }
            touchStartX.current = null;
            setPausado(false);
          }}
        >
          {slides.map((slide, idx) => {
            const offset = getOffsetCircular(idx);
            const abs = Math.abs(offset);
            const ehAtivo = offset === 0;
            const palco = getPalco3D(offset);

            return (
              <motion.div
                key={slide.id}
                initial={false}
                animate={{
                  x: palco.x,
                  z: palco.z,
                  rotateY: palco.rotateY,
                  scale: palco.scale,
                  opacity: palco.opacity,
                }}
                transition={
                  prefersReducedMotion
                    ? { duration: 0.2 }
                    : { duration: 1.25, ease: CURVA_120HZ }
                }
                onClick={() => {
                  if (!ehAtivo && abs <= 2) setIndiceAtivo(idx);
                }}
                style={{
                  zIndex: palco.zIndex,
                  backfaceVisibility: 'hidden',
                  willChange: 'transform, opacity',
                  pointerEvents: abs <= 2 ? 'auto' : 'none',
                }}
                className={`absolute w-[92%] sm:w-[78%] lg:w-[72%] h-full rounded-3xl overflow-hidden bg-slate-900 border border-white/15 ${
                  ehAtivo ? 'cursor-default' : 'cursor-pointer'
                }`}
              >
                {/* Borda dourada sutil animada apenas por OPACITY (zero repaint de border-color) */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-30 rounded-3xl border-2 border-amber-400/55 transition-opacity duration-700"
                  style={{ opacity: ehAtivo ? 1 : 0 }}
                />

                {/* Imagem com Ken Burns suave sem reset abrupto na saída */}
                {!imagensComErro[slide.id] ? (
                  <motion.img
                    src={slide.imagem}
                    alt={slide.alt}
                    loading="eager"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setImagensComErro(prev => ({ ...prev, [slide.id]: true }))
                    }
                    initial={false}
                    animate={
                      prefersReducedMotion
                        ? { scale: 1, x: 0, y: 0 }
                        : ehAtivo
                        ? {
                            scale: 1.055,
                            x: slide.driftDirecao.x,
                            y: slide.driftDirecao.y,
                          }
                        : abs === 1
                        ? { scale: 1.03, x: 0, y: 0 }
                        : { scale: 1, x: 0, y: 0 }
                    }
                    transition={
                      prefersReducedMotion
                        ? { duration: 0.2 }
                        : ehAtivo
                        ? { duration: 8.6, ease: 'easeOut' }
                        : { duration: 1.3, ease: CURVA_120HZ }
                    }
                    style={{
                      backfaceVisibility: 'hidden',
                      willChange: 'transform',
                    }}
                    className="w-full h-full object-cover"
                    draggable={false}
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-emerald-950 via-slate-900 to-amber-950 flex items-center justify-center p-8 text-center">
                    <span className="text-2xl font-bold text-amber-400">{slide.titulo}</span>
                  </div>
                )}

                {/* Scrim de Contraste Medido */}
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/48 to-slate-950/12 pointer-events-none" />

                {/* Informações da Funcionalidade no Slide Ativo */}
                <motion.div
                  initial={false}
                  animate={
                    ehAtivo
                      ? { opacity: 1, y: 0 }
                      : { opacity: 0, y: 12 }
                  }
                  transition={
                    prefersReducedMotion
                      ? { duration: 0.2 }
                      : { duration: 0.75, delay: ehAtivo ? 0.15 : 0, ease: CURVA_120HZ }
                  }
                  style={{ willChange: 'transform, opacity' }}
                  className={`absolute inset-x-0 bottom-0 p-5 sm:p-8 lg:p-10 ${
                    ehAtivo ? 'pointer-events-auto' : 'pointer-events-none'
                  }`}
                >
                  <div className="max-w-2xl space-y-2 sm:space-y-3">
                    <div className="text-[11px] sm:text-xs font-mono font-bold tracking-wider text-amber-400 tabular-nums">
                      {slide.destaque}
                    </div>

                    <h1 className="text-2xl sm:text-4xl lg:text-[2.7rem] font-extrabold tracking-tight text-white leading-[1.08] text-balance">
                      {slide.titulo}
                    </h1>

                    <p className="text-xs sm:text-base text-slate-200 leading-relaxed max-w-xl">
                      {slide.subtitulo}
                    </p>
                  </div>
                </motion.div>
              </motion.div>
            );
          })}

          {/* Botões Laterais de Navegação */}
          <button
            type="button"
            onClick={voltar}
            aria-label="Slide anterior"
            className="hidden sm:flex absolute left-2 lg:left-4 z-40 w-11 h-11 rounded-full bg-slate-950/80 hover:bg-emerald-700 text-white border border-white/15 items-center justify-center transition-colors tap-press"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={avancar}
            aria-label="Próximo slide"
            className="hidden sm:flex absolute right-2 lg:right-4 z-40 w-11 h-11 rounded-full bg-slate-950/80 hover:bg-emerald-700 text-white border border-white/15 items-center justify-center transition-colors tap-press"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        {/* Controles do Carrossel (zero reflow de largura) + Botão Único "Acessar Plataforma" */}
        <div className="relative z-30 mt-6 sm:mt-8 w-full max-w-3xl flex flex-col items-center gap-5">
          <div className="flex items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={voltar}
              aria-label="Anterior"
              className="sm:hidden w-9 h-9 rounded-full bg-slate-900 border border-white/15 flex items-center justify-center text-slate-200"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-1.5 sm:gap-2">
              {slides.map((s, idx) => {
                const ativo = idx === indiceAtivo;
                return (
                  <button
                    key={`dot-${s.id}`}
                    type="button"
                    onClick={() => setIndiceAtivo(idx)}
                    aria-label={`Slide ${idx + 1}: ${s.titulo}`}
                    className={`relative h-1.5 w-5 sm:w-8 rounded-full overflow-hidden transition-opacity duration-300 ${
                      ativo ? 'bg-white/25 opacity-100' : 'bg-white/25 opacity-55 hover:opacity-85'
                    }`}
                  >
                    {ativo && (
                      <motion.span
                        key={`prog-${indiceAtivo}-${pausado ? 'p' : 'r'}`}
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: pausado || prefersReducedMotion ? 0.35 : 1 }}
                        transition={
                          pausado || prefersReducedMotion
                            ? { duration: 0.2 }
                            : { duration: DURACAO_SLIDE_MS / 1000, ease: 'linear' }
                        }
                        style={{ transformOrigin: 'left center', willChange: 'transform' }}
                        className="absolute inset-0 bg-amber-400 rounded-full block"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setPausado(p => !p)}
              aria-label={pausado ? 'Retomar rotação automática' : 'Pausar rotação automática'}
              className="w-8 h-8 rounded-full bg-slate-900/90 hover:bg-slate-800 border border-white/15 flex items-center justify-center text-slate-300 hover:text-amber-400 transition-colors shrink-0"
            >
              {pausado ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={avancar}
              aria-label="Próximo"
              className="sm:hidden w-9 h-9 rounded-full bg-slate-900 border border-white/15 flex items-center justify-center text-slate-200"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Botão Único de Ação Principal */}
          <button
            type="button"
            onClick={() => onEntrarPlataforma('home')}
            className="w-full sm:w-auto px-10 py-4 rounded-2xl bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white font-extrabold text-sm tracking-wide transition-transform tap-press inline-flex items-center justify-center gap-2.5 shadow-xl shadow-emerald-950/60 whitespace-nowrap"
          >
            <span>Acessar Plataforma</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>

          <p className="text-[11px] sm:text-xs text-slate-400 text-center max-w-2xl leading-relaxed px-2">
            Projeto independente mantido pelo apoio dos usuários para continuar ativo. Não possui vínculo, filiação ou endosso da Caixa Econômica Federal.
          </p>
        </div>
      </main>
    </div>
  );
};
export default Carousel3DShowcase;
