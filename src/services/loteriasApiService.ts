import { Concurso, TipoLoteria } from '../types/lottery';
import { LOTERIAS_CONFIG } from '../data/lotteryConstants';
import { enriquecerConcurso } from '../data/historicalContests';

export interface ApiPremiacao {
  descricao: string;
  faixa: number;
  ganhadores: number;
  valorPremio: number;
}

export interface ApiConcursoResponse {
  loteria: string;
  concurso: number;
  data: string; // "DD/MM/AAAA"
  local?: string;
  concursoEspecial?: boolean;
  nomeConcursoEspecial?: string;
  dezenasOrdemSorteio?: string[];
  dezenas: string[];
  trevos?: string[];
  timeCoracao?: string | null;
  mesSorte?: string | null;
  premiacoes?: ApiPremiacao[];
  acumulou?: boolean;
  valorAcumuladoProximoConcurso?: number;
  valorEstimadoProximoConcurso?: number;
  valorArrecadado?: number;
  dataProximoConcurso?: string;
  segundoSorteio?: string[];
}

export interface StatusSincronizacao {
  loteria: TipoLoteria;
  emAndamento: boolean;
  mensagem: string;
  progresso?: number;
  ultimoConcursoRemoto?: number;
  ultimoConcursoLocal?: number;
  novosAdicionados?: number;
  erro?: string;
  dataUltimaSync?: string;
}

export class LoteriasApiService {
  // URLs primária e proxy de contingência
  private static readonly API_HEROKU_BASE = 'https://loteriascaixa-api.herokuapp.com/api';
  private static readonly API_PROXY_BASE = '/api/loterias-proxy';

