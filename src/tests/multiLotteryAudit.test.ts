import { LOTERIAS_CONFIG, calcularParametrosTeoricosSoma, calcularProbabilidadeTeoricaPares, calcularProbabilidadeTeoricaDuplaSenaCombinada, PRIMOS_ATE_100 } from '../data/lotteryConstants';
import { TipoLoteria, Concurso } from '../types/lottery';
import { MathEngine } from '../services/mathEngine';
import { BetEngine } from '../services/betEngine';
import { DbService } from '../services/dbService';

console.log('=== INICIANDO AUDITORIA DA LÓGICA MULTILOTERIAS ===\n');

let totalErros = 0;

function assert(condition: boolean, msg: string) {
  if (!condition) {
    console.error(`❌ FALHA: ${msg}`);
    totalErros++;
  } else {
    console.log(`✅ OK: ${msg}`);
  }
}

// 1. Auditoria das Configurações Centrais (Fonte Única de Verdade)
console.log('--- 1. Auditoria de Parâmetros e Regras Oficiais de Cada Modalidade ---');
const loterias: TipoLoteria[] = [
  'megasena',
  'lotofacil',
  'quina',
  'timemania',
  'diadesorte',
  'lotomania',
  'duplasena',
  'maismilionaria'
];

for (const loteria of loterias) {
  const cfg = LOTERIAS_CONFIG[loteria];
  assert(!!cfg, `Configuração existe para ${loteria}`);
  assert(cfg.id === loteria, `Tipo coincide para ${loteria}`);
  assert(cfg.totalNumeros >= cfg.dezenasSorteadas, `${loteria}: universo (${cfg.totalNumeros}) >= sorteadas (${cfg.dezenasSorteadas})`);
  assert(cfg.totalNumeros >= cfg.minAposta, `${loteria}: universo (${cfg.totalNumeros}) >= aposta mínima (${cfg.minAposta})`);
  assert(cfg.maxAposta >= cfg.minAposta, `${loteria}: aposta máxima (${cfg.maxAposta}) >= aposta mínima (${cfg.minAposta})`);
  assert(cfg.precoBase > 0, `${loteria}: preço base > 0 (R$ ${cfg.precoBase})`);
  assert(cfg.faixasPremiacao.length > 0, `${loteria}: possui ${cfg.faixasPremiacao.length} faixas de premiação`);
  assert(Object.keys(cfg.tabelaApostas).length > 0, `${loteria}: possui tabela de apostas oficial`);

  // Checar parâmetros teóricos da soma
  const pSoma = calcularParametrosTeoricosSoma(cfg.totalNumeros, cfg.dezenasSorteadas);
  const mediaTeoricaEsperada = (cfg.dezenasSorteadas * (cfg.totalNumeros + 1)) / 2;
  assert(Math.abs(pSoma.media - mediaTeoricaEsperada) < 1e-6, `${loteria}: Média teórica da soma = ${pSoma.media} (esperado ${mediaTeoricaEsperada})`);
  assert(pSoma.desvioPadrao > 0, `${loteria}: Desvio padrão teórico da soma > 0 (${pSoma.desvioPadrao.toFixed(2)})`);

  // Checar paridade teórica
  const mapaParidade = calcularProbabilidadeTeoricaPares(cfg.totalNumeros, cfg.dezenasSorteadas);
  let somaProbParidade = 0;
  for (let p = 0; p <= cfg.dezenasSorteadas; p++) {
    somaProbParidade += mapaParidade[p]?.probabilidade || 0;
  }
  assert(Math.abs(somaProbParidade - 1.0) < 1e-4, `${loteria}: Soma das probabilidades de paridade hipergeométrica = ${somaProbParidade.toFixed(6)} (~ 1.0)`);
  // Checar probabilidade combinada da Dupla Sena (12 dezenas em 2 sorteios independentes de 6)
  const mapaParidadeDuplaCombinada = calcularProbabilidadeTeoricaDuplaSenaCombinada();
  let somaProbDupla = 0;
  for (let k = 0; k <= 12; k++) {
    somaProbDupla += mapaParidadeDuplaCombinada[k]?.probabilidade || 0;
  }
  assert(Math.abs(somaProbDupla - 1.0) < 1e-4, `Dupla Sena: Soma das probabilidades combinadas de paridade (12 dezenas) = ${somaProbDupla.toFixed(6)} (~ 1.0)`);
}

