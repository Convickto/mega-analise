import React, { useState, useEffect, useMemo } from 'react';
import { Concurso, JogoAposta, CriterioPontuacao, TipoLoteria } from '../types/lottery';
import { BetEngine, CRITERIOS_PONTUACAO_PADRAO, OpcoesGeracao, calcularSimilaridadeMaximaPadrao } from '../services/betEngine';
import { LOTERIAS_CONFIG } from '../data/lotteryConstants';
import { UserBetsService } from '../services/userBetsService';
import {
  Dice5,
  Download,
  X,
  Sliders,
  Check,
  CheckCircle2,
  BookmarkPlus,
  Calendar,
  Copy,
  Share2,
  Users,
  ChevronDown,
  Lock,
  Ban,
  RefreshCw,
  BarChart3,
  Layers
} from 'lucide-react';
import { SmartClosurePanel } from './SmartClosurePanel';

type EscopoSimulacao = 'mais_recente' | 'especifico' | 'todos';

interface BetGeneratorAndBacktestProps {
  concursos: Concurso[];
  loteriaAtual?: TipoLoteria;
  onLoteriaChange?: (loteria: TipoLoteria) => void;
  onNavigateToMyBets?: () => void;
}

interface SugestaoBolao {
  id: string;
  titulo: string;
  subtitulo: string;
  tamanhoJogo: number;
  quantidadeJogos: number;
  custoTotal: number;
  sobra: number;
}

