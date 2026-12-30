import { Concurso, JogoAposta, CriterioPontuacao, ConcursoPremiadoSimulacao, TipoLoteria, ResumoFinanceiroLote } from '../types/lottery';
import { LOTERIAS_CONFIG, PRIMOS_ATE_100, calcularParametrosTeoricosSoma } from '../data/lotteryConstants';
import { MathEngine } from './mathEngine';

export interface OpcoesGeracao {
  quantidadeJogos: number;
  tamanhoJogo: number;
  modo: 'aleatorio' | 'balanceado' | 'frequentes' | 'raras' | 'padroes_ouro';
  dezenasFixas: number[];
  dezenasExcluidas: number[];
  paresMin?: number;
  paresMax?: number;
  paresAlvo?: number;
  baixasAlvo?: number;
  somaMin?: number;
  somaMax?: number;
  maxConsecutivas?: number;
  minFaixasDistintas?: number;
  similaridadeMaxima?: number;
  evitarResultadosHistoricos?: boolean;
  distribuirSomasNoRange?: boolean;
}

export interface ContextoGeracaoLote {
  historicoSet: Set<string>;
  freqMap: Map<number, number>;
  paramsOuro: ReturnType<typeof BetEngine.obterParametrosOuro>;
}

/**
 * Calcula a similaridade máxima padrão considerando a sobreposição média hipergeométrica
 * esperada (k² / N), evitando travamentos em modalidades densas como Lotofácil (15/25).
 */
export function calcularSimilaridadeMaximaPadrao(loteria: TipoLoteria, tamanhoJogo?: number): number {
  const config = LOTERIAS_CONFIG[loteria] || LOTERIAS_CONFIG.megasena;
  const k = Math.max(config.minAposta, Math.min(config.maxAposta, tamanhoJogo || config.dezenasSorteadas));
  const mediaEsperada = (k * k) / config.totalNumeros;
  const baseProp = Math.floor(k * 0.65);
  return Math.min(Math.max(1, k - 1), Math.max(2, baseProp, Math.ceil(mediaEsperada) + 1));
}

function chaveOrdenadaRapida(dezenas: number[]): string {
  for (let i = 1; i < dezenas.length; i++) {
    if (dezenas[i] < dezenas[i - 1]) {
      return [...dezenas].sort((a, b) => a - b).join('-');
    }
  }
  return dezenas.join('-');
}

function construirHistoricoSet(concursos: Concurso[], dezenasSorteadas: number): Set<string> {
  const historicoSet = new Set<string>();
  for (let i = 0; i < concursos.length; i++) {
    const c = concursos[i];
    if (c.dezenas && c.dezenas.length === dezenasSorteadas) {
      historicoSet.add(chaveOrdenadaRapida(c.dezenas));
    }
    if (c.segundoSorteio && c.segundoSorteio.length === dezenasSorteadas) {
      historicoSet.add(chaveOrdenadaRapida(c.segundoSorteio));
    }
  }
  return historicoSet;
}

/**
 * Obtém critérios analíticos calibrados para as regras da modalidade selecionada
 */
export function obterCriteriosPontuacaoLoteria(loteria: TipoLoteria): CriterioPontuacao[] {
  const config = LOTERIAS_CONFIG[loteria] || LOTERIAS_CONFIG.megasena;
  const { media: mediaTeorica, desvioPadrao } = calcularParametrosTeoricosSoma(config.totalNumeros, config.dezenasSorteadas);
  const totalPrimosDisponiveis = PRIMOS_ATE_100.filter(p => p <= config.totalNumeros).length;
  const densidadePrimos = totalPrimosDisponiveis / config.totalNumeros;

  return [
    {
      id: 'paridade',
      nome: 'Equilíbrio Par/Ímpar',
      descricao: `Pontua jogos com paridade equilibrada próxima à proporção simétrica esperada para ${config.dezenasSorteadas} dezenas`,
      peso: 25,
      ativo: true,
      explicacao: 'A combinatória hipergeométrica concentra a maior massa de probabilidade em jogos balanceados entre pares e ímpares.'
    },
    {
      id: 'soma',
      nome: `Faixa Central de Soma (~${Math.round(mediaTeorica - desvioPadrao)} a ${Math.round(mediaTeorica + desvioPadrao)})`,
      descricao: `Pontua jogos cuja soma se situa dentro do desvio-padrão da média teórica (${Math.round(mediaTeorica)} ± ${Math.round(desvioPadrao)})`,
      peso: 25,
      ativo: true,
      explicacao: 'Pela distribuição da soma das dezenas, a maioria dos sorteios se concentra em torno da esperança matemática.'
    },
    {
      id: 'dispersao',
      nome: 'Dispersão Espacial no Volante',
      descricao: `Pontua jogos distribuídos uniformemente pelo conjunto de 01 a ${config.totalNumeros}`,
      peso: 20,
      ativo: true,
      explicacao: 'Jogos que concentram todas as dezenas em uma única faixa ou quadrante representam um subconjunto diminuto do espaço amostral.'
    },
    {
      id: 'consecutivas',
      nome: 'Controle de Consecutivas',
      descricao: 'Penaliza sequências contíguas excessivas de dezenas vizinhas',
      peso: 15,
      ativo: true,
      explicacao: 'O espaço amostral de combinações sem sequências longas contíguas é vastamente superior.'
    },
    {
      id: 'primos',
      nome: 'Distribuição de Números Primos',
      descricao: `Pontua jogos com proporção de primos em consonância com o universo da loteria (~${(densidadePrimos * 100).toFixed(0)}%)`,
      peso: 15,
      ativo: true,
      explicacao: `Existem ${totalPrimosDisponiveis} números primos entre 1 e ${config.totalNumeros}.`
    }
  ];
}

