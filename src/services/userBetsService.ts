import { TipoLoteria, Concurso } from '../types/lottery';
import { LOTERIAS_CONFIG } from '../data/lotteryConstants';
import { normalizarDataParaISO } from './betImageParser';

export interface MetadadosSorteioAposta {
  dataSorteioAlvo?: string; // Ex: "31/12/2026"
  concursoFinal?: number; // Fim da faixa (Teimosinha)
  rotuloEspecial?: string; // Ex: "Mega da Virada"
}

export interface ApostaUsuario {
  id: string;
  loteria: TipoLoteria;
  dezenas: number[];
  trevos?: number[];
  timeCoracao?: string;
  mesSorte?: string;
  dataCriacao: string;
  concursoAlvo?: number;
  concursoFinal?: number;
  dataSorteioAlvo?: string;
  rotuloEspecial?: string;
  efetivamenteJogada: boolean; // true = "Joguei na Lotérica", false = "Apenas Simulada"
  valorPago?: number;
  nomeRotulo?: string; // Ex: "Jogo da Família", "Teimosinha"
  statusConferencia?: {
    conferido: boolean;
    concursoNumero?: number;
    dataSorteio?: string;
    acertos: number;
    acertosTrevos?: number;
    premioEstimado: number;
    faixaPremiada?: string;
  };
}

/**
 * Encontra estritamente o concurso adequado para uma aposta:
 * - Teimosinha (concursoAlvo..concursoFinal): mais recente disponível dentro da faixa.
 * - Concurso alvo único (concursoAlvo): correspondência exata (sem cair em sorteio antigo).
 * - Data alvo (dataSorteioAlvo): compara em ISO AAAA-MM-DD (suporta DD/MM/AAAA e AAAA-MM-DD).
 * - Sem alvo fixo: usa o concurso mais recente (concursos[0]).
 */
export function encontrarConcursoParaAposta(
  aposta: Pick<ApostaUsuario, 'concursoAlvo' | 'concursoFinal' | 'dataSorteioAlvo'>,
  concursos: Concurso[]
): Concurso | undefined {
  if (concursos.length === 0) return undefined;

  if (aposta.concursoAlvo) {
    if (aposta.concursoFinal && aposta.concursoFinal >= aposta.concursoAlvo) {
      let melhor: Concurso | undefined;
      for (const c of concursos) {
        if (c.numero >= aposta.concursoAlvo && c.numero <= aposta.concursoFinal) {
          if (!melhor || c.numero > melhor.numero) {
            melhor = c;
          }
        }
      }
      return melhor;
    }
    return concursos.find(c => c.numero === aposta.concursoAlvo);
  }

  if (aposta.dataSorteioAlvo) {
    const alvoIso = normalizarDataParaISO(aposta.dataSorteioAlvo);
    if (!alvoIso) return undefined;
    return concursos.find(c => normalizarDataParaISO(c.data) === alvoIso);
  }

  return concursos[0];
}

/**
 * Calcula exatamente quais dezenas (e trevos, na +Milionária) foram acertadas
 * em uma aposta já conferida, usando o mesmo concurso registrado em statusConferencia.
 * Para Dupla Sena, considera acertos do 1º e do 2º sorteio (mesmo padrão da aba de conferência).
 */
export function obterAcertosDaAposta(
  aposta: Pick<ApostaUsuario, 'loteria' | 'dezenas' | 'trevos' | 'statusConferencia'>,
  concursos: Array<Pick<Concurso, 'numero' | 'dezenas' | 'segundoSorteio' | 'trevos'>>
): { dezenasAcertadas: Set<number>; trevosAcertados: Set<number> } | null {
  const concursoNumero = aposta.statusConferencia?.concursoNumero;
  if (!aposta.statusConferencia?.conferido || !concursoNumero || concursos.length === 0) {
    return null;
  }

  const concurso = concursos.find(c => c.numero === concursoNumero);
  if (!concurso) return null;

  const sorteadas = new Set<number>(concurso.dezenas);
  if (aposta.loteria === 'duplasena' && concurso.segundoSorteio) {
    for (const d of concurso.segundoSorteio) {
      sorteadas.add(d);
    }
  }

  const dezenasAcertadas = new Set<number>();
  for (const d of aposta.dezenas) {
    if (sorteadas.has(d)) dezenasAcertadas.add(d);
  }

  const trevosAcertados = new Set<number>();
  if (aposta.loteria === 'maismilionaria' && aposta.trevos && concurso.trevos) {
    const trevosSorteados = new Set<number>(concurso.trevos);
    for (const t of aposta.trevos) {
      if (trevosSorteados.has(t)) trevosAcertados.add(t);
    }
  }

  return { dezenasAcertadas, trevosAcertados };
}

