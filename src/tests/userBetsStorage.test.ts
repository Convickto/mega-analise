import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { UserBetsService, obterAcertosDaAposta } from '../services/userBetsService.ts';
import type { Concurso } from '../types/lottery.ts';

const STORAGE_KEY = 'megasena_analise_minhas_apostas_v1';

function withMockLocalStorage(initialValue: string | null, fn: () => void): void {
  const original = (globalThis as { localStorage?: Storage }).localStorage;
  const map = new Map<string, string>();
  if (initialValue !== null) {
    map.set(STORAGE_KEY, initialValue);
  }
  const mockStorage = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    clear: () => map.clear(),
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    get length() {
      return map.size;
    },
  } as Storage;

  (globalThis as { localStorage?: Storage }).localStorage = mockStorage;
  try {
    fn();
  } finally {
    if (original === undefined) {
      delete (globalThis as { localStorage?: Storage }).localStorage;
    } else {
      (globalThis as { localStorage?: Storage }).localStorage = original;
    }
  }
}

describe('UserBetsService.listarApostas defensive localStorage parsing', () => {
  it('returns [] when localStorage contains "null" or a JSON object', () => {
    withMockLocalStorage('null', () => {
      assert.deepEqual(UserBetsService.listarApostas(), []);
    });
    withMockLocalStorage('{"unexpected":true}', () => {
      assert.deepEqual(UserBetsService.listarApostas(), []);
    });
  });

  it('returns [] when localStorage contains malformed JSON', () => {
    withMockLocalStorage('{bad json', () => {
      assert.deepEqual(UserBetsService.listarApostas(), []);
    });
  });

  it('filters out corrupted entries while preserving valid bets', () => {
    const payload = JSON.stringify([
      null,
      { id: 'bad1', loteria: 'megasena', dezenas: 'not-array' },
      { id: 'bad2', loteria: 'megasena', dezenas: [1, 'x', 3] },
      { id: '', loteria: 'megasena', dezenas: [1, 2, 3, 4, 5, 6] },
      {
        id: 'ok1',
        loteria: 'megasena',
        dezenas: [4, 8, 15, 16, 23, 42],
        dataCriacao: '2026-12-28T00:00:00.000Z',
        efetivamenteJogada: true,
      },
    ]);
    withMockLocalStorage(payload, () => {
      const result = UserBetsService.listarApostas();
      assert.equal(result.length, 1);
      assert.equal(result[0].id, 'ok1');
      assert.deepEqual(result[0].dezenas, [4, 8, 15, 16, 23, 42]);
    });
  });
});

describe('UserBetsService.atualizarRotuloAposta', () => {
  it('updates only nomeRotulo while preserving all other fields and bets', () => {
    const initial = [
      {
        id: 'bet_1',
        loteria: 'megasena',
        dezenas: [2, 6, 10, 14, 50, 52, 60],
        dataCriacao: '2026-12-26T12:54:15.000Z',
        concursoAlvo: 3100,
        dataSorteioAlvo: '31/12/2026',
        rotuloEspecial: 'Mega da Virada',
        efetivamenteJogada: true,
        valorPago: 35,
        nomeRotulo: 'Bilhete lido #1',
      },
      {
        id: 'bet_2',
        loteria: 'lotofacil',
        dezenas: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
        dataCriacao: '2026-12-27T10:00:00.000Z',
        efetivamenteJogada: false,
        nomeRotulo: 'Jogo pessoal',
      },
    ];

    withMockLocalStorage(JSON.stringify(initial), () => {
      const updated = UserBetsService.atualizarRotuloAposta('bet_1', '  Bolão da empresa  ');
      assert.ok(updated);
      assert.equal(updated.nomeRotulo, 'Bolão da empresa');

      const all = UserBetsService.listarApostas();
      assert.equal(all.length, 2);
      assert.deepEqual(all[0], { ...initial[0], nomeRotulo: 'Bolão da empresa' });
      assert.deepEqual(all[1], initial[1]);
    });
  });

  it('rejects empty titles or unknown IDs without altering saved bets', () => {
    const initial = [
      {
        id: 'bet_1',
        loteria: 'megasena',
        dezenas: [6, 9, 13, 36, 51, 60],
        dataCriacao: '2026-12-26T12:54:15.000Z',
        efetivamenteJogada: true,
        nomeRotulo: 'Bolão da família',
      },
    ];

    withMockLocalStorage(JSON.stringify(initial), () => {
      assert.equal(UserBetsService.atualizarRotuloAposta('bet_1', '   '), null);
      assert.equal(UserBetsService.atualizarRotuloAposta('missing', 'Teste'), null);
      const all = UserBetsService.listarApostas();
      assert.deepEqual(all, initial);
    });
  });

  it('truncates custom titles longer than 60 characters', () => {
    const initial = [
      {
        id: 'bet_long',
        loteria: 'megasena',
        dezenas: [1, 2, 3, 4, 5, 6],
        dataCriacao: '2026-12-26T12:54:15.000Z',
        efetivamenteJogada: true,
        nomeRotulo: 'Antigo',
      },
    ];

    withMockLocalStorage(JSON.stringify(initial), () => {
      const longTitle = 'A'.repeat(80);
      const updated = UserBetsService.atualizarRotuloAposta('bet_long', longTitle);
      assert.ok(updated);
      assert.equal(updated.nomeRotulo?.length, 60);
    });
  });
});

