import { TipoLoteria, ConfiguracaoLoteria } from '../types/lottery';

/**
 * Função utilitária de combinações C(n, k)
 */
function combinacaoPura(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  if (k === 0 || k === n) return 1;
  if (k > n / 2) k = n - k;
  let res = 1;
  for (let i = 1; i <= k; i++) {
    res = (res * (n - i + 1)) / i;
  }
  return Math.round(res);
}

/**
 * Gera a tabela oficial da CAIXA de custos e combinações simples equivalentes
 */
function gerarTabelaApostasOficial(
  minAposta: number,
  maxAposta: number,
  precoBase: number,
  dezenasSorteadas: number,
  apostaFixa = false
): Record<number, { custo: number; combinacoes: number }> {
  const tabela: Record<number, { custo: number; combinacoes: number }> = {};
  if (apostaFixa) {
    tabela[minAposta] = { custo: precoBase, combinacoes: 1 };
    return tabela;
  }

  for (let k = minAposta; k <= maxAposta; k++) {
    const combs = combinacaoPura(k, dezenasSorteadas);
    tabela[k] = {
      custo: parseFloat((combs * precoBase).toFixed(2)),
      combinacoes: combs,
    };
  }
  return tabela;
}

// Conjuntos matemáticos exatos universais (até 100 dezenas)
export const PRIMOS_ATE_100 = [
  2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79, 83, 89, 97
];

export const FIBONACCI_ATE_100 = [1, 2, 3, 5, 8, 13, 21, 34, 55, 89];

export const QUADRADOS_PERFEITOS_ATE_100 = [1, 4, 9, 16, 25, 36, 49, 64, 81, 100];

// Aliases para retrocompatibilidade
export const PRIMOS_MEGA_SENA = PRIMOS_ATE_100.filter(p => p <= 60);
export const FIBONACCI_MEGA_SENA = FIBONACCI_ATE_100.filter(f => f <= 60);
export const QUADRADOS_PERFEITOS = QUADRADOS_PERFEITOS_ATE_100.filter(q => q <= 60);

/**
 * Calcula os parâmetros teóricos exatos da soma para qualquer loteria
 * usando a distribuição da soma de uma amostragem sem reposição (hipergeométrica).
 * Média: r * (N + 1) / 2
 * Variância: r * (N² - 1) / 12 * ((N - r) / (N - 1))
 */
export function calcularParametrosTeoricosSoma(totalNumeros: number, dezenasSorteadas: number): {
  media: number;
  variancia: number;
  desvioPadrao: number;
  somaMinima: number;
  somaMaxima: number;
} {
  const N = totalNumeros;
  const r = dezenasSorteadas;
  const media = (r * (N + 1)) / 2;
  const variancia = N > 1 ? ((r * (Math.pow(N, 2) - 1)) / 12) * ((N - r) / (N - 1)) : 0;
  const desvioPadrao = Math.sqrt(variancia);
  const somaMinima = (r * (r + 1)) / 2;
  const somaMaxima = (r * (2 * N - r + 1)) / 2;

  return {
    media: parseFloat(media.toFixed(2)),
    variancia: parseFloat(variancia.toFixed(2)),
    desvioPadrao: parseFloat(desvioPadrao.toFixed(2)),
    somaMinima,
    somaMaxima,
  };
}

/**
 * Calcula a probabilidade hipergeométrica exata de paridade para qualquer modalidade
 * P(p pares) = [C(N_par, p) * C(N_impar, r - p)] / C(N, r)
 */
