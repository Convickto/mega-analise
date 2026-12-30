import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analisarDuplaComTernosESoltas,
  analisarTernoComDuplasESoltas,
  diagnosticarPadroesFechamento,
  gerarFechamentoInteligente,
  chaveDupla,
  chaveTerno,
} from '../services/smartClosureEngine';
import { DbService } from '../services/dbService';
import type { Concurso } from '../types/lottery';

function criarConcursoMock(numero: number, dezenas: number[], ganhadoresSena: number): Concurso {
  const ord = [...dezenas].sort((a, b) => a - b);
  const pares = ord.filter(n => n % 2 === 0).length;
  return {
    numero,
    data: `2024-01-${String((numero % 28) + 1).padStart(2, '0')}`,
    loteria: 'megasena',
    dezenas: ord,
    acumulado: ganhadoresSena === 0,
    ganhadoresSena,
    rateioSena: ganhadoresSena > 0 ? 10000000 : 0,
    ganhadoresQuina: 50,
    rateioQuina: 35000,
    ganhadoresQuadra: 3000,
    rateioQuadra: 900,
    especial: false,
    fonte: 'test',
    statusValidacao: 'valido',
    soma: ord.reduce((a, b) => a + b, 0),
    pares,
    impares: ord.length - pares,
    baixas: ord.filter(n => n <= 30).length,
    altas: ord.filter(n => n > 30).length,
    faixas: [1, 1, 1, 1, 1, 1],
    primos: 2,
    multiplos3: 2,
    multiplos5: 1,
    fibonacci: 1,
    quadradosPerfeitos: 1,
    consecutivasMax: 1,
    finaisDistintos: 6,
    amplitude: ord[ord.length - 1] - ord[0],
  };
}

test('identifies co-occurring ternos and loose-number parity for an anchor dupla in paying draws', () => {
  const base: Concurso[] = [
    // Paying draws where pair (5, 23) hits together with triple (10, 34, 53) and odd loose numbers
    criarConcursoMock(101, [5, 10, 23, 34, 41, 53], 2),
    criarConcursoMock(102, [5, 10, 23, 34, 47, 53], 1),
    criarConcursoMock(103, [5, 10, 23, 34, 53, 59], 1),
    // Non-paying draw that must be ignored when filtering pagantes
    criarConcursoMock(104, [5, 12, 23, 28, 40, 50], 0),
    criarConcursoMock(105, [1, 2, 3, 4, 5, 6], 1),
    criarConcursoMock(106, [7, 8, 9, 11, 13, 14], 1),
  ];

  const diag = diagnosticarPadroesFechamento(base, 'megasena', 'pagantes');
  assert.equal(diag.escopoEfetivo, 'pagantes');
  assert.equal(diag.totalConcursosAnalisados, 5);
  const duplaAlvo = diag.duplasMaisFrequentes.find(d => d.chave === chaveDupla(5, 23));
  assert.ok(duplaAlvo, 'dupla 5-23 should be in top pairs');
  assert.equal(duplaAlvo.frequencia, 3);
  assert.equal(diag.duplasMaisFrequentes[0].frequencia, 3);

  const pagantes = base.filter(c => c.ganhadoresSena > 0);
  const detalhe = analisarDuplaComTernosESoltas([5, 23], pagantes, 60);
  assert.equal(detalhe.totalOcorrencias, 3);
  assert.equal(detalhe.ternosAssociados[0].chave, chaveTerno(10, 34, 53));
  assert.equal(detalhe.ternosAssociados[0].frequencia, 3);
  // Loose numbers across the 3 draws: [10,34,41,53], [10,34,47,53], [10,34,53,59] => 6 even, 6 odd = 50% each
  assert.equal(detalhe.perfilSoltas.totalPares, 6);
  assert.equal(detalhe.perfilSoltas.totalImpares, 6);
  assert.equal(detalhe.perfilSoltas.tendenciaParidade, 'equilibrada');
});

