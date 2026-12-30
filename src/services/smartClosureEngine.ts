import { Concurso, JogoAposta, TipoLoteria } from '../types/lottery';
import { LOTERIAS_CONFIG } from '../data/lotteryConstants';
import { BetEngine } from './betEngine';

export type EscopoConcursosFechamento = 'pagantes' | 'todos' | 'acumulados';

export type EstrategiaFechamento =
  | 'dupla_com_ternos_pagantes'
  | 'terno_com_duplas_pagantes'
  | 'hibrido_equilibrado'
  | 'cobertura_diversa';

export interface AnaliseDupla {
  dezenas: [number, number];
  chave: string;
  frequencia: number;
  frequenciaPagantes: number;
  atrasoAtual: number;
  lift: number;
}

export interface AnaliseTerno {
  dezenas: [number, number, number];
  chave: string;
  frequencia: number;
  frequenciaPagantes: number;
  atrasoAtual: number;
}

export interface DezenaSoltaEstatistica {
  dezena: number;
  frequencia: number;
  percentual: number;
  par: boolean;
  alta: boolean;
}

export interface PerfilSoltas {
  totalConcursos: number;
  totalDezenasSoltas: number;
  totalPares: number;
  totalImpares: number;
  pctPares: number;
  pctImpares: number;
  mediaParesPorConcurso: number;
  mediaImparesPorConcurso: number;
  mediaBaixasPorConcurso: number;
  mediaAltasPorConcurso: number;
  tendenciaParidade: 'equilibrada' | 'mais_pares' | 'mais_impares';
  topSoltas: DezenaSoltaEstatistica[];
}

export interface TernoAssociado {
  dezenas: [number, number, number];
  chave: string;
  frequencia: number;
  concursos: number[];
}

export interface DuplaAssociada {
  dezenas: [number, number];
  chave: string;
  frequencia: number;
  concursos: number[];
}

export interface DetalheAncoraDupla {
  dupla: [number, number];
  totalOcorrencias: number;
  ternosAssociados: TernoAssociado[];
  perfilSoltas: PerfilSoltas;
  concursosNumeros: number[];
}

export interface DetalheAncoraTerno {
  terno: [number, number, number];
  totalOcorrencias: number;
  duplasAssociadas: DuplaAssociada[];
  perfilSoltas: PerfilSoltas;
  concursosNumeros: number[];
}

export interface DiagnosticoFechamento {
  escopoSolicitado: EscopoConcursosFechamento;
  escopoEfetivo: EscopoConcursosFechamento;
  totalConcursosBase: number;
  totalConcursosAnalisados: number;
  totalConcursosPagantes: number;
  avisoAmostra: string | null;
  amostraLimitadaTernos: boolean;
  duplasMaisFrequentes: AnaliseDupla[];
  duplasMenosFrequentes: AnaliseDupla[];
  ternosMaisFrequentes: AnaliseTerno[];
  ternosMenosFrequentes: AnaliseTerno[];
  perfilSoltasDuplasTop: PerfilSoltas;
  perfilSoltasTernosTop: PerfilSoltas;
  chavesDuplasRaras: Set<string>;
  chavesTernosRaros: Set<string>;
}

export interface OpcoesFechamentoInteligente {
  loteria: TipoLoteria;
  escopo: EscopoConcursosFechamento;
  estrategia: EstrategiaFechamento;
  quantidadeJogos: number;
  tamanhoJogo: number;
  duplaAncora?: [number, number];
  ternoAncora?: [number, number, number];
  evitarDuplasRaras: boolean;
  evitarTernosRaros: boolean;
  respeitarParidadeSoltas: boolean;
  evitarResultadosHistoricos: boolean;
  dezenasFixas?: number[];
  dezenasExcluidas?: number[];
  semente?: number;
}

export interface JogoFechamento extends JogoAposta {
  origemAncora: string;
  duplasNovasCobertas: number;
  ternosNovosCobertos: number;
  soltasUsadas: number[];
  paresSoltas: number;
  imparesSoltas: number;
  duplasRarasNoJogo: number;
  ternosRarosNoJogo: number;
  scoreCombinatorio: number;
}

export interface MetricasCoberturaFechamento {
  totalJogos: number;
  totalDezenasUnicas: number;
  totalDuplasUnicas: number;
  totalTernosUnicos: number;
  duplasPossiveisNoPool: number;
  coberturaDuplasPoolPct: number;
  paresRarosEvitadosNoLote: number;
  ternosRarosEvitadosNoLote: number;
  jogosIneditos: number;
  mediaParesSoltas: number;
  mediaImparesSoltas: number;
  custoTotal: number;
  ancoraPrincipalRotulo: string;
}

export interface ResultadoFechamentoInteligente {
  jogos: JogoFechamento[];
  diagnostico: DiagnosticoFechamento;
  metricas: MetricasCoberturaFechamento;
  explicacaoRegras: string[];
  detalheDupla?: DetalheAncoraDupla;
  detalheTerno?: DetalheAncoraTerno;
}

/**
 * Gerador pseudoaleatório determinístico (Mulberry32) para reprodutibilidade
 * sem qualquer uso de IA ou caixa-preta.
 */
function criarRng(semente: number): () => number {
  let state = (semente >>> 0) || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function chaveDupla(a: number, b: number): string {
  return a < b ? `${a}-${b}` : `${b}-${a}`;
}

export function chaveTerno(a: number, b: number, c: number): string {
  const arr = [a, b, c].sort((x, y) => x - y);
  return `${arr[0]}-${arr[1]}-${arr[2]}`;
}

export function formatarDezena(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatarListaDezenas(nums: number[]): string {
  return nums.map(formatarDezena).join('-');
}

function extrairDuplas(dezenas: number[]): [number, number][] {
  const res: [number, number][] = [];
  const ord = [...dezenas].sort((a, b) => a - b);
  for (let i = 0; i < ord.length; i++) {
    for (let j = i + 1; j < ord.length; j++) {
      res.push([ord[i], ord[j]]);
    }
  }
  return res;
}

function extrairTernos(dezenas: number[]): [number, number, number][] {
  const res: [number, number, number][] = [];
  const ord = [...dezenas].sort((a, b) => a - b);
  for (let i = 0; i < ord.length; i++) {
    for (let j = i + 1; j < ord.length; j++) {
      for (let k = j + 1; k < ord.length; k++) {
        res.push([ord[i], ord[j], ord[k]]);
      }
    }
  }
  return res;
}

function chaveOrdenadaRapida(dezenas: number[]): string {
  for (let i = 1; i < dezenas.length; i++) {
    if (dezenas[i] < dezenas[i - 1]) {
      return [...dezenas].sort((a, b) => a - b).join('-');
    }
  }
  return dezenas.join('-');
}

function contarComunsOrdenados(a: number[], b: number[]): number {
  let i = 0;
  let j = 0;
  let comuns = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      comuns++;
      i++;
      j++;
    } else if (a[i] < b[j]) {
      i++;
    } else {
      j++;
    }
  }
  return comuns;
}