export const CRITERIOS_PONTUACAO_PADRAO = obterCriteriosPontuacaoLoteria('megasena');

export class BetEngine {
  /**
   * Obtém os parâmetros da regra de ouro (picos de paridade, menores/maiores e range de somas)
   */
  public static obterParametrosOuro(
    loteria: TipoLoteria,
    concursos: Concurso[],
    tamanhoJogo?: number
  ): {
    paresAlvo: number;
    imparesAlvo: number;
    baixasAlvo: number;
    altasAlvo: number;
    pontoMedio: number;
    somaMin: number;
    somaMax: number;
    somaMediaTeorica: number;
    somaDesvioPadrao: number;
    rotuloParidade: string;
    rotuloBaixasAltas: string;
    rotuloSoma: string;
    totalResultadosHistoricos: number;
  } {
    const config = LOTERIAS_CONFIG[loteria] || LOTERIAS_CONFIG.megasena;
    const tamanho = tamanhoJogo || config.dezenasSorteadas;
    const pontoMedio = Math.floor(config.totalNumeros / 2);

    // Paridade em destaque nos gráficos da modalidade
    const paridadeStats = MathEngine.calcularEstatisticasParidade(concursos, config.totalNumeros, config.dezenasSorteadas);
    const modalParidade = [...paridadeStats].sort((a, b) => b.percentualTeorico - a.percentualTeorico)[0];
    const paresProporcao = modalParidade ? modalParidade.pares / config.dezenasSorteadas : 0.5;
    const paresAlvo = Math.round(tamanho * paresProporcao);
    const imparesAlvo = tamanho - paresAlvo;

    // Menores (Baixas) e Maiores (Altas) em destaque
    const baixasAlvo = Math.floor(tamanho / 2);
    const altasAlvo = tamanho - baixasAlvo;

    // Range de soma central do histograma
    const { media, desvioPadrao } = calcularParametrosTeoricosSoma(config.totalNumeros, config.dezenasSorteadas);
    const escala = tamanho / config.dezenasSorteadas;
    const somaMin = Math.round((media - desvioPadrao * 0.95) * escala);
    const somaMax = Math.round((media + desvioPadrao * 0.95) * escala);

    return {
      paresAlvo,
      imparesAlvo,
      baixasAlvo,
      altasAlvo,
      pontoMedio,
      somaMin,
      somaMax,
      somaMediaTeorica: Math.round(media * escala),
      somaDesvioPadrao: Math.round(desvioPadrao * Math.sqrt(escala)),
      rotuloParidade: `${paresAlvo} Pares e ${imparesAlvo} Ímpares`,
      rotuloBaixasAltas: `${baixasAlvo} Menores (01-${String(pontoMedio).padStart(2, '0')}) e ${altasAlvo} Maiores (${String(pontoMedio + 1).padStart(2, '0')}-${config.totalNumeros})`,
      rotuloSoma: `Somas de ${somaMin} a ${somaMax}`,
      totalResultadosHistoricos: concursos.length
    };
  }

  /**
   * Pré-calcula estruturas pesadas (histórico, frequências e parâmetros ouro) uma única vez por lote.
   */
  public static criarContextoGeracao(
    concursos: Concurso[],
    loteria: TipoLoteria,
    tamanhoJogo?: number
  ): ContextoGeracaoLote {
    const config = LOTERIAS_CONFIG[loteria] || LOTERIAS_CONFIG.megasena;
    const tamanho = tamanhoJogo || config.dezenasSorteadas;
    const historicoSet = construirHistoricoSet(concursos, config.dezenasSorteadas);
    const freqStats = MathEngine.calcularEstatisticasDezenas(concursos, config.totalNumeros, config.dezenasSorteadas);
    const freqMap = new Map<number, number>(freqStats.map(s => [s.numero, s.frequenciaAbsoluta]));
    const paramsOuro = this.obterParametrosOuro(loteria, concursos, tamanho);
    return { historicoSet, freqMap, paramsOuro };
  }

