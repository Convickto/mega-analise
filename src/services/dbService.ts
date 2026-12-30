import { Concurso, RelatorioInconsistencias, TipoLoteria } from '../types/lottery';
import { gerarBaseExpandida, enriquecerConcurso } from '../data/historicalContests';
import { gerarBaseInicialLoteria } from '../data/otherLotteriesData';
import { LoteriasApiService } from './loteriasApiService';
import { LOTERIAS_CONFIG } from '../data/lotteryConstants';

const DB_NAME = 'LoteriasAnalyticsIndexedDB';
const DB_VERSION = 1;
const STORE_NAME = 'concursos_por_loteria';

const DAILY_CHECK_KEY = 'loterias_analytics_daily_api_check_v1';
const DAILY_DISMISSED_KEY = 'loterias_analytics_daily_dismissed_v1';
const PREFERRED_LOTTERY_KEY = 'loterias_analytics_preferred_lottery_v1';

export interface AtualizacaoLoteriaDisponivel {
  loteria: TipoLoteria;
  nome: string;
  ultimoLocal: number;
  ultimoRemoto: number;
  dataUltimoRemoto: string;
  novosConcursos: number;
  acumulado?: boolean;
  premioEstimado?: number;
}

export interface ResultadoVerificacaoDiaria {
  jaVerificadoHoje: boolean;
  dataDia: string;
  pendentes: AtualizacaoLoteriaDisponivel[];
  houveSucessoRede: boolean;
}

interface RegistroRemotoDia {
  numero: number;
  data: string;
  acumulado?: boolean;
  premioEstimado?: number;
}

interface RegistroCheckDiarioStorage {
  dataDia: string;
  verificadoEmIso: string;
  ultimosRemotos: Partial<Record<TipoLoteria, RegistroRemotoDia>>;
}

/**
 * Adaptador nativo IndexedDB para armazenamento de bases de dados massivas de loterias
 * sem o limite restritivo de 5MB do localStorage. Permite dezenas de milhares de concursos.
 */
class IndexedDbStorage {
  private static dbPromise: Promise<IDBDatabase> | null = null;

  public static getDB(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise((resolve, reject) => {
      if (typeof window === 'undefined' || !window.indexedDB) {
        reject(new Error('IndexedDB não suportado neste ambiente.'));
        return;
      }

      const request = window.indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };

      request.onsuccess = () => {
        resolve(request.result);
      };

      request.onerror = () => {
        reject(request.error);
      };
    });

    return this.dbPromise;
  }

  public static async get(key: string): Promise<any | null> {
    if (typeof window === 'undefined' || !window.indexedDB) {
      return null;
    }
    try {
      const db = await this.getDB();
      return new Promise((resolve) => {
        const transaction = db.transaction(STORE_NAME, 'readonly');
        const store = transaction.objectStore(STORE_NAME);
        const req = store.get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });
    } catch (e) {
      return null;
    }
  }

  public static async set(key: string, value: any): Promise<void> {
    if (typeof window === 'undefined' || !window.indexedDB) {
      return;
    }
    try {
      const db = await this.getDB();
      return new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE_NAME, 'readwrite');
        const store = transaction.objectStore(STORE_NAME);
        const req = store.put(value, key);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
    } catch (e) {
      // Falha silenciosa para fallback em memória
    }
  }

  public static async delete(key: string): Promise<void> {
    if (typeof window === 'undefined' || !window.indexedDB) {
      return;
    }
    try {
      const db = await this.getDB();
      return new Promise((resolve) => {
        const transaction = db.transaction(STORE_NAME, 'readwrite');
        const store = transaction.objectStore(STORE_NAME);
        const req = store.delete(key);
        req.onsuccess = () => resolve();
        req.onerror = () => resolve();
      });
    } catch (e) {
      // ignore
    }
  }
}

export class DbService {
  private static cachePorLoteria: Map<TipoLoteria, Concurso[]> = new Map();
  private static idbCarregado: Set<TipoLoteria> = new Set();
  private static listeners: Set<() => void> = new Set();

  private static getStorageKey(loteria: TipoLoteria): string {
    return `loterias_analytics_db_${loteria}_v2`;
  }

  public static getOfflineSnapshotKey(loteria: TipoLoteria): string {
    return `loterias_analytics_offline_10pct_${loteria}_v1`;
  }