function extrairChavesDuplasOrdenadas(ord: number[]): string[] {
  const res: string[] = [];
  for (let i = 0; i < ord.length; i++) {
    for (let j = i + 1; j < ord.length; j++) {
      res.push(`${ord[i]}-${ord[j]}`);
    }
  }
  return res;
}

function extrairChavesTernosOrdenados(ord: number[]): string[] {
  const res: string[] = [];
  for (let i = 0; i < ord.length; i++) {
    for (let j = i + 1; j < ord.length; j++) {
      for (let k = j + 1; k < ord.length; k++) {
        res.push(`${ord[i]}-${ord[j]}-${ord[k]}`);
      }
    }
  }
  return res;
}

function combinacaoSimples(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  if (k === 0 || k === n) return 1;
  const kk = Math.min(k, n - k);
  let res = 1;
  for (let i = 1; i <= kk; i++) {
    res = (res * (n - i + 1)) / i;
  }
  return Math.round(res);
}

/**
 * Filtra os concursos conforme o escopo escolhido (pagantes, todos ou acumulados).
 * Caso haja poucos concursos pagantes na amostra local, faz fallback seguro e avisa.
 */
function filtrarConcursosPorEscopo(
  concursos: Concurso[],
  escopo: EscopoConcursosFechamento
): {
  selecionados: Concurso[];
  escopoEfetivo: EscopoConcursosFechamento;
  totalPagantes: number;
  avisoAmostra: string | null;
} {
  const ordenados = [...concursos].sort((a, b) => b.numero - a.numero);
  const pagantes = ordenados.filter(c => c.ganhadoresSena > 0);
  const acumulados = ordenados.filter(c => c.acumulado || c.ganhadoresSena === 0);

  if (escopo === 'pagantes') {
    if (pagantes.length >= 5) {
      return {
        selecionados: pagantes,
        escopoEfetivo: 'pagantes',
        totalPagantes: pagantes.length,
        avisoAmostra: null,
      };
    }
    if (pagantes.length > 0) {
      return {
        selecionados: pagantes,
        escopoEfetivo: 'pagantes',
        totalPagantes: pagantes.length,
        avisoAmostra: `Amostra pequena: apenas ${pagantes.length} sorteio(s) pagante(s) na base atual. Sincronize resultados para ampliar a precisão.`,
      };
    }
    return {
      selecionados: ordenados,
      escopoEfetivo: 'todos',
      totalPagantes: 0,
      avisoAmostra: 'Nenhum sorteio pagante registrado na base atual; usando todos os sorteios carregados como referência.',
    };
  }

  if (escopo === 'acumulados') {
    if (acumulados.length >= 5) {
      return {
        selecionados: acumulados,
        escopoEfetivo: 'acumulados',
        totalPagantes: pagantes.length,
        avisoAmostra: null,
      };
    }
    return {
      selecionados: ordenados,
      escopoEfetivo: 'todos',
      totalPagantes: pagantes.length,
      avisoAmostra: 'Poucos sorteios acumulados na base atual; usando todos os sorteios carregados.',
    };
  }

  return {
    selecionados: ordenados,
    escopoEfetivo: 'todos',
    totalPagantes: pagantes.length,
    avisoAmostra: null,
  };
}

function construirPerfilSoltas(
  contagemSoltas: Map<number, number>,
  totalConcursos: number,
  totalPares: number,
  totalImpares: number,
  totalBaixas: number,
  totalAltas: number,
  pontoMedio: number
): PerfilSoltas {
  const totalDezenasSoltas = totalPares + totalImpares;
  const pctPares = totalDezenasSoltas > 0 ? (totalPares / totalDezenasSoltas) * 100 : 50;
  const pctImpares = totalDezenasSoltas > 0 ? (totalImpares / totalDezenasSoltas) * 100 : 50;

  let tendenciaParidade: PerfilSoltas['tendenciaParidade'] = 'equilibrada';
  if (pctPares >= 53) tendenciaParidade = 'mais_pares';
  else if (pctImpares >= 53) tendenciaParidade = 'mais_impares';

  const topSoltas: DezenaSoltaEstatistica[] = Array.from(contagemSoltas.entries())
    .map(([dezena, frequencia]) => ({
      dezena,
      frequencia,
      percentual: totalConcursos > 0 ? parseFloat(((frequencia / totalConcursos) * 100).toFixed(1)) : 0,
      par: dezena % 2 === 0,
      alta: dezena > pontoMedio,
    }))
    .sort((a, b) => b.frequencia - a.frequencia || a.dezena - b.dezena)
    .slice(0, 15);

  return {
    totalConcursos,
    totalDezenasSoltas,
    totalPares,
    totalImpares,
    pctPares: parseFloat(pctPares.toFixed(1)),
    pctImpares: parseFloat(pctImpares.toFixed(1)),
    mediaParesPorConcurso: totalConcursos > 0 ? parseFloat((totalPares / totalConcursos).toFixed(2)) : 0,
    mediaImparesPorConcurso: totalConcursos > 0 ? parseFloat((totalImpares / totalConcursos).toFixed(2)) : 0,
    mediaBaixasPorConcurso: totalConcursos > 0 ? parseFloat((totalBaixas / totalConcursos).toFixed(2)) : 0,
    mediaAltasPorConcurso: totalConcursos > 0 ? parseFloat((totalAltas / totalConcursos).toFixed(2)) : 0,
    tendenciaParidade,
    topSoltas,
  };
}

/**
 * Analisa uma dupla específica dentro dos concursos selecionados:
 * - Quais ternos (3 dezenas) mais saíram junto com ela
 * - Quais dezenas "soltas" (complementares) mais apareceram junto com ela e sua paridade (par/ímpar)
 */
