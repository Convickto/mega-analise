export type TipoLoteria = 
  | 'megasena' 
  | 'lotofacil' 
  | 'quina' 
  | 'timemania' 
  | 'diadesorte' 
  | 'lotomania' 
  | 'duplasena' 
  | 'maismilionaria';

export interface FaixaPremiacao {
  acertos: number;
  nomeFaixa: string;
  rateioEstimadoBase?: number;
}

export interface ConfiguracaoLoteria {
  id: TipoLoteria;
  nome: string;
  totalNumeros: number;
  dezenasSorteadas: number;
  minAposta: number;
  maxAposta: number;
  espacoAmostral: number;
  precoBase: number;
  faixaPrincipal: string;
  nomeConcursoEspecial: string;
  volante: {
    linhas: number;
    colunas: number;
  };
  faixasPremiacao: FaixaPremiacao[];
  corTema: {
    badge: string;
    bg: string;
    text: string;
    ball: string;
    primaryHex: string;
  };
  temTimeCoracao?: boolean;
  temMesSorte?: boolean;
  temTrevos?: boolean;
  totalTrevos?: number;
  trevosSorteados?: number;
  temSegundoSorteio?: boolean;
  tabelaApostas: Record<number, { custo: number; combinacoes: number }>;
}

export interface Concurso {
  numero: number;
  data: string; // Formato YYYY-MM-DD ou DD/MM/AAAA
  loteria?: TipoLoteria;
  dezenas: number[]; // Dezenas ordenadas
  dezenasOrdemSorteio?: number[];
  
  // Dados específicos das demais loterias da API guto-alves
  timeCoracao?: string | null;
  mesSorte?: string | null;
  trevos?: number[];
  segundoSorteio?: number[];

  // Dados financeiros
  premioEstimado?: number;
  valorArrecadado?: number;
  acumulado: boolean;
  valorAcumuladoProximo?: number;
  
  // Faixa Principal (Sena / 15 acertos / 5 acertos)
  ganhadoresSena: number;
  rateioSena: number;
  
  // Faixa Secundária 1 (Quina / 14 acertos / 4 acertos)
  ganhadoresQuina: number;
  rateioQuina: number;
  
  // Faixa Secundária 2 (Quadra / 13 acertos / 3 acertos)
  ganhadoresQuadra: number;
  rateioQuadra: number;
  
  // Metadados
  especial: boolean; // ex: Mega da Virada, Lotofácil da Independência, Quina de São João
  nomeEspecial?: string;
  localSorteio?: string;
  fonte: string;
  dataImportacao?: string;
  statusValidacao: 'valido' | 'incompleto' | 'inconsistente';
  inconsistencias?: string[];

  // Indicadores computados
  soma: number;
  pares: number;
  impares: number;
  baixas: number; // 01-30
  altas: number;  // 31-60
  faixas: [number, number, number, number, number, number]; // 1-10, 11-20, 21-30, 31-40, 41-50, 51-60
  primos: number;
  multiplos3: number;
  multiplos5: number;
  fibonacci: number;
  quadradosPerfeitos: number;
  consecutivasMax: number;
  finaisDistintos: number;
  amplitude: number; // max - min
}

export interface DezenaEstatistica {
  numero: number;
  frequenciaAbsoluta: number;
  frequenciaPercentual: number;
  frequenciaEsperadaTeorica: number;
  desvioTeoricoPercentual: number;
  atrasoAtual: number; // concursos desde a última aparição
  maiorAtrasoHistorico: number;
  intervaloMedio: number;
  desvioPadraoIntervalo: number;
  frequenciaRecente10: number;
  frequenciaRecente25: number;
  frequenciaRecente50: number;
  frequenciaRecente100: number;
  frequenciaRecente250: number;
  frequenciaRecente500: number;
  frequenciaAcumulados: number;
  frequenciaPremiados: number;
  frequenciaEspeciais: number;
  intervaloConfianca95: [number, number]; // proporção min e max
}

export interface ParEstatistica {
  par: [number, number];
  frequencia: number;
  percentual: number;
  esperadaTeorica: number;
  lift: number;
  primeiraData?: string;
  ultimaData?: string;
  atrasoAtual: number;
  intervaloMedio: number;
  maiorAtraso: number;
}

export interface TriplaEstatistica {
  tripla: [number, number, number];
  frequencia: number;
  percentual: number;
  esperadaTeorica: number;
  primeiraData?: string;
  ultimaData?: string;
  atrasoAtual: number;
}