  public static getDataLocalHoje(): string {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const dia = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${dia}`;
  }

  public static getLoteriaPreferida(): TipoLoteria {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const salva = localStorage.getItem(PREFERRED_LOTTERY_KEY) as TipoLoteria | null;
        if (salva && LOTERIAS_CONFIG[salva]) {
          return salva;
        }
      }
    } catch {
      // ignore
    }
    return 'megasena';
  }

  public static setLoteriaPreferida(loteria: TipoLoteria): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage && LOTERIAS_CONFIG[loteria]) {
        localStorage.setItem(PREFERRED_LOTTERY_KEY, loteria);
      }
    } catch {
      // ignore
    }
  }

  public static isBannerDiarioDispensadoHoje(): boolean {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return localStorage.getItem(DAILY_DISMISSED_KEY) === this.getDataLocalHoje();
      }
    } catch {
      // ignore
    }
    return false;
  }

  public static dispensarBannerDiarioHoje(): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        localStorage.setItem(DAILY_DISMISSED_KEY, this.getDataLocalHoje());
      }
    } catch {
      // ignore
    }
  }

  private static lerRegistroCheckDiario(): RegistroCheckDiarioStorage | null {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = localStorage.getItem(DAILY_CHECK_KEY);
        if (!raw) return null;
        const parsed: unknown = JSON.parse(raw);
        if (
          !parsed ||
          typeof parsed !== 'object' ||
          typeof (parsed as RegistroCheckDiarioStorage).dataDia !== 'string' ||
          !(parsed as RegistroCheckDiarioStorage).ultimosRemotos ||
          typeof (parsed as RegistroCheckDiarioStorage).ultimosRemotos !== 'object'
        ) {
          return null;
        }
        return parsed as RegistroCheckDiarioStorage;
      }
    } catch {
      // ignore
    }
    return null;
  }

  private static salvarRegistroCheckDiario(registro: RegistroCheckDiarioStorage): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        localStorage.setItem(DAILY_CHECK_KEY, JSON.stringify(registro));
      }
    } catch {
      // ignore
    }
  }

  public static calcularPendentesDeHojeCached(): AtualizacaoLoteriaDisponivel[] {
    const registro = this.lerRegistroCheckDiario();
    if (!registro || registro.dataDia !== this.getDataLocalHoje()) {
      return [];
    }
    return this.montarListaPendentes(registro.ultimosRemotos);
  }

  private static montarListaPendentes(
    ultimosRemotos: Partial<Record<TipoLoteria, RegistroRemotoDia>>
  ): AtualizacaoLoteriaDisponivel[] {
    const tipos = Object.keys(LOTERIAS_CONFIG) as TipoLoteria[];
    const pendentes: AtualizacaoLoteriaDisponivel[] = [];

    for (const lot of tipos) {
      const remoto = ultimosRemotos[lot];
      if (!remoto || !remoto.numero) continue;

      const locais = this.getConcursos(lot);
      const ultimoLocal = locais.length > 0 ? Math.max(...locais.map(c => c.numero)) : 0;

      if (remoto.numero > ultimoLocal) {
        pendentes.push({
          loteria: lot,
          nome: LOTERIAS_CONFIG[lot].nome,
          ultimoLocal,
          ultimoRemoto: remoto.numero,
          dataUltimoRemoto: remoto.data,
          novosConcursos: remoto.numero - ultimoLocal,
          acumulado: remoto.acumulado,
          premioEstimado: remoto.premioEstimado
        });
      }
    }

    return pendentes;
  }

  public static addChangeListener(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private static notificarListeners(): void {
    this.listeners.forEach(fn => {
      try {
        fn();
      } catch (e) {
        console.error('Erro em listener do DbService:', e);
      }
    });
  }

  /**
   * Carrega os concursos do IndexedDB de forma assíncrona para o cache em memória
   */
  public static async carregarLoteriaAsync(loteria: TipoLoteria = 'megasena'): Promise<Concurso[]> {
    try {
      const stored = await IndexedDbStorage.get(loteria);
      if (Array.isArray(stored) && stored.length > 0) {
        const enriquecidos = stored.map(c => ({
          ...enriquecerConcurso(c, loteria),
          loteria: c.loteria || loteria,
          timeCoracao: c.timeCoracao,
          mesSorte: c.mesSorte,
          trevos: c.trevos,
          segundoSorteio: c.segundoSorteio
        })).sort((a, b) => b.numero - a.numero);

        this.cachePorLoteria.set(loteria, enriquecidos);
        this.idbCarregado.add(loteria);
        // Garante snapshot offline atualizado no localStorage
        this.atualizarSnapshotOfflineLocal(loteria, enriquecidos);
        this.notificarListeners();
        return enriquecidos;
      }
    } catch (e) {
      console.warn(`IndexedDB fallback para ${loteria}:`, e);
    }

    // Se ainda não estava no IndexedDB, tenta snapshot offline do localStorage
    try {
      const rawSnapshot = localStorage.getItem(this.getOfflineSnapshotKey(loteria));
      if (rawSnapshot) {
        const pacote: unknown = JSON.parse(rawSnapshot);
        const lista =
          pacote && typeof pacote === 'object' && 'concursos' in pacote
            ? (pacote as { concursos?: unknown }).concursos
            : pacote;
        if (Array.isArray(lista) && lista.length > 0) {
          const enriquecidos = lista.map(c => ({
            ...enriquecerConcurso(c, loteria),
            loteria: c.loteria || loteria,
            timeCoracao: c.timeCoracao,
            mesSorte: c.mesSorte,
            trevos: c.trevos,
            segundoSorteio: c.segundoSorteio
          })).sort((a, b) => b.numero - a.numero);

          this.cachePorLoteria.set(loteria, enriquecidos);
          this.idbCarregado.add(loteria);
          await IndexedDbStorage.set(loteria, enriquecidos);
          this.notificarListeners();
          return enriquecidos;
        }
      }
    } catch (e) {
      // ignore
    }

    // Tenta fallback padrão do localStorage
    try {
      const lsStored = localStorage.getItem(this.getStorageKey(loteria));
      if (lsStored) {
        const parsed = JSON.parse(lsStored) as Concurso[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          const enriquecidos = parsed.map(c => ({
            ...enriquecerConcurso(c, loteria),
            loteria: c.loteria || loteria,
            timeCoracao: c.timeCoracao,
            mesSorte: c.mesSorte,
            trevos: c.trevos,
            segundoSorteio: c.segundoSorteio
          })).sort((a, b) => b.numero - a.numero);

          this.cachePorLoteria.set(loteria, enriquecidos);
          this.idbCarregado.add(loteria);
          // Migra para IndexedDB e snapshot
          await IndexedDbStorage.set(loteria, enriquecidos);
          this.atualizarSnapshotOfflineLocal(loteria, enriquecidos);
          this.notificarListeners();
          return enriquecidos;
        }
      }
    } catch (e) {
      // ignore
    }

    // Se nenhum existe, gera a base inicial
    const basePadrao = this.obterBasePadrao(loteria);
    this.cachePorLoteria.set(loteria, basePadrao);
    this.idbCarregado.add(loteria);
    await IndexedDbStorage.set(loteria, basePadrao);
    this.atualizarSnapshotOfflineLocal(loteria, basePadrao);
    this.notificarListeners();
    return basePadrao;
  }

  /**
   * Obtém os concursos da base (sincronamente do cache de memória ou localStorage persistente)
   */
  public static getConcursos(loteria: TipoLoteria = 'megasena'): Concurso[] {
    const cached = this.cachePorLoteria.get(loteria);
    if (cached && cached.length > 0) {
      return cached;
    }

    // Tenta snapshot offline garantido no localStorage para retorno síncrono imediato
    try {
      const rawSnapshot = localStorage.getItem(this.getOfflineSnapshotKey(loteria));
      if (rawSnapshot) {
        const pacote: unknown = JSON.parse(rawSnapshot);
        const lista =
          pacote && typeof pacote === 'object' && 'concursos' in pacote
            ? (pacote as { concursos?: unknown }).concursos
            : pacote;
        if (Array.isArray(lista) && lista.length > 0) {
          const enriquecidos = lista.map(c => ({
            ...enriquecerConcurso(c, loteria),
            loteria: c.loteria || loteria,
            timeCoracao: c.timeCoracao,
            mesSorte: c.mesSorte,
            trevos: c.trevos,
            segundoSorteio: c.segundoSorteio
          })).sort((a, b) => b.numero - a.numero);

          this.cachePorLoteria.set(loteria, enriquecidos);
          this.carregarLoteriaAsync(loteria);
          return enriquecidos;
        }
      }
    } catch (e) {
      // ignora
    }

    // Tenta localStorage padrão
    try {
      const stored = localStorage.getItem(this.getStorageKey(loteria));
      if (stored) {
        const parsed = JSON.parse(stored) as Concurso[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          const enriquecidos = parsed.map(c => ({
            ...enriquecerConcurso(c, loteria),
            loteria: c.loteria || loteria,
            timeCoracao: c.timeCoracao,
            mesSorte: c.mesSorte,
            trevos: c.trevos,
            segundoSorteio: c.segundoSorteio
          })).sort((a, b) => b.numero - a.numero);

          this.cachePorLoteria.set(loteria, enriquecidos);
          this.carregarLoteriaAsync(loteria);
          return enriquecidos;
        }
      }
    } catch (e) {
      // Ignora erro de localStorage
    }

    // Fallback padrão
    const basePadrao = this.obterBasePadrao(loteria);
    this.cachePorLoteria.set(loteria, basePadrao);
    IndexedDbStorage.set(loteria, basePadrao);
    this.atualizarSnapshotOfflineLocal(loteria, basePadrao);
    return basePadrao;
  }

  private static obterBasePadrao(loteria: TipoLoteria): Concurso[] {
    if (loteria === 'megasena') {
      return gerarBaseExpandida().map(c => ({ ...c, loteria: 'megasena' as TipoLoteria }));
    }
    return gerarBaseInicialLoteria(loteria);
  }

  /**
   * Salva e sincroniza o snapshot offline garantido dos últimos 10% no localStorage
   */
  private static atualizarSnapshotOfflineLocal(loteria: TipoLoteria, ordenados: Concurso[]): void {
    try {
      const dezPorCentoQtd = Math.max(30, Math.ceil(ordenados.length * 0.10));
      const snapshot10pct = ordenados.slice(0, dezPorCentoQtd);
      const pacoteOffline = {
        loteria,
        timestamp: new Date().toISOString(),
        totalBase: ordenados.length,
        totalSnapshot10pct: snapshot10pct.length,
        percentual: 10,
        ultimoConcurso: ordenados[0]?.numero,
        concursos: snapshot10pct
      };
      if (typeof window !== 'undefined' && window.localStorage) {
        localStorage.setItem(this.getOfflineSnapshotKey(loteria), JSON.stringify(pacoteOffline));
        localStorage.setItem(this.getStorageKey(loteria), JSON.stringify(snapshot10pct));
      }
    } catch (e) {
      console.warn('Erro ao atualizar snapshot offline:', e);
    }
  }

  /**
   * Retorna os últimos 10% dos concursos de forma dedicada
   */
  public static getSnapshot10Pct(loteria: TipoLoteria = 'megasena'): Concurso[] {
    const todos = this.getConcursos(loteria);
    const qtd10 = Math.max(10, Math.ceil(todos.length * 0.10));
    return todos.slice(0, qtd10);
  }

  /**
   * Retorna metadados de auditoria do status de persistência offline
   */
  public static getStatusPersistenciaOffline(loteria: TipoLoteria = 'megasena'): {
    prontoOffline: boolean;
    totalBase: number;
    total10pct: number;
    ultimoConcursoNumero?: number;
    dataUltimaPersistencia: string;
  } {
    const todos = this.getConcursos(loteria);
    const qtd10 = Math.max(10, Math.ceil(todos.length * 0.10));
    let dataIso = '';
    try {
      const raw = localStorage.getItem(this.getOfflineSnapshotKey(loteria));
      if (raw) {
        const pacote = JSON.parse(raw);
        dataIso = pacote.timestamp;
      }
    } catch (e) {
      // ignore
    }

    return {
      prontoOffline: todos.length > 0,
      totalBase: todos.length,
      total10pct: qtd10,
      ultimoConcursoNumero: todos[0]?.numero,
      dataUltimaPersistencia: dataIso || new Date().toISOString()
    };
  }

  /**
   * Salva os concursos no cache e persiste de forma assíncrona no IndexedDB
   * garantindo suporte a bases massivas com milhares de concursos sem estourar limites,
   * além de manter o snapshot dos últimos 10% salvo de maneira persistente para uso offline.
   */
  public static saveConcursos(concursos: Concurso[], loteria: TipoLoteria = 'megasena'): void {
    const ordenados = [...concursos].sort((a, b) => b.numero - a.numero);
    this.cachePorLoteria.set(loteria, ordenados);
    this.idbCarregado.add(loteria);

    // Persiste no IndexedDB (capacidade para dezenas de MBs)
    IndexedDbStorage.set(loteria, ordenados).catch(err => {
      console.error(`Erro ao salvar ${loteria} no IndexedDB:`, err);
    });

    // Atualiza o snapshot offline garantido (Últimos 10%) no localStorage
    this.atualizarSnapshotOfflineLocal(loteria, ordenados);

    this.notificarListeners();
  }

  /**
   * Verifica na primeira entrada do dia (ou quando forçado) se há novos concursos
   * oficiais disponíveis na API em relação ao banco local/IndexedDB de cada modalidade.
   */
  public static async verificarNovosResultadosDiarios(
    forcar = false
  ): Promise<ResultadoVerificacaoDiaria> {
    const hoje = this.getDataLocalHoje();
    const tipos = Object.keys(LOTERIAS_CONFIG) as TipoLoteria[];
    const registroAnterior = this.lerRegistroCheckDiario();

    // Garante que o cache local de todas as loterias reflita o IndexedDB real antes de comparar
    await Promise.all(
      tipos.map(lot =>
        this.idbCarregado.has(lot)
          ? Promise.resolve(this.getConcursos(lot))
          : this.carregarLoteriaAsync(lot)
      )
    );

    if (!forcar && registroAnterior && registroAnterior.dataDia === hoje) {
      return {
        jaVerificadoHoje: true,
        dataDia: hoje,
        pendentes: this.montarListaPendentes(registroAnterior.ultimosRemotos),
        houveSucessoRede: false
      };
    }

    const resultadosRemotos = await Promise.allSettled(
      tipos.map(async lot => ({
        lot,
        concurso: await LoteriasApiService.obterUltimoConcurso(lot)
      }))
    );

    const ultimosRemotos: Partial<Record<TipoLoteria, RegistroRemotoDia>> = {};
    let sucessos = 0;

    for (const res of resultadosRemotos) {
      if (res.status === 'fulfilled' && res.value.concurso?.numero) {
        const { lot, concurso } = res.value;
        ultimosRemotos[lot] = {
          numero: concurso.numero,
          data: concurso.data,
          acumulado: concurso.acumulado,
          premioEstimado: concurso.premioEstimado
        };
        sucessos++;
      } else if (registroAnterior?.ultimosRemotos) {
        // Fallback em caso de falha pontual de alguma modalidade
        // não sobrescreve com vazio se não houve resposta
      }
    }

    if (sucessos > 0) {
      this.salvarRegistroCheckDiario({
        dataDia: hoje,
        verificadoEmIso: new Date().toISOString(),
        ultimosRemotos
      });
    }

    return {
      jaVerificadoHoje: false,
      dataDia: hoje,
      pendentes: this.montarListaPendentes(ultimosRemotos),
      houveSucessoRede: sucessos > 0
    };
  }

  /**
   * Sincroniza apenas os concursos novos desde o último salvo localmente.
   * Se a lacuna for pequena (1..15 concursos) e a base tiver histórico suficiente,
   * baixa apenas os faltantes; caso contrário, sincroniza a base completa sem lacunas.
   */
  public static async sincronizarNovosConcursosViaApi(
    loteria: TipoLoteria,
    onProgresso?: (msg: string, pct?: number) => void
  ): Promise<{ novos: number; ultimoNumero: number }> {
    if (!this.idbCarregado.has(loteria)) {
      await this.carregarLoteriaAsync(loteria);
    }

    const nomeLoteria = LOTERIAS_CONFIG[loteria].nome;
    if (onProgresso) {
      onProgresso(`Consultando último concurso de ${nomeLoteria}...`, 15);
    }

    const ultimoRemoto = await LoteriasApiService.obterUltimoConcurso(loteria);
    const atuais = this.getConcursos(loteria);
    const localMax = atuais.length > 0 ? Math.max(...atuais.map(c => c.numero)) : 0;

    if (ultimoRemoto.numero <= localMax && atuais.length > 0) {
      // Atualiza o registro do último caso haja revisão de rateio/prêmio
      const mapa = new Map<number, Concurso>(atuais.map(c => [c.numero, c]));
      mapa.set(ultimoRemoto.numero, ultimoRemoto);
      this.saveConcursos(Array.from(mapa.values()), loteria);
      if (onProgresso) {
        onProgresso(`${nomeLoteria} já está atualizada (#${localMax}).`, 100);
      }
      return { novos: 0, ultimoNumero: localMax };
    }

