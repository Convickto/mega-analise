import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { UserBetsService, ApostaUsuario } from '../services/userBetsService.ts';
import {
  normalizarApostaParaFirestore,
  calcularDiffApostas,
  sanitizarDocId,
} from '../services/cloudBetsHelpers.ts';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, String(v));
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => store.clear(),
  };
}

const memStorage = createMemoryStorage();
Object.defineProperty(globalThis, 'localStorage', {
  value: memStorage,
  configurable: true,
});

function makeAposta(overrides: Partial<ApostaUsuario> = {}): ApostaUsuario {
  return {
    id: 'aposta_teste_01',
    loteria: 'megasena',
    dezenas: [3, 9, 13, 32, 37, 44],
    dataCriacao: '2026-12-29T22:32:15.000Z',
    efetivamenteJogada: true,
    valorPago: 6,
    nomeRotulo: 'Bolão da Família',
    ...overrides,
  };
}

describe('cloudBetsHelpers', () => {
  it('sanitiza IDs de documento para o padrão permitido pelas regras do Firestore', () => {
    assert.equal(sanitizarDocId('aposta_123-abc'), 'aposta_123-abc');
    assert.equal(sanitizarDocId('aposta com/barra!'), 'aposta_com_barra_');
    assert.ok(sanitizarDocId('x'.repeat(200)).length <= 128);
  });

  it('normaliza aposta removendo undefined e respeitando limites do blueprint', () => {
    const raw = makeAposta({
      nomeRotulo: 'A'.repeat(200),
      rotuloEspecial: undefined,
      trevos: undefined,
      concursoAlvo: 3100,
      dataSorteioAlvo: '01/01/2027',
    });
    const norm = normalizarApostaParaFirestore(raw, 'user_uid_1');
    assert.ok(norm);
    assert.equal(norm.ownerId, 'user_uid_1');
    assert.equal((norm.nomeRotulo as string).length, 120);
    assert.equal('rotuloEspecial' in norm, false);
    assert.equal('trevos' in norm, false);
    assert.equal(norm.concursoAlvo, 3100);
    assert.equal(norm.dataSorteioAlvo, '01/01/2027');
  });

  it('detecta criação, atualização e remoção no diff e ignora itens idênticos', () => {
    const a1 = makeAposta({ id: 'a1' });
    const a2 = makeAposta({ id: 'a2', dezenas: [1, 2, 3, 4, 5, 6] });
    const a2Editada = makeAposta({ id: 'a2', dezenas: [1, 2, 3, 4, 5, 7] });
    const a3 = makeAposta({ id: 'a3', dezenas: [10, 20, 30, 40, 50, 60] });

    const noop = calcularDiffApostas([a1, a2], [a1, a2], 'u1');
    assert.equal(noop.salvar.length, 0);
    assert.equal(noop.removerIds.length, 0);

    const diff = calcularDiffApostas([a1, a2], [a2Editada, a3], 'u1');
    assert.deepEqual(diff.salvar.map(a => a.id).sort(), ['a2', 'a3']);
    assert.deepEqual(diff.removerIds, ['a1']);
  });
});

describe('UserBetsService isolamento modo nuvem vs local', () => {
  beforeEach(() => {
    UserBetsService.setCloudMutationHandler(null);
    UserBetsService.desativarModoNuvem();
    memStorage.clear();
  });

  it('isola apostas privadas da nuvem do localStorage e limpa ao sair', () => {
    UserBetsService.salvarAposta({
      loteria: 'megasena',
      dezenas: [1, 2, 3, 4, 5, 6],
      efetivamenteJogada: false,
      nomeRotulo: 'Local do Visitante',
    });
    assert.equal(UserBetsService.listarApostas().length, 1);

    const eventos: Array<{ uid: string; antes: number; depois: number }> = [];
    UserBetsService.setCloudMutationHandler((uid, ant, atu) => {
      eventos.push({ uid, antes: ant.length, depois: atu.length });
    });

    const privada = makeAposta({ id: 'priv_1', nomeRotulo: 'Privada do Dono' });
    UserBetsService.ativarModoNuvem('owner_uid', [privada]);
    assert.equal(UserBetsService.estaEmModoNuvem(), true);
    assert.deepEqual(
      UserBetsService.listarApostas().map(a => a.id),
      ['priv_1']
    );

    UserBetsService.atualizarRotuloAposta('priv_1', 'Privada Editada');
    assert.equal(eventos.length, 1);
    assert.equal(eventos[0].uid, 'owner_uid');

    // localStorage do navegador permanece intocado com apenas a aposta local original
    const locais = UserBetsService.listarApostasLocais();
    assert.equal(locais.length, 1);
    assert.equal(locais[0].nomeRotulo, 'Local do Visitante');

    // Ao sair da conta, a aposta privada some imediatamente da memória
    UserBetsService.desativarModoNuvem();
    assert.equal(UserBetsService.estaEmModoNuvem(), false);
    assert.equal(UserBetsService.listarApostas()[0].nomeRotulo, 'Local do Visitante');
  });
});