const STORAGE_KEY = 'megasena_analise_minhas_apostas_v1';
const LISTENERS: Array<() => void> = [];
let MEMORY_STORAGE: ApostaUsuario[] = [];
let CLOUD_MODE_UID: string | null = null;
let ON_CLOUD_MUTATION:
  | ((uid: string, anteriores: ApostaUsuario[], atuais: ApostaUsuario[]) => void)
  | null = null;

function filtrarApostasValidas(parsed: unknown): ApostaUsuario[] {
  if (!Array.isArray(parsed)) return [];
  return parsed.filter((a): a is ApostaUsuario => {
    if (!a || typeof a !== 'object') return false;
    const item = a as Partial<ApostaUsuario>;
    return (
      typeof item.id === 'string' &&
      item.id.length > 0 &&
      typeof item.loteria === 'string' &&
      Array.isArray(item.dezenas) &&
      item.dezenas.every(n => typeof n === 'number' && Number.isFinite(n))
    );
  });
}

function lerStorageLocal(): ApostaUsuario[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    return filtrarApostasValidas(JSON.parse(raw));
  } catch {
    return [];
  }
}

export class UserBetsService {
  /**
   * Registra o callback chamado quando uma aposta é salva, editada ou removida no modo nuvem.
   */
  public static setCloudMutationHandler(
    handler: ((uid: string, anteriores: ApostaUsuario[], atuais: ApostaUsuario[]) => void) | null
  ): void {
    ON_CLOUD_MUTATION = handler;
  }

  public static estaEmModoNuvem(): boolean {
    return CLOUD_MODE_UID !== null;
  }

  public static getCloudUid(): string | null {
    return CLOUD_MODE_UID;
  }

  /**
   * Ativa o modo nuvem isolado para o UID autenticado (não expõe nem altera o localStorage).
   */
  public static ativarModoNuvem(uid: string, apostasNuvem: ApostaUsuario[]): void {
    CLOUD_MODE_UID = uid;
    MEMORY_STORAGE = [...apostasNuvem];
    LISTENERS.forEach(fn => fn());
  }

  /**
   * Atualiza o snapshot em memória recebido do Firestore sem disparar escrita de volta.
   */
  public static sincronizarListaNuvem(uid: string, apostasNuvem: ApostaUsuario[]): void {
    if (CLOUD_MODE_UID !== uid) return;
    MEMORY_STORAGE = [...apostasNuvem];
    LISTENERS.forEach(fn => fn());
  }

  /**
   * Encerra o modo nuvem e limpa imediatamente as apostas privadas da memória.
   */
  public static desativarModoNuvem(): void {
    CLOUD_MODE_UID = null;
    MEMORY_STORAGE = lerStorageLocal();
    LISTENERS.forEach(fn => fn());
  }

  /**
   * Retorna exclusivamente as apostas salvas no navegador local (sem misturar com a nuvem).
   */
  public static listarApostasLocais(): ApostaUsuario[] {
    return lerStorageLocal();
  }