    const gap = ultimoRemoto.numero - localMax;

    if (gap >= 1 && gap <= 15 && atuais.length >= 30) {
      const mapa = new Map<number, Concurso>(atuais.map(c => [c.numero, c]));
      mapa.set(ultimoRemoto.numero, ultimoRemoto);

      const numerosFaltantes: number[] = [];
      for (let num = localMax + 1; num < ultimoRemoto.numero; num++) {
        numerosFaltantes.push(num);
      }

      if (numerosFaltantes.length > 0) {
        for (let i = 0; i < numerosFaltantes.length; i++) {
          const num = numerosFaltantes[i];
          if (onProgresso) {
            const pct = 20 + Math.round(((i + 1) / (numerosFaltantes.length + 1)) * 70);
            onProgresso(`Baixando ${nomeLoteria} #${num}...`, pct);
          }
          try {
            const conc = await LoteriasApiService.obterConcursoPorNumero(loteria, num);
            mapa.set(conc.numero, conc);
          } catch {
            // Se falhar algum intermediário, registra aviso mas continua
          }
        }
      }

      const atualizados = Array.from(mapa.values());
      this.saveConcursos(atualizados, loteria);

      if (onProgresso) {
        onProgresso(`${nomeLoteria} atualizada até #${ultimoRemoto.numero}!`, 100);
      }

      return { novos: gap, ultimoNumero: ultimoRemoto.numero };
    }