describe('UserBetsService.atualizarAposta', () => {
  it('swaps a misread number while preserving valorPago, metadata, and other bets, and clears stale check', () => {
    const initial = [
      {
        id: 'virada_1',
        loteria: 'megasena',
        dezenas: [3, 9, 13, 32, 37, 44],
        dataCriacao: '2026-12-29T10:00:00.000Z',
        concursoAlvo: 3100,
        dataSorteioAlvo: '01/01/2027',
        rotuloEspecial: 'Mega da Virada',
        efetivamenteJogada: true,
        valorPago: 6,
        nomeRotulo: 'Bolão da Família',
        statusConferencia: {
          conferido: true,
          concursoNumero: 3100,
          acertos: 2,
          premioEstimado: 0,
        },
      },
      {
        id: 'other_1',
        loteria: 'lotofacil',
        dezenas: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
        dataCriacao: '2026-12-28T10:00:00.000Z',
        efetivamenteJogada: false,
        nomeRotulo: 'Outro jogo',
      },
    ];

    withMockLocalStorage(JSON.stringify(initial), () => {
      const updated = UserBetsService.atualizarAposta('virada_1', {
        dezenas: [44, 37, 32, 18, 9, 3],
      });
      assert.ok(updated);
      assert.deepEqual(updated.dezenas, [3, 9, 18, 32, 37, 44]);
      assert.equal(updated.valorPago, 6);
      assert.equal(updated.nomeRotulo, 'Bolão da Família');
      assert.equal(updated.efetivamenteJogada, true);
      assert.equal(updated.statusConferencia, undefined);

      const all = UserBetsService.listarApostas();
      assert.equal(all.length, 2);
      assert.deepEqual(all[1], initial[1]);
    });
  });

  it('recalculates valorPago when the number count changes (e.g., 6 -> 7)', () => {
    const initial = [
      {
        id: 'mega_6',
        loteria: 'megasena',
        dezenas: [3, 9, 13, 32, 37, 44],
        dataCriacao: '2026-12-29T10:00:00.000Z',
        efetivamenteJogada: true,
        valorPago: 6,
        nomeRotulo: 'Jogo pessoal',
      },
    ];

    withMockLocalStorage(JSON.stringify(initial), () => {
      const updated = UserBetsService.atualizarAposta('mega_6', {
        dezenas: [3, 9, 13, 32, 37, 44, 55],
      });
      assert.ok(updated);
      assert.equal(updated.dezenas.length, 7);
      assert.equal(updated.valorPago, 42);
    });
  });

  it('rejects invalid numbers, too few numbers, or unknown IDs without altering storage', () => {
    const initial = [
      {
        id: 'mega_ok',
        loteria: 'megasena',
        dezenas: [3, 9, 13, 32, 37, 44],
        dataCriacao: '2026-12-29T10:00:00.000Z',
        efetivamenteJogada: true,
        valorPago: 6,
        nomeRotulo: 'Original',
      },
    ];

    withMockLocalStorage(JSON.stringify(initial), () => {
      assert.equal(
        UserBetsService.atualizarAposta('mega_ok', { dezenas: [1, 2, 3] }),
        null
      );
      assert.equal(
        UserBetsService.atualizarAposta('mega_ok', { dezenas: [1, 2, 3, 4, 5, 99] }),
        null
      );
      assert.equal(
        UserBetsService.atualizarAposta('missing', { dezenas: [1, 2, 3, 4, 5, 6] }),
        null
      );
      assert.deepEqual(UserBetsService.listarApostas(), initial);
    });
  });

  it('updates optional contest/date metadata and clears stale check when contest changes', () => {
    const initial = [
      {
        id: 'mega_meta',
        loteria: 'megasena',
        dezenas: [3, 9, 13, 32, 37, 44],
        dataCriacao: '2026-12-29T10:00:00.000Z',
        concursoAlvo: 3099,
        dataSorteioAlvo: '29/12/2026',
        efetivamenteJogada: true,
        valorPago: 6,
        statusConferencia: {
          conferido: true,
          concursoNumero: 3099,
          acertos: 1,
          premioEstimado: 0,
        },
      },
    ];

    withMockLocalStorage(JSON.stringify(initial), () => {
      const updated = UserBetsService.atualizarAposta('mega_meta', {
        dezenas: [3, 9, 13, 32, 37, 44],
        concursoAlvo: 3100,
        concursoFinal: 3105,
        dataSorteioAlvo: '01/01/2027',
        rotuloEspecial: 'Mega da Virada',
      });
      assert.ok(updated);
      assert.equal(updated.concursoAlvo, 3100);
      assert.equal(updated.concursoFinal, 3105);
      assert.equal(updated.dataSorteioAlvo, '01/01/2027');
      assert.equal(updated.rotuloEspecial, 'Mega da Virada');
      assert.equal(updated.statusConferencia, undefined);
    });
  });
});

