import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ImagemComSelecoes,
  RegiaoSelecaoImagem,
  contarJogosDaImagem,
  contarResumoConfirmacao,
  criarRegiaoPorPontos,
  encontrarRegiaoNoPonto,
  gerarResultadosLoteDeSelecoes,
  moverRegiao,
  normalizarRegiao,
  podeConfirmarImagem,
  proximoIdNaoConfirmado,
  redimensionarRegiao,
  regioesIguais,
  reordenarRotulosRegioes,
  todosPrintsTemRegioes,
} from '../services/ocrSelectionHelper';

function makeRegiao(overrides: Partial<RegiaoSelecaoImagem> = {}): RegiaoSelecaoImagem {
  return {
    id: overrides.id || 'r1',
    rotulo: overrides.rotulo || 'Área 1',
    crop: overrides.crop || { x: 0.1, y: 0.2, w: 0.4, h: 0.2 },
    status: overrides.status || 'lido',
    recorteAlterado: overrides.recorteAlterado ?? false,
    textoBruto: overrides.textoBruto ?? '04 12 23 35 48 59',
    confianca: overrides.confianca ?? 96,
    thumbUrl: overrides.thumbUrl,
    parse: overrides.parse,
    jogos: overrides.jogos ?? [
      {
        id: 'j1',
        dezenas: [4, 12, 23, 35, 48, 59],
        linhaOrigem: '04 12 23 35 48 59',
        selecionado: true,
        valido: true,
      },
    ],
  };
}