export const BetGeneratorAndBacktest: React.FC<BetGeneratorAndBacktestProps> = ({
  concursos,
  loteriaAtual = 'megasena',
  onLoteriaChange,
  onNavigateToMyBets,
}) => {
  const config = LOTERIAS_CONFIG[loteriaAtual] || LOTERIAS_CONFIG.megasena;

  // Modo da Tela: Individual (rápido), Bolão da Turma (rateio) ou Fechamento Inteligente
  const [abaModo, setAbaModo] = useState<'individual' | 'bolao' | 'fechamento'>('individual');

  // Calculadora de Bolão / Rateio da Turma
  const [qtdPessoasBolao, setQtdPessoasBolao] = useState<number>(10);
  const [valorPorPessoaBolao, setValorPorPessoaBolao] = useState<number>(20);
  const orcamentoBolao = Math.max(0, qtdPessoasBolao * valorPorPessoaBolao);

  // Configurações do Gerador
  const [tamanhoJogo, setTamanhoJogo] = useState<number>(() => config.dezenasSorteadas);
  const [quantidadeJogos, setQuantidadeJogos] = useState<number>(5);
  const [modo, setModo] = useState<OpcoesGeracao['modo']>('padroes_ouro');
  const [dezenasFixas, setDezenasFixas] = useState<number[]>([]);
  const [dezenasExcluidas, setDezenasExcluidas] = useState<number[]>([]);
  const [similaridadeMaxima, setSimilaridadeMaxima] = useState<number>(() =>
    calcularSimilaridadeMaximaPadrao(loteriaAtual, config.dezenasSorteadas)
  );
  const [distribuirSomasNoRange] = useState<boolean>(true);

  // Gavetas opcionais (fechadas por padrão para não intimidar)
  const [personalizarNumerosAberto, setPersonalizarNumerosAberto] = useState(false);
  const [modoSeletorVolante, setModoSeletorVolante] = useState<'fixar' | 'bloquear'>('fixar');
  const [simuladorAberto, setSimuladorAberto] = useState(false);

  // Escopo de Simulação (quando usuário abre a gaveta opcional de simulação)
  const [escopoSimulacao, setEscopoSimulacao] = useState<EscopoSimulacao>('mais_recente');
  const [numeroConcursoEspecifico, setNumeroConcursoEspecifico] = useState<number>(() => concursos[0]?.numero || 0);

  // Feedbacks de Cópia e Salvamento
  const [copiadoJogoId, setCopiadoJogoId] = useState<string | null>(null);
  const [copiadoTodos, setCopiadoTodos] = useState(false);
  const [copiadoWhatsApp, setCopiadoWhatsApp] = useState(false);
  const [salvoFeedback, setSalvoFeedback] = useState<string | null>(null);
  const [salvoIndividualId, setSalvoIndividualId] = useState<string | null>(null);

  const [jogosBase, setJogosBase] = useState<JogoAposta[]>(() =>
    BetEngine.gerarLoteJogos(
      {
        quantidadeJogos: 5,
        tamanhoJogo: config.dezenasSorteadas,
        modo: 'padroes_ouro',
        dezenasFixas: [],
        dezenasExcluidas: [],
        similaridadeMaxima: calcularSimilaridadeMaximaPadrao(loteriaAtual, config.dezenasSorteadas),
        distribuirSomasNoRange: true,
      },
      concursos,
      loteriaAtual
    )
  );

  const [jogoSelecionadoId, setJogoSelecionadoId] = useState<string | null>(null);
  const [criterios, setCriterios] = useState<CriterioPontuacao[]>(CRITERIOS_PONTUACAO_PADRAO);
  const [mostrarModalCriterios, setMostrarModalCriterios] = useState(false);

  useEffect(() => {
    if (concursos.length > 0 && !concursos.some(c => c.numero === numeroConcursoEspecifico)) {
      setNumeroConcursoEspecifico(concursos[0].numero);
    }
  }, [concursos, numeroConcursoEspecifico]);

  useEffect(() => {
    const defaultTamanho = config.minAposta;
    setTamanhoJogo(defaultTamanho);
    setDezenasFixas([]);
    setDezenasExcluidas([]);
    const defaultSim = calcularSimilaridadeMaximaPadrao(loteriaAtual, defaultTamanho);
    setSimilaridadeMaxima(defaultSim);
    if (concursos[0]?.numero) {
      setNumeroConcursoEspecifico(concursos[0].numero);
    }

    const novos = BetEngine.gerarLoteJogos(
      {
        quantidadeJogos: Math.max(1, Math.min(60, quantidadeJogos)),
        tamanhoJogo: defaultTamanho,
        modo,
        dezenasFixas: [],
        dezenasExcluidas: [],
        similaridadeMaxima: defaultSim,
        distribuirSomasNoRange,
      },
      concursos,
      loteriaAtual
    );

    setJogosBase(novos);
    setJogoSelecionadoId(novos[0]?.id || null);
  }, [loteriaAtual]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMostrarModalCriterios(false);
    };
    if (mostrarModalCriterios) window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mostrarModalCriterios]);

  const gerarNovosJogos = (overrides?: {
    modo?: OpcoesGeracao['modo'];
    quantidade?: number;
    tamanho?: number;
  }) => {
    const modoEfetivo = overrides?.modo ?? modo;
    const qtdEfetiva = Math.max(1, Math.min(60, overrides?.quantidade ?? quantidadeJogos));
    const tamEfetivo = overrides?.tamanho ?? tamanhoJogo;
    const simEfetiva = overrides?.tamanho
      ? calcularSimilaridadeMaximaPadrao(loteriaAtual, tamEfetivo)
      : similaridadeMaxima;
    if (overrides?.tamanho) {
      setSimilaridadeMaxima(simEfetiva);
    }
    const ouroEfetivo =
      modoEfetivo === 'padroes_ouro'
        ? BetEngine.obterParametrosOuro(loteriaAtual, concursos, tamEfetivo)
        : undefined;

    const fixasEfetivas = dezenasFixas.slice(0, Math.max(0, tamEfetivo - 1));

    const novos = BetEngine.gerarLoteJogos(
      {
        quantidadeJogos: qtdEfetiva,
        tamanhoJogo: tamEfetivo,
        modo: modoEfetivo,
        dezenasFixas: fixasEfetivas,
        dezenasExcluidas,
        similaridadeMaxima: simEfetiva,
        distribuirSomasNoRange,
        paresAlvo: ouroEfetivo?.paresAlvo,
        baixasAlvo: ouroEfetivo?.baixasAlvo,
        somaMin: ouroEfetivo?.somaMin,
        somaMax: ouroEfetivo?.somaMax,
      },
      concursos,
      loteriaAtual
    );

    setJogosBase(novos);
    setJogoSelecionadoId(novos[0]?.id || null);
    setCopiadoTodos(false);
    setCopiadoWhatsApp(false);
    setCopiadoJogoId(null);
  };

  // Sugestões inteligentes de Bolão baseadas no orçamento arrecadado pela turma
  const sugestoesBolao = useMemo<SugestaoBolao[]>(() => {
    if (orcamentoBolao < config.precoBase) return [];

    const lista: SugestaoBolao[] = [];
    const tamanhosDisponiveis = Object.keys(config.tabelaApostas)
      .map(Number)
      .sort((a, b) => a - b);

    // 1. Máximo de jogos simples (aposta mínima)
    const tamMin = config.minAposta;
    const custoMin = config.tabelaApostas[tamMin]?.custo || config.precoBase;
    const qtdSimples = Math.min(50, Math.floor(orcamentoBolao / custoMin));
    if (qtdSimples >= 1) {
      const gasto = qtdSimples * custoMin;
      lista.push({
        id: 'simples',
        titulo: `${qtdSimples} ${qtdSimples === 1 ? 'jogo simples' : 'jogos simples'} de ${tamMin} números`,
        subtitulo: 'Mais bilhetes diferentes para a turma torcer',
        tamanhoJogo: tamMin,
        quantidadeJogos: qtdSimples,
        custoTotal: gasto,
        sobra: Math.max(0, orcamentoBolao - gasto),
      });
    }

    // 2. Jogos com 1 dezena a mais (ex: 7 números na Mega-Sena) se couber no orçamento
    const tamMedio = tamanhosDisponiveis.find(t => t > tamMin);
    if (tamMedio) {
      const custoMedio = config.tabelaApostas[tamMedio]?.custo;
      if (custoMedio && orcamentoBolao >= custoMedio) {
        const qtdMedio = Math.min(30, Math.floor(orcamentoBolao / custoMedio));
        const gasto = qtdMedio * custoMedio;
        lista.push({
          id: `tam-${tamMedio}`,
          titulo: `${qtdMedio} ${qtdMedio === 1 ? 'jogo' : 'jogos'} de ${tamMedio} números`,
          subtitulo: `Cada jogo vale por ${config.tabelaApostas[tamMedio].combinacoes} apostas simples`,
          tamanhoJogo: tamMedio,
          quantidadeJogos: qtdMedio,
          custoTotal: gasto,
          sobra: Math.max(0, orcamentoBolao - gasto),
        });
      }
    }

    // 3. Jogo "Turbinado" (maior quantidade de dezenas possível para comprar pelo menos 1 jogo)
    const tamanhosMaiores = tamanhosDisponiveis.filter(t => {
      const custo = config.tabelaApostas[t]?.custo;
      return t > (tamMedio || tamMin) && custo && custo <= orcamentoBolao;
    });
    const tamMaior = tamanhosMaiores[tamanhosMaiores.length - 1];
    if (tamMaior) {
      const custoMaior = config.tabelaApostas[tamMaior].custo;
      const qtdMaior = Math.min(10, Math.floor(orcamentoBolao / custoMaior));
      const gasto = qtdMaior * custoMaior;
      lista.push({
        id: `turbinado-${tamMaior}`,
        titulo: `${qtdMaior} ${qtdMaior === 1 ? 'jogo turbinado' : 'jogos turbinados'} de ${tamMaior} números`,
        subtitulo: `Cercando ${config.tabelaApostas[tamMaior].combinacoes} combinações em ${qtdMaior === 1 ? 'um único bilhete' : `${qtdMaior} bilhetes`}`,
        tamanhoJogo: tamMaior,
        quantidadeJogos: qtdMaior,
        custoTotal: gasto,
        sobra: Math.max(0, orcamentoBolao - gasto),
      });
    }

    return lista;
  }, [orcamentoBolao, config]);

  const aplicarSugestaoBolao = (sug: SugestaoBolao) => {
    setTamanhoJogo(sug.tamanhoJogo);
    setQuantidadeJogos(sug.quantidadeJogos);
    gerarNovosJogos({
      tamanho: sug.tamanhoJogo,
      quantidade: sug.quantidadeJogos,
    });
  };

  const alternarDezenaFixa = (num: number) => {
    if (dezenasFixas.includes(num)) {
      setDezenasFixas(dezenasFixas.filter(d => d !== num));
    } else if (dezenasFixas.length < tamanhoJogo - 1 && num >= 1 && num <= config.totalNumeros) {
      setDezenasFixas([...dezenasFixas, num].sort((a, b) => a - b));
      setDezenasExcluidas(dezenasExcluidas.filter(d => d !== num));
    }
  };

  const alternarDezenaExcluida = (num: number) => {
    if (dezenasExcluidas.includes(num)) {
      setDezenasExcluidas(dezenasExcluidas.filter(d => d !== num));
    } else if (num >= 1 && num <= config.totalNumeros) {
      setDezenasExcluidas([...dezenasExcluidas, num].sort((a, b) => a - b));
      setDezenasFixas(dezenasFixas.filter(d => d !== num));
    }
  };

  const handleCliqueVolantePersonalizar = (num: number) => {
    if (modoSeletorVolante === 'fixar') {
      alternarDezenaFixa(num);
    } else {
      alternarDezenaExcluida(num);
    }
  };

  // Backtest (calculado apenas quando o usuário expande o simulador, ou sob demanda)
  const concursoEspecificoEncontrado = useMemo(() => {
    if (concursos.length === 0) return undefined;
    return concursos.find(c => c.numero === numeroConcursoEspecifico) || concursos[0];
  }, [concursos, numeroConcursoEspecifico]);

  const concursosAlvoSimulacao = useMemo(() => {
    if (concursos.length === 0) return [];
    if (escopoSimulacao === 'mais_recente') return [concursos[0]];
    if (escopoSimulacao === 'especifico') {
      return concursoEspecificoEncontrado ? [concursoEspecificoEncontrado] : [concursos[0]];
    }
    return concursos;
  }, [concursos, escopoSimulacao, concursoEspecificoEncontrado]);

  const jogos = useMemo(() => {
    if (!simuladorAberto) return jogosBase;
    return jogosBase.map(j => BetEngine.executarBacktest(j, concursosAlvoSimulacao, loteriaAtual));
  }, [jogosBase, simuladorAberto, concursosAlvoSimulacao, loteriaAtual]);

  const resumoLote = useMemo(() => {
    return BetEngine.calcularResumoFinanceiroLote(jogos, loteriaAtual, {
      considerarCustoPorConcurso: true,
      totalConcursosSimulados: simuladorAberto ? concursosAlvoSimulacao.length : 1,
    });
  }, [jogos, loteriaAtual, simuladorAberto, concursosAlvoSimulacao.length]);

  const custoPorSorteioLote = useMemo(
    () => jogosBase.reduce((acc, j) => acc + (j.metricas.custoOficial || config.precoBase), 0),
    [jogosBase, config.precoBase]
  );

  // Utilitários de Cópia e WhatsApp
  const formatarDezenas = (dezenas: number[]) =>
    dezenas.map(n => String(n).padStart(2, '0')).join(' - ');

  const copiarParaAreaTransferencia = async (texto: string) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(texto);
      } else {
        const el = document.createElement('textarea');
        el.value = texto;
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      }
    } catch {
      // Ignora erro silenciosamente
    }
  };

  const textoJogosSimples = useMemo(() => {
    return jogosBase
      .map((j, idx) => `Jogo ${idx + 1}: ${formatarDezenas(j.dezenas)}`)
      .join('\n');
  }, [jogosBase]);

  const textoWhatsApp = useMemo(() => {
    const custoStr = custoPorSorteioLote.toLocaleString('pt-BR', { minimumFractionDigits: 2 });
    const cabecalho =
      abaModo === 'bolao' && qtdPessoasBolao > 0
        ? `Bolão ${config.nome} (${qtdPessoasBolao} pessoas × R$ ${valorPorPessoaBolao.toLocaleString('pt-BR', { minimumFractionDigits: 2 })})\n${jogosBase.length} ${jogosBase.length === 1 ? 'jogo' : 'jogos'} de ${jogosBase[0]?.dezenas.length || tamanhoJogo} dezenas · Total: R$ ${custoStr}`
        : `Palpites ${config.nome} (${jogosBase.length} ${jogosBase.length === 1 ? 'jogo' : 'jogos'} · Total: R$ ${custoStr})`;

    return `${cabecalho}\n\n${textoJogosSimples}`;
  }, [abaModo, config.nome, qtdPessoasBolao, valorPorPessoaBolao, jogosBase, tamanhoJogo, custoPorSorteioLote, textoJogosSimples]);

  const handleCopiarUmJogo = async (jogo: JogoAposta) => {
    await copiarParaAreaTransferencia(formatarDezenas(jogo.dezenas));
    setCopiadoJogoId(jogo.id);
    setTimeout(() => setCopiadoJogoId(prev => (prev === jogo.id ? null : prev)), 2000);
  };

  const handleCopiarTodos = async () => {
    await copiarParaAreaTransferencia(textoJogosSimples);
    setCopiadoTodos(true);
    setTimeout(() => setCopiadoTodos(false), 2200);
  };

  const handleCopiarWhatsApp = async () => {
    await copiarParaAreaTransferencia(textoWhatsApp);
    setCopiadoWhatsApp(true);
    setTimeout(() => setCopiadoWhatsApp(false), 2400);
  };

  const linkWhatsApp = `https://wa.me/?text=${encodeURIComponent(textoWhatsApp)}`;

  const salvarUmJogo = (jogo: JogoAposta, idx: number) => {
    UserBetsService.salvarAposta({
      loteria: loteriaAtual,
      dezenas: jogo.dezenas,
      efetivamenteJogada: true,
      nomeRotulo: abaModo === 'bolao' ? `Bolão #${idx + 1}` : `Palpite #${idx + 1}`,
    });
    setSalvoIndividualId(jogo.id);
    setTimeout(() => setSalvoIndividualId(prev => (prev === jogo.id ? null : prev)), 2000);
  };

  const salvarLoteEmMinhasApostas = (efetivamenteJogada: boolean) => {
    if (jogosBase.length === 0) return;
    const listaFormatada = jogosBase.map((jg, idx) => ({
      dezenas: jg.dezenas,
      trevos: (jg as any).trevos,
      nomeRotulo: abaModo === 'bolao' ? `Bolão #${idx + 1}` : `Jogo #${idx + 1}`,
    }));

    UserBetsService.salvarLoteApostas(listaFormatada, loteriaAtual, efetivamenteJogada);
    setSalvoFeedback(`${jogosBase.length} jogo(s) salvos em Minhas Apostas!`);
    setTimeout(() => setSalvoFeedback(null), 3500);
  };

  const exportarJogosCSV = () => {
    const jogosComBacktest = jogosBase.map(j =>
      BetEngine.executarBacktest(j, concursosAlvoSimulacao, loteriaAtual)
    );
    const faixasNomes = config.faixasPremiacao.map(f => f.nomeFaixa.replace(/;/g, ' ')).join(';');
    const cabecalho = `ID;Dezenas;Estrategia;Soma;Pares;Impares;Inedito;Concursos_Testados;Custo_Por_Concurso_RS;Custo_Total_Real_RS;${faixasNomes};GanhosTotais_RS;BalancoReal_RS`;
    const linhas = jogosComBacktest.map(j => {
      const b = j.backtest;
      const acertosFaixas = config.faixasPremiacao
        .map(f => {
          const item = b?.premiosPorFaixa?.find(p => p.acertos === f.acertos);
          return item ? item.premiacoes : 0;
        })
        .join(';');
      const ganhos = b?.retornoFinanceiroEstimado || 0;
      const custoPorConcurso = j.metricas.custoOficial || 0;
      const custoTotalReal =
        b?.custoTotalAcumulado ?? custoPorConcurso * Math.max(1, concursosAlvoSimulacao.length);
      const balanco = ganhos - custoTotalReal;
      return `${j.id};"${j.dezenas.join(',')}";"${j.estrategia || modo}";${j.metricas.soma};${j.metricas.pares};${j.metricas.impares};${j.metricas.inedito ? 'SIM' : 'NAO'};${concursosAlvoSimulacao.length};${custoPorConcurso};${custoTotalReal};${acertosFaixas};${ganhos};${balanco}`;
    });
    const blob = new Blob([cabecalho + '\n' + linhas.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `jogos_${loteriaAtual}_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const jogoAtivo = jogos.find(j => j.id === jogoSelecionadoId) || jogos[0];

  return (
    <div className="space-y-6 pb-16">
      {/* Toast Feedback */}
      {salvoFeedback && (
        <div className="bg-emerald-800 text-white text-xs font-semibold px-4 py-3 rounded-2xl shadow-md flex items-center justify-between gap-3 animate-dialog">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
            <span>{salvoFeedback}</span>
          </div>
          {onNavigateToMyBets && (
            <button
              type="button"
              onClick={onNavigateToMyBets}
              className="underline font-bold text-emerald-200 hover:text-white whitespace-nowrap"
            >
              Ver minhas apostas
            </button>
          )}
        </div>
      )}

      {/* Cabeçalho Limpo e Direto */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            Gerador de Palpites · {config.nome}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Escolha quantos jogos quer ou monte o bolão da turma, gere os números e copie com 1 clique.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {onLoteriaChange && (
            <select
              value={loteriaAtual}
              onChange={e => onLoteriaChange(e.target.value as TipoLoteria)}
              aria-label="Selecionar loteria"
              className="bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 min-h-[42px] text-xs font-bold text-slate-800 focus:ring-2 focus:ring-emerald-500/30"
            >
              {Object.keys(LOTERIAS_CONFIG).map(key => (
                <option key={key} value={key}>
                  {LOTERIAS_CONFIG[key as TipoLoteria].nome}
                </option>
              ))}
            </select>
          )}

          {/* Alternador Individual vs Bolão da Turma vs Fechamento Inteligente */}
          <div className="flex flex-wrap items-center p-1 bg-slate-100 rounded-xl text-xs font-semibold gap-0.5">
            <button
              type="button"
              onClick={() => setAbaModo('individual')}
              className={`px-3.5 py-2 min-h-[38px] rounded-lg transition-all tap-press inline-flex items-center gap-1.5 whitespace-nowrap ${
                abaModo === 'individual'
                  ? 'bg-white text-slate-900 shadow-xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Dice5 className="w-3.5 h-3.5 shrink-0" />
              <span>Jogos Rápidos</span>
            </button>
            <button
              type="button"
              onClick={() => setAbaModo('bolao')}
              className={`px-3.5 py-2 min-h-[38px] rounded-lg transition-all tap-press inline-flex items-center gap-1.5 whitespace-nowrap ${
                abaModo === 'bolao'
                  ? 'bg-amber-500 text-slate-950 shadow-xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-3.5 h-3.5 shrink-0" />
              <span>Bolão da Turma</span>
            </button>
            <button
              type="button"
              onClick={() => setAbaModo('fechamento')}
              className={`px-3.5 py-2 min-h-[38px] rounded-lg transition-all tap-press inline-flex items-center gap-1.5 whitespace-nowrap ${
                abaModo === 'fechamento'
                  ? 'bg-emerald-700 text-white shadow-xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span>Fechamento Inteligente</span>
            </button>
          </div>
        </div>
      </div>

      {abaModo === 'fechamento' ? (
        <SmartClosurePanel
          concursos={concursos}
          loteriaAtual={loteriaAtual}
          dezenasFixasGlobais={dezenasFixas}
          dezenasExcluidasGlobais={dezenasExcluidas}
          onNavigateToMyBets={onNavigateToMyBets}
        />
      ) : (
      /* Painel Principal: Controles à Esquerda + Números Prontos à Direita */
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* COLUNA ESQUERDA (4 cols): Configuração Simples ou Calculadora de Bolão */}
        <div className="lg:col-span-4 space-y-4">
          {abaModo === 'bolao' ? (
            <div className="bg-white rounded-2xl border border-amber-300/80 p-5 shadow-2xs space-y-4">
              <div className="flex items-center gap-2 pb-2.5 border-b border-slate-100">
                <Users className="w-4 h-4 text-amber-600 shrink-0" />
                <h2 className="text-sm font-bold text-slate-900">
                  Rateio do Bolão ({config.nome})
                </h2>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="text-slate-700 font-semibold block mb-1.5">
                    Quantas pessoas vão participar?
                  </label>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                      {[5, 10, 15, 20].map(p => (
                        <button
                          key={`p-${p}`}
                          type="button"
                          onClick={() => setQtdPessoasBolao(p)}
                          className={`flex-1 py-2 rounded-lg font-mono font-bold transition-all tap-press ${
                            qtdPessoasBolao === p
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                    <input
                      type="number"
                      min={1}
                      max={200}
                      value={qtdPessoasBolao || ''}
                      onChange={e => setQtdPessoasBolao(Math.max(1, Number(e.target.value)))}
                      aria-label="Quantidade de pessoas no bolão"
                      className="w-16 py-2 px-2.5 rounded-xl border border-slate-300 bg-slate-50 font-mono font-bold text-center text-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-slate-700 font-semibold block mb-1.5">
                    Quanto cada pessoa vai dar? (R$)
                  </label>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                      {[10, 20, 30, 50].map(v => (
                        <button
                          key={`v-${v}`}
                          type="button"
                          onClick={() => setValorPorPessoaBolao(v)}
                          className={`flex-1 py-2 rounded-lg font-mono font-bold transition-all tap-press ${
                            valorPorPessoaBolao === v
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          R${v}
                        </button>
                      ))}
                    </div>
                    <input
                      type="number"
                      min={1}
                      max={5000}
                      value={valorPorPessoaBolao || ''}
                      onChange={e => setValorPorPessoaBolao(Math.max(1, Number(e.target.value)))}
                      aria-label="Valor por pessoa em reais"
                      className="w-16 py-2 px-2 rounded-xl border border-slate-300 bg-slate-50 font-mono font-bold text-center text-slate-900"
                    />
                  </div>
                </div>

                {/* Resumo Arrecadado */}
                <div className="rounded-xl bg-slate-900 text-white p-3.5 flex items-center justify-between">
                  <div>
                    <span className="text-[11px] text-slate-400 block">Total arrecadado na turma</span>
                    <span className="text-xs text-slate-300 font-mono tabular-nums">
                      {qtdPessoasBolao} × R$ {valorPorPessoaBolao.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  <span className="text-xl font-extrabold font-mono text-amber-400 tabular-nums">
                    R$ {orcamentoBolao.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                  </span>
                </div>

                {/* Sugestões Prontas para o Orçamento */}
                <div className="space-y-2 pt-1">
                  <span className="text-xs font-semibold text-slate-700 block">
                    Toque em uma opção para gerar os jogos do bolão:
                  </span>
                  {sugestoesBolao.length === 0 ? (
                    <p className="text-xs text-rose-700 bg-rose-50 p-3 rounded-xl border border-rose-200">
                      O valor mínimo para 1 aposta na {config.nome} é R$ {config.precoBase.toFixed(2).replace('.', ',')}.
                    </p>
                  ) : (
                    sugestoesBolao.map(sug => {
                      const ativa =
                        tamanhoJogo === sug.tamanhoJogo && quantidadeJogos === sug.quantidadeJogos;
                      return (
                        <button
                          key={sug.id}
                          type="button"
                          onClick={() => aplicarSugestaoBolao(sug)}
                          className={`w-full text-left p-3 rounded-xl border transition-all tap-press ${
                            ativa
                              ? 'bg-emerald-50 border-emerald-500 ring-1 ring-emerald-500/30'
                              : 'bg-slate-50 hover:bg-slate-100 border-slate-200'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-900 text-xs">{sug.titulo}</span>
                            <span className="font-mono font-bold text-emerald-800 text-xs shrink-0 tabular-nums">
                              R$ {sug.custoTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 mt-1 text-[11px] text-slate-500">
                            <span>{sug.subtitulo}</span>
                            {sug.sobra > 0 && (
                              <span className="font-mono shrink-0">
                                Sobra R$ {sug.sobra.toFixed(2).replace('.', ',')}
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
              <div className="flex items-center gap-2 pb-2.5 border-b border-slate-100">
                <Dice5 className="w-4 h-4 text-emerald-700 shrink-0" />
                <h2 className="text-sm font-bold text-slate-900">Como você quer seus jogos?</h2>
              </div>

              <div className="space-y-4 text-xs">
                {/* Quantidade de Jogos */}
                <div>
                  <label className="text-slate-700 font-semibold block mb-1.5">
                    Quantos jogos gerar:
                  </label>
                  <div className="grid grid-cols-5 gap-1.5 bg-slate-100 p-1 rounded-xl">
                    {[1, 3, 5, 10, 20].map(q => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => {
                          setQuantidadeJogos(q);
                          gerarNovosJogos({ quantidade: q });
                        }}
                        className={`py-2 min-h-[38px] rounded-lg font-mono font-bold transition-all tap-press ${
                          quantidadeJogos === q
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Números por Jogo */}
                <div>
                  <label className="text-slate-700 font-semibold block mb-1.5">
                    Quantos números marcar em cada bilhete:
                  </label>
                  <select
                    value={tamanhoJogo}
                    onChange={e => {
                      const val = Number(e.target.value);
                      setTamanhoJogo(val);
                      if (dezenasFixas.length >= val) {
                        setDezenasFixas(dezenasFixas.slice(0, val - 1));
                      }
                      gerarNovosJogos({ tamanho: val });
                    }}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 min-h-[42px] font-mono text-xs text-slate-800 focus:ring-2 focus:ring-emerald-500/30"
                  >
                    {Object.keys(config.tabelaApostas).map(k => {
                      const info = config.tabelaApostas[Number(k)];
                      return (
                        <option key={k} value={k}>
                          {k} números — R$ {info.custo.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                        </option>
                      );
                    })}
                  </select>
                </div>

                {/* Estilo de Escolha */}
                <div>
                  <label className="text-slate-700 font-semibold block mb-1.5">
                    Estilo dos palpites:
                  </label>
                  <select
                    value={modo}
                    onChange={e => {
                      const novoModo = e.target.value as OpcoesGeracao['modo'];
                      setModo(novoModo);
                      gerarNovosJogos({ modo: novoModo });
                    }}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 min-h-[42px] text-xs text-slate-800 focus:ring-2 focus:ring-emerald-500/30 font-semibold"
                  >
                    <option value="padroes_ouro">Equilibrados e Inéditos (Recomendado)</option>
                    <option value="aleatorio">Surpresinha (Totalmente aleatório)</option>
                    <option value="frequentes">Números que Mais Saem</option>
                    <option value="raras">Números Mais Atrasados</option>
                  </select>
                </div>

                {/* Botão Principal de Ação */}
                <button
                  type="button"
                  onClick={() => gerarNovosJogos()}
                  className="w-full py-3 min-h-[48px] bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all tap-press shadow-sm"
                >
                  <RefreshCw className="w-4 h-4 shrink-0" />
                  <span>Gerar {quantidadeJogos} {quantidadeJogos === 1 ? 'Jogo' : 'Jogos'} Agora</span>
                </button>
              </div>
            </div>
          )}

          {/* Gaveta Opcional: Fixar ou Bloquear Números no Volante */}
          <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-2xs">
            <button
              type="button"
              onClick={() => setPersonalizarNumerosAberto(!personalizarNumerosAberto)}
              className="w-full px-5 py-3.5 min-h-[46px] flex items-center justify-between text-xs font-bold text-slate-800 hover:bg-slate-50 transition-colors"
            >
              <span className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-slate-500 shrink-0" />
                <span>
                  Fixar ou bloquear números
                  {(dezenasFixas.length > 0 || dezenasExcluidas.length > 0) && (
                    <span className="ml-1.5 text-emerald-700 font-mono">
                      ({dezenasFixas.length} fixos · {dezenasExcluidas.length} bloq.)
                    </span>
                  )}
                </span>
              </span>
              <ChevronDown
                className={`w-4 h-4 text-slate-400 transition-transform ${
                  personalizarNumerosAberto ? 'rotate-180' : ''
                }`}
              />
            </button>

            {personalizarNumerosAberto && (
              <div className="p-4 pt-2 border-t border-slate-100 space-y-3 text-xs animate-dialog">
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setModoSeletorVolante('fixar')}
                    className={`flex-1 py-1.5 px-2 rounded-lg font-semibold transition-all inline-flex items-center justify-center gap-1.5 ${
                      modoSeletorVolante === 'fixar'
                        ? 'bg-emerald-700 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Lock className="w-3 h-3 shrink-0" />
                    <span>Fixar ({dezenasFixas.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setModoSeletorVolante('bloquear')}
                    className={`flex-1 py-1.5 px-2 rounded-lg font-semibold transition-all inline-flex items-center justify-center gap-1.5 ${
                      modoSeletorVolante === 'bloquear'
                        ? 'bg-rose-700 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Ban className="w-3 h-3 shrink-0" />
                    <span>Bloquear ({dezenasExcluidas.length})</span>
                  </button>
                </div>

                <p className="text-[11px] text-slate-500">
                  {modoSeletorVolante === 'fixar'
                    ? `Toque nos números da sorte que DEVEM aparecer em todos os jogos (máx. ${Math.max(1, tamanhoJogo - 1)}).`
                    : 'Toque nos números que você NÃO quer que saiam em nenhum jogo.'}
                </p>

                <div className="grid grid-cols-6 sm:grid-cols-10 lg:grid-cols-6 gap-1 max-h-56 overflow-y-auto pr-1">
                  {Array.from({ length: config.totalNumeros }, (_, i) => i + 1).map(num => {
                    const ehFixo = dezenasFixas.includes(num);
                    const ehBloq = dezenasExcluidas.includes(num);
                    return (
                      <button
                        key={`pick-${num}`}
                        type="button"
                        onClick={() => handleCliqueVolantePersonalizar(num)}
                        className={`h-8 rounded-lg font-mono text-[11px] font-bold transition-all tap-press ${
                          ehFixo
                            ? 'bg-emerald-700 text-white'
                            : ehBloq
                            ? 'bg-rose-600 text-white line-through'
                            : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                        }`}
                      >
                        {String(num).padStart(2, '0')}
                      </button>
                    );
                  })}
                </div>

                {(dezenasFixas.length > 0 || dezenasExcluidas.length > 0) && (
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        setDezenasFixas([]);
                        setDezenasExcluidas([]);
                      }}
                      className="text-xs font-semibold text-slate-500 hover:text-rose-600"
                    >
                      Limpar marcações
                    </button>
                    <button
                      type="button"
                      onClick={() => gerarNovosJogos()}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold text-xs"
                    >
                      Aplicar e gerar
                    </button>
                  </div>
                )}

                <div className="pt-2 border-t border-slate-100 space-y-1.5">
                  <label className="text-slate-600 font-medium block text-[11px]">
                    Repetir no máximo {similaridadeMaxima} números iguais entre jogos:
                  </label>
                  <input
                    type="range"
                    min={2}
                    max={Math.max(2, tamanhoJogo - 1)}
                    value={Math.min(similaridadeMaxima, Math.max(2, tamanhoJogo - 1))}
                    onChange={e => setSimilaridadeMaxima(Number(e.target.value))}
                    className="w-full accent-emerald-700 cursor-pointer"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* COLUNA DIREITA (8 cols): OS NÚMEROS PRONTOS + COPIAR + COMPARTILHAR */}
        <div className="lg:col-span-8 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
            {/* Cabeçalho da Lista com Resumo de Valor */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Seus Números ({jogosBase.length} {jogosBase.length === 1 ? 'jogo' : 'jogos'})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {jogosBase[0]?.dezenas.length || tamanhoJogo} números por bilhete
                  <span aria-hidden="true" className="mx-1.5">·</span>
                  Custo total na lotérica:{' '}
                  <strong className="text-slate-900 font-mono">
                    R$ {custoPorSorteioLote.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                  </strong>
                  {abaModo === 'bolao' && qtdPessoasBolao > 0 && (
                    <>
                      <span aria-hidden="true" className="mx-1.5">·</span>
                      <span className="text-emerald-800 font-semibold">
                        R$ {(custoPorSorteioLote / qtdPessoasBolao).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}/pessoa
                      </span>
                    </>
                  )}
                </p>
              </div>

              <button
                type="button"
                onClick={() => gerarNovosJogos()}
                className="px-4 py-2 min-h-[40px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs transition-all tap-press inline-flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                <span>Trocar Números</span>
              </button>
            </div>

            {/* Barra de Botões de Cópia e WhatsApp (A PROVA DE BURRO!) */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopiarTodos}
                className={`px-4 py-2.5 min-h-[44px] rounded-xl text-xs font-bold transition-all tap-press inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                  copiadoTodos
                    ? 'bg-emerald-700 text-white'
                    : 'bg-slate-900 hover:bg-slate-800 text-white'
                }`}
              >
                {copiadoTodos ? <Check className="w-4 h-4 shrink-0" /> : <Copy className="w-4 h-4 shrink-0" />}
                <span>{copiadoTodos ? 'Todos Copiados!' : 'Copiar Todos os Jogos'}</span>
              </button>

              <a
                href={linkWhatsApp}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2.5 min-h-[44px] rounded-xl text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white transition-all tap-press inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Share2 className="w-4 h-4 shrink-0" />
                <span>Mandar no WhatsApp</span>
              </a>

              <button
                type="button"
                onClick={handleCopiarWhatsApp}
                className={`px-3.5 py-2.5 min-h-[44px] rounded-xl text-xs font-semibold transition-all tap-press inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 border ${
                  copiadoWhatsApp
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                    : 'bg-white hover:bg-slate-50 border-slate-300 text-slate-700'
                }`}
              >
                {copiadoWhatsApp ? <Check className="w-4 h-4 shrink-0" /> : <Copy className="w-4 h-4 shrink-0" />}
                <span>{copiadoWhatsApp ? 'Texto Copiado!' : 'Copiar p/ Grupo'}</span>
              </button>

              <button
                type="button"
                onClick={() => salvarLoteEmMinhasApostas(true)}
                className="px-3.5 py-2.5 min-h-[44px] rounded-xl text-xs font-semibold bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 transition-all tap-press inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                title="Guardar todos esses jogos em Minhas Apostas para conferir depois do sorteio"
              >
                <BookmarkPlus className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>Guardar Jogos</span>
              </button>
            </div>

            {/* Lista Limpa de Jogos com Botão Copiar Individual */}
            <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
              {jogos.map((j, idx) => {
                const ehAtivo = simuladorAberto && jogoAtivo?.id === j.id;
                const foiCopiado = copiadoJogoId === j.id;
                const foiSalvo = salvoIndividualId === j.id;

                return (
                  <div
                    key={j.id}
                    onClick={() => {
                      if (simuladorAberto) setJogoSelecionadoId(j.id);
                    }}
                    className={`p-3.5 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      ehAtivo
                        ? 'border-emerald-600 bg-emerald-50/40'
                        : 'border-slate-200/90 bg-slate-50/60 hover:bg-slate-50'
                    } ${simuladorAberto ? 'cursor-pointer' : ''}`}
                  >
                    <div className="space-y-2 min-w-0">
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-mono font-bold text-slate-500 w-14 shrink-0">
                          Jogo {idx + 1}
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {j.dezenas.map((d, dIdx) => (
                            <span
                              key={`jogo-ball-${j.id}-${dIdx}-${d}`}
                              className="w-9 h-9 rounded-full text-white font-mono text-sm font-bold flex items-center justify-center lottery-ball shrink-0"
                              style={{ backgroundColor: config.corTema.primaryHex }}
                            >
                              {String(d).padStart(2, '0')}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="text-[11px] text-slate-500 pl-16 sm:pl-[68px] flex flex-wrap items-center gap-1.5">
                        <span className="font-mono font-semibold text-slate-700">
                          R$ {j.metricas.custoOficial.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {j.metricas.inedito ? 'Combinação nunca sorteada' : 'Já saiu no passado'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          handleCopiarUmJogo(j);
                        }}
                        className={`px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-bold transition-all tap-press inline-flex items-center gap-1.5 border whitespace-nowrap ${
                          foiCopiado
                            ? 'bg-emerald-700 border-emerald-700 text-white'
                            : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100'
                        }`}
                      >
                        {foiCopiado ? <Check className="w-3.5 h-3.5 shrink-0" /> : <Copy className="w-3.5 h-3.5 shrink-0" />}
                        <span>{foiCopiado ? 'Copiado!' : 'Copiar'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          salvarUmJogo(j, idx);
                        }}
                        title="Salvar este jogo em Minhas Apostas"
                        aria-label="Salvar este jogo"
                        className={`p-2 min-h-[40px] min-w-[40px] rounded-xl border transition-all tap-press inline-flex items-center justify-center ${
                          foiSalvo
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                            : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {foiSalvo ? <Check className="w-4 h-4" /> : <BookmarkPlus className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* GAVETA OPCIONAL (FECHADA POR PADRÃO): SIMULAÇÃO HISTÓRICA & ESTATÍSTICAS */}
          <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-2xs">
            <button
              type="button"
              onClick={() => setSimuladorAberto(!simuladorAberto)}
              className="w-full px-5 py-4 min-h-[48px] flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <BarChart3 className="w-4 h-4 text-slate-500 shrink-0" />
                <div>
                  <span className="text-xs font-bold text-slate-800 block">
                    Curioso? Testar estes jogos contra sorteios passados (Opcional)
                  </span>
                  <span className="text-[11px] text-slate-500 block">
                    Veja se estes números já teriam acertado Quadra, Quina ou Sena no histórico e baixe em Excel.
                  </span>
                </div>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                  simuladorAberto ? 'rotate-180' : ''
                }`}
              />
            </button>

            {simuladorAberto && (
              <div className="p-5 pt-3 border-t border-slate-100 space-y-5 animate-dialog">
                {/* Barra de Ações Técnicas */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEscopoSimulacao('mais_recente')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                        escopoSimulacao === 'mais_recente'
                          ? 'bg-emerald-800 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      Último Sorteio (#{concursos[0]?.numero ?? '-'})
                    </button>
                    <button
                      type="button"
                      onClick={() => setEscopoSimulacao('especifico')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                        escopoSimulacao === 'especifico'
                          ? 'bg-emerald-800 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      Concurso Específico
                    </button>
                    <button
                      type="button"
                      onClick={() => setEscopoSimulacao('todos')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                        escopoSimulacao === 'todos'
                          ? 'bg-emerald-800 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      Todos os {concursos.length.toLocaleString('pt-BR')} Sorteios
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setMostrarModalCriterios(true)}
                      className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1.5"
                    >
                      <Sliders className="w-3.5 h-3.5" />
                      <span>Critérios</span>
                    </button>
                    <button
                      type="button"
                      onClick={exportarJogosCSV}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg inline-flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Excel (CSV)</span>
                    </button>
                  </div>
                </div>

                {escopoSimulacao === 'especifico' && concursos.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200">
                    <Calendar className="w-3.5 h-3.5 text-emerald-700" />
                    <span className="font-medium text-slate-700">Concurso:</span>
                    <input
                      type="number"
                      min={1}
                      value={numeroConcursoEspecifico || ''}
                      onChange={e => setNumeroConcursoEspecifico(Number(e.target.value))}
                      className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs"
                    />
                    <select
                      value={concursoEspecificoEncontrado?.numero || ''}
                      onChange={e => setNumeroConcursoEspecifico(Number(e.target.value))}
                      className="flex-1 min-w-[180px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs"
                    >
                      {concursos.slice(0, 150).map(c => (
                        <option key={`opt-conc-${c.numero}`} value={c.numero}>
                          #{c.numero} · {c.data}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Resumo da Simulação */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                    <span className="text-[10px] text-slate-500 font-sans block">PRÊMIOS NO RECORTE</span>
                    <span className="text-base font-bold text-emerald-800 block mt-0.5 tabular-nums">
                      R$ {resumoLote.ganhosTotais.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </span>
                    <span className="text-[10px] text-slate-500 font-sans">
                      {resumoLote.totalPremiacoes} acerto(s) premiado(s)
                    </span>
                  </div>

                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                    <span className="text-[10px] text-slate-500 font-sans block">CUSTO SIMULADO</span>
                    <span className="text-base font-bold text-slate-900 block mt-0.5 tabular-nums">
                      R$ {(resumoLote.custoTotalReal ?? resumoLote.custoTotalOficial).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </span>
                    <span className="text-[10px] text-slate-500 font-sans tabular-nums">
                      {concursosAlvoSimulacao.length.toLocaleString('pt-BR')} sorteio(s)
                    </span>
                  </div>

                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                    <span className="text-[10px] text-slate-500 font-sans block">BALANÇO</span>
                    <span className={`text-base font-bold block mt-0.5 tabular-nums ${resumoLote.balancoLiquido >= 0 ? 'text-emerald-700' : 'text-slate-700'}`}>
                      {resumoLote.balancoLiquido >= 0 ? '+' : ''}R$ {resumoLote.balancoLiquido.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </span>
                    <span className="text-[10px] text-slate-500 font-sans">
                      {resumoLote.balancoLiquido >= 0 ? 'Positivo no período' : 'Saldo simulado'}
                    </span>
                  </div>

                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                    <span className="text-[10px] text-slate-500 font-sans block">MAIOR PRÊMIO</span>
                    <span className="text-base font-bold text-amber-700 block mt-0.5 tabular-nums">
                      {resumoLote.maiorPremioIndividual
                        ? `R$ ${resumoLote.maiorPremioIndividual.valor.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}`
                        : 'R$ 0'}
                    </span>
                    <span className="text-[10px] text-slate-500 font-sans truncate block">
                      {resumoLote.maiorPremioIndividual
                        ? `Jogo #${resumoLote.maiorPremioIndividual.jogoIndex} (#${resumoLote.maiorPremioIndividual.concurso})`
                        : 'Nenhum neste recorte'}
                    </span>
                  </div>
                </div>

                {/* Detalhes do Jogo Ativo no Simulador */}
                {jogoAtivo && (
                  <div className="space-y-3 pt-2 border-t border-slate-100">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-slate-800">
                        Detalhes do Jogo #{jogos.findIndex(j => j.id === jogoAtivo.id) + 1} ({formatarDezenas(jogoAtivo.dezenas)})
                      </span>
                      <span className="font-mono text-slate-500">
                        Soma: {jogoAtivo.metricas.soma} · {jogoAtivo.metricas.pares}P/{jogoAtivo.metricas.impares}I · Primos: {jogoAtivo.metricas.primos}
                      </span>
                    </div>

                    {jogoAtivo.backtest && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center font-mono text-xs">
                        {config.faixasPremiacao.map((faixa, idx) => {
                          const premioInfo = jogoAtivo.backtest?.premiosPorFaixa?.find(
                            p => p.acertos === faixa.acertos
                          );
                          const totalPremiacoes = premioInfo?.premiacoes || 0;
                          const totalValorFaixa = premioInfo?.valorTotal || 0;
                          return (
                            <div
                              key={`faixa-card-${faixa.nomeFaixa}-${idx}`}
                              className={`p-2.5 rounded-xl border ${
                                totalPremiacoes > 0
                                  ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                                  : 'bg-slate-50 border-slate-200 text-slate-600'
                              }`}
                            >
                              <span className="text-[10px] font-sans block truncate">{faixa.nomeFaixa}</span>
                              <span className="font-bold block mt-0.5 tabular-nums">
                                {totalPremiacoes}× (R$ {totalValorFaixa.toLocaleString('pt-BR', { maximumFractionDigits: 0 })})
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
      )}

      {/* Modal de Configuração de Critérios de Pontuação */}
      {mostrarModalCriterios && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 animate-dialog">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900 tracking-tight">
                Critérios de Equilíbrio
              </h3>
              <button
                type="button"
                onClick={() => setMostrarModalCriterios(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {criterios.map((c, cIdx) => (
                <div
                  key={`crit-${c.id}-${cIdx}`}
                  className="p-3 bg-slate-50/80 rounded-xl border border-slate-200/80 space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-800">{c.nome}</span>
                    <span className="font-mono font-bold text-emerald-800">Peso: {c.peso}</span>
                  </div>
                  <p className="text-[11px] text-slate-500">{c.descricao}</p>
                  <input
                    type="range"
                    min={0}
                    max={50}
                    value={c.peso}
                    onChange={e => {
                      const novoPeso = Number(e.target.value);
                      setCriterios(
                        criterios.map(item => (item.id === c.id ? { ...item, peso: novoPeso } : item))
                      );
                    }}
                    className="w-full accent-emerald-700 cursor-pointer"
                  />
                </div>
              ))}
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setMostrarModalCriterios(false)}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold tap-press transition-colors"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