export function analisarDuplaComTernosESoltas(
  dupla: [number, number],
  concursos: Concurso[],
  totalNumeros: number
): DetalheAncoraDupla {
  const [d1, d2] = [...dupla].sort((a, b) => a - b) as [number, number];
  const pontoMedio = Math.floor(totalNumeros / 2);

  const contagemTernos = new Map<string, { dezenas: [number, number, number]; frequencia: number; concursos: number[] }>();
  const contagemSoltas = new Map<number, number>();
  const concursosNumeros: number[] = [];

  let totalPares = 0;
  let totalImpares = 0;
  let totalBaixas = 0;
  let totalAltas = 0;

  for (const c of concursos) {
    if (!c.dezenas.includes(d1) || !c.dezenas.includes(d2)) continue;
    concursosNumeros.push(c.numero);

    const soltas = c.dezenas.filter(n => n !== d1 && n !== d2);
    for (const s of soltas) {
      contagemSoltas.set(s, (contagemSoltas.get(s) || 0) + 1);
      if (s % 2 === 0) totalPares++;
      else totalImpares++;
      if (s <= pontoMedio) totalBaixas++;
      else totalAltas++;
    }

    // Ternos formados exclusivamente pelas demais dezenas (evita explosão em Lotofácil/Lotomania)
    if (soltas.length >= 3 && soltas.length <= 12) {
      const ternos = extrairTernos(soltas);
      for (const t of ternos) {
        const key = chaveTerno(t[0], t[1], t[2]);
        const entry = contagemTernos.get(key);
        if (entry) {
          entry.frequencia++;
          if (entry.concursos.length < 10) entry.concursos.push(c.numero);
        } else {
          contagemTernos.set(key, { dezenas: t, frequencia: 1, concursos: [c.numero] });
        }
      }
    } else if (soltas.length > 12) {
      // Para jogos com muitas dezenas (Lotofácil 15, Lotomania 20), usa as 8 menores/mais frequentes locais para evitar O(n³) excessivo
      const sub = soltas.slice(0, 8);
      for (const t of extrairTernos(sub)) {
        const key = chaveTerno(t[0], t[1], t[2]);
        const entry = contagemTernos.get(key);
        if (entry) {
          entry.frequencia++;
          if (entry.concursos.length < 10) entry.concursos.push(c.numero);
        } else {
          contagemTernos.set(key, { dezenas: t, frequencia: 1, concursos: [c.numero] });
        }
      }
    }
  }

  const ternosAssociados: TernoAssociado[] = Array.from(contagemTernos.entries())
    .map(([chave, info]) => ({
      chave,
      dezenas: info.dezenas,
      frequencia: info.frequencia,
      concursos: info.concursos,
    }))
    .sort((a, b) => b.frequencia - a.frequencia || a.chave.localeCompare(b.chave))
    .slice(0, 12);

  return {
    dupla: [d1, d2],
    totalOcorrencias: concursosNumeros.length,
    ternosAssociados,
    perfilSoltas: construirPerfilSoltas(
      contagemSoltas,
      concursosNumeros.length,
      totalPares,
      totalImpares,
      totalBaixas,
      totalAltas,
      pontoMedio
    ),
    concursosNumeros,
  };
}

/**
 * Analisa um terno (três dezenas) específico dentro dos concursos selecionados:
 * - Quais duplas (2 dezenas) mais saíram junto com ele
 * - Quais dezenas "soltas" complementares apareceram mais e se são pares ou ímpares
 */
export function analisarTernoComDuplasESoltas(
  terno: [number, number, number],
  concursos: Concurso[],
  totalNumeros: number
): DetalheAncoraTerno {
  const [t1, t2, t3] = [...terno].sort((a, b) => a - b) as [number, number, number];
  const pontoMedio = Math.floor(totalNumeros / 2);

  const contagemDuplas = new Map<string, { dezenas: [number, number]; frequencia: number; concursos: number[] }>();
  const contagemSoltas = new Map<number, number>();
  const concursosNumeros: number[] = [];

  let totalPares = 0;
  let totalImpares = 0;
  let totalBaixas = 0;
  let totalAltas = 0;

  for (const c of concursos) {
    if (!c.dezenas.includes(t1) || !c.dezenas.includes(t2) || !c.dezenas.includes(t3)) continue;
    concursosNumeros.push(c.numero);

    const soltas = c.dezenas.filter(n => n !== t1 && n !== t2 && n !== t3);
    for (const s of soltas) {
      contagemSoltas.set(s, (contagemSoltas.get(s) || 0) + 1);
      if (s % 2 === 0) totalPares++;
      else totalImpares++;
      if (s <= pontoMedio) totalBaixas++;
      else totalAltas++;
    }

    if (soltas.length >= 2) {
      const duplas = extrairDuplas(soltas);
      for (const d of duplas) {
        const key = chaveDupla(d[0], d[1]);
        const entry = contagemDuplas.get(key);
        if (entry) {
          entry.frequencia++;
          if (entry.concursos.length < 10) entry.concursos.push(c.numero);
        } else {
          contagemDuplas.set(key, { dezenas: d, frequencia: 1, concursos: [c.numero] });
        }
      }
    }
  }

  const duplasAssociadas: DuplaAssociada[] = Array.from(contagemDuplas.entries())
    .map(([chave, info]) => ({
      chave,
      dezenas: info.dezenas,
      frequencia: info.frequencia,
      concursos: info.concursos,
    }))
    .sort((a, b) => b.frequencia - a.frequencia || a.chave.localeCompare(b.chave))
    .slice(0, 12);

  return {
    terno: [t1, t2, t3],
    totalOcorrencias: concursosNumeros.length,
    duplasAssociadas,
    perfilSoltas: construirPerfilSoltas(
      contagemSoltas,
      concursosNumeros.length,
      totalPares,
      totalImpares,
      totalBaixas,
      totalAltas,
      pontoMedio
    ),
    concursosNumeros,
  };
}

/**
 * Executa o diagnóstico estatístico completo de duplas, ternos e dezenas soltas
 * respeitando o escopo escolhido (ex.: apenas sorteios pagantes).
 */