  /**
   * Executa requisição fetch com fallback automático (Direct -> Proxy) e timeout
   */
  private static async fetchComFallback(caminho: string, timeoutMs = 15000): Promise<any> {
    const urls = [
      `${this.API_HEROKU_BASE}${caminho}`,
      `${this.API_PROXY_BASE}${caminho}`
    ];

    let ultimoErro: any = null;

    for (const url of urls) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

        const response = await fetch(url, {
          signal: controller.signal,
          headers: { 'Accept': 'application/json' }
        });

        clearTimeout(timeoutId);

        if (response.ok) {
          return await response.json();
        }
      } catch (err: any) {
        ultimoErro = err;
        // Tenta próxima URL (fallback)
      }
    }

    throw new Error(ultimoErro?.message || 'Falha na conexão com a API de Loterias da Caixa.');
  }

  /**
   * Converte o formato retornado pela API guto-alves para o modelo de Concurso enriquecido
   */
  public static converterApiParaConcurso(item: ApiConcursoResponse, loteria: TipoLoteria): Concurso {
    // Normalizar data de DD/MM/AAAA para YYYY-MM-DD
    let dataFormatada = item.data;
    if (item.data && item.data.includes('/')) {
      const partes = item.data.split('/');
      if (partes.length === 3) {
        dataFormatada = `${partes[2]}-${partes[1].padStart(2, '0')}-${partes[0].padStart(2, '0')}`;
      }
    }

    // Converter dezenas de strings para números
    const dezenasNums = (item.dezenas || [])
      .map(d => parseInt(d, 10))
      .filter(n => !isNaN(n))
      .sort((a, b) => a - b);

    const dezenasOrdemSorteio = item.dezenasOrdemSorteio 
      ? item.dezenasOrdemSorteio.map(d => parseInt(d, 10)).filter(n => !isNaN(n))
      : undefined;

    // Trevos (para +Milionária)
    const trevos = item.trevos ? item.trevos.map(t => parseInt(t, 10)).filter(n => !isNaN(n)) : undefined;

    // Segundo sorteio (para Dupla Sena)
    const segundoSorteio = item.segundoSorteio 
      ? item.segundoSorteio.map(s => parseInt(s, 10)).filter(n => !isNaN(n))
      : undefined;

    // Extrair prêmios das faixas
    let ganhadoresFaixa1 = 0;
    let rateioFaixa1 = 0;
    let ganhadoresFaixa2 = 0;
    let rateioFaixa2 = 0;
    let ganhadoresFaixa3 = 0;
    let rateioFaixa3 = 0;

    if (Array.isArray(item.premiacoes)) {
      const f1 = item.premiacoes.find(p => p.faixa === 1);
      if (f1) {
        ganhadoresFaixa1 = f1.ganhadores;
        rateioFaixa1 = f1.valorPremio;
      }
      const f2 = item.premiacoes.find(p => p.faixa === 2);
      if (f2) {
        ganhadoresFaixa2 = f2.ganhadores;
        rateioFaixa2 = f2.valorPremio;
      }
      const f3 = item.premiacoes.find(p => p.faixa === 3);
      if (f3) {
        ganhadoresFaixa3 = f3.ganhadores;
        rateioFaixa3 = f3.valorPremio;
      }
    }

    const enriquecido = enriquecerConcurso({
      numero: item.concurso,
      data: dataFormatada,
      dezenas: dezenasNums,
      dezenasOrdemSorteio,
      ganhadoresSena: ganhadoresFaixa1,
      rateioSena: rateioFaixa1,
      ganhadoresQuina: ganhadoresFaixa2,
      rateioQuina: rateioFaixa2,
      ganhadoresQuadra: ganhadoresFaixa3,
      rateioQuadra: rateioFaixa3,
      acumulado: item.acumulou ?? (ganhadoresFaixa1 === 0),
      premioEstimado: item.valorEstimadoProximoConcurso,
      valorAcumuladoProximo: item.valorAcumuladoProximoConcurso,
      valorArrecadado: item.valorArrecadado,
      especial: item.concursoEspecial ?? false,
      nomeEspecial: item.nomeConcursoEspecial,
      localSorteio: item.local,
      fonte: 'API guto-alves/loterias-api (Resultados CAIXA)',
      statusValidacao: 'valido'
    }, loteria);

    return {
      ...enriquecido,
      loteria,
      timeCoracao: item.timeCoracao,
      mesSorte: item.mesSorte,
      trevos,
      segundoSorteio
    };
  }

  /**
   * Obtém o concurso mais recente de qualquer loteria via API
   */
  public static async obterUltimoConcurso(loteria: TipoLoteria): Promise<Concurso> {
    const raw: ApiConcursoResponse = await this.fetchComFallback(`/${loteria}/latest`);
    return this.converterApiParaConcurso(raw, loteria);
  }

  /**
   * Obtém um concurso específico de qualquer loteria
   */
  public static async obterConcursoPorNumero(loteria: TipoLoteria, concursoNum: number): Promise<Concurso> {
    const raw: ApiConcursoResponse = await this.fetchComFallback(`/${loteria}/${concursoNum}`);
    return this.converterApiParaConcurso(raw, loteria);
  }

  /**
   * Baixa a base completa de uma loteria da API (array com TODOS os concursos da história)
   * sem qualquer corte ou amostragem reduzida.
   */
  public static async baixarBaseCompleta(
    loteria: TipoLoteria,
    onProgresso?: (msg: string, pct?: number) => void
  ): Promise<Concurso[]> {
    const nomeLoteria = LOTERIAS_CONFIG[loteria].nome;
    if (onProgresso) {
      onProgresso(`Conectando à API oficial de ${nomeLoteria} (guto-alves/loterias-api)...`, 10);
    }

    // Timeout de 90 segundos para permitir download completo de bases grandes (ex: Quina com 6500+ registros)
    const rawArray: ApiConcursoResponse[] = await this.fetchComFallback(`/${loteria}`, 90000);

    if (!Array.isArray(rawArray) || rawArray.length === 0) {
      throw new Error(`A API não retornou dados para a loteria ${nomeLoteria}.`);
    }

    const totalRegistros = rawArray.length;
    if (onProgresso) {
      onProgresso(`Recebidos todos os ${totalRegistros} concursos brutos da API. Processando e auditando...`, 40);
    }

    const concursos: Concurso[] = [];
    const stepProgresso = Math.max(1, Math.floor(totalRegistros / 10));

    for (let i = 0; i < totalRegistros; i++) {
      try {
        const c = this.converterApiParaConcurso(rawArray[i], loteria);
        concursos.push(c);
      } catch (e) {
        // Ignora eventual registro individual malformado
      }

      if (onProgresso && i % stepProgresso === 0) {
        const pct = Math.min(88, 40 + Math.round((i / totalRegistros) * 45));
        onProgresso(`Enriquecendo dados matemáticos: concurso ${i + 1} de ${totalRegistros}...`, pct);
      }
    }

    // Ordenar estritamente do mais recente para o mais antigo (#N decrescente)
    concursos.sort((a, b) => b.numero - a.numero);

    if (onProgresso) {
      onProgresso(`Processamento concluído: ${concursos.length} concursos prontos.`, 90);
    }

    return concursos;
  }
}