  /**
   * Remove as apostas do navegador local (usado após migração confirmada para a nuvem).
   */
  public static limparApostasLocais(): void {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // Ignora erro de storage
    }
    if (CLOUD_MODE_UID === null) {
      MEMORY_STORAGE = [];
      LISTENERS.forEach(fn => fn());
    }
  }

  /**
   * Obtém todas as apostas salvas (da conta privada quando conectado, ou do aparelho quando desconectado)
   */
  public static listarApostas(loteria?: TipoLoteria): ApostaUsuario[] {
    if (CLOUD_MODE_UID !== null) {
      const lista = [...MEMORY_STORAGE];
      return loteria ? lista.filter(a => a.loteria === loteria) : lista;
    }
    try {
      if (typeof localStorage === 'undefined') {
        const lista = [...MEMORY_STORAGE];
        return loteria ? lista.filter(a => a.loteria === loteria) : lista;
      }
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const lista = filtrarApostasValidas(JSON.parse(raw));
      if (loteria) {
        return lista.filter(a => a.loteria === loteria);
      }
      return lista;
    } catch {
      return [...MEMORY_STORAGE];
    }
  }

  /**
   * Salva uma nova aposta do usuário
   */
  public static salvarAposta(aposta: Omit<ApostaUsuario, 'id' | 'dataCriacao'>): ApostaUsuario {
    const lista = this.listarApostas();
    const config = LOTERIAS_CONFIG[aposta.loteria] || LOTERIAS_CONFIG.megasena;
    
    // Obter custo oficial da aposta caso não informado
    const dezenasCount = aposta.dezenas.length;
    const custoTabelado = config.tabelaApostas[dezenasCount]?.custo || config.precoBase;

    const nova: ApostaUsuario = {
      ...aposta,
      id: `aposta_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      dataCriacao: new Date().toISOString(),
      dezenas: [...aposta.dezenas].sort((a, b) => a - b),
      valorPago: aposta.valorPago ?? custoTabelado,
    };

    lista.unshift(nova);
    this.persistir(lista);
    return nova;
  }

  /**
   * Salva um lote inteiro de apostas (ex: gerado no simulador)
   */
  public static salvarLoteApostas(
    jogos: Array<{ dezenas: number[]; trevos?: number[]; nomeRotulo?: string }>,
    loteria: TipoLoteria,
    efetivamenteJogada: boolean,
    concursoAlvo?: number,
    metadados?: MetadadosSorteioAposta
  ): ApostaUsuario[] {
    const lista = this.listarApostas();
    const config = LOTERIAS_CONFIG[loteria] || LOTERIAS_CONFIG.megasena;
    const criadas: ApostaUsuario[] = [];

    const concursoFinalValido =
      metadados?.concursoFinal && concursoAlvo && metadados.concursoFinal > concursoAlvo
        ? metadados.concursoFinal
        : undefined;

    for (let i = 0; i < jogos.length; i++) {
      const j = jogos[i];
      const dezenasCount = j.dezenas.length;
      const custoTabelado = config.tabelaApostas[dezenasCount]?.custo || config.precoBase;

      const nova: ApostaUsuario = {
        id: `aposta_${Date.now()}_${i}_${Math.random().toString(36).substring(2, 6)}`,
        loteria,
        dezenas: [...j.dezenas].sort((a, b) => a - b),
        trevos: j.trevos ? [...j.trevos].sort((a, b) => a - b) : undefined,
        dataCriacao: new Date().toISOString(),
        concursoAlvo,
        concursoFinal: concursoFinalValido,
        dataSorteioAlvo: metadados?.dataSorteioAlvo || undefined,
        rotuloEspecial: metadados?.rotuloEspecial || undefined,
        efetivamenteJogada,
        valorPago: custoTabelado,
        nomeRotulo: j.nomeRotulo || `Jogo #${i + 1}`,
      };
      criadas.push(nova);
      lista.unshift(nova);
    }

    this.persistir(lista);
    return criadas;
  }

  /**
   * Alterna se a aposta foi efetivamente jogada na lotérica
   */
  public static alternarEfetivamenteJogada(id: string): ApostaUsuario | null {
    const lista = this.listarApostas();
    const idx = lista.findIndex(a => a.id === id);
    if (idx === -1) return null;

    lista[idx].efetivamenteJogada = !lista[idx].efetivamenteJogada;
    this.persistir(lista);
    return lista[idx];
  }

  /**
   * Atualiza apenas o título (nomeRotulo) de uma aposta existente, preservando todos os demais dados.
   */
  public static atualizarRotuloAposta(id: string, novoRotulo: string): ApostaUsuario | null {
    const lista = this.listarApostas();
    const idx = lista.findIndex(a => a.id === id);
    if (idx === -1) return null;

    const limpo = novoRotulo.trim().slice(0, 60);
    if (!limpo) return null;

    lista[idx] = {
      ...lista[idx],
      nomeRotulo: limpo,
    };
    this.persistir(lista);
    return lista[idx];
  }

  /**
   * Atualiza dezenas (e opcionalmente trevos e metadados de sorteio) de uma aposta já salva.
   * - Valida faixa e quantidade permitida pela modalidade antes de persistir.
   * - Preserva ID, data de criação, rótulo e efetivamenteJogada.
   * - Atualiza valorPago somente quando a quantidade de dezenas muda (mantendo o valor real pago ao corrigir erro de digitação/OCR).
   * - Limpa statusConferencia obsoleto quando dezenas, trevos ou sorteio alvo mudam.
   */
  public static atualizarAposta(
    id: string,
    alteracoes: {
      dezenas: number[];
      trevos?: number[];
      concursoAlvo?: number;
      concursoFinal?: number;
      dataSorteioAlvo?: string;
      rotuloEspecial?: string;
      nomeRotulo?: string;
    }
  ): ApostaUsuario | null {
    const lista = this.listarApostas();
    const idx = lista.findIndex(a => a.id === id);
    if (idx === -1) return null;

    const atual = lista[idx];
    const config = LOTERIAS_CONFIG[atual.loteria] || LOTERIAS_CONFIG.megasena;
    const minVal = atual.loteria === 'lotomania' ? 0 : 1;
    const maxVal = atual.loteria === 'lotomania' ? 99 : config.totalNumeros;

    const dezenasLimpas = Array.from(
      new Set(
        alteracoes.dezenas.filter(n => Number.isInteger(n) && n >= minVal && n <= maxVal)
      )
    ).sort((a, b) => a - b);

    if (
      dezenasLimpas.length < config.minAposta ||
      dezenasLimpas.length > config.maxAposta
    ) {
      return null;
    }

    let trevosAtualizados = atual.trevos;
    if (atual.loteria === 'maismilionaria' && alteracoes.trevos !== undefined) {
      const trevosLimpos = Array.from(
        new Set(alteracoes.trevos.filter(t => Number.isInteger(t) && t >= 1 && t <= 6))
      ).sort((a, b) => a - b);
      if (trevosLimpos.length < 2 || trevosLimpos.length > 6) {
        return null;
      }
      trevosAtualizados = trevosLimpos;
    }

    const concursoAlvo =
      alteracoes.concursoAlvo !== undefined
        ? alteracoes.concursoAlvo > 0
          ? Math.floor(alteracoes.concursoAlvo)
          : undefined
        : atual.concursoAlvo;

    const concursoFinalBruto =
      alteracoes.concursoFinal !== undefined
        ? alteracoes.concursoFinal > 0
          ? Math.floor(alteracoes.concursoFinal)
          : undefined
        : atual.concursoFinal;

    const concursoFinal =
      concursoAlvo && concursoFinalBruto && concursoFinalBruto > concursoAlvo
        ? concursoFinalBruto
        : undefined;

    const dataSorteioAlvo =
      alteracoes.dataSorteioAlvo !== undefined
        ? alteracoes.dataSorteioAlvo.trim() || undefined
        : atual.dataSorteioAlvo;

    const rotuloEspecial =
      alteracoes.rotuloEspecial !== undefined
        ? alteracoes.rotuloEspecial.trim().slice(0, 60) || undefined
        : atual.rotuloEspecial;

    const nomeRotulo =
      alteracoes.nomeRotulo !== undefined
        ? alteracoes.nomeRotulo.trim().slice(0, 60) || atual.nomeRotulo
        : atual.nomeRotulo;

    const dezenasMudaram =
      dezenasLimpas.length !== atual.dezenas.length ||
      dezenasLimpas.some((n, i) => n !== atual.dezenas[i]);

    const trevosMudaram =
      JSON.stringify(trevosAtualizados || []) !== JSON.stringify(atual.trevos || []);

    const sorteioMudou =
      concursoAlvo !== atual.concursoAlvo ||
      concursoFinal !== atual.concursoFinal ||
      dataSorteioAlvo !== atual.dataSorteioAlvo;

    const valorPago =
      dezenasLimpas.length !== atual.dezenas.length
        ? config.tabelaApostas[dezenasLimpas.length]?.custo || config.precoBase
        : atual.valorPago;

    const nova: ApostaUsuario = {
      ...atual,
      dezenas: dezenasLimpas,
      trevos: trevosAtualizados,
      concursoAlvo,
      concursoFinal,
      dataSorteioAlvo,
      rotuloEspecial,
      nomeRotulo,
      valorPago,
      statusConferencia:
        dezenasMudaram || trevosMudaram || sorteioMudou
          ? undefined
          : atual.statusConferencia,
    };

    lista[idx] = nova;
    this.persistir(lista);
    return nova;
  }

  /**
   * Remove uma aposta pelo ID
   */
  public static removerAposta(id: string): boolean {
    const lista = this.listarApostas();
    const filtrada = lista.filter(a => a.id !== id);
    if (filtrada.length === lista.length) return false;

    this.persistir(filtrada);
    return true;
  }

  /**
   * Limpa todas as apostas salvas
   */
  public static limparApostas(): void {
    this.persistir([]);
  }

  /**
   * Marca explicitamente uma aposta como realizada na lotérica
   */
  public static marcarComoRealizada(id: string, concursoAlvo?: number): ApostaUsuario | null {
    const lista = this.listarApostas();
    const idx = lista.findIndex(a => a.id === id);
    if (idx === -1) return null;

    lista[idx].efetivamenteJogada = true;
    if (concursoAlvo) lista[idx].concursoAlvo = concursoAlvo;
    this.persistir(lista);
    return lista[idx];
  }

  /**
   * Confere uma aposta individual contra um concurso específico
   */
  public static conferirAposta(aposta: ApostaUsuario, concurso: Concurso): ApostaUsuario {
    const config = LOTERIAS_CONFIG[aposta.loteria] || LOTERIAS_CONFIG.megasena;
    const jogoSet = new Set(aposta.dezenas);

    // Contagem de acertos no 1º sorteio
    let hits1 = 0;
    for (const d of concurso.dezenas) {
      if (jogoSet.has(d)) hits1++;
    }

    // Para Dupla Sena, checar também 2º sorteio
    let hits2 = 0;
    if (aposta.loteria === 'duplasena' && concurso.segundoSorteio) {
      for (const d of concurso.segundoSorteio) {
        if (jogoSet.has(d)) hits2++;
      }
    }

    const hitsMax = Math.max(hits1, hits2);

    // Trevos para +Milionária
    let acertosTrevos = 0;
    if (aposta.trevos && concurso.trevos) {
      const trevosSet = new Set(aposta.trevos);
      for (const t of concurso.trevos) {
        if (trevosSet.has(t)) acertosTrevos++;
      }
    }

    // Identificar faixa e premiação estimada
    let faixaPremiada: string | undefined;
    let premioEstimado = 0;

    for (const f of config.faixasPremiacao) {
      if (hitsMax >= f.acertos) {
        faixaPremiada = f.nomeFaixa;
        // Obter rateio oficial ou base tabelada
        if (f.acertos === config.dezenasSorteadas && concurso.rateioSena > 0) {
          premioEstimado = concurso.rateioSena;
        } else if (f.acertos === config.dezenasSorteadas - 1 && concurso.rateioQuina > 0) {
          premioEstimado = concurso.rateioQuina;
        } else if (f.acertos === config.dezenasSorteadas - 2 && concurso.rateioQuadra > 0) {
          premioEstimado = concurso.rateioQuadra;
        } else {
          premioEstimado = f.rateioEstimadoBase ?? 0;
        }
        break;
      }
    }

    aposta.statusConferencia = {
      conferido: true,
      concursoNumero: concurso.numero,
      dataSorteio: concurso.data,
      acertos: hitsMax,
      acertosTrevos: aposta.loteria === 'maismilionaria' ? acertosTrevos : undefined,
      premioEstimado,
      faixaPremiada,
    };

    return aposta;
  }

  /**
   * Confere todas as apostas salvas de uma loteria respeitando concurso alvo, faixa (Teimosinha) e data do sorteio.
   * Apostas futuras (ex.: Mega da Virada ainda não sorteada) permanecem pendentes sem usar sorteio antigo.
   */
  public static conferirTodas(concursos: Concurso[], loteria?: TipoLoteria): number {
    if (concursos.length === 0) return 0;
    const lista = this.listarApostas();
    let conferidas = 0;

    for (const a of lista) {
      if (!loteria || a.loteria === loteria) {
        const alvo = encontrarConcursoParaAposta(a, concursos);
        if (!alvo) continue;
        this.conferirAposta(a, alvo);
        conferidas++;
      }
    }

    if (conferidas > 0) {
      this.persistir(lista);
    }
    return conferidas;
  }

  /**
   * Confere apenas os bilhetes informados por ID contra o concurso alvo, faixa ou data (sem fallback) e persiste o resultado.
   */
  public static conferirApostasPorIds(ids: string[], concursos: Concurso[]): number {
    if (ids.length === 0 || concursos.length === 0) return 0;
    const idSet = new Set(ids);
    const lista = this.listarApostas();
    let conferidas = 0;

    for (const a of lista) {
      if (!idSet.has(a.id)) continue;
      const alvo = encontrarConcursoParaAposta(a, concursos);
      if (!alvo) continue;
      this.conferirAposta(a, alvo);
      conferidas++;
    }

    if (conferidas > 0) {
      this.persistir(lista);
    }
    return conferidas;
  }

  /**
   * Exporta todas as apostas em formato JSON
   */
  public static exportarJSON(): string {
    const lista = this.listarApostas();
    return JSON.stringify(lista, null, 2);
  }

  public static exportarApostasJSON(): string {
    return this.exportarJSON();
  }

  /**
   * Exporta apostas em formato CSV legível
   */
  public static exportarCSV(): string {
    const lista = this.listarApostas();
    const cabecalho =
      'ID;Loteria;Dezenas;Tipo;DataCriacao;ConcursoAlvo;ValorPago;StatusConferencia;Acertos;PremioEstimado;DataSorteioAlvo;ConcursoFinal;Especial';
    const linhas = lista.map(a => {
      const dezenasStr = a.dezenas.join('-');
      const tipo = a.efetivamenteJogada ? 'JOGADA_NA_LOTERICA' : 'SIMULADA';
      const conferido = a.statusConferencia?.conferido ? 'SIM' : 'NAO';
      const acertos = a.statusConferencia?.acertos ?? 0;
      const premio = a.statusConferencia?.premioEstimado ? a.statusConferencia.premioEstimado.toFixed(2) : '0.00';
      return `${a.id};${a.loteria};${dezenasStr};${tipo};${a.dataCriacao};${a.concursoAlvo || ''};${a.valorPago || ''};${conferido};${acertos};${premio};${a.dataSorteioAlvo || ''};${a.concursoFinal || ''};${a.rotuloEspecial || ''}`;
    });
    return [cabecalho, ...linhas].join('\n');
  }

  /**
   * Importa apostas de uma string JSON
   */
  public static importarJSON(conteudo: string): { importadas: number; erros: string[] } {
    try {
      const dados = JSON.parse(conteudo);
      if (!Array.isArray(dados)) {
        return { importadas: 0, erros: ['O arquivo JSON não contém uma lista de apostas válida.'] };
      }

      const listaAtual = this.listarApostas();
      const idsExistentes = new Set(listaAtual.map(a => a.id));
      let count = 0;

      for (const item of dados) {
        if (item && Array.isArray(item.dezenas) && item.loteria) {
          if (!idsExistentes.has(item.id)) {
            listaAtual.push({
              ...item,
              id: item.id || `aposta_imp_${Date.now()}_${count}`,
              dataCriacao: item.dataCriacao || new Date().toISOString(),
              dezenas: [...item.dezenas].sort((a: number, b: number) => a - b),
              efetivamenteJogada: Boolean(item.efetivamenteJogada),
            });
            count++;
          }
        }
      }

      this.persistir(listaAtual);
      return { importadas: count, erros: [] };
    } catch (e: any) {
      return { importadas: 0, erros: [e?.message || 'Erro ao processar JSON'] };
    }
  }

  public static importarApostasJSON(conteudo: string): number {
    const res = this.importarJSON(conteudo);
    return res.importadas;
  }

  /**
   * Adiciona um listener para quando as apostas forem modificadas
   */
  public static addChangeListener(listener: () => void): () => void {
    LISTENERS.push(listener);
    return () => {
      const idx = LISTENERS.indexOf(listener);
      if (idx !== -1) LISTENERS.splice(idx, 1);
    };
  }

  private static persistir(lista: ApostaUsuario[]): void {
    const anteriores = [...MEMORY_STORAGE];
    const atuais = [...lista];
    MEMORY_STORAGE = atuais;

    if (CLOUD_MODE_UID !== null) {
      const uid = CLOUD_MODE_UID;
      LISTENERS.forEach(fn => fn());
      if (ON_CLOUD_MUTATION) {
        ON_CLOUD_MUTATION(uid, anteriores, atuais);
      }
      return;
    }

    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(atuais));
      }
    } catch {
      // Ignora erro de quota se houver
    }
    LISTENERS.forEach(fn => fn());
  }
}