// 2. Auditoria Matemática dos Cálculos Estatísticos
console.log('\n--- 2. Auditoria de Cálculos Estatísticos Dinâmicos ---');

// Mock de concursos sintéticos para testes controlados
function gerarConcursosMock(loteria: TipoLoteria, qtd: number): Concurso[] {
  const cfg = LOTERIAS_CONFIG[loteria];
  const list: Concurso[] = [];
  const primosUniverso = PRIMOS_ATE_100.filter(p => p <= cfg.totalNumeros);
  for (let i = 1; i <= qtd; i++) {
    const numerosDisponiveis = Array.from({ length: cfg.totalNumeros }, (_, idx) => idx + 1);
    const dezenas: number[] = [];
    for (let j = 0; j < cfg.dezenasSorteadas; j++) {
      const idx = (i * 7 + j * 13) % numerosDisponiveis.length;
      dezenas.push(numerosDisponiveis.splice(idx, 1)[0]);
    }
    dezenas.sort((a, b) => a - b);
    const soma = dezenas.reduce((a, b) => a + b, 0);
    const pares = dezenas.filter(n => n % 2 === 0).length;

    let segundoSorteio: number[] | undefined;
    if (loteria === 'duplasena') {
      const urn2 = Array.from({ length: cfg.totalNumeros }, (_, idx) => idx + 1);
      const s2: number[] = [];
      for (let j = 0; j < 6; j++) {
        const idx = (i * 11 + j * 17) % urn2.length;
        s2.push(urn2.splice(idx, 1)[0]);
      }
      segundoSorteio = s2.sort((a, b) => a - b);
    }

    list.push({
      numero: i,
      data: '2025-01-01',
      dezenas,
      segundoSorteio,
      soma,
      pares,
      impares: cfg.dezenasSorteadas - pares,
      amplitude: dezenas[dezenas.length - 1] - dezenas[0],
      primos: dezenas.filter(n => primosUniverso.includes(n)).length,
      baixas: dezenas.filter(n => n <= Math.floor(cfg.totalNumeros / 2)).length,
      altas: dezenas.filter(n => n > Math.floor(cfg.totalNumeros / 2)).length,
      ganhadoresSena: 0,
      rateioSena: 0,
      ganhadoresQuina: 0,
      rateioQuina: 0,
      ganhadoresQuadra: 0,
      rateioQuadra: 0,
      acumulado: true,
      especial: false,
      fonte: 'Mock Teste',
      statusValidacao: 'valido',
      faixas: [0, 0, 0, 0, 0, 0],
      multiplos3: 0,
      multiplos5: 0,
      fibonacci: 0,
      quadradosPerfeitos: 0,
      consecutivasMax: 1,
      finaisDistintos: cfg.dezenasSorteadas
    });
  }
  return list;
}