export function calcularProbabilidadeTeoricaPares(
  totalNumeros: number,
  dezenasSorteadas: number
): Record<number, { rotulo: string; probabilidade: number; percentual: number }> {
  const N = totalNumeros;
  const r = dezenasSorteadas;
  const paresTotal = Math.floor(N / 2);
  const imparesTotal = Math.ceil(N / 2);
  const totalComb = combinacaoPura(N, r) || 1;

  const resultado: Record<number, { rotulo: string; probabilidade: number; percentual: number }> = {};

  for (let p = 0; p <= r; p++) {
    const impares = r - p;
    const fav = combinacaoPura(paresTotal, p) * combinacaoPura(imparesTotal, impares);
    const prob = fav / totalComb;
    resultado[p] = {
      rotulo: `${p} ${p === 1 ? 'Par' : 'Pares'} / ${impares} ${impares === 1 ? 'Ímpar' : 'Ímpares'}`,
      probabilidade: prob,
      percentual: parseFloat((prob * 100).toFixed(4)),
    };
  }

  return resultado;
}

/**
 * Calcula a probabilidade combinada exata de paridade para a Dupla Sena considerando ambos os sorteios
 * (2 sorteios independentes de 6 números sem reposição de 50 dezenas = 12 dezenas no concurso).
 * A distribuição da soma dos pares é a convolução discreta das duas distribuições hipergeométricas.
 */
export function calcularProbabilidadeTeoricaDuplaSenaCombinada(): Record<
  number,
  { rotulo: string; probabilidade: number; percentual: number }
> {
  const prob6 = calcularProbabilidadeTeoricaPares(50, 6);
  const resultado: Record<number, { rotulo: string; probabilidade: number; percentual: number }> = {};

  for (let k = 0; k <= 12; k++) {
    let prob = 0;
    const minJ = Math.max(0, k - 6);
    const maxJ = Math.min(6, k);
    for (let j = minJ; j <= maxJ; j++) {
      const p1 = prob6[j]?.probabilidade || 0;
      const p2 = prob6[k - j]?.probabilidade || 0;
      prob += p1 * p2;
    }
    const impares = 12 - k;
    resultado[k] = {
      rotulo: `${k} ${k === 1 ? 'Par' : 'Pares'} / ${impares} ${impares === 1 ? 'Ímpar' : 'Ímpares'}`,
      probabilidade: prob,
      percentual: parseFloat((prob * 100).toFixed(4)),
    };
  }

  return resultado;
}

/**
 * REGISTRO CENTRAL E OFICIAL DAS LOTERIAS DA CAIXA
 * Parâmetros reais, auditados e oficiais de cada modalidade.
 */