describe('obterAcertosDaAposta', () => {
  const concursoBase: Pick<Concurso, 'numero' | 'dezenas' | 'segundoSorteio' | 'trevos'> = {
    numero: 3000,
    dezenas: [1, 17, 20, 24, 30, 43],
    segundoSorteio: [5, 10, 20, 31, 44, 50],
    trevos: [2, 5],
  };

  it('returns null for unchecked bets or when the referenced contest is unavailable', () => {
    assert.equal(
      obterAcertosDaAposta(
        { loteria: 'megasena', dezenas: [1, 17, 20, 3, 8, 55] },
        [concursoBase]
      ),
      null
    );
    assert.equal(
      obterAcertosDaAposta(
        {
          loteria: 'megasena',
          dezenas: [1, 17, 20, 3, 8, 55],
          statusConferencia: {
            conferido: true,
            concursoNumero: 9999,
            acertos: 3,
            premioEstimado: 0,
          },
        },
        [concursoBase]
      ),
      null
    );
  });

  it('returns exact matched numbers for Mega-Sena', () => {
    const res = obterAcertosDaAposta(
      {
        loteria: 'megasena',
        dezenas: [1, 3, 8, 17, 20, 55],
        statusConferencia: {
          conferido: true,
          concursoNumero: 3000,
          acertos: 3,
          premioEstimado: 0,
        },
      },
      [concursoBase]
    );
    assert.ok(res);
    assert.deepEqual(Array.from(res.dezenasAcertadas).sort((a, b) => a - b), [1, 17, 20]);
    assert.equal(res.trevosAcertados.size, 0);
  });

  it('includes 2nd draw matches for Dupla Sena and matched trevos for +Milionaria', () => {
    const dupla = obterAcertosDaAposta(
      {
        loteria: 'duplasena',
        dezenas: [1, 5, 20, 31, 49, 50],
        statusConferencia: {
          conferido: true,
          concursoNumero: 3000,
          acertos: 4,
          premioEstimado: 0,
        },
      },
      [concursoBase]
    );
    assert.ok(dupla);
    assert.deepEqual(Array.from(dupla.dezenasAcertadas).sort((a, b) => a - b), [1, 5, 20, 31, 50]);

    const maisMilionaria = obterAcertosDaAposta(
      {
        loteria: 'maismilionaria',
        dezenas: [1, 17, 22, 23, 24, 40],
        trevos: [1, 5],
        statusConferencia: {
          conferido: true,
          concursoNumero: 3000,
          acertos: 3,
          acertosTrevos: 1,
          premioEstimado: 0,
        },
      },
      [concursoBase]
    );
    assert.ok(maisMilionaria);
    assert.deepEqual(Array.from(maisMilionaria.dezenasAcertadas).sort((a, b) => a - b), [1, 17, 24]);
    assert.deepEqual(Array.from(maisMilionaria.trevosAcertados), [5]);
  });
});