for (const loteria of ['megasena', 'lotofacil', 'quina', 'lotomania', 'timemania', 'diadesorte', 'duplasena'] as TipoLoteria[]) {
  const cfg = LOTERIAS_CONFIG[loteria];
  const concursos = gerarConcursosMock(loteria, 50);

  // Estatísticas de dezenas
  const stats = MathEngine.calcularEstatisticasDezenas(concursos, cfg.totalNumeros, cfg.dezenasSorteadas);
  assert(stats.length === cfg.totalNumeros, `${loteria}: Retorna exatamente ${cfg.totalNumeros} estatísticas de dezenas`);
  assert(stats[0].numero === 1, `${loteria}: Primeira dezena é 1`);
  assert(stats[stats.length - 1].numero === cfg.totalNumeros, `${loteria}: Última dezena é ${cfg.totalNumeros}`);

  // Teste Qui-Quadrado
  const qui = MathEngine.testeQuiQuadradoUniformidade(concursos, cfg.totalNumeros, cfg.dezenasSorteadas);
  assert(qui.grausDeLiberdade === cfg.totalNumeros - 1, `${loteria}: Qui-Quadrado graus de liberdade = ${qui.grausDeLiberdade} (${cfg.totalNumeros} - 1)`);
  assert(qui.pValue >= 0 && qui.pValue <= 1, `${loteria}: Qui-Quadrado p-valor válido (${qui.pValue})`);

  // Paridade padrão
  const paridade = MathEngine.calcularEstatisticasParidade(concursos, cfg.totalNumeros, cfg.dezenasSorteadas);
  assert(paridade.length === cfg.dezenasSorteadas + 1, `${loteria}: Distribuição de paridade padrão possui ${cfg.dezenasSorteadas + 1} bins (0 a ${cfg.dezenasSorteadas} pares)`);
  const somaFreqPar = paridade.reduce((acc, d) => acc + d.contagem, 0);
  assert(somaFreqPar === concursos.length, `${loteria}: Soma das frequências de paridade (${somaFreqPar}) = concursos (${concursos.length})`);

  // Paridade específica para Dupla Sena
  if (loteria === 'duplasena') {
    const paridadeDuplaAmbos = MathEngine.calcularEstatisticasParidade(concursos, cfg.totalNumeros, cfg.dezenasSorteadas, 'ambos_combinados');
    assert(paridadeDuplaAmbos.length === 13, `duplasena: Paridade combinada (ambos os sorteios) possui 13 bins (0 a 12 pares)`);
    const somaDuplaAmbos = paridadeDuplaAmbos.reduce((acc, d) => acc + d.contagem, 0);
    assert(somaDuplaAmbos === concursos.length, `duplasena: Soma das frequências combinadas (${somaDuplaAmbos}) = concursos (${concursos.length})`);

    const paridadeDupla2 = MathEngine.calcularEstatisticasParidade(concursos, cfg.totalNumeros, cfg.dezenasSorteadas, '2_sorteio');
    assert(paridadeDupla2.length === 7, `duplasena: Paridade do 2º sorteio possui 7 bins (0 a 6 pares)`);

    const paridadeDuplaUni = MathEngine.calcularEstatisticasParidade(concursos, cfg.totalNumeros, cfg.dezenasSorteadas, 'unificados');
    assert(paridadeDuplaUni.length === 7, `duplasena: Paridade unificada possui 7 bins (0 a 6 pares)`);
    const somaDuplaUni = paridadeDuplaUni.reduce((acc, d) => acc + d.contagem, 0);
    assert(somaDuplaUni === concursos.length * 2, `duplasena: Soma unificada (${somaDuplaUni}) = 2 * concursos (${concursos.length * 2})`);
  }

  // Soma
  const estatSoma = MathEngine.calcularEstatisticasSoma(concursos, cfg.totalNumeros, cfg.dezenasSorteadas);
  assert(estatSoma.minima >= cfg.dezenasSorteadas, `${loteria}: Soma mínima observada (${estatSoma.minima}) >= ${cfg.dezenasSorteadas}`);
  assert(estatSoma.histograma.length > 0, `${loteria}: Faixas de soma geradas dinamicamente (${estatSoma.histograma.length})`);

  // Coocorrência
  const { matriz, topDuplas } = MathEngine.calcularMatrizCoocorrencia(concursos, cfg.totalNumeros, cfg.dezenasSorteadas);
  assert(!!matriz[1], `${loteria}: Matriz de coocorrência linha 1 presente`);
  assert(topDuplas.length > 0, `${loteria}: Top duplas geradas (${topDuplas.length})`);

  // Pesquisa de Combinação
  const busca = MathEngine.pesquisarCombinacao([1, 2], concursos, cfg.totalNumeros, cfg.dezenasSorteadas);
  assert(busca.dezenas.length === 2, `${loteria}: Busca de combinação retorna 2 dezenas`);
  assert(typeof busca.probabilidadeTeorica === 'number', `${loteria}: Probabilidade teórica calculada`);
}

