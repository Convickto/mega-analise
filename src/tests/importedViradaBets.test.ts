import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CATEGORIA_VIRADA_FAMILIA_2027,
  CHAVE_IMPORTACAO_VIRADA_FAMILIA_2027,
  JOGOS_VIRADA_FAMILIA_2027,
  garantirImportacaoLoteViradaFamilia2027,
} from '../data/importedViradaBets.ts';
import { UserBetsService } from '../services/userBetsService.ts';

const STORAGE_KEY = 'megasena_analise_minhas_apostas_v1';

function withMockLocalStorage(
  initialEntries: Record<string, string>,
  fn: (store: Map<string, string>) => void
): void {
  const original = (globalThis as { localStorage?: Storage }).localStorage;
  const map = new Map<string, string>(Object.entries(initialEntries));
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
    fn(map);
  } finally {
    if (original === undefined) {
      delete (globalThis as { localStorage?: Storage }).localStorage;
    } else {
      (globalThis as { localStorage?: Storage }).localStorage = original;
    }
  }
}

describe('JOGOS_VIRADA_FAMILIA_2027 integrity', () => {
  it('contains exactly 30 unique valid 6-number Mega-Sena bets sorted ascending', () => {
    assert.equal(JOGOS_VIRADA_FAMILIA_2027.length, 30);

    const seen = new Set<string>();
    for (const dezenas of JOGOS_VIRADA_FAMILIA_2027) {
      assert.equal(dezenas.length, 6);
      for (let i = 0; i < dezenas.length; i++) {
        const d = dezenas[i];
        assert.ok(Number.isInteger(d) && d >= 1 && d <= 60, `Invalid dezena: ${d}`);
        if (i > 0) {
          assert.ok(d > dezenas[i - 1], `Not strictly ascending: ${dezenas.join(',')}`);
        }
      }
      const key = dezenas.join('-');
      assert.ok(!seen.has(key), `Duplicate game found: ${key}`);
      seen.add(key);
    }
  });
});

describe('garantirImportacaoLoteViradaFamilia2027', () => {
  it('preserves existing bets, skips exact duplicates, and runs only once', () => {
    const existing = [
      {
        id: 'existing_custom',
        loteria: 'lotofacil',
        dezenas: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
        dataCriacao: '2026-12-20T10:00:00.000Z',
        efetivamenteJogada: true,
        nomeRotulo: 'Meu jogo antigo',
      },
      {
        id: 'existing_dup_virada',
        loteria: 'megasena',
        dezenas: [3, 9, 13, 32, 37, 44],
        dataCriacao: '2026-12-29T06:19:00.000Z',
        concursoAlvo: 3100,
        efetivamenteJogada: true,
        nomeRotulo: 'Já salvo antes',
      },
    ];

    withMockLocalStorage({ [STORAGE_KEY]: JSON.stringify(existing) }, store => {
      const r1 = garantirImportacaoLoteViradaFamilia2027();
      assert.equal(r1.jaImportado, false);
      assert.equal(r1.adicionadas, 29); // 1 duplicate skipped
      assert.equal(store.get(CHAVE_IMPORTACAO_VIRADA_FAMILIA_2027), '1');

      const todas = UserBetsService.listarApostas();
      assert.equal(todas.length, 31); // 2 existing + 29 new
      assert.ok(todas.some(a => a.id === 'existing_custom' && a.nomeRotulo === 'Meu jogo antigo'));
      assert.ok(todas.some(a => a.id === 'existing_dup_virada' && a.nomeRotulo === 'Já salvo antes'));

      const importadas = todas.filter(a => a.id.startsWith('virada2027_familia_'));
      assert.equal(importadas.length, 29);
      for (const a of importadas) {
        assert.equal(a.loteria, 'megasena');
        assert.equal(a.concursoAlvo, 3100);
        assert.equal(a.dataSorteioAlvo, '01/01/2027');
        assert.equal(a.rotuloEspecial, 'Mega da Virada');
        assert.equal(a.efetivamenteJogada, true);
        assert.equal(a.valorPago, 6);
        assert.equal(a.nomeRotulo, CATEGORIA_VIRADA_FAMILIA_2027);
      }

      // Simula exclusão manual pelo usuário e novo carregamento da página
      UserBetsService.removerAposta('virada2027_familia_02');
      const aposExclusao = UserBetsService.listarApostas().length;
      const r2 = garantirImportacaoLoteViradaFamilia2027();
      assert.equal(r2.jaImportado, true);
      assert.equal(r2.adicionadas, 0);
      assert.equal(UserBetsService.listarApostas().length, aposExclusao);
    });
  });
});
