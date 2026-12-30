import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { ApostaUsuario } from '../services/userBetsService.ts';
import {
  agruparApostasPorCategoria,
  calcularLayoutBolas,
  calcularMetricasSelecao,
  estimarDimensoesPdf,
  extrairCategoriasApostas,
  gerarNomeArquivoPdf,
  gerarPdfApostas,
  normalizarChaveCategoria,
  quebrarDezenasEmLinhas,
  sanitizarTextoPdf,
  sugerirTituloPdf,
} from '../services/betsPdfService.ts';

const MOCK_APOSTAS: ApostaUsuario[] = [
  {
    id: 'a1',
    loteria: 'megasena',
    dezenas: [2, 6, 10, 14, 50, 52, 60],
    dataCriacao: '2026-12-26T12:00:00.000Z',
    concursoAlvo: 3100,
    dataSorteioAlvo: '01/01/2027',
    rotuloEspecial: 'Mega da Virada',
    efetivamenteJogada: true,
    valorPago: 35,
    nomeRotulo: 'Bolão da família',
  },
  {
    id: 'a2',
    loteria: 'megasena',
    dezenas: [1, 5, 8, 10, 11, 13, 16, 22, 26, 29, 40, 45, 50, 51, 59],
    dataCriacao: '2026-12-26T12:05:00.000Z',
    concursoAlvo: 3100,
    efetivamenteJogada: true,
    valorPago: 25025,
    nomeRotulo: '  bolão da   FAMÍLIA ',
  },
  {
    id: 'a3',
    loteria: 'lotofacil',
    dezenas: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
    dataCriacao: '2026-12-27T10:00:00.000Z',
    concursoAlvo: 3866,
    efetivamenteJogada: false,
    valorPago: 3,
    nomeRotulo: 'Bolão da empresa',
  },
];

describe('betsPdfService helpers', () => {
  it('normalizes category names ignoring case, accents, and extra spaces', () => {
    assert.equal(normalizarChaveCategoria('Bolão da família'), 'bolao da familia');
    assert.equal(normalizarChaveCategoria('  bolao da   FAMÍLIA '), 'bolao da familia');
    assert.equal(normalizarChaveCategoria(''), 'sem-categoria');
  });

  it('extracts and groups categories sorted by count descending', () => {
    const categorias = extrairCategoriasApostas(MOCK_APOSTAS);
    assert.equal(categorias.length, 2);
    assert.equal(categorias[0].chave, 'bolao da familia');
    assert.equal(categorias[0].quantidade, 2);
    assert.equal(categorias[0].valorTotal, 25060);
    assert.deepEqual(categorias[0].ids, ['a1', 'a2']);
    assert.equal(categorias[1].chave, 'bolao da empresa');
    assert.equal(categorias[1].quantidade, 1);

    const grupos = agruparApostasPorCategoria(MOCK_APOSTAS);
    assert.equal(grupos.length, 2);
    assert.equal(grupos[0].apostas.length, 2);
    assert.equal(grupos[1].apostas.length, 1);
  });

  it('computes selection metrics and suggests PDF title cleanly', () => {
    const m = calcularMetricasSelecao(MOCK_APOSTAS);
    assert.equal(m.totalJogos, 3);
    assert.equal(m.totalValor, 25063);
    assert.equal(m.totalReais, 2);
    assert.deepEqual(m.loteriasDistintas, ['Mega-Sena', 'Lotofácil']);
    assert.equal(m.concursosTexto, '#3100, #3866');

    assert.equal(sugerirTituloPdf([MOCK_APOSTAS[0], MOCK_APOSTAS[1]]), 'Bolão da família');
    assert.equal(sugerirTituloPdf(MOCK_APOSTAS), 'Meus Jogos Salvos');
  });

  it('balances lottery ball rows so multi-number bets stay symmetric', () => {
    assert.deepEqual(quebrarDezenasEmLinhas([1, 2, 3, 4, 5, 6], 8), [[1, 2, 3, 4, 5, 6]]);
    assert.deepEqual(
      quebrarDezenasEmLinhas([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13], 9),
      [
        [1, 2, 3, 4, 5, 6, 7],
        [8, 9, 10, 11, 12, 13],
      ]
    );
    const layout15 = calcularLayoutBolas(MOCK_APOSTAS[1].dezenas, 89, 'mobile_estendido');
    assert.equal(layout15.linhas.length, 2);
    assert.equal(layout15.linhas[0].length, 8);
    assert.equal(layout15.linhas[1].length, 7);
  });

  it('sanitizes unsupported Unicode symbols and builds safe filenames', () => {
    assert.equal(sanitizarTextoPdf('🎉 Bolão — Virada “2027”'), 'Bolão - Virada "2027"');
    const data = new Date(2026, 11, 29, 17, 30);
    assert.equal(
      gerarNomeArquivoPdf('Bolão da família', data),
      'bolao-da-familia-2026-12-29.pdf'
    );
  });
});

describe('gerarPdfApostas', () => {
  it('generates a single continuous full-mobile PDF with zero page breaks', async () => {
    const res = gerarPdfApostas(MOCK_APOSTAS, {
      titulo: 'Bolão da família & Empresa',
      observacao: 'Rateio de 10 cotas. Boa sorte a todos!',
      formato: 'mobile_estendido',
      agruparPorCategoria: true,
      incluirResumo: true,
      mostrarValor: true,
      mostrarStatus: true,
      dataReferencia: new Date(2026, 11, 29, 17, 30),
    });

    assert.equal(res.paginas, 1);
    assert.equal(res.larguraMm, 108);
    assert.ok(res.alturaMm > 120);
    assert.equal(res.totalJogos, 3);
    assert.equal(res.fileName, 'bolao-da-familia-empresa-2026-12-29.pdf');

    const bytes = new Uint8Array(await res.blob.arrayBuffer());
    const magic = new TextDecoder().decode(bytes.slice(0, 5));
    assert.equal(magic, '%PDF-');
  });

  it('keeps even 30 games in a single continuous mobile page without breaking cards', () => {
    const muitos: ApostaUsuario[] = Array.from({ length: 30 }, (_, i) => ({
      id: `m_${i}`,
      loteria: 'megasena',
      dezenas: [1, 10, 20, 30, 40, 50],
      dataCriacao: '2026-12-26T12:00:00.000Z',
      concursoAlvo: 3100,
      efetivamenteJogada: true,
      valorPago: 5,
      nomeRotulo: i % 2 === 0 ? 'Bolão da família' : 'Bolão da empresa',
    }));

    const dims = estimarDimensoesPdf(muitos, {
      formato: 'mobile_estendido',
      agruparPorCategoria: true,
      incluirResumo: true,
      mostrarValor: true,
      mostrarStatus: true,
    });
    assert.equal(dims.paginas, 1);
    assert.ok(dims.alturaMm < 4500);

    const a4 = estimarDimensoesPdf(muitos, {
      formato: 'a4',
      agruparPorCategoria: true,
      incluirResumo: true,
      mostrarValor: true,
      mostrarStatus: true,
    });
    assert.ok(a4.paginas >= 2);
  });

  it('throws when no bets are selected', () => {
    assert.throws(() =>
      gerarPdfApostas([], {
        formato: 'mobile_estendido',
        agruparPorCategoria: true,
        incluirResumo: true,
        mostrarValor: true,
        mostrarStatus: true,
      })
    );
  });
});