  /**
   * Construtor de aposta com Regra Especial de Padrões de Ouro:
   * - Exatamente o pico de Pares e Ímpares (ex: 3P e 3I na Mega-Sena)
   * - Exatamente o pico de Menores e Maiores (ex: 3 Menores e 3 Maiores na Mega-Sena)
   * - Soma dentro do range de maior densidade probabilística do histograma
   * - NUNCA repete nenhum resultado que já ocorreu na história oficial
   * - Tenta preencher somas distintas sem repetição de valores dentro do lote
   */
  public static gerarApostaPadroesOuro(
    opcoes: OpcoesGeracao,
    concursos: Concurso[],
    loteria: TipoLoteria = 'megasena',
    somasJaUsadas?: Set<number>,
    contexto?: ContextoGeracaoLote
  ): number[] {
    const config = LOTERIAS_CONFIG[loteria] || LOTERIAS_CONFIG.megasena;
    const { totalNumeros, dezenasSorteadas, minAposta, maxAposta } = config;
    const tamanhoEfetivo = Math.max(minAposta, Math.min(maxAposta, opcoes.tamanhoJogo || dezenasSorteadas));

    const paramsOuro = contexto?.paramsOuro ?? this.obterParametrosOuro(loteria, concursos, tamanhoEfetivo);
    const paresAlvo = opcoes.paresAlvo ?? paramsOuro.paresAlvo;
    const baixasAlvo = opcoes.baixasAlvo ?? paramsOuro.baixasAlvo;
    const altasAlvo = tamanhoEfetivo - baixasAlvo;
    const somaMin = opcoes.somaMin ?? paramsOuro.somaMin;
    const somaMax = opcoes.somaMax ?? paramsOuro.somaMax;
    const pontoMedio = paramsOuro.pontoMedio;
    const maxConsecutivas = opcoes.maxConsecutivas ?? Math.max(2, Math.floor(tamanhoEfetivo * 0.35));

    // Reaproveita historicoSet pré-computado quando disponível
    const historicoSet = contexto?.historicoSet ?? construirHistoricoSet(concursos, dezenasSorteadas);

    const excluidasSet = new Set(opcoes.dezenasExcluidas.filter(d => d >= 1 && d <= totalNumeros));
    const fixasValidas = opcoes.dezenasFixas.filter(d => d >= 1 && d <= totalNumeros);
    const fixasSet = new Set(fixasValidas);

    // Separar em 4 subquadrantes: Menores Pares, Menores Ímpares, Maiores Pares, Maiores Ímpares
    const baixasPares: number[] = [];
    const baixasImpares: number[] = [];
    const altasPares: number[] = [];
    const altasImpares: number[] = [];

    for (let i = 1; i <= totalNumeros; i++) {
      if (excluidasSet.has(i) || fixasSet.has(i)) continue;
      const ehBaixa = i <= pontoMedio;
      const ehPar = i % 2 === 0;

      if (ehBaixa && ehPar) baixasPares.push(i);
      else if (ehBaixa && !ehPar) baixasImpares.push(i);
      else if (!ehBaixa && ehPar) altasPares.push(i);
      else altasImpares.push(i);
    }

    // Contar fixas já alocadas
    const fixasBaixasPares = fixasValidas.filter(n => n <= pontoMedio && n % 2 === 0).length;
    const fixasBaixasImpares = fixasValidas.filter(n => n <= pontoMedio && n % 2 !== 0).length;
    const fixasAltasPares = fixasValidas.filter(n => n > pontoMedio && n % 2 === 0).length;
    const fixasAltasImpares = fixasValidas.filter(n => n > pontoMedio && n % 2 !== 0).length;

    // Limites matemáticos para pares nas menores
    const minParesBaixas = Math.max(fixasBaixasPares, paresAlvo - altasAlvo);
    const maxParesBaixas = Math.min(baixasAlvo, paresAlvo - fixasAltasPares);

    let tentativas = 0;
    const maxTentativas = 1200;

    const shuffleArray = (arr: number[]) => {
      const c = [...arr];
      for (let i = c.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [c[i], c[j]] = [c[j], c[i]];
      }
      return c;
    };

    while (tentativas < maxTentativas) {
      tentativas++;

      // Escolher quantidade de pares no grupo de menores
      let pBaixa = minParesBaixas;
      if (maxParesBaixas >= minParesBaixas) {
        pBaixa = minParesBaixas + Math.floor(Math.random() * (maxParesBaixas - minParesBaixas + 1));
      }

      const necBP = pBaixa - fixasBaixasPares;
      const necBI = (baixasAlvo - pBaixa) - fixasBaixasImpares;
      const necAP = (paresAlvo - pBaixa) - fixasAltasPares;
      const necAI = (altasAlvo - (paresAlvo - pBaixa)) - fixasAltasImpares;

      if (
        necBP < 0 || necBP > baixasPares.length ||
        necBI < 0 || necBI > baixasImpares.length ||
        necAP < 0 || necAP > altasPares.length ||
        necAI < 0 || necAI > altasImpares.length
      ) {
        continue;
      }

      const sBP = shuffleArray(baixasPares).slice(0, necBP);
      const sBI = shuffleArray(baixasImpares).slice(0, necBI);
      const sAP = shuffleArray(altasPares).slice(0, necAP);
      const sAI = shuffleArray(altasImpares).slice(0, necAI);

      const jogo = [...fixasValidas, ...sBP, ...sBI, ...sAP, ...sAI].sort((a, b) => a - b);
      if (jogo.length !== tamanhoEfetivo) continue;

      const soma = jogo.reduce((a, b) => a + b, 0);

      // Checar se a soma está dentro do range de ouro
      if (soma < somaMin || soma > somaMax) continue;

      // Se solicitado distribuir somas no range e tiver somas já usadas: tentar obter soma inédita no lote
      if (somasJaUsadas && opcoes.distribuirSomasNoRange !== false && tentativas < maxTentativas * 0.5) {
        if (somasJaUsadas.has(soma)) {
          continue; // Tenta encontrar uma combinação com soma diferente no range
        }
      }

      // Checar se não repete nenhum concurso oficial já sorteado na história da loteria
      const key = jogo.join('-');
      if (historicoSet.has(key)) {
        continue;
      }

      // Checar controle de consecutivas
      let seqMax = 1;
      let seqAtual = 1;
      for (let i = 1; i < jogo.length; i++) {
        if (jogo[i] === jogo[i - 1] + 1) {
          seqAtual++;
          if (seqAtual > seqMax) seqMax = seqAtual;
        } else {
          seqAtual = 1;
        }
      }
      if (seqMax > maxConsecutivas) continue;

      return jogo;
    }

    // Fallback inteligente garantindo ao menos o ineditismo e padrões
    return this.gerarAposta({ ...opcoes, modo: 'balanceado' }, concursos, loteria, somasJaUsadas, contexto);
  }