test('identifies co-occurring duplas and loose numbers for a given terno', () => {
  const base: Concurso[] = [
    criarConcursoMock(201, [10, 15, 20, 34, 41, 53], 1),
    criarConcursoMock(202, [10, 15, 20, 34, 49, 53], 2),
    criarConcursoMock(203, [10, 15, 20, 34, 51, 53], 1),
  ];

  const detalhe = analisarTernoComDuplasESoltas([10, 34, 53], base, 60);
  assert.equal(detalhe.totalOcorrencias, 3);
  assert.equal(detalhe.duplasAssociadas[0].chave, chaveDupla(15, 20));
  assert.equal(detalhe.duplasAssociadas[0].frequencia, 3);
  // Loose numbers: [15,20,41], [15,20,49], [15,20,51] => 3 even (20 x3), 6 odd => mais_impares
  assert.equal(detalhe.perfilSoltas.totalPares, 3);
  assert.equal(detalhe.perfilSoltas.totalImpares, 6);
  assert.equal(detalhe.perfilSoltas.tendenciaParidade, 'mais_impares');
});

test('generates deterministic, unique, anchor-respecting closures across all 4 strategies on real Mega-Sena data', () => {
  const concursos = DbService.getConcursos('megasena');
  const estrategias = [
    'dupla_com_ternos_pagantes',
    'terno_com_duplas_pagantes',
    'hibrido_equilibrado',
    'cobertura_diversa',
  ] as const;

  for (const estrategia of estrategias) {
    const res1 = gerarFechamentoInteligente(concursos, {
      loteria: 'megasena',
      escopo: 'pagantes',
      estrategia,
      quantidadeJogos: 6,
      tamanhoJogo: 6,
      evitarDuplasRaras: true,
      evitarTernosRaros: true,
      respeitarParidadeSoltas: true,
      evitarResultadosHistoricos: true,
      semente: 4242,
    });

    const res2 = gerarFechamentoInteligente(concursos, {
      loteria: 'megasena',
      escopo: 'pagantes',
      estrategia,
      quantidadeJogos: 6,
      tamanhoJogo: 6,
      evitarDuplasRaras: true,
      evitarTernosRaros: true,
      respeitarParidadeSoltas: true,
      evitarResultadosHistoricos: true,
      semente: 4242,
    });

    assert.equal(res1.jogos.length, 6, `${estrategia} should generate 6 tickets`);
    assert.deepEqual(
      res1.jogos.map(j => j.dezenas),
      res2.jogos.map(j => j.dezenas),
      `${estrategia} should be deterministic for the same seed`
    );

    const uniqueTicketKeys = new Set(res1.jogos.map(j => j.dezenas.join('-')));
    assert.equal(uniqueTicketKeys.size, 6, `${estrategia} should produce distinct tickets`);

    for (const jogo of res1.jogos) {
      assert.equal(jogo.dezenas.length, 6);
      assert.equal(new Set(jogo.dezenas).size, 6);
      assert.ok(jogo.dezenas.every(n => n >= 1 && n <= 60));
      assert.equal(jogo.metricas.inedito, true, `${estrategia} should produce novel tickets`);
      assert.ok(jogo.origemAncora.length > 0);
    }

    assert.ok(res1.metricas.totalDuplasUnicas > 0);
    assert.ok(res1.explicacaoRegras.length >= 5);
  }
});

test('supports cross-lottery smart closure on Lotofácil and Quina', () => {
  for (const loteria of ['lotofacil', 'quina'] as const) {
    const concursos = DbService.getConcursos(loteria);
    const tamanho = loteria === 'lotofacil' ? 15 : 5;
    const res = gerarFechamentoInteligente(concursos, {
      loteria,
      escopo: 'todos',
      estrategia: 'hibrido_equilibrado',
      quantidadeJogos: 4,
      tamanhoJogo: tamanho,
      evitarDuplasRaras: true,
      evitarTernosRaros: true,
      respeitarParidadeSoltas: true,
      evitarResultadosHistoricos: true,
      semente: 1337,
    });

    assert.equal(res.jogos.length, 4);
    for (const jogo of res.jogos) {
      assert.equal(jogo.dezenas.length, tamanho);
      assert.equal(new Set(jogo.dezenas).size, tamanho);
    }
  }
});
