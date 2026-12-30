import {
  collection,
  doc,
  setDoc,
  onSnapshot,
  query,
  orderBy,
  limit,
  serverTimestamp
} from 'firebase/firestore';
import { db } from './firebaseConfig';
import { handleFirestoreError, OperationType } from './firestoreErrorHandler';
import { TipoLoteria } from '../types/lottery';

const VALID_LOTERIA_IDS: ReadonlySet<string> = new Set([
  'megasena',
  'lotofacil',
  'quina',
  'maismilionaria',
  'timemania',
  'diadesorte',
  'lotomania',
  'duplasena',
]);

export interface DepoimentoApoiador {
  id: string;
  nome: string;
  cidadeEstado?: string;
  jogoApostado: string;
  loteriaId?: TipoLoteria;
  foiContemplado: boolean;
  premioRelatado?: string;
  valorDoado?: number;
  mensagem: string;
  data: string;
  verificado: boolean;
}

const STORAGE_KEY = 'megasena_analise_mural_doacoes_v1';
const LISTENERS: Array<() => void> = [];

// Depoimentos emblemáticos de prova social acolhedora
export const DEPOIMENTOS_INICIAIS: DepoimentoApoiador[] = [
  {
    id: 'mural_seed_1',
    nome: 'Erivânia S.',
    cidadeEstado: 'São Paulo - SP',
    jogoApostado: 'Lotofácil',
    loteriaId: 'lotofacil',
    foiContemplado: true,
    premioRelatado: 'Acertei 11 pontos na Lotofácil',
    valorDoado: 7.00,
    mensagem: 'Fiz a aposta usando as dicas do desdobramento e acertei! Vim retribuir com R$ 7,00 de coração para ajudar o projeto.',
    data: new Date(Date.now() - 1000 * 60 * 60 * 3).toISOString(),
    verificado: true
  },
  {
    id: 'mural_seed_2',
    nome: 'Carlos & Família',
    cidadeEstado: 'Curitiba - PR',
    jogoApostado: 'Mega-Sena',
    loteriaId: 'megasena',
    foiContemplado: true,
    premioRelatado: 'Quadra da Mega-Sena (R$ 1.140,00)',
    valorDoado: 30.00,
    mensagem: 'Geramos 5 jogos com a regra dos 3 Pares e 3 Ímpares no bolão da firma. Deu Quadra! Muito obrigado!',
    data: new Date(Date.now() - 1000 * 60 * 60 * 28).toISOString(),
    verificado: true
  },
  {
    id: 'mural_seed_3',
    nome: 'Dona Ivone',
    cidadeEstado: 'Belo Horizonte - MG',
    jogoApostado: 'Quina',
    loteriaId: 'quina',
    foiContemplado: true,
    premioRelatado: 'Terno na Quina',
    valorDoado: 10.00,
    mensagem: 'Sou aposentada, adoro conferir meus números aqui. O sistema é muito claro e fácil de entender. Deus abençoe!',
    data: new Date(Date.now() - 1000 * 60 * 60 * 52).toISOString(),
    verificado: true
  },
  {
    id: 'mural_seed_4',
    nome: 'Beto da Sorte',
    cidadeEstado: 'Campinas - SP',
    jogoApostado: 'Apoio Geral',
    foiContemplado: false,
    valorDoado: 15.00,
    mensagem: 'Ainda estou na busca pelo prêmio principal, mas o trabalho de vocês de manter tudo gratuito e sem propaganda merece apoio.',
    data: new Date(Date.now() - 1000 * 60 * 60 * 75).toISOString(),
    verificado: true
  }
];

let MEMORY_STORAGE: DepoimentoApoiador[] = [...DEPOIMENTOS_INICIAIS];
let FIRESTORE_INITIALIZED = false;

export class MuralDoacoesService {
  /**
   * Inicializa o ouvinte em tempo real com o Cloud Firestore
   */
  public static inicializarSincronizacaoFirestore(): void {
    if (FIRESTORE_INITIALIZED || typeof window === 'undefined') return;
    FIRESTORE_INITIALIZED = true;

    const pathColecao = 'mural_agradecimentos';
    const muralRef = collection(db, pathColecao);
    const q = query(muralRef, orderBy('dataCriacao', 'desc'), limit(100));

    try {
      onSnapshot(
        q,
        (snapshot) => {
          if (!snapshot.empty) {
            const doacoesRemotas: DepoimentoApoiador[] = snapshot.docs.map(docSnap => {
              const data = docSnap.data();
              return {
                id: docSnap.id,
                nome: data.nome || 'Apoiador Anônimo',
                cidadeEstado: data.cidadeEstado,
                jogoApostado: data.jogoApostado || 'Mega-Sena',
                loteriaId: data.loteriaId && VALID_LOTERIA_IDS.has(data.loteriaId)
                  ? (data.loteriaId as TipoLoteria)
                  : undefined,
                foiContemplado: Boolean(data.foiContemplado),
                premioRelatado: data.premioRelatado,
                valorDoado: typeof data.valorDoado === 'number' ? data.valorDoado : undefined,
                mensagem: data.mensagem || '',
                data: data.dataCriacao || new Date().toISOString(),
                verificado: Boolean(data.verificado ?? true)
              };
            });

            this.persistirLocal(doacoesRemotas);
          }
        },
        (error) => {
          console.warn('Erro ao escutar Firestore em tempo real (utilizando cache local):', error.message);
          handleFirestoreError(error, OperationType.LIST, pathColecao);
        }
      );
    } catch (e) {
      console.warn('Não foi possível conectar ao Firestore em tempo real:', e);
    }
  }