describe('ocrSelectionHelper', () => {
  it('creates normalized regions from drag points in any direction and rejects accidental clicks', () => {
    const clickPequeno = criarRegiaoPorPontos({ x: 0.2, y: 0.2 }, { x: 0.21, y: 0.21 }, 'r0', 'Área 1');
    assert.equal(clickPequeno, null);

    const invertido = criarRegiaoPorPontos({ x: 0.8, y: 0.7 }, { x: 0.2, y: 0.3 }, 'r1', 'Área 1');
    assert.ok(invertido);
    assert.deepEqual(invertido.crop, { x: 0.2, y: 0.3, w: 0.6, h: 0.4 });
    assert.equal(invertido.status, 'pendente');
  });

  it('moves and resizes regions while clamping strictly within [0, 1]', () => {
    const base = normalizarRegiao({ x: 0.1, y: 0.2, w: 0.3, h: 0.2 });

    const movidaFora = moverRegiao(base, 0.9, -0.5);
    assert.equal(movidaFora.x, 0.7);
    assert.equal(movidaFora.y, 0);
    assert.equal(movidaFora.w, 0.3);
    assert.equal(movidaFora.h, 0.2);

    const esticadaSE = redimensionarRegiao(base, 'se', { x: 1.2, y: 1.1 });
    assert.equal(esticadaSE.x, 0.1);
    assert.equal(esticadaSE.y, 0.2);
    assert.equal(esticadaSE.w, 0.9);
    assert.equal(esticadaSE.h, 0.8);

    const encolhidaMin = redimensionarRegiao(base, 'nw', { x: 0.9, y: 0.9 });
    assert.ok(encolhidaMin.w >= 0.05);
    assert.ok(encolhidaMin.h >= 0.035);
    assert.equal(regioesIguais(base, { ...base }), true);
    assert.equal(regioesIguais(base, esticadaSE), false);
  });

  it('hit-tests topmost region and keeps sequential labels when reordering', () => {
    const r1 = makeRegiao({ id: 'r1', rotulo: 'Área 1', crop: { x: 0.1, y: 0.1, w: 0.5, h: 0.5 } });
    const r2 = makeRegiao({ id: 'r2', rotulo: 'Área 2', crop: { x: 0.2, y: 0.2, w: 0.3, h: 0.3 } });

    assert.equal(encontrarRegiaoNoPonto([r1, r2], { x: 0.25, y: 0.25 })?.id, 'r2');
    assert.equal(encontrarRegiaoNoPonto([r1, r2], { x: 0.12, y: 0.12 })?.id, 'r1');
    assert.equal(encontrarRegiaoNoPonto([r1, r2], { x: 0.95, y: 0.95 }), null);

    const custom = { ...r2, rotulo: 'Mega Jogo B', rotuloPersonalizado: true };
    const reordenadas = reordenarRotulosRegioes([r1, custom]);
    assert.equal(reordenadas[0].rotulo, 'Área 1');
    assert.equal(reordenadas[1].rotulo, 'Mega Jogo B');
  });

  it('enforces mandatory per-image refinement confirmation rules', () => {
    const semArea: ImagemComSelecoes = {
      id: 'i1',
      nome: 'Print 1',
      regioes: [],
      regiaoAtivaId: null,
      confirmada: false,
    };
    assert.equal(todosPrintsTemRegioes([semArea]), false);
    assert.equal(podeConfirmarImagem(semArea).pode, false);

    const pendente: ImagemComSelecoes = {
      id: 'i1',
      nome: 'Print 1',
      regioes: [makeRegiao({ status: 'pendente' })],
      regiaoAtivaId: 'r1',
      confirmada: false,
    };
    assert.equal(podeConfirmarImagem(pendente).pode, false);

    const alterada: ImagemComSelecoes = {
      id: 'i1',
      nome: 'Print 1',
      regioes: [makeRegiao({ status: 'lido', recorteAlterado: true })],
      regiaoAtivaId: 'r1',
      confirmada: false,
    };
    assert.equal(podeConfirmarImagem(alterada).pode, false);

    const pronta1: ImagemComSelecoes = {
      id: 'i1',
      nome: 'Print 1',
      regioes: [makeRegiao({ status: 'lido', recorteAlterado: false })],
      regiaoAtivaId: 'r1',
      confirmada: false,
    };
    assert.equal(podeConfirmarImagem(pronta1).pode, true);

    const pronta2: ImagemComSelecoes = {
      id: 'i2',
      nome: 'Print 2',
      regioes: [makeRegiao({ id: 'r2', status: 'lido', recorteAlterado: false })],
      regiaoAtivaId: 'r2',
      confirmada: true,
    };

    const resumoParcial = contarResumoConfirmacao([pronta1, pronta2]);
    assert.deepEqual(resumoParcial, {
      total: 2,
      confirmadas: 1,
      pendentes: 1,
      podeAvancar: false,
    });
    assert.equal(proximoIdNaoConfirmado([pronta1, pronta2], 'i2'), 'i1');

    const resumoOk = contarResumoConfirmacao([{ ...pronta1, confirmada: true }, pronta2]);
    assert.equal(resumoOk.podeAvancar, true);
    assert.equal(proximoIdNaoConfirmado([{ ...pronta1, confirmada: true }, pronta2], 'i1'), null);
  });

  it('converts multi-region refined selections into ItemResultadoLote preserving manual edits and metadata', () => {
    const img1: ImagemComSelecoes = {
      id: 'img1',
      nome: 'bilhete.png',
      regiaoAtivaId: 'r1',
      confirmada: true,
      metadados: {
        concursoSugerido: 2950,
        especialSugerido: 'Mega da Virada',
      },
      regioes: [
        makeRegiao({
          id: 'r1',
          rotulo: 'Área 1',
          thumbUrl: 'data:image/png;base64,aaa',
          jogos: [
            {
              id: 'j1',
              dezenas: [1, 2, 3, 4, 5, 6],
              linhaOrigem: 'editado',
              selecionado: true,
              valido: true,
            },
          ],
        }),
        makeRegiao({
          id: 'r2',
          rotulo: 'Área 2',
          thumbUrl: 'data:image/png;base64,bbb',
          jogos: [
            {
              id: 'j2',
              dezenas: [10, 20, 30, 40, 50, 60],
              linhaOrigem: 'ocr',
              selecionado: true,
              valido: true,
            },
          ],
        }),
      ],
    };

    const lote = gerarResultadosLoteDeSelecoes([img1]);
    assert.equal(lote.length, 2);
    assert.equal(lote[0].nome, 'Área 1');
    assert.equal(lote[0].thumbUrl, 'data:image/png;base64,aaa');
    assert.deepEqual(lote[0].parse.jogos[0].dezenas, [1, 2, 3, 4, 5, 6]);
    assert.equal(lote[0].parse.concursoSugerido, 2950);
    assert.equal(lote[0].parse.especialSugerido, 'Mega da Virada');
    assert.equal(lote[1].nome, 'Área 2');
    assert.deepEqual(contarJogosDaImagem(img1), { total: 2, validos: 2, selecionados: 2 });
  });
});