    // Lacuna grande ou base inicial reduzida: baixa histórico completo para manter integridade
    const res = await this.sincronizarBaseCompletaViaApi(loteria, onProgresso);
    return { novos: Math.max(1, res.total - atuais.length), ultimoNumero: ultimoRemoto.numero };
  }

  /**
   * Sincroniza em lote apenas as modalidades informadas (ex.: todas as pendentes do dia).
   */
  public static async sincronizarPendentesViaApi(
    loterias: TipoLoteria[],
    onProgresso?: (loteria: TipoLoteria, msg: string, indice: number, total: number) => void
  ): Promise<{ atualizadas: TipoLoteria[]; falhas: TipoLoteria[] }> {
    const atualizadas: TipoLoteria[] = [];
    const falhas: TipoLoteria[] = [];

    for (let i = 0; i < loterias.length; i++) {
      const lot = loterias[i];
      const nome = LOTERIAS_CONFIG[lot].nome;
      if (onProgresso) {
        onProgresso(lot, `Sincronizando ${nome} (${i + 1}/${loterias.length})...`, i + 1, loterias.length);
      }
      try {
        await this.sincronizarNovosConcursosViaApi(lot, (msg) => {
          if (onProgresso) {
            onProgresso(lot, msg, i + 1, loterias.length);
          }
        });
        atualizadas.push(lot);
      } catch {
        falhas.push(lot);
      }
    }

    return { atualizadas, falhas };
  }

  /**
   * Sincroniza apenas o último concurso da loteria via API guto-alves/loterias-api
   */
  public static async sincronizarUltimoViaApi(loteria: TipoLoteria): Promise<{ concurso: Concurso; novo: boolean }> {
    const ultimoRemoto = await LoteriasApiService.obterUltimoConcurso(loteria);
    const atuais = this.getConcursos(loteria);
    const index = atuais.findIndex(c => c.numero === ultimoRemoto.numero);

    let novo = false;
    let atualizados: Concurso[];

    if (index >= 0) {
      atualizados = [...atuais];
      atualizados[index] = ultimoRemoto;
    } else {
      atualizados = [ultimoRemoto, ...atuais];
      novo = true;
    }

    this.saveConcursos(atualizados, loteria);
    return { concurso: ultimoRemoto, novo };
  }

  /**
   * Baixa e grava TODOS os concursos históricos da API guto-alves/loterias-api
   * sem qualquer corte ou limitação de amostragem.
   */
  public static async sincronizarBaseCompletaViaApi(
    loteria: TipoLoteria,
    onProgresso?: (msg: string, pct?: number) => void
  ): Promise<{ total: number }> {
    const concursosRemotos = await LoteriasApiService.baixarBaseCompleta(loteria, onProgresso);
    
    if (onProgresso) {
      onProgresso(`Gravando ${concursosRemotos.length} concursos no banco IndexedDB...`, 92);
    }
    
    this.saveConcursos(concursosRemotos, loteria);
    
    if (onProgresso) {
      onProgresso(`Base completa de ${LOTERIAS_CONFIG[loteria].nome} salva com sucesso!`, 100);
    }
    
    return { total: concursosRemotos.length };
  }

  /**
   * Sincroniza todas as loterias disponíveis de uma só vez
   */
  public static async sincronizarTodasLoteriasViaApi(
    onProgresso?: (loteria: TipoLoteria, msg: string, pct: number) => void
  ): Promise<Record<TipoLoteria, number>> {
    const tipos = Object.keys(LOTERIAS_CONFIG) as TipoLoteria[];
    const totais: Partial<Record<TipoLoteria, number>> = {};

    for (let i = 0; i < tipos.length; i++) {
      const lot = tipos[i];
      const progGeral = Math.round(((i) / tipos.length) * 100);
      try {
        if (onProgresso) onProgresso(lot, `Iniciando download completo de ${LOTERIAS_CONFIG[lot].nome}...`, progGeral);
        const res = await this.sincronizarBaseCompletaViaApi(lot, (msg, pct) => {
          if (onProgresso) {
            const pctGlobal = Math.round(progGeral + ((pct || 0) / tipos.length));
            onProgresso(lot, `${LOTERIAS_CONFIG[lot].nome}: ${msg}`, Math.min(99, pctGlobal));
          }
        });
        totais[lot] = res.total;
      } catch (err) {
        console.warn(`Falha ao sincronizar ${lot}:`, err);
        totais[lot] = this.getConcursos(lot).length;
      }
    }

    return totais as Record<TipoLoteria, number>;
  }

  /**
   * Adiciona ou atualiza um concurso individualmente
   */
  public static salvarConcurso(
    novo: Partial<Concurso> & { numero: number; data: string; dezenas: number[] },
    loteria: TipoLoteria = 'megasena'
  ): Concurso[] {
    const concursos = this.getConcursos(loteria);
    const enriquecido: Concurso = {
      ...enriquecerConcurso(novo, loteria),
      loteria,
      timeCoracao: novo.timeCoracao,
      mesSorte: novo.mesSorte,
      trevos: novo.trevos,
      segundoSorteio: novo.segundoSorteio
    };

    const index = concursos.findIndex(c => c.numero === novo.numero);
    let atualizados: Concurso[];
    if (index >= 0) {
      atualizados = [...concursos];
      atualizados[index] = enriquecido;
    } else {
      atualizados = [enriquecido, ...concursos];
    }

    this.saveConcursos(atualizados, loteria);
    return atualizados;
  }

  /**
   * Remove um concurso pelo número
   */
  public static removerConcurso(numero: number, loteria: TipoLoteria = 'megasena'): Concurso[] {
    const concursos = this.getConcursos(loteria);
    const filtrados = concursos.filter(c => c.numero !== numero);
    this.saveConcursos(filtrados, loteria);
    return filtrados;
  }

  /**
   * Restaura para a base padrão
   */
  public static restaurarBasePadrao(loteria: TipoLoteria = 'megasena'): Concurso[] {
    try {
      localStorage.removeItem(this.getStorageKey(loteria));
      localStorage.removeItem(this.getOfflineSnapshotKey(loteria));
      IndexedDbStorage.delete(loteria);
    } catch (e) {
      // ignore
    }
    this.cachePorLoteria.delete(loteria);
    this.idbCarregado.delete(loteria);
    return this.getConcursos(loteria);
  }

  /**
   * Audita a integridade da base de dados e gera relatório de inconsistências
   */
  public static auditarIntegridade(loteria: TipoLoteria = 'megasena'): RelatorioInconsistencias {
    const concursos = this.getConcursos(loteria);
    const totalConcursos = concursos.length;
    let concursosValidos = 0;
    let concursosIncompletos = 0;
    let concursosComErros = 0;

    const mapaNumeros = new Map<number, number>();
    const duplicados: number[] = [];
    const errosDetalhes: { numero: number; motivo: string }[] = [];

    for (const c of concursos) {
      mapaNumeros.set(c.numero, (mapaNumeros.get(c.numero) || 0) + 1);

      if (c.statusValidacao === 'inconsistente' || (c.inconsistencias && c.inconsistencias.length > 0)) {
        concursosComErros++;
        errosDetalhes.push({
          numero: c.numero,
          motivo: c.inconsistencias?.join('; ') || 'Dezenas inválidas ou fora dos limites'
        });
      } else if (c.statusValidacao === 'incompleto') {
        concursosIncompletos++;
      } else {
        concursosValidos++;
      }
    }

    mapaNumeros.forEach((count, num) => {
      if (count > 1) duplicados.push(num);
    });

    // Detectar lacunas (gaps) na numeração
    const gaps: { de: number; ate: number; quantidade: number }[] = [];
    const numerosOrdenados = Array.from(new Set(concursos.map(c => c.numero))).sort((a, b) => a - b);
    
    for (let i = 0; i < numerosOrdenados.length - 1; i++) {
      const atual = numerosOrdenados[i];
      const proximo = numerosOrdenados[i + 1];
      const diferenca = proximo - atual;
      if (diferenca > 1) {
        gaps.push({
          de: atual + 1,
          ate: proximo - 1,
          quantidade: diferenca - 1
        });
      }
    }

    return {
      totalConcursos,
      concursosValidos,
      concursosIncompletos,
      concursosComErros,
      duplicados,
      gaps,
      errosDetalhes
    };
  }

  /**
   * Importa concursos a partir de JSON ou CSV
   */
  public static importarArquivo(
    conteudoTexto: string,
    formato: 'json' | 'csv',
    loteria: TipoLoteria = 'megasena'
  ): { importados: number; erros: string[] } {
    const erros: string[] = [];
    const atuais = this.getConcursos(loteria);
    const mapaAtuais = new Map<number, Concurso>(atuais.map(c => [c.numero, c]));
    let count = 0;

    if (formato === 'json') {
      try {
        const json = JSON.parse(conteudoTexto);
        const lista = Array.isArray(json) ? json : [json];
        for (const item of lista) {
          const num = Number(item.numero || item.Concurso || item.concurso);
          if (!num || isNaN(num)) {
            erros.push(`Registro sem número de concurso válido.`);
            continue;
          }

          let dezenas: number[] = [];
          if (Array.isArray(item.dezenas)) {
            dezenas = item.dezenas.map(Number);
          } else if (item.bola1 !== undefined) {
            dezenas = [item.bola1, item.bola2, item.bola3, item.bola4, item.bola5, item.bola6].map(Number);
          }

          if (dezenas.length === 0 || dezenas.some(isNaN)) {
            erros.push(`Concurso ${num}: dezenas inválidas.`);
            continue;
          }

          const enriquecido = enriquecerConcurso({
            ...item,
            numero: num,
            data: item.data || '1996-01-01',
            dezenas,
            ganhadoresSena: item.ganhadoresSena !== undefined ? Number(item.ganhadoresSena) : (item.ganhadores_6_acertos || 0),
            rateioSena: item.rateioSena !== undefined ? Number(item.rateioSena) : 0,
            premioEstimado: item.premioEstimado ? Number(item.premioEstimado) : undefined,
            fonte: item.fonte || 'Importação JSON'
          }, loteria);

          mapaAtuais.set(num, { ...enriquecido, loteria });
          count++;
        }
      } catch (err) {
        erros.push('Falha no parse do JSON.');
      }
    } else {
      // Parser de CSV
      try {
        const linhas = conteudoTexto.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
        if (linhas.length < 2) {
          erros.push('CSV vazio ou sem cabeçalho.');
          return { importados: 0, erros };
        }

        const separador = linhas[0].includes(';') ? ';' : ',';
        const cabecalho = linhas[0].split(separador).map(c => c.replace(/["']/g, '').trim().toLowerCase());

        for (let i = 1; i < linhas.length; i++) {
          const colunas = linhas[i].split(separador).map(c => c.replace(/["']/g, '').trim());
          if (colunas.length < 7) continue;

          const idxNum = cabecalho.findIndex(h => h.includes('concurso') || h === 'num' || h === 'numero');
          const idxData = cabecalho.findIndex(h => h.includes('data'));

          const num = idxNum >= 0 ? parseInt(colunas[idxNum], 10) : parseInt(colunas[0], 10);
          const data = idxData >= 0 ? colunas[idxData] : colunas[1];

          const numsExtraidos = colunas
            .map(c => parseInt(c, 10))
            .filter(n => !isNaN(n) && n >= 1 && n <= 100);

          if (!num || isNaN(num) || numsExtraidos.length < 5) continue;

          const enriquecido = enriquecerConcurso({
            numero: num,
            data: data || '1996-01-01',
            dezenas: numsExtraidos.slice(0, 50),
            fonte: 'Importação CSV'
          }, loteria);

          mapaAtuais.set(num, { ...enriquecido, loteria });
          count++;
        }
      } catch (err) {
        erros.push('Falha no processamento do CSV.');
      }
    }

    const atualizados = Array.from(mapaAtuais.values());
    this.saveConcursos(atualizados, loteria);
    return { importados: count, erros };
  }

  /**
   * Exporta a base para JSON
   */
  public static exportarJSON(concursos: Concurso[]): string {
    return JSON.stringify(concursos, null, 2);
  }

  /**
   * Exporta para CSV
   */
  public static exportarCSV(concursos: Concurso[]): string {
    const cabecalho = [
      'Concurso',
      'Data',
      'Dezenas',
      'Ganhadores_FaixaPrincipal',
      'Rateio_FaixaPrincipal',
      'Premio_Estimado',
      'Acumulado',
      'Soma',
      'Pares',
      'Impares'
    ].join(';');

    const linhas = concursos.map(c => [
      c.numero,
      c.data,
      `"${c.dezenas.join(',')}"`,
      c.ganhadoresSena,
      c.rateioSena,
      c.premioEstimado || '',
      c.acumulado ? 'SIM' : 'NAO',
      c.soma,
      c.pares,
      c.impares
    ].join(';'));

    return [cabecalho, ...linhas].join('\n');
  }
}