export interface CombinacaoBuscaResultado {
  dezenas: number[];
  tipo: 'dupla' | 'tripla' | 'quadra' | 'quina' | 'sena';
  frequenciaTotal: number;
  probabilidadeTeorica: number;
  probabilidadeFormatada: string;
  percentualObservado: number;
  concursos: {
    numero: number;
    data: string;
    dezenas: number[];
    rateioSena: number;
    ganhadoresSena: number;
  }[];
  atrasoAtual: number;
  maiorAtrasoHistorico: number;
  intervaloMedio: number;
}

export interface FiltrosConcurso {
  // Temporais
  dataInicio?: string;
  dataFim?: string;
  ano?: number;
  ultimosN?: number; // 10, 25, 50, 100, 250, 500, all
  diaSemana?: number; // 0-6 (0=domingo, 3=quarta, 6=sábado)
  apenasEspeciais?: boolean;

  // Financeiros
  premioSenaMin?: number;
  premioSenaMax?: number;
  apenasAcumulados?: boolean;
  apenasPremiados?: boolean; // com ao menos 1 ganhador de sena
  minGanhadoresSena?: number;
  maxGanhadoresSena?: number;
  arrecadacaoMin?: number;

  // Combinatórios
  paresExatos?: number;
  somaMin?: number;
  somaMax?: number;
  dezenasObrigatorias: number[];
  dezenasExcluidas: number[];
  consecutivasMin?: number;
  consecutivasMax?: number;
  primosMin?: number;
  primosMax?: number;
}

export interface ConcursoPremiadoSimulacao {
  numero: number;
  data: string;
  acertos: number;
  premioEstimado: number;
}

export interface BacktestResultado {
  totalConcursosTestados: number;
  distribuicaoAcertos?: Record<number, number>; // contagem de concursos por total de acertos (ex: 0..15 para Lotofácil)
  premiosPorFaixa?: {
    nomeFaixa: string;
    acertos: number;
    premiacoes: number;
    valorTotal: number;
  }[];
  acertos: {
    zero: number;
    um: number;
    dois: number;
    tres: number;
    quadra: number;
    quina: number;
    sena: number;
  };
  quadrasMultiplasTotais: number;
  quinasMultiplasTotais: number;
  senasMultiplasTotais: number;
  retornoFinanceiroEstimado: number;
  concursosPremiados: ConcursoPremiadoSimulacao[];
  custoPorConcurso?: number;
  custoTotalAcumulado?: number;
  balancoLiquidoReal?: number;
  roiRealPercentual?: number;
  concursosComPremioCount?: number;
}

export interface ResumoFinanceiroLote {
  quantidadeJogos: number;
  custoTotalOficial: number;
  ganhosTotais: number;
  balancoLiquido: number;
  roiPercentual: number;
  totalPremiacoes: number;
  totalPremiacoesPorFaixa: {
    nomeFaixa: string;
    acertos: number;
    premiacoes: number;
    valorTotal: number;
  }[];
  maiorPremioIndividual: {
    concurso: number;
    data: string;
    acertos: number;
    valor: number;
    jogoId: string;
    jogoIndex: number;
  } | null;
  totalConcursosTestados?: number;
  custoPorConcurso?: number;
  custoTotalReal?: number;
  balancoLiquidoReal?: number;
  roiRealPercentual?: number;
  retornoPorRealInvestido?: number;
  concursosComPremio?: number;
  taxaConcursosPremiadosPct?: number;
  valeAPena?: boolean;
}

export interface JogoAposta {
  id: string;
  dezenas: number[];
  criadoEm: string;
  pontuacaoAnalitica?: number;
  estrategia?: string;
  metricas: {
    soma: number;
    pares: number;
    impares: number;
    primos: number;
    consecutivas: number;
    amplitude: number;
    frequenciaHistoricaMedia: number;
    custoOficial: number;
    apostasSimplesEquivalentes: number;
    inedito?: boolean;
    baixas?: number;
    altas?: number;
    padroesOuro?: boolean;
  };
  backtest?: BacktestResultado;
}

export interface CriterioPontuacao {
  id: string;
  nome: string;
  descricao: string;
  peso: number;
  ativo: boolean;
  explicacao: string;
}

export interface RelatorioInconsistencias {
  totalConcursos: number;
  concursosValidos: number;
  concursosIncompletos: number;
  concursosComErros: number;
  duplicados: number[];
  gaps: { de: number; ate: number; quantidade: number }[];
  errosDetalhes: { numero: number; motivo: string }[];
}