export const LOTERIAS_CONFIG: Record<TipoLoteria, ConfiguracaoLoteria> = {
  megasena: {
    id: 'megasena',
    nome: 'Mega-Sena',
    totalNumeros: 60,
    dezenasSorteadas: 6,
    minAposta: 6,
    maxAposta: 20,
    espacoAmostral: 50_063_860, // C(60, 6)
    precoBase: 6.0, // Preço oficial Caixa atualizado
    faixaPrincipal: 'Sena (6 acertos)',
    nomeConcursoEspecial: 'Mega da Virada',
    volante: { linhas: 6, colunas: 10 },
    faixasPremiacao: [
      { acertos: 6, nomeFaixa: 'Sena (6 acertos)', rateioEstimadoBase: 15_000_000 },
      { acertos: 5, nomeFaixa: 'Quina (5 acertos)', rateioEstimadoBase: 40_000 },
      { acertos: 4, nomeFaixa: 'Quadra (4 acertos)', rateioEstimadoBase: 900 },
    ],
    tabelaApostas: gerarTabelaApostasOficial(6, 20, 6.0, 6),
    corTema: {
      badge: 'bg-emerald-100 text-emerald-800 border-emerald-300',
      bg: 'bg-emerald-700',
      text: 'text-emerald-700',
      ball: 'bg-emerald-800 text-white',
      primaryHex: '#0b5e34',
    },
  },

  lotofacil: {
    id: 'lotofacil',
    nome: 'Lotofácil',
    totalNumeros: 25,
    dezenasSorteadas: 15,
    minAposta: 15,
    maxAposta: 20,
    espacoAmostral: 3_268_760, // C(25, 15)
    precoBase: 3.5, // Preço oficial Caixa atualizado (R$ 3,50)
    faixaPrincipal: '15 acertos',
    nomeConcursoEspecial: 'Lotofácil da Independência',
    volante: { linhas: 5, colunas: 5 },
    faixasPremiacao: [
      { acertos: 15, nomeFaixa: '15 acertos', rateioEstimadoBase: 1_700_000 },
      { acertos: 14, nomeFaixa: '14 acertos', rateioEstimadoBase: 1_500 },
      { acertos: 13, nomeFaixa: '13 acertos (Prêmio Fixo)', rateioEstimadoBase: 35.0 }, // Oficial R$ 35,00
      { acertos: 12, nomeFaixa: '12 acertos (Prêmio Fixo)', rateioEstimadoBase: 14.0 }, // Oficial R$ 14,00
      { acertos: 11, nomeFaixa: '11 acertos (Prêmio Fixo)', rateioEstimadoBase: 7.0 },  // Oficial R$ 7,00
    ],
    tabelaApostas: gerarTabelaApostasOficial(15, 20, 3.5, 15),
    corTema: {
      badge: 'bg-purple-100 text-purple-800 border-purple-300',
      bg: 'bg-purple-700',
      text: 'text-purple-700',
      ball: 'bg-purple-800 text-white',
      primaryHex: '#7c3aed',
    },
  },

  quina: {
    id: 'quina',
    nome: 'Quina',
    totalNumeros: 80,
    dezenasSorteadas: 5,
    minAposta: 5,
    maxAposta: 15,
    espacoAmostral: 24_040_016, // C(80, 5)
    precoBase: 3.0, // Preço oficial Caixa atualizado (R$ 3,00)
    faixaPrincipal: 'Quina (5 acertos)',
    nomeConcursoEspecial: 'Quina de São João',
    volante: { linhas: 8, colunas: 10 },
    faixasPremiacao: [
      { acertos: 5, nomeFaixa: 'Quina (5 acertos)', rateioEstimadoBase: 8_000_000 },
      { acertos: 4, nomeFaixa: 'Quadra (4 acertos)', rateioEstimadoBase: 7_500 },
      { acertos: 3, nomeFaixa: 'Terno (3 acertos)', rateioEstimadoBase: 85 },
      { acertos: 2, nomeFaixa: 'Duque (2 acertos)', rateioEstimadoBase: 4.5 },
    ],
    tabelaApostas: gerarTabelaApostasOficial(5, 15, 3.0, 5),
    corTema: {
      badge: 'bg-blue-100 text-blue-800 border-blue-300',
      bg: 'bg-blue-700',
      text: 'text-blue-700',
      ball: 'bg-blue-800 text-white',
      primaryHex: '#2563eb',
    },
  },

  timemania: {
    id: 'timemania',
    nome: 'Timemania',
    totalNumeros: 80,
    dezenasSorteadas: 7,
    minAposta: 10,
    maxAposta: 10, // Aposta fixa de 10 dezenas + Time
    espacoAmostral: 26_472_637, // C(80, 7)
    precoBase: 3.5,
    faixaPrincipal: '7 acertos',
    nomeConcursoEspecial: 'Concurso Especial Timemania',
    volante: { linhas: 8, colunas: 10 },
    temTimeCoracao: true,
    faixasPremiacao: [
      { acertos: 7, nomeFaixa: '7 acertos', rateioEstimadoBase: 5_000_000 },
      { acertos: 6, nomeFaixa: '6 acertos', rateioEstimadoBase: 30_000 },
      { acertos: 5, nomeFaixa: '5 acertos', rateioEstimadoBase: 1_200 },
      { acertos: 4, nomeFaixa: '4 acertos (Fixo)', rateioEstimadoBase: 10.5 },
      { acertos: 3, nomeFaixa: '3 acertos (Fixo)', rateioEstimadoBase: 3.5 },
    ],
    tabelaApostas: gerarTabelaApostasOficial(10, 10, 3.5, 7, true),
    corTema: {
      badge: 'bg-amber-100 text-amber-800 border-amber-300',
      bg: 'bg-amber-600',
      text: 'text-amber-700',
      ball: 'bg-amber-600 text-white',
      primaryHex: '#d97706',
    },
  },

  diadesorte: {
    id: 'diadesorte',
    nome: 'Dia de Sorte',
    totalNumeros: 31,
    dezenasSorteadas: 7,
    minAposta: 7,
    maxAposta: 14,
    espacoAmostral: 2_629_575, // C(31, 7)
    precoBase: 2.5,
    faixaPrincipal: '7 acertos',
    nomeConcursoEspecial: 'Concurso Especial Dia de Sorte',
    volante: { linhas: 4, colunas: 8 },
    temMesSorte: true,
    faixasPremiacao: [
      { acertos: 7, nomeFaixa: '7 acertos', rateioEstimadoBase: 800_000 },
      { acertos: 6, nomeFaixa: '6 acertos', rateioEstimadoBase: 2_200 },
      { acertos: 5, nomeFaixa: '5 acertos (Fixo)', rateioEstimadoBase: 25 },
      { acertos: 4, nomeFaixa: '4 acertos (Fixo)', rateioEstimadoBase: 5.0 },
    ],
    tabelaApostas: gerarTabelaApostasOficial(7, 14, 2.5, 7),
    corTema: {
      badge: 'bg-orange-100 text-orange-800 border-orange-300',
      bg: 'bg-orange-600',
      text: 'text-orange-700',
      ball: 'bg-orange-600 text-white',
      primaryHex: '#ea580c',
    },
  },

  lotomania: {
    id: 'lotomania',
    nome: 'Lotomania',
    totalNumeros: 100, // 00 a 99
    dezenasSorteadas: 20,
    minAposta: 50,
    maxAposta: 50, // Aposta única e fixa de 50 dezenas
    espacoAmostral: 11_372_635, // C(100, 20) com aposta de 50: probabilidade 1 em 11.372.635
    precoBase: 3.0,
    faixaPrincipal: '20 acertos',
    nomeConcursoEspecial: 'Lotomania de Páscoa',
    volante: { linhas: 10, colunas: 10 },
    faixasPremiacao: [
      { acertos: 20, nomeFaixa: '20 acertos', rateioEstimadoBase: 5_000_000 },
      { acertos: 19, nomeFaixa: '19 acertos', rateioEstimadoBase: 40_000 },
      { acertos: 18, nomeFaixa: '18 acertos', rateioEstimadoBase: 2_200 },
      { acertos: 17, nomeFaixa: '17 acertos', rateioEstimadoBase: 250 },
      { acertos: 16, nomeFaixa: '16 acertos', rateioEstimadoBase: 45 },
      { acertos: 15, nomeFaixa: '15 acertos', rateioEstimadoBase: 10 },
      { acertos: 0, nomeFaixa: '0 acertos', rateioEstimadoBase: 150_000 },
    ],
    tabelaApostas: gerarTabelaApostasOficial(50, 50, 3.0, 20, true),
    corTema: {
      badge: 'bg-rose-100 text-rose-800 border-rose-300',
      bg: 'bg-rose-700',
      text: 'text-rose-700',
      ball: 'bg-rose-700 text-white',
      primaryHex: '#e11d48',
    },
  },

  duplasena: {
    id: 'duplasena',
    nome: 'Dupla Sena',
    totalNumeros: 50,
    dezenasSorteadas: 6,
    minAposta: 6,
    maxAposta: 15,
    espacoAmostral: 15_890_700, // C(50, 6)
    precoBase: 3.0, // Preço oficial Caixa atualizado (R$ 3,00)
    faixaPrincipal: 'Sena 1º Sorteio',
    nomeConcursoEspecial: 'Dupla de Páscoa',
    volante: { linhas: 5, colunas: 10 },
    temSegundoSorteio: true,
    faixasPremiacao: [
      { acertos: 6, nomeFaixa: 'Sena (6 acertos)', rateioEstimadoBase: 3_500_000 },
      { acertos: 5, nomeFaixa: 'Quina (5 acertos)', rateioEstimadoBase: 4_500 },
      { acertos: 4, nomeFaixa: 'Quadra (4 acertos)', rateioEstimadoBase: 90 },
      { acertos: 3, nomeFaixa: 'Terno (3 acertos)', rateioEstimadoBase: 4.5 },
    ],
    tabelaApostas: gerarTabelaApostasOficial(6, 15, 3.0, 6),
    corTema: {
      badge: 'bg-red-100 text-red-800 border-red-300',
      bg: 'bg-red-700',
      text: 'text-red-700',
      ball: 'bg-red-800 text-white',
      primaryHex: '#dc2626',
    },
  },

  maismilionaria: {
    id: 'maismilionaria',
    nome: '+Milionária',
    totalNumeros: 50,
    dezenasSorteadas: 6,
    minAposta: 6,
    maxAposta: 12,
    espacoAmostral: 238_360_500, // C(50, 6) * C(6, 2) = 15.890.700 * 15
    precoBase: 6.0,
    faixaPrincipal: '6 acertos + 2 trevos',
    nomeConcursoEspecial: 'Concurso Especial +Milionária',
    volante: { linhas: 5, colunas: 10 },
    temTrevos: true,
    totalTrevos: 6,
    trevosSorteados: 2,
    faixasPremiacao: [
      { acertos: 6, nomeFaixa: 'Faixa 1: 6 acertos + 2 trevos', rateioEstimadoBase: 120_000_000 },
      { acertos: 5, nomeFaixa: 'Faixa 2: 6 acertos + 1 ou 0 trevo', rateioEstimadoBase: 250_000 },
      { acertos: 4, nomeFaixa: 'Faixa 3: 5 acertos + 2 trevos', rateioEstimadoBase: 50_000 },
      { acertos: 3, nomeFaixa: 'Faixa 4: 5 acertos + 1 ou 0 trevo', rateioEstimadoBase: 2_000 },
      { acertos: 2, nomeFaixa: 'Faixa 5: 4 acertos + 2 trevos', rateioEstimadoBase: 500 },
    ],
    tabelaApostas: gerarTabelaApostasOficial(6, 12, 6.0, 6),
    corTema: {
      badge: 'bg-teal-100 text-teal-800 border-teal-300',
      bg: 'bg-teal-700',
      text: 'text-teal-700',
      ball: 'bg-teal-800 text-white',
      primaryHex: '#0f766e',
    },
  },
};