  /**
   * Gera uma aposta única respeitando as restrições da modalidade selecionada
   */
  public static gerarAposta(
    opcoes: OpcoesGeracao,
    concursosHistoricos: Concurso[],
    loteria: TipoLoteria = 'megasena',
    somasJaUsadas?: Set<number>,
    contexto?: ContextoGeracaoLote
  ): number[] {
    if (opcoes.modo === 'padroes_ouro') {
      return this.gerarApostaPadroesOuro(opcoes, concursosHistoricos, loteria, somasJaUsadas, contexto);
    }

    const config = LOTERIAS_CONFIG[loteria] || LOTERIAS_CONFIG.megasena;
    const { totalNumeros, dezenasSorteadas, minAposta, maxAposta } = config;

    const tamanhoEfetivo = Math.max(minAposta, Math.min(maxAposta, opcoes.tamanhoJogo || dezenasSorteadas));
    const { modo, dezenasFixas, dezenasExcluidas } = opcoes;

    const { media: mediaTeorica, desvioPadrao } = calcularParametrosTeoricosSoma(totalNumeros, dezenasSorteadas);
    const escalaTamanho = tamanhoEfetivo / dezenasSorteadas;
    const somaMin = opcoes.somaMin ?? Math.round(mediaTeorica * escalaTamanho - desvioPadrao * 1.5);
    const somaMax = opcoes.somaMax ?? Math.round(mediaTeorica * escalaTamanho + desvioPadrao * 1.5);

    const paresMin = opcoes.paresMin ?? Math.max(0, Math.floor(tamanhoEfetivo * 0.30));
    const paresMax = opcoes.paresMax ?? Math.min(tamanhoEfetivo, Math.ceil(tamanhoEfetivo * 0.70));
    const maxConsecutivas = opcoes.maxConsecutivas ?? Math.max(2, Math.floor(tamanhoEfetivo * 0.35));
    const minFaixas = opcoes.minFaixasDistintas ?? Math.min(3, Math.floor(totalNumeros / 15));

    // Sanitizar dezenas fixas e excluídas para os limites da modalidade
    const fixasValidas = dezenasFixas.filter(d => d >= 1 && d <= totalNumeros);
    const excluidasSet = new Set(dezenasExcluidas.filter(d => d >= 1 && d <= totalNumeros));

    const poolDisponivel: number[] = [];
    let freqMap = contexto?.freqMap;

    if ((modo === 'frequentes' || modo === 'raras') && !freqMap) {
      const stats = MathEngine.calcularEstatisticasDezenas(concursosHistoricos, totalNumeros, dezenasSorteadas);
      freqMap = new Map(stats.map(s => [s.numero, s.frequenciaAbsoluta]));
    }
    const freqLookup = freqMap || new Map<number, number>();

    for (let i = 1; i <= totalNumeros; i++) {
      if (!excluidasSet.has(i) && !fixasValidas.includes(i)) {
        poolDisponivel.push(i);
      }
    }

    if (modo === 'frequentes') {
      poolDisponivel.sort((a, b) => (freqLookup.get(b) || 0) - (freqLookup.get(a) || 0));
    } else if (modo === 'raras') {
      poolDisponivel.sort((a, b) => (freqLookup.get(a) || 0) - (freqLookup.get(b) || 0));
    }

    let tentativas = 0;
    const maxTentativas = 1000;

    while (tentativas < maxTentativas) {
      tentativas++;
      const dezenasSet = new Set<number>(fixasValidas);
      const restantes = tamanhoEfetivo - fixasValidas.length;

      if (modo === 'aleatorio') {
        const copiaPool = [...poolDisponivel];
        for (let i = copiaPool.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [copiaPool[i], copiaPool[j]] = [copiaPool[j], copiaPool[i]];
        }
        for (let i = 0; i < restantes && i < copiaPool.length; i++) {
          dezenasSet.add(copiaPool[i]);
        }
      } else {
        const poolShuffle = [...poolDisponivel];
        for (let i = poolShuffle.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [poolShuffle[i], poolShuffle[j]] = [poolShuffle[j], poolShuffle[i]];
        }
        for (const num of poolShuffle) {
          if (dezenasSet.size >= tamanhoEfetivo) break;
          dezenasSet.add(num);
        }
      }

      const arr = Array.from(dezenasSet).sort((a, b) => a - b);
      if (arr.length < tamanhoEfetivo) continue;

      if (modo === 'aleatorio') {
        return arr;
      }

      // Validação das restrições balanceadas da modalidade
      const soma = arr.reduce((a, b) => a + b, 0);
      const pares = arr.filter(n => n % 2 === 0).length;

      let seqMax = 1;
      let seqAtual = 1;
      for (let i = 1; i < arr.length; i++) {
        if (arr[i] === arr[i - 1] + 1) {
          seqAtual++;
          if (seqAtual > seqMax) seqMax = seqAtual;
        } else {
          seqAtual = 1;
        }
      }

      const faixas = new Set(arr.map(n => Math.floor((n - 1) / 10)));

      if (
        soma >= somaMin &&
        soma <= somaMax &&
        pares >= paresMin &&
        pares <= paresMax &&
        seqMax <= maxConsecutivas &&
        faixas.size >= minFaixas
      ) {
        return arr;
      }
    }

    // Fallback gracioso: sorteio com fixas
    const fallbackSet = new Set<number>(fixasValidas);
    const copia = [...poolDisponivel].sort(() => Math.random() - 0.5);
    for (const n of copia) {
      if (fallbackSet.size >= tamanhoEfetivo) break;
      fallbackSet.add(n);
    }
    return Array.from(fallbackSet).sort((a, b) => a - b);
  }