// 3. Auditoria do Gerador de Apostas e Backtesting
console.log('\n--- 3. Auditoria do Gerador de Apostas & Simulador de Backtest ---');
for (const loteria of ['megasena', 'lotofacil', 'quina', 'diadesorte'] as TipoLoteria[]) {
  const cfg = LOTERIAS_CONFIG[loteria];
  const concursos = gerarConcursosMock(loteria, 30);

  // Gerar aposta simples
  const dezenasSimples = BetEngine.gerarAposta({
    quantidadeJogos: 1,
    tamanhoJogo: cfg.dezenasSorteadas,
    modo: 'balanceado',
    dezenasFixas: [],
    dezenasExcluidas: []
  }, concursos, loteria);

  const jogoSimples = BetEngine.criarJogoAposta(dezenasSimples, concursos, loteria);

  assert(jogoSimples.dezenas.length === cfg.dezenasSorteadas, `${loteria}: Jogo simples tem tamanho ${cfg.dezenasSorteadas}`);
  assert(jogoSimples.dezenas.every(d => d >= 1 && d <= cfg.totalNumeros), `${loteria}: Todas as dezenas dentro de 1..${cfg.totalNumeros}`);
  assert(jogoSimples.metricas.custoOficial === cfg.precoBase, `${loteria}: Custo oficial do jogo simples = R$ ${cfg.precoBase}`);

  // Backtest
  const backtest = BetEngine.executarBacktest(jogoSimples, concursos, loteria);
  assert(!!backtest.backtest, `${loteria}: Backtest executado com sucesso`);
  assert(backtest.backtest!.premiosPorFaixa!.length === cfg.faixasPremiacao.length, `${loteria}: Backtest avaliou todas as ${cfg.faixasPremiacao.length} faixas de premiação`);

  // Testar aposta múltipla quando permitida
  if (cfg.maxAposta > cfg.dezenasSorteadas) {
    const tamanhoMultipla = cfg.dezenasSorteadas + 1;
    const dezenasMultipla = BetEngine.gerarAposta({
      quantidadeJogos: 1,
      tamanhoJogo: tamanhoMultipla,
      modo: 'aleatorio',
      dezenasFixas: [],
      dezenasExcluidas: []
    }, concursos, loteria);

    const jogoMultiplo = BetEngine.criarJogoAposta(dezenasMultipla, concursos, loteria);

    assert(jogoMultiplo.dezenas.length === tamanhoMultipla, `${loteria}: Jogo múltiplo tem tamanho ${tamanhoMultipla}`);
    const infoOficial = cfg.tabelaApostas[tamanhoMultipla];
    assert(jogoMultiplo.metricas.custoOficial === infoOficial.custo, `${loteria}: Custo múltiplo (${tamanhoMultipla} dezenas) = R$ ${infoOficial.custo}`);

    const backtestMultiplo = BetEngine.executarBacktest(jogoMultiplo, concursos, loteria);
    assert(!!backtestMultiplo.backtest, `${loteria}: Backtest de aposta múltipla executado com desdobramento oficial`);
  }
}

// 4. Auditoria da Nova Regra Especial: Padrões de Ouro Inéditos
console.log('\n--- 4. Auditoria da Regra Especial de Combinações Ouro Inéditas ---');
const concMegaHistorico = DbService.getConcursos('megasena');
const paramsMegaOuro = BetEngine.obterParametrosOuro('megasena', concMegaHistorico, 6);

assert(paramsMegaOuro.paresAlvo === 3, `Mega-Sena: Paridade alvo de ouro = 3 pares (3P/3I)`);
assert(paramsMegaOuro.imparesAlvo === 3, `Mega-Sena: Ímpares alvo de ouro = 3 ímpares`);
assert(paramsMegaOuro.baixasAlvo === 3, `Mega-Sena: Menores alvo de ouro = 3 menores (01-30)`);
assert(paramsMegaOuro.altasAlvo === 3, `Mega-Sena: Maiores alvo de ouro = 3 maiores (31-60)`);
assert(paramsMegaOuro.somaMin > 100 && paramsMegaOuro.somaMax < 260, `Mega-Sena: Faixa de somas de ouro calibrada [${paramsMegaOuro.somaMin}, ${paramsMegaOuro.somaMax}]`);

// Gerar lote de 5 apostas com Padrões de Ouro
const loteOuro = BetEngine.gerarLoteJogos({
  quantidadeJogos: 5,
  tamanhoJogo: 6,
  modo: 'padroes_ouro',
  dezenasFixas: [],
  dezenasExcluidas: [],
  distribuirSomasNoRange: true
}, concMegaHistorico, 'megasena');

assert(loteOuro.length === 5, `Gerou lote de 5 jogos com Padrões de Ouro`);

// Conjunto histórico oficial para dupla verificação de ineditismo no teste
const historicoMegaSet = new Set(
  concMegaHistorico.map(c => [...c.dezenas].sort((a, b) => a - b).join('-'))
);