export function diagnosticarPadroesFechamento(
  concursos: Concurso[],
  loteria: TipoLoteria,
  escopo: EscopoConcursosFechamento = 'pagantes'
): DiagnosticoFechamento {
  const config = LOTERIAS_CONFIG[loteria] || LOTERIAS_CONFIG.megasena;
  const { totalNumeros, dezenasSorteadas } = config;
  const pontoMedio = Math.floor(totalNumeros / 2);

  const { selecionados, escopoEfetivo, totalPagantes, avisoAmostra } = filtrarConcursosPorEscopo(concursos, escopo);
  const N = selecionados.length;
  const ultimoNumero = concursos.length > 0 ? Math.max(...concursos.map(c => c.numero)) : 0;

  // Frequência individual para cálculo de Lift das duplas
  const freqIndiv = new Array(totalNumeros + 1).fill(0);
  const freqDuplas = new Map<string, { dezenas: [number, number]; freq: number; freqPag: number; ultimoConc: number }>();

  for (const c of selecionados) {
    const ehPagante = c.ganhadoresSena > 0;
    const dez = [...c.dezenas].filter(n => n >= 1 && n <= totalNumeros).sort((a, b) => a - b);
    for (const d of dez) freqIndiv[d]++;

    for (let i = 0; i < dez.length; i++) {
      for (let j = i + 1; j < dez.length; j++) {
        const key = chaveDupla(dez[i], dez[j]);
        const entry = freqDuplas.get(key);
        if (entry) {
          entry.freq++;
          if (ehPagante) entry.freqPag++;
          if (c.numero > entry.ultimoConc) entry.ultimoConc = c.numero;
        } else {
          freqDuplas.set(key, {
            dezenas: [dez[i], dez[j]],
            freq: 1,
            freqPag: ehPagante ? 1 : 0,
            ultimoConc: c.numero,
          });
        }
      }
    }
  }

  // Constrói lista completa de duplas (incluindo as com 0 ocorrências para universos <= 60)
  const listaDuplas: AnaliseDupla[] = [];
  if (totalNumeros <= 60) {
    for (let i = 1; i <= totalNumeros; i++) {
      for (let j = i + 1; j <= totalNumeros; j++) {
        const key = chaveDupla(i, j);
        const entry = freqDuplas.get(key);
        const freq = entry?.freq || 0;
        const pConj = N > 0 ? freq / N : 0;
        const pA = N > 0 ? freqIndiv[i] / N : 0;
        const pB = N > 0 ? freqIndiv[j] / N : 0;
        const lift = pA > 0 && pB > 0 ? pConj / (pA * pB) : 0;
        listaDuplas.push({
          dezenas: [i, j],
          chave: key,
          frequencia: freq,
          frequenciaPagantes: entry?.freqPag || 0,
          atrasoAtual: entry ? Math.max(0, ultimoNumero - entry.ultimoConc) : N,
          lift: parseFloat(lift.toFixed(3)),
        });
      }
    }
  } else {
    for (const [key, entry] of freqDuplas.entries()) {
      const pConj = N > 0 ? entry.freq / N : 0;
      const pA = N > 0 ? freqIndiv[entry.dezenas[0]] / N : 0;
      const pB = N > 0 ? freqIndiv[entry.dezenas[1]] / N : 0;
      const lift = pA > 0 && pB > 0 ? pConj / (pA * pB) : 0;
      listaDuplas.push({
        dezenas: entry.dezenas,
        chave: key,
        frequencia: entry.freq,
        frequenciaPagantes: entry.freqPag,
        atrasoAtual: Math.max(0, ultimoNumero - entry.ultimoConc),
        lift: parseFloat(lift.toFixed(3)),
      });
    }
  }

  const duplasMaisFrequentes = [...listaDuplas]
    .sort((a, b) => b.frequencia - a.frequencia || b.lift - a.lift || a.chave.localeCompare(b.chave))
    .slice(0, 15);

  const duplasMenosFrequentes = [...listaDuplas]
    .sort((a, b) => a.frequencia - b.frequencia || b.atrasoAtual - a.atrasoAtual || a.chave.localeCompare(b.chave))
    .slice(0, 20);

  // Cálculo de Ternos com limite seguro de performance para loterias com muitas bolas por sorteio (Lotofácil/Lotomania)
  const triplesPorSorteio = combinacaoSimples(dezenasSorteadas, 3);
  const maxConcursosTernos = triplesPorSorteio > 100 ? 180 : 1200;
  const amostraTernos = selecionados.slice(0, maxConcursosTernos);
  const amostraLimitadaTernos = selecionados.length > maxConcursosTernos;

  const freqTernos = new Map<string, { dezenas: [number, number, number]; freq: number; freqPag: number; ultimoConc: number }>();

  for (const c of amostraTernos) {
    const ehPagante = c.ganhadoresSena > 0;
    const dez = [...c.dezenas].filter(n => n >= 1 && n <= totalNumeros).sort((a, b) => a - b);
    // Para Lotomania (20 bolas) limita a combinação interna aos primeiros 12 ordenados apenas se amostra for grande
    const baseTernos = dez.length > 16 ? dez.slice(0, 12) : dez;
    for (let i = 0; i < baseTernos.length; i++) {
      for (let j = i + 1; j < baseTernos.length; j++) {
        for (let k = j + 1; k < baseTernos.length; k++) {
          const key = chaveTerno(baseTernos[i], baseTernos[j], baseTernos[k]);
          const entry = freqTernos.get(key);
          if (entry) {
            entry.freq++;
            if (ehPagante) entry.freqPag++;
            if (c.numero > entry.ultimoConc) entry.ultimoConc = c.numero;
          } else {
            freqTernos.set(key, {
              dezenas: [baseTernos[i], baseTernos[j], baseTernos[k]],
              freq: 1,
              freqPag: ehPagante ? 1 : 0,
              ultimoConc: c.numero,
            });
          }
        }
      }
    }
  }

  const listaTernos: AnaliseTerno[] = Array.from(freqTernos.entries()).map(([key, entry]) => ({
    dezenas: entry.dezenas,
    chave: key,
    frequencia: entry.freq,
    frequenciaPagantes: entry.freqPag,
    atrasoAtual: Math.max(0, ultimoNumero - entry.ultimoConc),
  }));

  const ternosMaisFrequentes = [...listaTernos]
    .sort((a, b) => b.frequencia - a.frequencia || b.frequenciaPagantes - a.frequenciaPagantes || a.chave.localeCompare(b.chave))
    .slice(0, 15);

  const ternosMenosFrequentes = [...listaTernos]
    .sort((a, b) => a.frequencia - b.frequencia || b.atrasoAtual - a.atrasoAtual || a.chave.localeCompare(b.chave))
    .slice(0, 20);

  // Chaves das combinações raras (evitar lista maior para cobrir cauda fria de forma efetiva)
  const chavesDuplasRaras = new Set<string>(
    [...listaDuplas]
      .sort((a, b) => a.frequencia - b.frequencia || b.atrasoAtual - a.atrasoAtual)
      .slice(0, Math.min(80, Math.max(15, Math.floor(listaDuplas.length * 0.12))))
      .map(d => d.chave)
  );

  const chavesTernosRaros = new Set<string>(
    [...listaTernos]
      .sort((a, b) => a.frequencia - b.frequencia || b.atrasoAtual - a.atrasoAtual)
      .slice(0, Math.min(150, Math.max(20, Math.floor(listaTernos.length * 0.15))))
      .map(t => t.chave)
  );

  // Perfil agregado das dezenas soltas quando as 5 duplas mais frequentes apareceram (O(5) por concurso)
  const top5Duplas = duplasMaisFrequentes.slice(0, 5).map(d => d.dezenas);
  const contagemSoltasDuplas = new Map<number, number>();
  let concDuplas = 0, pD = 0, iD = 0, bD = 0, aD = 0;

  if (top5Duplas.length > 0) {
    for (const c of selecionados) {
      const dezSet = new Set(c.dezenas);
      let achou: [number, number] | undefined;
      for (let t = 0; t < top5Duplas.length; t++) {
        const pair = top5Duplas[t];
        if (dezSet.has(pair[0]) && dezSet.has(pair[1])) {
          achou = pair;
          break;
        }
      }
      if (!achou) continue;
      concDuplas++;
      const [x, y] = achou;
      for (const s of c.dezenas) {
        if (s === x || s === y) continue;
        contagemSoltasDuplas.set(s, (contagemSoltasDuplas.get(s) || 0) + 1);
        if (s % 2 === 0) pD++;
        else iD++;
        if (s <= pontoMedio) bD++;
        else aD++;
      }
    }
  }

  // Perfil agregado das dezenas soltas quando os 5 ternos mais frequentes apareceram (O(5) por concurso)
  const top5Ternos = ternosMaisFrequentes.slice(0, 5).map(t => t.dezenas);
  const contagemSoltasTernos = new Map<number, number>();
  let concTernos = 0, pT = 0, iT = 0, bT = 0, aT = 0;

  if (top5Ternos.length > 0) {
    for (const c of amostraTernos) {
      const dezSet = new Set(c.dezenas);
      let achou: [number, number, number] | undefined;
      for (let t = 0; t < top5Ternos.length; t++) {
        const tri = top5Ternos[t];
        if (dezSet.has(tri[0]) && dezSet.has(tri[1]) && dezSet.has(tri[2])) {
          achou = tri;
          break;
        }
      }
      if (!achou) continue;
      concTernos++;
      const [x, y, z] = achou;
      for (const s of c.dezenas) {
        if (s === x || s === y || s === z) continue;
        contagemSoltasTernos.set(s, (contagemSoltasTernos.get(s) || 0) + 1);
        if (s % 2 === 0) pT++;
        else iT++;
        if (s <= pontoMedio) bT++;
        else aT++;
      }
    }
  }

  return {
    escopoSolicitado: escopo,
    escopoEfetivo,
    totalConcursosBase: concursos.length,
    totalConcursosAnalisados: N,
    totalConcursosPagantes: totalPagantes,
    avisoAmostra,
    amostraLimitadaTernos,
    duplasMaisFrequentes,
    duplasMenosFrequentes,
    ternosMaisFrequentes,
    ternosMenosFrequentes,
    perfilSoltasDuplasTop: construirPerfilSoltas(contagemSoltasDuplas, concDuplas, pD, iD, bD, aD, pontoMedio),
    perfilSoltasTernosTop: construirPerfilSoltas(contagemSoltasTernos, concTernos, pT, iT, bT, aT, pontoMedio),
    chavesDuplasRaras,
    chavesTernosRaros,
  };
}