// Aliases para compatibilidade com código que importava Mega-Sena explicitamente
export const TOTAL_COMBINACOES_POSSIVEIS = LOTERIAS_CONFIG.megasena.espacoAmostral;
export const TABELA_APOSTAS_CAIXA = LOTERIAS_CONFIG.megasena.tabelaApostas;
export const PROBABILIDADE_TEORICA_PARES = calcularProbabilidadeTeoricaPares(60, 6);
export const SOMA_TEORICA_MEDIA = calcularParametrosTeoricosSoma(60, 6).media;
export const SOMA_TEORICA_DESVIO_PADRAO = calcularParametrosTeoricosSoma(60, 6).desvioPadrao;

export const CHANCE_TEORICA_ACERTOS_APOSTA_SIMPLES = {
  sena: { chance: 1 / 50_063_860, ratio: '1 em 50.063.860' },
  quina: { chance: (6 * 54) / 50_063_860, ratio: '1 em 154.518' },
  quadra: { chance: (15 * 1431) / 50_063_860, ratio: '1 em 2.332' },
  terno: { chance: (20 * 24804) / 50_063_860, ratio: '1 em 101' },
  duque: { chance: (15 * 316251) / 50_063_860, ratio: '1 em 11' },
  as: { chance: (6 * 3421140) / 50_063_860, ratio: '1 em 2,4' },
  zero: { chance: 25827165 / 50_063_860, ratio: '1 em 1,9' },
};