const somasLote = new Set<number>();
for (let i = 0; i < loteOuro.length; i++) {
  const j = loteOuro[i];
  const strJogo = j.dezenas.join('-');
  const ehInedito = !historicoMegaSet.has(strJogo);
  
  assert(j.dezenas.length === 6, `Jogo #${i + 1}: Tamanho 6`);
  assert(j.metricas.pares === 3, `Jogo #${i + 1}: 3 Pares e 3 Ímpares rigoroso`);
  assert(j.metricas.baixas === 3, `Jogo #${i + 1}: 3 Menores (01-30) e 3 Maiores (31-60) rigoroso`);
  assert(j.metricas.soma >= paramsMegaOuro.somaMin && j.metricas.soma <= paramsMegaOuro.somaMax, `Jogo #${i + 1}: Soma ${j.metricas.soma} dentro do range [${paramsMegaOuro.somaMin}, ${paramsMegaOuro.somaMax}]`);
  assert(ehInedito, `Jogo #${i + 1} (${strJogo}): 100% Inédito contra todos os ${concMegaHistorico.length} concursos da Mega-Sena`);
  assert(j.metricas.inedito === true, `Jogo #${i + 1}: Flag metricas.inedito === true`);
  assert(j.metricas.padroesOuro === true, `Jogo #${i + 1}: Flag metricas.padroesOuro === true`);
  somasLote.add(j.metricas.soma);
}

assert(somasLote.size >= 4, `Distribuição de somas no lote: gerou ${somasLote.size} somas distintas preenchendo o range`);

// 5. Auditoria do Isolamento de Base de Dados por Loteria
console.log('\n--- 5. Auditoria de Separação de Dados Históricos por Modalidade ---');
const concMega = DbService.getConcursos('megasena');
const concLoto = DbService.getConcursos('lotofacil');
const concQuina = DbService.getConcursos('quina');

assert(concMega.length > 0, `Mega-Sena possui histórico carregado (${concMega.length})`);
assert(concLoto.length > 0, `Lotofácil possui histórico carregado (${concLoto.length})`);
assert(concQuina.length > 0, `Quina possui histórico carregado (${concQuina.length})`);

// Garantir que os concursos não se misturam
assert(concMega[0].dezenas.length === LOTERIAS_CONFIG.megasena.dezenasSorteadas, `Mega-Sena possui ${LOTERIAS_CONFIG.megasena.dezenasSorteadas} dezenas`);
assert(concLoto[0].dezenas.length === LOTERIAS_CONFIG.lotofacil.dezenasSorteadas, `Lotofácil possui ${LOTERIAS_CONFIG.lotofacil.dezenasSorteadas} dezenas`);
assert(concQuina[0].dezenas.length === LOTERIAS_CONFIG.quina.dezenasSorteadas, `Quina possui ${LOTERIAS_CONFIG.quina.dezenasSorteadas} dezenas`);

// 6. Auditoria da Simulação Financeira Consolidada do Lote
console.log('\n--- 6. Auditoria de Ganhos Financeiros e Resumo do Lote ---');
const jogosComBacktest = loteOuro.map(j => BetEngine.executarBacktest(j, concMegaHistorico, 'megasena'));
const resumoFin = BetEngine.calcularResumoFinanceiroLote(jogosComBacktest, 'megasena');

assert(resumoFin.quantidadeJogos === 5, `Resumo Financeiro: 5 jogos contabilizados`);
assert(resumoFin.custoTotalOficial === 30.0, `Resumo Financeiro: Custo oficial total = R$ 30,00 (5 x R$ 6,00)`);
assert(typeof resumoFin.ganhosTotais === 'number', `Resumo Financeiro: Ganhos totais é um número (R$ ${resumoFin.ganhosTotais.toFixed(2)})`);
assert(resumoFin.balancoLiquido === resumoFin.ganhosTotais - resumoFin.custoTotalOficial, `Resumo Financeiro: Balanço líquido = Ganhos - Custo`);
assert(typeof resumoFin.roiPercentual === 'number', `Resumo Financeiro: ROI percentual calculado (${resumoFin.roiPercentual.toFixed(1)}%)`);
assert(resumoFin.totalPremiacoesPorFaixa.length === LOTERIAS_CONFIG.megasena.faixasPremiacao.length, `Resumo Financeiro: Contempla todas as faixas da modalidade`);