/**
 * Gera uma sequência inteligente de jogos ("Fechamento Combinatório") combinando:
 * 1. Âncoras de duplas/ternos fortes nos sorteios pagantes
 * 2. Ternos/duplas que mais co-ocorrem com a âncora
 * 3. Dezenas soltas respeitando a tendência real de paridade (par/ímpar)
 * 4. Exclusão/penalização das duplas e ternos que menos saem
 * 5. Seleção gulosa de cobertura para maximizar combinações únicas sem repetição
 */
export function gerarFechamentoInteligente(
  concursos: Concurso[],
  opcoes: OpcoesFechamentoInteligente,
  diagnosticoExistente?: DiagnosticoFechamento
): ResultadoFechamentoInteligente {
  const config = LOTERIAS_CONFIG[opcoes.loteria] || LOTERIAS_CONFIG.megasena;
  const { totalNumeros, dezenasSorteadas, minAposta, maxAposta } = config;
  const tamanhoJogo = Math.max(minAposta, Math.min(maxAposta, opcoes.tamanhoJogo || dezenasSorteadas));
  const quantidadeJogos = Math.max(1, Math.min(30, opcoes.quantidadeJogos || 6));

  const diagnostico =
    diagnosticoExistente && diagnosticoExistente.escopoSolicitado === opcoes.escopo
      ? diagnosticoExistente
      : diagnosticarPadroesFechamento(concursos, opcoes.loteria, opcoes.escopo);

  const { selecionados: concursosEscopo } = filtrarConcursosPorEscopo(concursos, diagnostico.escopoEfetivo);
  const rng = criarRng(opcoes.semente ?? Date.now());

  const contextoBet = BetEngine.criarContextoGeracao(concursos, opcoes.loteria, tamanhoJogo);
  const historicoSet = opcoes.evitarResultadosHistoricos ? contextoBet.historicoSet : new Set<string>();

  const excluidasSet = new Set((opcoes.dezenasExcluidas || []).filter(n => n >= 1 && n <= totalNumeros));
  const fixasValidas = (opcoes.dezenasFixas || [])
    .filter(n => n >= 1 && n <= totalNumeros && !excluidasSet.has(n))
    .slice(0, Math.max(0, tamanhoJogo - 2));

  // Define âncoras reais a partir da escolha do usuário ou do topo dos sorteios analisados
  const duplaAncora: [number, number] =
    opcoes.duplaAncora && opcoes.duplaAncora[0] !== opcoes.duplaAncora[1]
      ? ([...opcoes.duplaAncora].sort((a, b) => a - b) as [number, number])
      : diagnostico.duplasMaisFrequentes[0]?.dezenas || [1, 2];

  const ternoAncora: [number, number, number] =
    opcoes.ternoAncora && new Set(opcoes.ternoAncora).size === 3
      ? ([...opcoes.ternoAncora].sort((a, b) => a - b) as [number, number, number])
      : diagnostico.ternosMaisFrequentes[0]?.dezenas || [1, 2, 3];

  const detalheDupla = analisarDuplaComTernosESoltas(duplaAncora, concursosEscopo, totalNumeros);
  const detalheTerno = analisarTernoComDuplasESoltas(ternoAncora, concursosEscopo, totalNumeros);

  // Embaralhamento determinístico leve para permitir variações reproduzíveis
  const embaralhar = <T,>(arr: T[]): T[] => {
    const out = [...arr];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };

  // Pool de dezenas soltas ordenadas por afinidade + tendência par/ímpar
  const montarPoolSoltas = (perfil: PerfilSoltas, usados: Set<number>): number[] => {
    const preferidas = perfil.topSoltas
      .map(s => s.dezena)
      .filter(n => !usados.has(n) && !excluidasSet.has(n));

    const restantes: number[] = [];
    for (let n = 1; n <= totalNumeros; n++) {
      if (!usados.has(n) && !excluidasSet.has(n) && !preferidas.includes(n)) {
        restantes.push(n);
      }
    }

    return [...preferidas, ...embaralhar(restantes)];
  };

  // Seleciona soltas respeitando a proporção par/ímpar observada no perfil
  const completarComSoltas = (
    base: number[],
    perfil: PerfilSoltas,
    soltasPool: number[],
    offset: number
  ): { jogo: number[]; soltasUsadas: number[] } => {
    const set = new Set<number>(base.filter(n => !excluidasSet.has(n)));
    for (const fx of fixasValidas) {
      if (set.size < tamanhoJogo) set.add(fx);
    }

    const soltasUsadas: number[] = [];
    const faltam = Math.max(0, tamanhoJogo - set.size);
    if (faltam === 0) {
      return { jogo: Array.from(set).sort((a, b) => a - b), soltasUsadas };
    }

    // Meta de pares entre as soltas segundo o perfil histórico
    const metaParesSoltas = opcoes.respeitarParidadeSoltas
      ? Math.round((perfil.pctPares / 100) * faltam)
      : Math.floor(faltam / 2);

    const rotacionado =
      soltasPool.length > 0
        ? [...soltasPool.slice(offset % soltasPool.length), ...soltasPool.slice(0, offset % soltasPool.length)]
        : [];

    const paresCand = rotacionado.filter(n => n % 2 === 0 && !set.has(n));
    const imparesCand = rotacionado.filter(n => n % 2 !== 0 && !set.has(n));

    // Escolhe respeitando a meta de pares/ímpares primeiro
    let paresAdicionados = 0;
    let imparesAdicionados = 0;

    for (let step = 0; step < faltam; step++) {
      const querPar =
        opcoes.respeitarParidadeSoltas &&
        paresAdicionados < metaParesSoltas &&
        paresCand.length > 0;
      const querImpar =
        opcoes.respeitarParidadeSoltas &&
        imparesAdicionados < faltam - metaParesSoltas &&
        imparesCand.length > 0;

      let escolhido: number | undefined;
      if (querPar && (!querImpar || step % 2 === 0)) {
        escolhido = paresCand.shift();
        if (escolhido !== undefined) paresAdicionados++;
      } else if (querImpar) {
        escolhido = imparesCand.shift();
        if (escolhido !== undefined) imparesAdicionados++;
      } else {
        // Completa com quem ainda tiver disponível mantendo diversidade
        if (step % 2 === 0 && paresCand.length > 0) {
          escolhido = paresCand.shift();
          if (escolhido !== undefined) paresAdicionados++;
        } else if (imparesCand.length > 0) {
          escolhido = imparesCand.shift();
          if (escolhido !== undefined) imparesAdicionados++;
        } else if (paresCand.length > 0) {
          escolhido = paresCand.shift();
          if (escolhido !== undefined) paresAdicionados++;
        }
      }

      if (escolhido !== undefined && !set.has(escolhido)) {
        set.add(escolhido);
        soltasUsadas.push(escolhido);
      }
    }

    return {
      jogo: Array.from(set).sort((a, b) => a - b),
      soltasUsadas: soltasUsadas.sort((a, b) => a - b),
    };
  };

  interface Candidato {
    dezenas: number[];
    duplasChaves: string[];
    ternosChaves: string[] | null;
    soltasUsadas: number[];
    origemAncora: string;
    afinidade: number;
    duplasRaras: number;
    ternosRaros: number;
    ehInedito: boolean;
  }

  const candidatos: Candidato[] = [];
  const chavesCandidatos = new Set<string>();
  const calcularTernosNoCover = tamanhoJogo <= 10;

  const adicionarCandidato = (dezenas: number[], soltasUsadas: number[], origemAncora: string, afinidade: number) => {
    if (dezenas.length !== tamanhoJogo) return;
    const key = chaveOrdenadaRapida(dezenas);
    if (chavesCandidatos.has(key)) return;
    const ehInedito = !historicoSet.has(key);
    if (opcoes.evitarResultadosHistoricos && !ehInedito) return;

    const duplasChaves = extrairChavesDuplasOrdenadas(dezenas);
    let duplasRaras = 0;
    for (let i = 0; i < duplasChaves.length; i++) {
      if (diagnostico.chavesDuplasRaras.has(duplasChaves[i])) duplasRaras++;
    }

    let ternosChaves: string[] | null = null;
    let ternosRaros = 0;
    if (calcularTernosNoCover) {
      ternosChaves = extrairChavesTernosOrdenados(dezenas);
      for (let i = 0; i < ternosChaves.length; i++) {
        if (diagnostico.chavesTernosRaros.has(ternosChaves[i])) ternosRaros++;
      }
    } else if (dezenas.length <= 12) {
      const chavesT = extrairChavesTernosOrdenados(dezenas);
      for (let i = 0; i < chavesT.length; i++) {
        if (diagnostico.chavesTernosRaros.has(chavesT[i])) ternosRaros++;
      }
    }

    chavesCandidatos.add(key);
    candidatos.push({
      dezenas,
      duplasChaves,
      ternosChaves,
      soltasUsadas,
      origemAncora,
      afinidade,
      duplasRaras,
      ternosRaros,
      ehInedito,
    });
  };

  const maxCandidatos = Math.max(80, quantidadeJogos * 18);

  // Estratégia 1: Dupla âncora + Ternos que mais saem com ela + dezenas soltas
  if (opcoes.estrategia === 'dupla_com_ternos_pagantes') {
    const ternosFonte =
      detalheDupla.ternosAssociados.length > 0
        ? detalheDupla.ternosAssociados
        : diagnostico.ternosMaisFrequentes.map(t => ({
            dezenas: t.dezenas,
            chave: t.chave,
            frequencia: t.frequencia,
            concursos: [],
          }));

    const poolDupla = montarPoolSoltas(detalheDupla.perfilSoltas, new Set(duplaAncora));

    for (let i = 0; i < ternosFonte.length && candidatos.length < maxCandidatos; i++) {
      const terno = ternosFonte[i];
      const baseSet = new Set<number>([...duplaAncora, ...terno.dezenas.filter(n => !excluidasSet.has(n))]);
      // Garante espaço no jogo se o tamanho for pequeno
      const base = Array.from(baseSet).slice(0, tamanhoJogo);
      for (let off = 0; off < 6; off++) {
        const poolLocal = montarPoolSoltas(detalheDupla.perfilSoltas, new Set(base));
        const { jogo, soltasUsadas } = completarComSoltas(base, detalheDupla.perfilSoltas, poolLocal, off * 2 + i);
        const soltaInfo =
          soltasUsadas.length > 0
            ? ` + solta(s) ${formatarListaDezenas(soltasUsadas)}`
            : '';
        adicionarCandidato(
          jogo,
          soltasUsadas,
          `Dupla ${formatarListaDezenas(duplaAncora)} + Terno ${formatarListaDezenas(terno.dezenas)} (${terno.frequencia}x)${soltaInfo}`,
          terno.frequencia * 10
        );
      }
    }

    // Completa pool de candidatos variando diretamente dupla + soltas caso faltem candidatos
    for (let off = 0; off < maxCandidatos && candidatos.length < maxCandidatos; off++) {
      const { jogo, soltasUsadas } = completarComSoltas(
        [...duplaAncora],
        detalheDupla.perfilSoltas,
        embaralhar(poolDupla),
        off
      );
      adicionarCandidato(
        jogo,
        soltasUsadas,
        `Dupla ${formatarListaDezenas(duplaAncora)} + soltas ${formatarListaDezenas(soltasUsadas)}`,
        detalheDupla.totalOcorrencias + 2
      );
    }
  }

  // Estratégia 2: Terno âncora + Duplas que mais saem com ele + dezenas soltas
  else if (opcoes.estrategia === 'terno_com_duplas_pagantes') {
    const duplasFonte =
      detalheTerno.duplasAssociadas.length > 0
        ? detalheTerno.duplasAssociadas
        : diagnostico.duplasMaisFrequentes.map(d => ({
            dezenas: d.dezenas,
            chave: d.chave,
            frequencia: d.frequencia,
            concursos: [],
          }));

    const poolTerno = montarPoolSoltas(detalheTerno.perfilSoltas, new Set(ternoAncora));

    for (let i = 0; i < duplasFonte.length && candidatos.length < maxCandidatos; i++) {
      const dup = duplasFonte[i];
      const baseSet = new Set<number>([...ternoAncora, ...dup.dezenas.filter(n => !excluidasSet.has(n))]);
      const base = Array.from(baseSet).slice(0, tamanhoJogo);
      for (let off = 0; off < 6; off++) {
        const poolLocal = montarPoolSoltas(detalheTerno.perfilSoltas, new Set(base));
        const { jogo, soltasUsadas } = completarComSoltas(base, detalheTerno.perfilSoltas, poolLocal, off * 2 + i);
        const soltaInfo =
          soltasUsadas.length > 0
            ? ` + solta(s) ${formatarListaDezenas(soltasUsadas)}`
            : '';
        adicionarCandidato(
          jogo,
          soltasUsadas,
          `Terno ${formatarListaDezenas(ternoAncora)} + Dupla ${formatarListaDezenas(dup.dezenas)} (${dup.frequencia}x)${soltaInfo}`,
          dup.frequencia * 10
        );
      }
    }

    for (let off = 0; off < maxCandidatos && candidatos.length < maxCandidatos; off++) {
      const { jogo, soltasUsadas } = completarComSoltas(
        [...ternoAncora],
        detalheTerno.perfilSoltas,
        embaralhar(poolTerno),
        off
      );
      adicionarCandidato(
        jogo,
        soltasUsadas,
        `Terno ${formatarListaDezenas(ternoAncora)} + soltas ${formatarListaDezenas(soltasUsadas)}`,
        detalheTerno.totalOcorrencias + 2
      );
    }
  }

  // Estratégia 3: Híbrido Equilibrado (mescla top duplas + top ternos pagantes + soltas com paridade real, bloqueando frias)
  else if (opcoes.estrategia === 'hibrido_equilibrado') {
    const topDuplas = diagnostico.duplasMaisFrequentes.slice(0, 8);
    const topTernos = diagnostico.ternosMaisFrequentes.slice(0, 8);
    const perfil = diagnostico.perfilSoltasDuplasTop;

    for (let i = 0; i < topDuplas.length; i++) {
      const dup = topDuplas[i];
      for (let j = 0; j < topTernos.length; j++) {
        if (candidatos.length >= maxCandidatos) break;
        const ter = topTernos[j];
        const base = Array.from(
          new Set([...dup.dezenas, ...ter.dezenas].filter(n => !excluidasSet.has(n)))
        ).slice(0, tamanhoJogo);
        const poolLocal = montarPoolSoltas(perfil, new Set(base));
        const { jogo, soltasUsadas } = completarComSoltas(base, perfil, poolLocal, i + j);
        adicionarCandidato(
          jogo,
          soltasUsadas,
          `Dupla ${formatarListaDezenas(dup.dezenas)} + Terno ${formatarListaDezenas(ter.dezenas)}`,
          dup.frequencia * 4 + ter.frequencia * 6
        );
      }
    }

    // Adiciona variações usando a âncora principal + soltas para ampliar cobertura
    for (let off = 0; off < 40 && candidatos.length < maxCandidatos; off++) {
      const dup = topDuplas[off % Math.max(1, topDuplas.length)]?.dezenas || duplaAncora;
      const poolLocal = montarPoolSoltas(perfil, new Set(dup));
      const { jogo, soltasUsadas } = completarComSoltas([...dup], perfil, embaralhar(poolLocal), off);
      adicionarCandidato(
        jogo,
        soltasUsadas,
        `Dupla forte ${formatarListaDezenas(dup)} + soltas equilibradas`,
        8
      );
    }
  }

  // Estratégia 4: Cobertura Diversa (maximiza pares únicos em um pool de dezenas de alto rendimento histórico)
  else {
    const perfil = diagnostico.perfilSoltasDuplasTop;
    const poolCuradoSet = new Set<number>();
    diagnostico.duplasMaisFrequentes.slice(0, 10).forEach(d => {
      poolCuradoSet.add(d.dezenas[0]);
      poolCuradoSet.add(d.dezenas[1]);
    });
    diagnostico.perfilSoltasDuplasTop.topSoltas.slice(0, 10).forEach(s => poolCuradoSet.add(s.dezena));
    diagnostico.perfilSoltasTernosTop.topSoltas.slice(0, 6).forEach(s => poolCuradoSet.add(s.dezena));

    const poolCurado = Array.from(poolCuradoSet).filter(n => !excluidasSet.has(n));
    const universoFallback = montarPoolSoltas(perfil, poolCuradoSet);
    const poolFinal = poolCurado.length >= tamanhoJogo ? poolCurado : [...poolCurado, ...universoFallback];

    for (let i = 0; i < maxCandidatos; i++) {
      const embaralhado = embaralhar(poolFinal);
      const seedBase = embaralhado.slice(0, Math.min(2, tamanhoJogo));
      const { jogo, soltasUsadas } = completarComSoltas(seedBase, perfil, embaralhado, i);
      adicionarCandidato(
        jogo,
        soltasUsadas,
        `Cobertura otimizada (${seedBase.map(formatarDezena).join('-')} + soltas)`,
        10
      );
    }
  }

  // Caso extremo (amostra minúscula ou exclusões agressivas): completa com gerador balanceado padrão
  if (candidatos.length < quantidadeJogos) {
    for (let i = 0; i < quantidadeJogos * 8 && candidatos.length < quantidadeJogos * 2; i++) {
      const fallback = BetEngine.gerarAposta(
        {
          quantidadeJogos: 1,
          tamanhoJogo,
          modo: 'balanceado',
          dezenasFixas: fixasValidas,
          dezenasExcluidas: Array.from(excluidasSet),
        },
        concursos,
        opcoes.loteria,
        undefined,
        contextoBet
      );
      adicionarCandidato(fallback, fallback.slice(2), 'Complemento balanceado', 1);
    }
  }

  // Seleção Gulosa de Cobertura ("Greedy Set-Cover"):
  // Escolhe os jogos que mais cobrem NOVAS duplas e ternos, penalizando raras e respeitando afinidade
  const duplasCobertasGlobal = new Set<string>();
  const ternosCobertosGlobal = new Set<string>();
  const dezenasCobertasGlobal = new Set<number>();
  const usadosIndices = new Set<number>();
  const jogosSelecionados: JogoFechamento[] = [];

  while (jogosSelecionados.length < quantidadeJogos && usadosIndices.size < candidatos.length) {
    let melhorIdx = -1;
    let melhorScore = -Infinity;
    let melhorNovasDuplas = 0;
    let melhorNovosTernos = 0;

    for (let i = 0; i < candidatos.length; i++) {
      if (usadosIndices.has(i)) continue;
      const cand = candidatos[i];

      let novasDuplas = 0;
      const dc = cand.duplasChaves;
      for (let d = 0; d < dc.length; d++) {
        if (!duplasCobertasGlobal.has(dc[d])) novasDuplas++;
      }

      let novosTernos = 0;
      const tc = cand.ternosChaves;
      if (tc !== null) {
        for (let t = 0; t < tc.length; t++) {
          if (!ternosCobertosGlobal.has(tc[t])) novosTernos++;
        }
      }

      const penalidadeDuplasRaras = opcoes.evitarDuplasRaras ? cand.duplasRaras * 25 : 0;
      const penalidadeTernosRaros = opcoes.evitarTernosRaros ? cand.ternosRaros * 35 : 0;

      // Penalidade leve se ficar idêntico em quase tudo a um jogo já escolhido
      let maxSobreposicao = 0;
      for (let j = 0; j < jogosSelecionados.length; j++) {
        const comuns = contarComunsOrdenados(cand.dezenas, jogosSelecionados[j].dezenas);
        if (comuns > maxSobreposicao) maxSobreposicao = comuns;
      }
      const penalidadeSobreposicao =
        maxSobreposicao >= tamanhoJogo - 1 ? 30 : maxSobreposicao * 2;

      const score =
        novasDuplas * 8 +
        novosTernos * 3 +
        cand.afinidade * 0.45 -
        penalidadeDuplasRaras -
        penalidadeTernosRaros -
        penalidadeSobreposicao +
        rng() * 0.5;

      if (score > melhorScore) {
        melhorScore = score;
        melhorIdx = i;
        melhorNovasDuplas = novasDuplas;
        melhorNovosTernos = novosTernos;
      }
    }

    if (melhorIdx === -1) break;
    usadosIndices.add(melhorIdx);
    const escolhido = candidatos[melhorIdx];

    for (let d = 0; d < escolhido.duplasChaves.length; d++) {
      duplasCobertasGlobal.add(escolhido.duplasChaves[d]);
    }
    if (escolhido.ternosChaves !== null) {
      for (let t = 0; t < escolhido.ternosChaves.length; t++) {
        ternosCobertosGlobal.add(escolhido.ternosChaves[t]);
      }
    }
    for (let k = 0; k < escolhido.dezenas.length; k++) {
      dezenasCobertasGlobal.add(escolhido.dezenas[k]);
    }

    const baseJogo = BetEngine.criarJogoAposta(escolhido.dezenas, concursos, opcoes.loteria, undefined, contextoBet);
    const paresSoltas = escolhido.soltasUsadas.filter(n => n % 2 === 0).length;
    const imparesSoltas = escolhido.soltasUsadas.length - paresSoltas;

    jogosSelecionados.push({
      ...baseJogo,
      estrategia: `Fechamento Inteligente`,
      origemAncora: escolhido.origemAncora,
      duplasNovasCobertas: melhorNovasDuplas,
      ternosNovosCobertos: melhorNovosTernos,
      soltasUsadas: escolhido.soltasUsadas,
      paresSoltas,
      imparesSoltas,
      duplasRarasNoJogo: escolhido.duplasRaras,
      ternosRarosNoJogo: escolhido.ternosRaros,
      scoreCombinatorio: Math.round(melhorScore),
    });
  }

  const duplasPossiveisNoPool = combinacaoSimples(dezenasCobertasGlobal.size, 2);
  const coberturaDuplasPoolPct =
    duplasPossiveisNoPool > 0
      ? parseFloat(((duplasCobertasGlobal.size / duplasPossiveisNoPool) * 100).toFixed(1))
      : 0;

  const custoTotal = jogosSelecionados.reduce((acc, j) => acc + j.metricas.custoOficial, 0);
  const totalSoltasGeradas = jogosSelecionados.reduce((acc, j) => acc + j.soltasUsadas.length, 0);
  const totalParesSoltas = jogosSelecionados.reduce((acc, j) => acc + j.paresSoltas, 0);
  const totalImparesSoltas = jogosSelecionados.reduce((acc, j) => acc + j.imparesSoltas, 0);

  const ancoraPrincipalRotulo =
    opcoes.estrategia === 'dupla_com_ternos_pagantes'
      ? `Dupla ${formatarListaDezenas(duplaAncora)}`
      : opcoes.estrategia === 'terno_com_duplas_pagantes'
        ? `Terno ${formatarListaDezenas(ternoAncora)}`
        : opcoes.estrategia === 'hibrido_equilibrado'
          ? 'Top Duplas + Ternos Pagantes'
          : 'Cobertura Diversa do Pool Quente';

  // Resumo transparente passo a passo das regras aplicadas pelo algoritmo
  const perfilRef =
    opcoes.estrategia === 'terno_com_duplas_pagantes'
      ? detalheTerno.perfilSoltas
      : detalheDupla.perfilSoltas;

  const explicacaoRegras: string[] = [
    `Base analisada: ${diagnostico.totalConcursosAnalisados} concursos (${diagnostico.escopoEfetivo === 'pagantes' ? 'somente sorteios pagantes com ganhadores da faixa principal' : diagnostico.escopoEfetivo === 'acumulados' ? 'somente sorteios acumulados' : 'todos os sorteios disponíveis'}).`,
    `Estratégia: ${ancoraPrincipalRotulo}, gerando ${jogosSelecionados.length} bilhete(s) de ${tamanhoJogo} dezenas.`,
    opcoes.respeitarParidadeSoltas
      ? `Dezenas soltas calibradas pela paridade histórica da âncora (${perfilRef.pctPares}% pares / ${perfilRef.pctImpares}% ímpares).`
      : 'Dezenas soltas distribuídas sem restrição de tendência par/ímpar.',
    opcoes.evitarDuplasRaras
      ? `Penalização ativa contra ${diagnostico.chavesDuplasRaras.size} duplas de menor frequência histórica.`
      : 'Duplas de baixa frequência permitidas sem penalização.',
    opcoes.evitarTernosRaros
      ? `Penalização ativa contra ${diagnostico.chavesTernosRaros.size} ternos de menor frequência histórica.`
      : 'Ternos de baixa frequência permitidos sem penalização.',
    `Seleção gulosa de cobertura (Set-Cover): cada novo jogo prioriza cobrir o máximo de novas duplas e ternos inéditos na sequência.`,
    opcoes.evitarResultadosHistoricos
      ? `Ineditismo garantido: combinações já sorteadas anteriormente foram descartadas.`
      : 'Permitiu combinações já sorteadas historicamente.',
  ];

  return {
    jogos: jogosSelecionados,
    diagnostico,
    metricas: {
      totalJogos: jogosSelecionados.length,
      totalDezenasUnicas: dezenasCobertasGlobal.size,
      totalDuplasUnicas: duplasCobertasGlobal.size,
      totalTernosUnicos: ternosCobertosGlobal.size,
      duplasPossiveisNoPool,
      coberturaDuplasPoolPct,
      paresRarosEvitadosNoLote: jogosSelecionados.reduce((acc, j) => acc + (j.duplasRarasNoJogo === 0 ? 1 : 0), 0),
      ternosRarosEvitadosNoLote: jogosSelecionados.reduce((acc, j) => acc + (j.ternosRarosNoJogo === 0 ? 1 : 0), 0),
      jogosIneditos: jogosSelecionados.filter(j => j.metricas.inedito).length,
      mediaParesSoltas: totalSoltasGeradas > 0 ? parseFloat(((totalParesSoltas / totalSoltasGeradas) * 100).toFixed(1)) : 50,
      mediaImparesSoltas: totalSoltasGeradas > 0 ? parseFloat(((totalImparesSoltas / totalSoltasGeradas) * 100).toFixed(1)) : 50,
      custoTotal,
      ancoraPrincipalRotulo,
    },
    explicacaoRegras,
    detalheDupla,
    detalheTerno,
  };
}