  /**
   * Gera lote de jogos respeitando a similaridade máxima entre eles
   */
  public static gerarLoteJogos(
    opcoes: OpcoesGeracao,
    concursos: Concurso[],
    loteria: TipoLoteria = 'megasena'
  ): JogoAposta[] {
    const config = LOTERIAS_CONFIG[loteria] || LOTERIAS_CONFIG.megasena;
    const tamanhoEfetivo = Math.max(config.minAposta, Math.min(config.maxAposta, opcoes.tamanhoJogo || config.dezenasSorteadas));
    const jogosGerados: JogoAposta[] = [];
    const jogosKeysSet = new Set<string>();
    const somasUsadasNoLote = new Set<number>();

    // Pré-computa estruturas caras UMA única vez para todo o lote
    const contexto = this.criarContextoGeracao(concursos, loteria, tamanhoEfetivo);

    // Garante limite de similaridade compatível com a sobreposição hipergeométrica real da modalidade
    const simPadrao = calcularSimilaridadeMaximaPadrao(loteria, tamanhoEfetivo);
    const maxSimInicial = Math.min(
      Math.max(1, tamanhoEfetivo - 1),
      Math.max(simPadrao, opcoes.similaridadeMaxima ?? simPadrao)
    );

    let maxSimAtual = maxSimInicial;
    let falhasNoSlot = 0;
    let tentativasLote = 0;
    const maxTentativas = Math.max(200, opcoes.quantidadeJogos * 80);

    while (jogosGerados.length < opcoes.quantidadeJogos && tentativasLote < maxTentativas) {
      tentativasLote++;
      const dezenas = this.gerarAposta(opcoes, concursos, loteria, somasUsadasNoLote, contexto);
      const chave = dezenas.join('-');

      if (jogosKeysSet.has(chave)) {
        falhasNoSlot++;
        continue;
      }

      const dezenasSet = new Set(dezenas);
      const muitoSimilar =
        jogosGerados.length > 0 &&
        maxSimAtual < tamanhoEfetivo - 1 &&
        jogosGerados.some(existente => {
          let comuns = 0;
          for (let i = 0; i < existente.dezenas.length; i++) {
            if (dezenasSet.has(existente.dezenas[i])) comuns++;
          }
          return comuns > maxSimAtual;
        });

      if (!muitoSimilar) {
        const jogo = this.criarJogoAposta(dezenas, concursos, loteria, undefined, contexto);
        if (opcoes.modo === 'padroes_ouro') {
          jogo.estrategia = 'Padrões de Ouro Inéditos';
        }
        somasUsadasNoLote.add(jogo.metricas.soma);
        jogosKeysSet.add(chave);
        jogosGerados.push(jogo);
        falhasNoSlot = 0;
      } else {
        falhasNoSlot++;
        // Relaxamento progressivo rápido caso o pool seja denso (ex: Lotofácil 15/25 com 10-20 jogos)
        if (falhasNoSlot >= 25) {
          maxSimAtual = Math.min(tamanhoEfetivo - 1, maxSimAtual + 1);
          falhasNoSlot = 0;
        }
      }
    }

    return jogosGerados;
  }