// Testar simulação financeira para Lotofácil e Quina
for (const modalidade of ['lotofacil', 'quina'] as TipoLoteria[]) {
  const concsMod = DbService.getConcursos(modalidade);
  const cfgMod = LOTERIAS_CONFIG[modalidade];
  const loteMod = BetEngine.gerarLoteJogos({
    quantidadeJogos: 3,
    tamanhoJogo: cfgMod.dezenasSorteadas,
    modo: 'balanceado',
    dezenasFixas: [],
    dezenasExcluidas: []
  }, concsMod, modalidade);

  const backtestMod = loteMod.map(j => BetEngine.executarBacktest(j, concsMod, modalidade));
  const resMod = BetEngine.calcularResumoFinanceiroLote(backtestMod, modalidade);

  assert(resMod.quantidadeJogos === 3, `${modalidade}: Resumo financeiro com 3 jogos`);
  assert(resMod.custoTotalOficial === 3 * cfgMod.precoBase, `${modalidade}: Custo oficial do lote = R$ ${3 * cfgMod.precoBase}`);
  assert(typeof resMod.ganhosTotais === 'number' && resMod.ganhosTotais >= 0, `${modalidade}: Ganhos totais >= 0`);
}

// 6b. Auditoria do Custo x Benefício Recorrente Real (ex: 20 apostas x R$ 6,00 em 1000 concursos = R$ 120.000,00)
const lote20Mega = BetEngine.gerarLoteJogos({
  quantidadeJogos: 20,
  tamanhoJogo: 6,
  modo: 'balanceado',
  dezenasFixas: [],
  dezenasExcluidas: []
}, concMegaHistorico, 'megasena');
const lote20Backtest = lote20Mega.map(j => BetEngine.executarBacktest(j, concMegaHistorico, 'megasena'));
const resumoReal1000 = BetEngine.calcularResumoFinanceiroLote(lote20Backtest, 'megasena', {
  considerarCustoPorConcurso: true,
  totalConcursosSimulados: 1000
});

assert(resumoReal1000.custoPorConcurso === 120, `Custo Recorrente: 20 jogos simples Mega-Sena custam R$ 120,00 por concurso`);
assert(resumoReal1000.totalConcursosTestados === 1000, `Custo Recorrente: Contabiliza 1000 concursos simulados`);
assert(resumoReal1000.custoTotalReal === 120000, `Custo Recorrente: Gasto total real = R$ 120.000,00 (R$ 120 x 1000)`);
assert(resumoReal1000.custoTotalOficial === 120000, `Custo Recorrente: custoTotalOficial reflete R$ 120.000,00 quando considerarCustoPorConcurso=true`);
assert(
  resumoReal1000.balancoLiquidoReal === resumoReal1000.ganhosTotais - 120000,
  `Custo Recorrente: Balanço líquido real = Ganhos Totais - R$ 120.000,00`
);
assert(
  resumoReal1000.valeAPena === (resumoReal1000.balancoLiquidoReal! > 0),
  `Custo Recorrente: Flag valeAPena coerente com balanço líquido real`
);
assert(
  typeof resumoReal1000.retornoPorRealInvestido === 'number' && resumoReal1000.retornoPorRealInvestido >= 0,
  `Custo Recorrente: Retorno por R$ 1,00 investido calculado`
);

// 7. Auditoria do Serviço de Apostas do Usuário (Minhas Apostas)
console.log('\n--- 7. Auditoria do UserBetsService (Minhas Apostas) ---');
const { UserBetsService } = await import('../services/userBetsService');

// Limpar antes de testar
UserBetsService.limparApostas();
assert(UserBetsService.listarApostas().length === 0, `UserBets: Inicia com lista limpa`);

// Salvar aposta simulada
const apostaSimulada = UserBetsService.salvarAposta({
  loteria: 'megasena',
  dezenas: [4, 10, 18, 25, 32, 59],
  efetivamenteJogada: false,
  valorPago: 6.0,
  nomeRotulo: 'Jogo de Teste'
});

assert(apostaSimulada.id.startsWith('aposta_'), `UserBets: ID gerado corretamente (${apostaSimulada.id})`);
assert(apostaSimulada.efetivamenteJogada === false, `UserBets: Aposta registrada como simulada`);
assert(UserBetsService.listarApostas().length === 1, `UserBets: Contém 1 aposta`);

// Marcar como realizada na lotérica ("Joguei esses números")
const apostaRealizada = UserBetsService.marcarComoRealizada(apostaSimulada.id, 2800);
assert(apostaRealizada !== null, `UserBets: Aposta encontrada para marcar como realizada`);
assert(apostaRealizada?.efetivamenteJogada === true, `UserBets: Status alterado para realizada`);
assert(apostaRealizada?.concursoAlvo === 2800, `UserBets: Concurso associado registrado (2800)`);