  /**
   * Lista todos os depoimentos do mural (do mais recente para o mais antigo)
   */
  public static listarDepoimentos(): DepoimentoApoiador[] {
    try {
      if (typeof localStorage === 'undefined') {
        return [...MEMORY_STORAGE];
      }
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(DEPOIMENTOS_INICIAIS));
        return [...DEPOIMENTOS_INICIAIS];
      }
      const parsed: DepoimentoApoiador[] = JSON.parse(raw);
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : [...DEPOIMENTOS_INICIAIS];
    } catch {
      return [...MEMORY_STORAGE];
    }
  }

  /**
   * Registra um novo depoimento / confirmação de doação tanto no Firestore quanto localmente
   */
  public static registrarDepoimento(dados: {
    nome: string;
    cidadeEstado?: string;
    jogoApostado: string;
    loteriaId?: TipoLoteria;
    foiContemplado: boolean;
    premioRelatado?: string;
    valorDoado?: number;
    mensagem?: string;
  }): DepoimentoApoiador {
    const id = `depoimento_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const dataCriacao = new Date().toISOString();
    const valorNormalizado =
      typeof dados.valorDoado === 'number' && Number.isFinite(dados.valorDoado) && dados.valorDoado > 0
        ? Math.min(dados.valorDoado, 100000)
        : undefined;
    const loteriaIdValida =
      dados.loteriaId && VALID_LOTERIA_IDS.has(dados.loteriaId)
        ? dados.loteriaId
        : undefined;

    const novo: DepoimentoApoiador = {
      id,
      nome: (dados.nome.trim() || 'Apoiador Anônimo').slice(0, 100),
      cidadeEstado: dados.cidadeEstado?.trim().slice(0, 100) || undefined,
      jogoApostado: (dados.jogoApostado.trim() || 'Mega-Sena').slice(0, 50),
      loteriaId: loteriaIdValida,
      foiContemplado: Boolean(dados.foiContemplado),
      premioRelatado: dados.premioRelatado?.trim().slice(0, 200) || undefined,
      valorDoado: valorNormalizado,
      mensagem: (
        dados.mensagem?.trim() ||
        (dados.foiContemplado
          ? 'Fui premiado(a) e vim apoiar o projeto com muita gratidão!'
          : 'Apoiando este projeto maravilhoso!')
      ).slice(0, 1000),
      data: dataCriacao,
      verificado: true
    };

    // 1. Atualização Otimista Imediata Local
    const lista = this.listarDepoimentos();
    lista.unshift(novo);
    this.persistirLocal(lista);

    // 2. Persistência no Cloud Firestore para disponibilidade global
    if (typeof window !== 'undefined') {
      const pathColecao = 'mural_agradecimentos';
      const docRef = doc(db, pathColecao, id);

      const payloadParaFirestore: Record<string, unknown> = {
        id,
        nome: novo.nome,
        jogoApostado: novo.jogoApostado,
        foiContemplado: novo.foiContemplado,
        dataCriacao,
        createdAt: serverTimestamp(),
        verificado: true,
      };

      if (novo.cidadeEstado) payloadParaFirestore.cidadeEstado = novo.cidadeEstado;
      if (novo.loteriaId) payloadParaFirestore.loteriaId = novo.loteriaId;
      if (novo.premioRelatado) payloadParaFirestore.premioRelatado = novo.premioRelatado;
      if (novo.valorDoado !== undefined) payloadParaFirestore.valorDoado = novo.valorDoado;
      if (novo.mensagem) payloadParaFirestore.mensagem = novo.mensagem;

      setDoc(docRef, payloadParaFirestore).catch((err) => {
        console.warn('Erro ao salvar no Firestore (mantido localmente):', err);
        handleFirestoreError(err, OperationType.CREATE, `${pathColecao}/${id}`);
      });
    }

    return novo;
  }

  /**
   * Retorna estatísticas consolidadas do mural
   */
  public static obterEstatisticas() {
    const depoimentos = this.listarDepoimentos();
    const contemplados = depoimentos.filter(d => d.foiContemplado).length;
    const totalDoado = depoimentos.reduce((acc, d) => acc + (d.valorDoado || 0), 0);

    return {
      totalDepoimentos: depoimentos.length,
      contemplados,
      totalDoado,
      ultimoApoiador: depoimentos[0]
    };
  }

  /**
   * Ouvinte reativo
   */
  public static addChangeListener(listener: () => void): () => void {
    LISTENERS.push(listener);
    return () => {
      const idx = LISTENERS.indexOf(listener);
      if (idx !== -1) LISTENERS.splice(idx, 1);
    };
  }

  private static persistirLocal(lista: DepoimentoApoiador[]): void {
    MEMORY_STORAGE = [...lista];
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(lista));
      }
    } catch {
      // Ignora erro de quota
    }
    LISTENERS.forEach(fn => fn());
  }
}
