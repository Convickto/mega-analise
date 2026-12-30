import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  adicionarDezenaAoJogo,
  formatarDezenasParaTexto,
  parseDezenasTextoLivre,
  trocarDezenaNoJogo,
  validarTrevos,
} from '../services/betEditHelper.ts';

describe('betEditHelper', () => {
  it('parses free-text numbers with varied separators and reports duplicates/out-of-range', () => {
    const res = parseDezenasTextoLivre('03, 09-13; 32 37 44 09 99', 'megasena');
    assert.deepEqual(res.dezenas, [3, 9, 13, 32, 37, 44]);
    assert.equal(res.valido, true);
    assert.deepEqual(res.duplicados, [9]);
    assert.deepEqual(res.ignorados, [99]);
  });

  it('flags too few numbers as invalid', () => {
    const res = parseDezenasTextoLivre('03 09 13', 'megasena');
    assert.equal(res.valido, false);
    assert.ok(res.aviso);
  });

  it('supports Lotomania zero (00..99) in formatting and parsing', () => {
    const text = formatarDezenasParaTexto([99, 0, 5]);
    assert.equal(text, '00 05 99');
    const parsed = parseDezenasTextoLivre(text, 'lotomania');
    assert.deepEqual(parsed.dezenas, [0, 5, 99]);
    assert.deepEqual(parsed.ignorados, []);
  });

  it('swaps a wrong number cleanly and rejects duplicates or out-of-range', () => {
    const ok = trocarDezenaNoJogo([3, 9, 13, 32, 37, 44], 13, 18, 'megasena');
    assert.equal(ok.ok, true);
    assert.deepEqual(ok.dezenas, [3, 9, 18, 32, 37, 44]);
    assert.equal(ok.valido, true);

    const dup = trocarDezenaNoJogo([3, 9, 13, 32, 37, 44], 13, 9, 'megasena');
    assert.equal(dup.ok, false);
    assert.ok(dup.erro);

    const range = trocarDezenaNoJogo([3, 9, 13, 32, 37, 44], 13, 61, 'megasena');
    assert.equal(range.ok, false);
    assert.ok(range.erro);
  });

  it('adds a missing number up to maxAposta and prevents duplicates', () => {
    const ok = adicionarDezenaAoJogo([3, 9, 13, 32, 37, 44], 55, 'megasena');
    assert.equal(ok.ok, true);
    assert.deepEqual(ok.dezenas, [3, 9, 13, 32, 37, 44, 55]);
    assert.equal(ok.valido, true);

    const dup = adicionarDezenaAoJogo([3, 9, 13, 32, 37, 44], 32, 'megasena');
    assert.equal(dup.ok, false);

    const out = adicionarDezenaAoJogo([3, 9, 13, 32, 37, 44], 0, 'megasena');
    assert.equal(out.ok, false);
  });

  it('validates +Milionária trevos (2 to 6 distinct in 1..6)', () => {
    assert.equal(validarTrevos([1]).valido, false);
    assert.equal(validarTrevos([1, 6, 7]).valido, true);
    assert.deepEqual(validarTrevos([6, 1, 6]).trevos, [1, 6]);
  });
});