// Conferir aposta contra um sorteio mock
const sorteioMock: Concurso = {
  numero: 2800,
  data: '2025-05-10',
  dezenas: [4, 10, 18, 25, 30, 40], // 4 acertos (quadra)
  soma: 127,
  pares: 4,
  impares: 2,
  primos: 0,
  acumulado: false,
  premioEstimado: 35000000,
  rateioSena: 35000000,
  ganhadoresSena: 1,
  rateioQuina: 45000,
  ganhadoresQuina: 80,
  rateioQuadra: 1100,
  ganhadoresQuadra: 4500,
  especial: false,
  fonte: 'Teste Mock',
  statusValidacao: 'valido',
  faixas: [0, 0, 0, 0, 0, 0],
  multiplos3: 0,
  multiplos5: 0,
  fibonacci: 0,
  quadradosPerfeitos: 0,
  consecutivasMax: 1,
  finaisDistintos: 6,
  baixas: 3,
  altas: 3,
  amplitude: 36
};

const apostaConferida = UserBetsService.conferirAposta(apostaRealizada!, sorteioMock);
assert(apostaConferida !== null, `UserBets: Aposta conferida com sucesso`);
assert(apostaConferida?.statusConferencia?.acertos === 4, `UserBets: 4 dezenas acertadas (Quadra)`);
assert(Boolean(apostaConferida?.statusConferencia?.faixaPremiada?.includes('Quadra')), `UserBets: Faixa detectada = Quadra (${apostaConferida?.statusConferencia?.faixaPremiada})`);
assert(apostaConferida?.statusConferencia?.premioEstimado === 1100, `UserBets: Prêmio registrado da quadra (R$ 1.100,00)`);
assert(apostaConferida?.statusConferencia?.conferido === true, `UserBets: Status da conferência = conferido`);

// Exportar e Importar JSON
const jsonBackup = UserBetsService.exportarApostasJSON();
assert(typeof jsonBackup === 'string' && jsonBackup.length > 20, `UserBets: Backup JSON gerado`);
UserBetsService.limparApostas();
assert(UserBetsService.listarApostas().length === 0, `UserBets: Lista limpa pós backup`);
const importadas = UserBetsService.importarApostasJSON(jsonBackup);
assert(importadas === 1, `UserBets: 1 aposta restaurada com sucesso`);
assert(UserBetsService.listarApostas().length === 1, `UserBets: Apostas restauradas presentes`);

// 8. Auditoria do Mural de Doações & Prova Social
console.log('\n--- 8. Auditoria do MuralDoacoesService (Mural da Sorte) ---');
const { MuralDoacoesService } = await import('../services/muralDoacoesService');

const listaMural = MuralDoacoesService.listarDepoimentos();
assert(listaMural.length >= 4, `Mural: Inicializa com pelo menos 4 depoimentos de prova social`);
const temErivania = listaMural.some(d => d.nome.includes('Erivânia'));
assert(temErivania, `Mural: Contém o relato emblemático da Erivânia de SP`);

// Registrar novo depoimento
const novoDepoimento = MuralDoacoesService.registrarDepoimento({
  nome: 'Dona Mariazinha',
  cidadeEstado: 'Osasco - SP',
  jogoApostado: 'Lotofácil',
  loteriaId: 'lotofacil',
  foiContemplado: true,
  premioRelatado: 'Acertei 12 pontos (R$ 14,00)',
  valorDoado: 7.00,
  mensagem: 'Muito feliz com o sistema!'
});

assert(novoDepoimento.id.startsWith('depoimento_'), `Mural: ID do depoimento gerado`);
assert(novoDepoimento.nome === 'Dona Mariazinha', `Mural: Nome do apoiador gravado`);
assert(novoDepoimento.valorDoado === 7.00, `Mural: Valor doado registrado`);

const statsMural = MuralDoacoesService.obterEstatisticas();
assert(statsMural.totalDepoimentos === listaMural.length + 1, `Mural: Total de depoimentos atualizado`);
assert(statsMural.contemplados >= 3, `Mural: Contabiliza pessoas contempladas`);
assert(statsMural.ultimoApoiador.nome === 'Dona Mariazinha', `Mural: Último apoiador no topo`);

console.log(`\n=== AUDITORIA CONCLUÍDA: ${totalErros === 0 ? 'TODOS OS TESTES PASSARAM COM SUCESSO' : `${totalErros} ERROS ENCONTRADOS`} ===`);
if (totalErros > 0) {
  process.exit(1);
}