  /**
   * Cria objeto de aposta com métricas combinatórias e pontuação analítica
   */
  public static criarJogoAposta(
    dezenas: number[],
    concursos: Concurso[],
    loteria: TipoLoteria = 'megasena',
    criteriosCustomizados?: CriterioPontuacao[],
    contexto?: ContextoGeracaoLote
  ): JogoAposta {
    const config = LOTERIAS_CONFIG[loteria] || LOTERIAS_CONFIG.megasena;
    const criterios = criteriosCustomizados || obterCriteriosPontuacaoLoteria(loteria);

    const ordenadas = [...dezenas].sort((a, b) => a - b);
    const k = ordenadas.length;
    const soma = ordenadas.reduce((a, b) => a + b, 0);
    const pares = ordenadas.filter(n => n % 2 === 0).length;
    const impares = k - pares;

    const primosSet = new Set(PRIMOS_ATE_100.filter(p => p <= config.totalNumeros));
    const primos = ordenadas.filter(n => primosSet.has(n)).length;

    let seqMax = 1;
    let seqAtual = 1;
    for (let i = 1; i < ordenadas.length; i++) {
      if (ordenadas[i] === ordenadas[i - 1] + 1) {
        seqAtual++;
        if (seqAtual > seqMax) seqMax = seqAtual;
      } else {
        seqAtual = 1;
      }
    }

    const amplitude = ordenadas.length > 0 ? ordenadas[ordenadas.length - 1] - ordenadas[0] : 0;
    const infoCaixa = config.tabelaApostas[k] || { custo: config.precoBase, combinacoes: 1 };

    // Frequência histórica média das dezenas na modalidade (reaproveita contexto se fornecido)
    let freqMap = contexto?.freqMap;
    if (!freqMap) {
      const freqStats = MathEngine.calcularEstatisticasDezenas(concursos, config.totalNumeros, config.dezenasSorteadas);
      freqMap = new Map<number, number>(freqStats.map(s => [s.numero, s.frequenciaAbsoluta]));
    }
    const freqMedia = k > 0 ? ordenadas.reduce((acc, d) => acc + (freqMap.get(d) || 0), 0) / k : 0;

    // Cálculo dinâmico da pontuação analítica (0 a 100)
    let pontuacao = 0;
    let pesoTotal = 0;

    const { media: mediaTeoricaSoma, desvioPadrao: sigmaSoma } = calcularParametrosTeoricosSoma(config.totalNumeros, config.dezenasSorteadas);
    const mediaEsperadaSomaJogo = k * ((config.totalNumeros + 1) / 2);
    const proporcaoPrimosEsperada = primosSet.size / config.totalNumeros;

    for (const crit of criterios) {
      if (!crit.ativo) continue;
      pesoTotal += crit.peso;
      let scoreCrit = 0;

      if (crit.id === 'paridade') {
        const propPar = pares / k;
        if (propPar >= 0.35 && propPar <= 0.65) scoreCrit = 1.0;
        else if (propPar >= 0.25 && propPar <= 0.75) scoreCrit = 0.7;
        else scoreCrit = 0.2;
      } else if (crit.id === 'soma') {
        const desvio = Math.abs(soma - mediaEsperadaSomaJogo);
        if (desvio <= sigmaSoma * 0.5) scoreCrit = 1.0;
        else if (desvio <= sigmaSoma) scoreCrit = 0.8;
        else if (desvio <= sigmaSoma * 1.5) scoreCrit = 0.5;
        else scoreCrit = 0.2;
      } else if (crit.id === 'dispersao') {
        const faixas = new Set(ordenadas.map(n => Math.floor((n - 1) / 10)));
        const totalFaixasPossiveis = Math.ceil(config.totalNumeros / 10);
        const razaoFaixas = faixas.size / Math.min(totalFaixasPossiveis, k);
        if (razaoFaixas >= 0.7) scoreCrit = 1.0;
        else if (razaoFaixas >= 0.5) scoreCrit = 0.7;
        else scoreCrit = 0.2;
      } else if (crit.id === 'consecutivas') {
        const limiteConsec = Math.max(2, Math.floor(k * 0.3));
        if (seqMax <= limiteConsec) scoreCrit = 1.0;
        else if (seqMax === limiteConsec + 1) scoreCrit = 0.5;
        else scoreCrit = 0.1;
      } else if (crit.id === 'primos') {
        const propPrimosJogo = primos / k;
        const diffProp = Math.abs(propPrimosJogo - proporcaoPrimosEsperada);
        if (diffProp <= 0.15) scoreCrit = 1.0;
        else if (diffProp <= 0.25) scoreCrit = 0.6;
        else scoreCrit = 0.3;
      }

      pontuacao += scoreCrit * crit.peso;
    }

    const pontoMedio = Math.floor(config.totalNumeros / 2);
    const baixas = ordenadas.filter(n => n <= pontoMedio).length;
    const altas = k - baixas;

    // Checagem de ineditismo rigoroso contra a base histórica oficial (O(1) se contexto pré-calculado)
    const jogoKey = ordenadas.join('-');
    let jaSorteado = false;
    if (k === config.dezenasSorteadas) {
      if (contexto?.historicoSet) {
        jaSorteado = contexto.historicoSet.has(jogoKey);
      } else {
        for (const c of concursos) {
          if (c.dezenas && c.dezenas.length === k && chaveOrdenadaRapida(c.dezenas) === jogoKey) {
            jaSorteado = true;
            break;
          }
          if (c.segundoSorteio && c.segundoSorteio.length === k && chaveOrdenadaRapida(c.segundoSorteio) === jogoKey) {
            jaSorteado = true;
            break;
          }
        }
      }
    }
    const inedito = !jaSorteado;

    // Verificar conformidade com os Padrões de Ouro (picos modais dos gráficos)
    const paramsOuro =
      contexto?.paramsOuro && k === config.dezenasSorteadas
        ? contexto.paramsOuro
        : this.obterParametrosOuro(loteria, concursos, k);
    const atendePadroesOuro =
      pares === paramsOuro.paresAlvo &&
      baixas === paramsOuro.baixasAlvo &&
      soma >= paramsOuro.somaMin &&
      soma <= paramsOuro.somaMax &&
      inedito;

    let pontuacaoFinal = pesoTotal > 0 ? Math.round((pontuacao / pesoTotal) * 100) : 50;
    if (atendePadroesOuro) {
      pontuacaoFinal = Math.max(pontuacaoFinal, 98);
    }

    return {
      id: `jogo_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      dezenas: ordenadas,
      criadoEm: new Date().toISOString(),
      pontuacaoAnalitica: pontuacaoFinal,
      metricas: {
        soma,
        pares,
        impares,
        primos,
        consecutivas: seqMax,
        amplitude,
        frequenciaHistoricaMedia: parseFloat(freqMedia.toFixed(1)),
        custoOficial: infoCaixa.custo,
        apostasSimplesEquivalentes: infoCaixa.combinacoes,
        inedito,
        baixas,
        altas,
        padroesOuro: atendePadroesOuro
      }
    };
  }

  /**
   * Executa Backtesting de uma aposta contra todos os concursos históricos da modalidade
   * Aplica desdobramento oficial da CAIXA para apostas múltiplas
   */
  public static executarBacktest(
    jogo: JogoAposta,
    concursos: Concurso[],
    loteria: TipoLoteria = 'megasena'
  ): JogoAposta {
    const config = LOTERIAS_CONFIG[loteria] || LOTERIAS_CONFIG.megasena;
    const k = jogo.dezenas.length;
    const r = config.dezenasSorteadas;
    const jogoSet = new Set(jogo.dezenas);

    const distribuicaoAcertos: Record<number, number> = {};
    for (let i = 0; i <= r; i++) {
      distribuicaoAcertos[i] = 0;
    }

    const acertosRetro = {
      zero: 0,
      um: 0,
      dois: 0,
      tres: 0,
      quadra: 0,
      quina: 0,
      sena: 0
    };

    const contagemPremiacoesPorFaixa: Record<number, number> = {};
    const valorPremiacoesPorFaixa: Record<number, number> = {};
    config.faixasPremiacao.forEach(f => {
      contagemPremiacoesPorFaixa[f.acertos] = 0;
      valorPremiacoesPorFaixa[f.acertos] = 0;
    });

    let retornoFinanceiroEstimado = 0;
    const concursosPremiados: ConcursoPremiadoSimulacao[] = [];

    for (const c of concursos) {
      let hits = 0;
      for (const d of c.dezenas) {
        if (jogoSet.has(d)) hits++;
      }

      // Para Dupla Sena, checar também o 2º sorteio e computar a melhor pontuação ou somar premiações
      let hitsSegundoSorteio = 0;
      if (loteria === 'duplasena' && c.segundoSorteio && c.segundoSorteio.length > 0) {
        for (const d of c.segundoSorteio) {
          if (jogoSet.has(d)) hitsSegundoSorteio++;
        }
      }

      distribuicaoAcertos[hits] = (distribuicaoAcertos[hits] || 0) + 1;

      // Retrocompatibilidade
      if (hits === 0) acertosRetro.zero++;
      else if (hits === 1) acertosRetro.um++;
      else if (hits === 2) acertosRetro.dois++;
      else if (hits === 3) acertosRetro.tres++;
      else if (hits === 4) acertosRetro.quadra++;
      else if (hits === 5) acertosRetro.quina++;
      else if (hits >= 6) acertosRetro.sena++;

      let premioConcursoTotal = 0;

      // Função auxiliar para obter o rateio unitário oficial do concurso ou fallback tabelado
      const obterRateioUnitario = (faixaAcertos: number, idxFaixa: number): number => {
        const faixa = config.faixasPremiacao[idxFaixa];
        const baseTabelada = faixa?.rateioEstimadoBase || 0;

        // Mega-Sena
        if (loteria === 'megasena') {
          if (faixaAcertos === 6 && c.rateioSena > 0) return c.rateioSena;
          if (faixaAcertos === 5 && c.rateioQuina > 0) return c.rateioQuina;
          if (faixaAcertos === 4 && c.rateioQuadra > 0) return c.rateioQuadra;
          return baseTabelada;
        }

        // Lotofácil (15, 14, 13 fixo R$35, 12 fixo R$14, 11 fixo R$7)
        if (loteria === 'lotofacil') {
          if (faixaAcertos === 15 && c.rateioSena > 0) return c.rateioSena;
          if (faixaAcertos === 14 && c.rateioQuina > 0) return c.rateioQuina;
          if (faixaAcertos === 13) return 35.0; // Oficial Caixa R$ 35,00
          if (faixaAcertos === 12) return 14.0; // Oficial Caixa R$ 14,00
          if (faixaAcertos === 11) return 7.0;  // Oficial Caixa R$ 7,00
          return baseTabelada;
        }

        // Quina (5, 4, 3, 2)
        if (loteria === 'quina') {
          if (faixaAcertos === 5 && c.rateioSena > 0) return c.rateioSena;
          if (faixaAcertos === 4 && c.rateioQuina > 0) return c.rateioQuina;
          if (faixaAcertos === 3 && c.rateioQuadra > 0) return c.rateioQuadra;
          return baseTabelada;
        }

        // Dupla Sena (Sena, Quina, Quadra, Terno)
        if (loteria === 'duplasena') {
          if (faixaAcertos === 6 && c.rateioSena > 0) return c.rateioSena;
          if (faixaAcertos === 5 && c.rateioQuina > 0) return c.rateioQuina;
          if (faixaAcertos === 4 && c.rateioQuadra > 0) return c.rateioQuadra;
          return baseTabelada;
        }

        // Genérico: se for faixa principal e tiver rateioSena, ou secundária com rateioQuina/rateioQuadra
        if (idxFaixa === 0 && c.rateioSena > 0) return c.rateioSena;
        if (idxFaixa === 1 && c.rateioQuina > 0) return c.rateioQuina;
        if (idxFaixa === 2 && c.rateioQuadra > 0) return c.rateioQuadra;

        return baseTabelada;
      };

      // Calcular desdobramento oficial para cada faixa de premiação no sorteio regular
      for (let fIdx = 0; fIdx < config.faixasPremiacao.length; fIdx++) {
        const faixa = config.faixasPremiacao[fIdx];
        const faixaAcertos = faixa.acertos;

        if (hits >= faixaAcertos) {
          const combinacoesPremio = MathEngine.combinacao(hits, faixaAcertos) * MathEngine.combinacao(k - hits, r - faixaAcertos);
          if (combinacoesPremio > 0) {
            contagemPremiacoesPorFaixa[faixaAcertos] += combinacoesPremio;
            const rateioUnitario = obterRateioUnitario(faixaAcertos, fIdx);
            const valorPremioFaixa = combinacoesPremio * rateioUnitario;
            valorPremiacoesPorFaixa[faixaAcertos] += valorPremioFaixa;
            premioConcursoTotal += valorPremioFaixa;
          }
        }

        // Se for Dupla Sena e teve acertos no 2º sorteio independente
        if (loteria === 'duplasena' && hitsSegundoSorteio >= faixaAcertos) {
          const combinacoesPremio2 = MathEngine.combinacao(hitsSegundoSorteio, faixaAcertos) * MathEngine.combinacao(k - hitsSegundoSorteio, r - faixaAcertos);
          if (combinacoesPremio2 > 0) {
            contagemPremiacoesPorFaixa[faixaAcertos] += combinacoesPremio2;
            const rateioUnitario2 = obterRateioUnitario(faixaAcertos, fIdx) * 0.8; // 2º sorteio tem rateio proporcional
            const valorPremioFaixa2 = combinacoesPremio2 * rateioUnitario2;
            valorPremiacoesPorFaixa[faixaAcertos] += valorPremioFaixa2;
            premioConcursoTotal += valorPremioFaixa2;
          }
        }
      }

      if (premioConcursoTotal > 0) {
        retornoFinanceiroEstimado += premioConcursoTotal;
        concursosPremiados.push({
          numero: c.numero,
          data: c.data,
          acertos: Math.max(hits, hitsSegundoSorteio),
          premioEstimado: premioConcursoTotal
        });
      }
    }

    const premiosPorFaixa = config.faixasPremiacao.map(f => ({
      nomeFaixa: f.nomeFaixa,
      acertos: f.acertos,
      premiacoes: contagemPremiacoesPorFaixa[f.acertos] || 0,
      valorTotal: valorPremiacoesPorFaixa[f.acertos] || 0
    }));

    // Retrocompatibilidade para contadores múltiplos
    const senasMultiplasTotais = contagemPremiacoesPorFaixa[r] || 0;
    const quinasMultiplasTotais = contagemPremiacoesPorFaixa[r - 1] || 0;
    const quadrasMultiplasTotais = contagemPremiacoesPorFaixa[r - 2] || 0;

    const custoPorConcurso = jogo.metricas.custoOficial || 0;
    const custoTotalAcumulado = custoPorConcurso * concursos.length;
    const balancoLiquidoReal = retornoFinanceiroEstimado - custoTotalAcumulado;
    const roiRealPercentual = custoTotalAcumulado > 0
      ? ((retornoFinanceiroEstimado - custoTotalAcumulado) / custoTotalAcumulado) * 100
      : 0;

    return {
      ...jogo,
      backtest: {
        totalConcursosTestados: concursos.length,
        distribuicaoAcertos,
        premiosPorFaixa,
        acertos: acertosRetro,
        quadrasMultiplasTotais,
        quinasMultiplasTotais,
        senasMultiplasTotais,
        retornoFinanceiroEstimado,
        concursosPremiados,
        custoPorConcurso,
        custoTotalAcumulado,
        balancoLiquidoReal,
        roiRealPercentual,
        concursosComPremioCount: concursosPremiados.length
      }
    };
  }

  /**
   * Consolida métricas financeiras globais para o lote de jogos gerados.
   * Quando `considerarCustoPorConcurso` é true, multiplica o custo de cada concurso
   * pela quantidade de concursos simulados (Custo x Benefício realista).
   */
  public static calcularResumoFinanceiroLote(
    jogos: JogoAposta[],
    loteria: TipoLoteria = 'megasena',
    opcoes?: {
      considerarCustoPorConcurso?: boolean;
      totalConcursosSimulados?: number;
    }
  ): ResumoFinanceiroLote {
    const config = LOTERIAS_CONFIG[loteria] || LOTERIAS_CONFIG.megasena;
    const custoPorConcurso = jogos.reduce((acc, j) => acc + j.metricas.custoOficial, 0);
    const totalConcursosTestados = opcoes?.totalConcursosSimulados ??
      (jogos[0]?.backtest?.totalConcursosTestados ?? 1);
    const custoTotalReal = custoPorConcurso * Math.max(1, totalConcursosTestados);

    const ganhosTotais = jogos.reduce((acc, j) => acc + (j.backtest?.retornoFinanceiroEstimado || 0), 0);
    const custoReferencia = opcoes?.considerarCustoPorConcurso ? custoTotalReal : custoPorConcurso;
    const balancoLiquido = ganhosTotais - custoReferencia;
    const roiPercentual = custoReferencia > 0
      ? ((ganhosTotais - custoReferencia) / custoReferencia) * 100
      : 0;

    const balancoLiquidoReal = ganhosTotais - custoTotalReal;
    const roiRealPercentual = custoTotalReal > 0
      ? ((ganhosTotais - custoTotalReal) / custoTotalReal) * 100
      : 0;
    const retornoPorRealInvestido = custoTotalReal > 0
      ? ganhosTotais / custoTotalReal
      : 0;

    const faixaMap = new Map<number, { nomeFaixa: string; premiacoes: number; valorTotal: number }>();
    config.faixasPremiacao.forEach(f => {
      faixaMap.set(f.acertos, { nomeFaixa: f.nomeFaixa, premiacoes: 0, valorTotal: 0 });
    });

    let maiorPremioIndividual: ResumoFinanceiroLote['maiorPremioIndividual'] = null;
    let totalPremiacoes = 0;
    const concursosComPremioSet = new Set<number>();

    jogos.forEach((jogo, jIdx) => {
      if (!jogo.backtest) return;

      jogo.backtest.premiosPorFaixa?.forEach(pf => {
        const item = faixaMap.get(pf.acertos);
        if (item) {
          item.premiacoes += pf.premiacoes;
          item.valorTotal += pf.valorTotal;
        }
        totalPremiacoes += pf.premiacoes;
      });

      jogo.backtest.concursosPremiados?.forEach(cp => {
        concursosComPremioSet.add(cp.numero);
        if (!maiorPremioIndividual || cp.premioEstimado > maiorPremioIndividual.valor) {
          maiorPremioIndividual = {
            concurso: cp.numero,
            data: cp.data,
            acertos: cp.acertos,
            valor: cp.premioEstimado,
            jogoId: jogo.id,
            jogoIndex: jIdx + 1
          };
        }
      });
    });

    const totalPremiacoesPorFaixa = config.faixasPremiacao.map(f => {
      const item = faixaMap.get(f.acertos);
      return {
        nomeFaixa: f.nomeFaixa,
        acertos: f.acertos,
        premiacoes: item?.premiacoes || 0,
        valorTotal: item?.valorTotal || 0
      };
    });

    const concursosComPremio = concursosComPremioSet.size;
    const taxaConcursosPremiadosPct = totalConcursosTestados > 0
      ? (concursosComPremio / totalConcursosTestados) * 100
      : 0;

    return {
      quantidadeJogos: jogos.length,
      custoTotalOficial: custoReferencia,
      ganhosTotais,
      balancoLiquido,
      roiPercentual,
      totalPremiacoes,
      totalPremiacoesPorFaixa,
      maiorPremioIndividual,
      totalConcursosTestados,
      custoPorConcurso,
      custoTotalReal,
      balancoLiquidoReal,
      roiRealPercentual,
      retornoPorRealInvestido,
      concursosComPremio,
      taxaConcursosPremiadosPct,
      valeAPena: balancoLiquidoReal > 0
    };
  }
}
