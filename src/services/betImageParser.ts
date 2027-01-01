import { TipoLoteria } from '../types/lottery';
import { LOTERIAS_CONFIG } from '../data/lotteryConstants';

export type ModoAgrupamentoLeitura = 'auto' | 'por_linha' | 'sequencia_continua' | 'bloco_unico';

export interface ConfiguracaoParserBilhete {
  loteria: TipoLoteria;
  tamanhoJogo?: number;
  modoAgrupamento?: ModoAgrupamentoLeitura;
}

export interface JogoDetectado {
  id: string;
  dezenas: number[];
  linhaOrigem: string;
  rotuloSugerido?: string;
  selecionado: boolean;
  valido: boolean;
  aviso?: string;
}

export interface ResultadoParseBilhete {
  jogos: JogoDetectado[];
  concursoSugerido?: number;
  concursoFinalSugerido?: number;
  qtdTeimosinhaSugerida?: number;
  dataSorteioSugerida?: string;
  dataEmissaoDetectada?: string;
  loteriaSugerida?: TipoLoteria;
  especialSugerido?: string;
  numerosIgnorados: string[];
  linhasIgnoradas: number;
  modoEfetivo: 'por_linha' | 'sequencia_continua' | 'bloco_unico';
}

export const MARCADOR_DIVISOR_HORIZONTAL = '──────────────────';

export function isLinhaDivisoriaHorizontal(linha: string): boolean {
  return /^[─—–\-_=]{5,}$/.test((linha || '').trim());
}

export interface LinhaOcrComPosicao {
  text: string;
  /** Centro vertical normalizado (0..1) em relação à altura da área recortada */
  y: number;
}

/**
 * Insere marcadores de divisor horizontal no texto estruturado quando existe uma linha
 * divisória fina entre duas linhas de texto lidas pelo OCR (com base nas coordenadas Y reais).
 */
export function injetarDivisoresHorizontais(
  linhasComY: LinhaOcrComPosicao[],
  linhasDivisoriasY: number[]
): string {
  const validas = linhasComY
    .map(l => ({ text: l.text.trim(), y: l.y }))
    .filter(l => l.text.length > 0 && Number.isFinite(l.y))
    .sort((a, b) => a.y - b.y);
  if (validas.length === 0) return '';

  const divisores = [...linhasDivisoriasY].filter(y => Number.isFinite(y)).sort((a, b) => a - b);
  if (divisores.length === 0) {
    return validas.map(l => l.text).join('\n');
  }

  const out: string[] = [];
  for (let i = 0; i < validas.length; i++) {
    const atual = validas[i];
    if (i > 0) {
      const prev = validas[i - 1];
      if (divisores.some(d => d > prev.y && d < atual.y)) {
        out.push(MARCADOR_DIVISOR_HORIZONTAL);
      }
    }
    out.push(atual.text);
  }
  const ultima = validas[validas.length - 1];
  if (divisores.some(d => d > ultima.y && d <= 1.02)) {
    out.push(MARCADOR_DIVISOR_HORIZONTAL);
  }
  return out.join('\n');
}

const REGEX_DATA = /\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}\/\d{1,2}\/\d{2,4}\b|\b\d{1,2}-\d{1,2}-\d{4}\b/g;
const REGEX_DATA_OCR =
  /\b\d{1,2}\s*[\/\\|Il]\s*\d{1,2}\s*[\/\\|Il]\s*(?:19|20)\d{2}\b|\b\d{1,2}\s*-\s*\d{1,2}\s*-\s*(?:19|20)\d{2}\b|\b\d{1,2}\s+\d{1,2}\s+(?:19|20)\d{2}\b|\b\d{1,2}\s*[\/\\|Il]\s*\d{1,2}\s+(?:19|20)\d{2}\b|\b\d{1,2}\s+\d{1,2}\s*[\/\\|Il]\s*(?:19|20)\d{2}\b/g;
const REGEX_HORA = /\b\d{1,2}:\d{2}(?::\d{2})?\b/g;
const REGEX_HORA_OCR = /\b(?:[01]?\d|2[0-3])\s*[:;]\s*[0-5]\d(?:\s*[:;]\s*[0-5]\d)?\b/g;
const REGEX_MOEDA = /R\$\s*[\d.,]+/gi;
const REGEX_CONCURSO_FAIXA =
  /(?:CONCURSOS?|CONC\.?|SORTEIOS?)\s*[:#-]?\s*(\d{3,5})\s*(?:A|AT[ÉE]|-|–|—)\s*(\d{3,5})\b/i;
const REGEX_CONCURSO = /(?:CONCURSO|CONC\.?|SORTEIO|N[º°.]?)\s*[:#-]?\s*(\d{3,5})\b/i;
const REGEX_HASH_CONCURSO = /#\s*(\d{3,5})\b/;
const REGEX_TEIMOSINHA =
  /TEIMOSINHA\s*[:#-]?\s*(\d{1,2})\s*(?:CONC(?:URSOS?)?|SORT(?:EIOS?)?)?/i;
const REGEX_CPF_CNPJ = /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b|\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g;
const REGEX_LINHA_LIXO =
  /\b(CAIXA|ECONOMICA|LOTERICA|LOTERIAS|LOTÉRICA|BILHETE|COMPROVANTE|TERMINAL|AUTHENTIC|AUTENTICACAO|AUTENTICAÇÃO|VALOR|TOTAL|PAGAR|PAGO|TROCO|DATA|HORA|HORARIO|HORÁRIO|COTAS?|PARTICIPANTES|RATEIO|BOLETO|PIX|CPF|CNPJ|CODIGO|CÓDIGO|BARRAS|SITE|APP|WHATSAPP|TEIMOSINHA|SURPRESINHA|ESPELHO|CONCURSO|CONC|SORTEIO|EMISSAO|EMISSÃO|VIRADA|INDEPENDENCIA|INDEPENDÊNCIA|PASCOA|PÁSCOA|JOAO|JOÃO|APURAD[OA]|ONCURSO|LTE|K\/S)\b/i;

/**
 * Faixa numérica válida para cada modalidade (Lotomania usa 00–99).
 */
export function obterFaixaDezenasLoteria(loteria: TipoLoteria): {
  min: number;
  max: number;
  minAposta: number;
  maxAposta: number;
  padrao: number;
} {
  const cfg = LOTERIAS_CONFIG[loteria] || LOTERIAS_CONFIG.megasena;
  const min = loteria === 'lotomania' ? 0 : 1;
  const max = loteria === 'lotomania' ? 99 : cfg.totalNumeros;
  return {
    min,
    max,
    minAposta: cfg.minAposta,
    maxAposta: cfg.maxAposta,
    padrao: cfg.minAposta,
  };
}

/**
 * Normaliza substituições típicas de OCR exclusivamente em tokens que já parecem numéricos
 * (evita corromper palavras comuns como "CONCURSO").
 */
function corrigirGlifosNumericosToken(token: string): string {
  const temDigito = /\d/.test(token);
  const somenteGlifos = /^[0-9OoIl|SBZG]+$/.test(token);
  if (!somenteGlifos) return token;
  // Se não houver nenhum dígito e tiver mais de 2 letras, provavelmente é texto comum
  if (!temDigito && token.length > 2) return token;
  if (!temDigito && !/^[OoIl|]{1,2}$/.test(token)) return token;

  return token
    .replace(/[Oo]/g, '0')
    .replace(/[Il|]/g, '1')
    .replace(/S/g, '5')
    .replace(/B/g, '8')
    .replace(/Z/g, '2')
    .replace(/G/g, '6');
}

function semAcentosUpper(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
}

function parseDataPartes(dataRaw: string): { dia: number; mes: number; ano: number } | undefined {
  const s = (dataRaw || '').trim();
  if (!s) return undefined;

  let dia = 0;
  let mes = 0;
  let ano = 0;

  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (iso) {
    ano = parseInt(iso[1], 10);
    mes = parseInt(iso[2], 10);
    dia = parseInt(iso[3], 10);
  } else {
    const br = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
    if (!br) return undefined;
    dia = parseInt(br[1], 10);
    mes = parseInt(br[2], 10);
    ano = parseInt(br[3], 10);
    if (ano < 100) {
      ano = ano >= 80 ? 1900 + ano : 2000 + ano;
    }
  }

  if (mes < 1 || mes > 12 || dia < 1 || dia > 31 || ano < 1990 || ano > 2100) {
    return undefined;
  }
  const dt = new Date(Date.UTC(ano, mes - 1, dia));
  if (
    dt.getUTCFullYear() !== ano ||
    dt.getUTCMonth() !== mes - 1 ||
    dt.getUTCDate() !== dia
  ) {
    return undefined;
  }

  return { dia, mes, ano };
}

/**
 * Normaliza datas em formatos DD/MM/AAAA, DD/MM/AA, DD-MM-AAAA ou AAAA-MM-DD para "DD/MM/AAAA".
 */
export function normalizarDataBr(data: string): string | undefined {
  const partes = parseDataPartes(data);
  if (!partes) return undefined;
  return `${String(partes.dia).padStart(2, '0')}/${String(partes.mes).padStart(2, '0')}/${partes.ano}`;
}

/**
 * Normaliza datas em formatos DD/MM/AAAA, DD/MM/AA, DD-MM-AAAA ou AAAA-MM-DD para "AAAA-MM-DD".
 */
export function normalizarDataParaISO(data: string): string | undefined {
  const partes = parseDataPartes(data);
  if (!partes) return undefined;
  return `${partes.ano}-${String(partes.mes).padStart(2, '0')}-${String(partes.dia).padStart(2, '0')}`;
}

/**
 * Identifica a modalidade sugerida a partir de cabeçalhos de comprovantes e sorteios especiais.
 */
export function extrairLoteriaSugerida(texto: string): TipoLoteria | undefined {
  const up = semAcentosUpper(texto || '');
  if (!up) return undefined;
  if (/\bMEGA\s+DA\s+VIRADA\b|\bMEGA[\s-]?SENA\b/.test(up)) return 'megasena';
  if (/\bLOTOFACIL(?:\s+DA\s+INDEPENDENCIA)?\b/.test(up)) return 'lotofacil';
  if (/\bQUINA(?:\s+DE\s+SAO\s+JOAO)?\b/.test(up)) return 'quina';
  if (/\bDUPLA\s+DE\s+PASCOA\b|\bDUPLA[\s-]?SENA\b/.test(up)) return 'duplasena';
  if (/\bTIMEMANIA\b/.test(up)) return 'timemania';
  if (/\bDIA\s+DE\s+SORTE\b/.test(up)) return 'diadesorte';
  if (/\bLOTOMANIA\b/.test(up)) return 'lotomania';
  if (/\+\s*MILIONARIA\b|\bMAIS[\s-]?MILIONARIA\b/.test(up)) return 'maismilionaria';
  return undefined;
}

/**
 * Detecta concursos especiais anuais das Loterias Caixa.
 */
export function extrairConcursoEspecial(texto: string): string | undefined {
  const up = semAcentosUpper(texto || '');
  if (!up) return undefined;
  if (/\bMEGA\s+DA\s+VIRADA\b/.test(up)) return 'Mega da Virada';
  if (/\bLOTOFACIL\s+DA\s+INDEPENDENCIA\b|\bDA\s+INDEPENDENCIA\b/.test(up)) {
    return 'Lotofácil da Independência';
  }
  if (/\bQUINA\s+DE\s+SAO\s+JOAO\b|\bDE\s+SAO\s+JOAO\b/.test(up)) {
    return 'Quina de São João';
  }
  if (/\bDUPLA\s+DE\s+PASCOA\b|\bDE\s+PASCOA\b/.test(up)) {
    return 'Dupla de Páscoa';
  }
  return undefined;
}

/**
 * Extrai o número do concurso caso apareça em cabeçalhos de comprovantes ou prints digitais.
 */
export function extrairConcursoSugerido(texto: string): number | undefined {
  const faixa = texto.match(REGEX_CONCURSO_FAIXA);
  if (faixa) {
    const n = parseInt(faixa[1], 10);
    if (n >= 100 && n <= 99999) return n;
  }
  const m1 = texto.match(REGEX_CONCURSO);
  if (m1) {
    const n = parseInt(m1[1], 10);
    if (n >= 100 && n <= 99999) return n;
  }
  const m2 = texto.match(REGEX_HASH_CONCURSO);
  if (m2) {
    const n = parseInt(m2[1], 10);
    if (n >= 100 && n <= 99999) return n;
  }

  // Cabeçalhos verticais: "Concurso\n3100" ou "Nomero do Concurso   Data do Concurso\n3100   01/01/2027"
  const linhas = texto
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n');
  for (let i = 0; i < linhas.length; i++) {
    const up = semAcentosUpper(linhas[i]);
    const temCabecalho =
      /\b(?:N[UO]MERO\s+DO\s+CONCURSO|CONCURSO|CONC\.?|SORTEIO)\b/.test(up) &&
      !/\bNAO\s+APURAD/.test(up) &&
      !/\bNDO\s+APURAD/.test(up);
    if (!temCabecalho) continue;

    for (let offset = 1; offset <= 2 && i + offset < linhas.length; offset++) {
      const proximaLimpa = linhas[i + offset]
        .replace(REGEX_DATA, ' ')
        .replace(REGEX_DATA_OCR, ' ')
        .replace(REGEX_HORA, ' ')
        .replace(REGEX_HORA_OCR, ' ')
        .replace(REGEX_MOEDA, ' ');
      const mNum = proximaLimpa.match(/\b(\d{3,5})\b/);
      if (mNum) {
        const n = parseInt(mNum[1], 10);
        if (n >= 100 && n <= 99999) return n;
      }
    }
  }

  return undefined;
}

/**
 * Extrai faixa de concursos e quantidade de Teimosinha (ex.: "CONCURSO 2950 A 2954" ou "TEIMOSINHA 4 CONCURSOS").
 */
export function extrairFaixaConcursos(texto: string): {
  inicio?: number;
  fim?: number;
  qtdTeimosinha?: number;
} {
  let inicio: number | undefined;
  let fim: number | undefined;
  let qtdTeimosinha: number | undefined;

  const mFaixa = (texto || '').match(REGEX_CONCURSO_FAIXA);
  if (mFaixa) {
    const a = parseInt(mFaixa[1], 10);
    const b = parseInt(mFaixa[2], 10);
    if (a >= 100 && a <= 99999 && b >= a && b - a <= 100) {
      inicio = a;
      fim = b;
      if (b > a) {
        qtdTeimosinha = b - a + 1;
      }
    }
  }

  if (!inicio) {
    inicio = extrairConcursoSugerido(texto || '');
  }

  const mTeim = (texto || '').match(REGEX_TEIMOSINHA);
  if (mTeim) {
    const qtd = parseInt(mTeim[1], 10);
    if (qtd >= 2 && qtd <= 24) {
      qtdTeimosinha = qtd;
    }
  } else if (/TEIMOSINHA/i.test(texto || '')) {
    const mQtd = (texto || '').match(/TEIMOSINHA[^\n]{0,30}\b(\d{1,2})\s*(?:CONC|SORT)/i);
    if (mQtd) {
      const qtd = parseInt(mQtd[1], 10);
      if (qtd >= 2 && qtd <= 24) {
        qtdTeimosinha = qtd;
      }
    }
  }

  if (inicio && !fim && qtdTeimosinha) {
    fim = inicio + qtdTeimosinha - 1;
  }

  return { inicio, fim, qtdTeimosinha };
}

function classificarContextoData(
  trechoUpper: string
): { tipo: 'sorteio' | 'emissao' | 'neutro'; idxSorteio: number; idxEmissao: number } {
  const idxSorteio = Math.max(
    trechoUpper.lastIndexOf('DATA DO CONC'),
    trechoUpper.lastIndexOf('DATA CONC'),
    trechoUpper.lastIndexOf('DATA DO SORT'),
    trechoUpper.lastIndexOf('DATA SORT'),
    trechoUpper.lastIndexOf('SORTEIO'),
    trechoUpper.lastIndexOf('SORT.'),
    trechoUpper.lastIndexOf('SORT '),
    trechoUpper.lastIndexOf('APURACAO')
  );
  const idxEmissao = Math.max(
    trechoUpper.lastIndexOf('DATA DA APOSTA'),
    trechoUpper.lastIndexOf('DATA APOSTA'),
    trechoUpper.lastIndexOf('EMISSAO'),
    trechoUpper.lastIndexOf('EMITID'),
    trechoUpper.lastIndexOf('COMPRA'),
    trechoUpper.lastIndexOf('REGISTRO'),
    trechoUpper.lastIndexOf('PAGAMENTO'),
    trechoUpper.lastIndexOf('IMPRESSAO'),
    trechoUpper.lastIndexOf('DATA/HORA'),
    trechoUpper.lastIndexOf('DATA ')
  );

  // "DATA DO CONCURSO" / "DATA DO SORTEIO" também contém "DATA ", então exige prioridade quando começa no mesmo índice ou depois
  if (idxSorteio >= 0 && idxSorteio >= idxEmissao) {
    return { tipo: 'sorteio', idxSorteio, idxEmissao };
  }
  if (idxEmissao >= 0) {
    return { tipo: 'emissao', idxSorteio, idxEmissao };
  }
  return { tipo: 'neutro', idxSorteio: -1, idxEmissao: -1 };
}

/**
 * Extrai a data do sorteio separando-a da data de emissão/compra quando ambas aparecem no bilhete.
 */
export function extrairDataSorteioSugerida(texto: string): {
  dataSorteio?: string;
  dataEmissao?: string;
  multiplasDatas: string[];
} {
  if (!texto) return { multiplasDatas: [] };

  const normTexto = texto.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rx = new RegExp(REGEX_DATA.source, 'g');
  const ocorrencias: Array<{ br: string; iso: string; tipo: 'sorteio' | 'emissao' | 'neutro' }> = [];
  let match: RegExpExecArray | null;

  while ((match = rx.exec(normTexto)) !== null) {
    const raw = match[0];
    const br = normalizarDataBr(raw);
    const iso = normalizarDataParaISO(raw);
    if (!br || !iso) continue;

    // Contexto da mesma linha imediatamente antes da data
    const inicioLinha = normTexto.lastIndexOf('\n', match.index) + 1;
    const colData = match.index - inicioLinha;
    const trechoAntes = semAcentosUpper(normTexto.slice(Math.max(inicioLinha, match.index - 46), match.index));
    let tipo = classificarContextoData(trechoAntes).tipo;

    // Cabeçalhos verticais: olha a linha imediatamente anterior (ex.: "Data aposta:\n26/12/2026" ou "Nomero do Concurso   Data do Concurso\n3100   01/01/2027")
    if (tipo === 'neutro' && inicioLinha > 0) {
      const fimLinhaAnt = inicioLinha - 1;
      const inicioLinhaAnt = normTexto.lastIndexOf('\n', fimLinhaAnt - 1) + 1;
      const linhaAntUp = semAcentosUpper(normTexto.slice(inicioLinhaAnt, fimLinhaAnt));
      const clsAnt = classificarContextoData(linhaAntUp);
      if (clsAnt.idxSorteio >= 0 && clsAnt.idxEmissao >= 0 && clsAnt.idxSorteio !== clsAnt.idxEmissao) {
        tipo =
          Math.abs(clsAnt.idxSorteio - colData) <= Math.abs(clsAnt.idxEmissao - colData)
            ? 'sorteio'
            : 'emissao';
      } else {
        tipo = clsAnt.tipo;
      }
    }

    ocorrencias.push({ br, iso, tipo });
  }

  const unicasMap = new Map<string, string>();
  for (const oc of ocorrencias) {
    if (!unicasMap.has(oc.iso)) unicasMap.set(oc.iso, oc.br);
  }
  const ordenadasIso = Array.from(unicasMap.keys()).sort();
  const multiplasDatas = ordenadasIso.map(iso => unicasMap.get(iso)!);

  if (ocorrencias.length === 0) {
    return { multiplasDatas: [] };
  }

  const datasSorteio = ocorrencias.filter(o => o.tipo === 'sorteio');
  const datasEmissao = ocorrencias.filter(o => o.tipo === 'emissao');

  let dataSorteio: string | undefined;
  let dataEmissao: string | undefined;

  if (datasSorteio.length > 0) {
    // Se houver mais de uma marcada como sorteio, pega a mais recente
    const melhor = datasSorteio.sort((a, b) => b.iso.localeCompare(a.iso))[0];
    dataSorteio = melhor.br;
  }

  if (datasEmissao.length > 0) {
    const primeira = datasEmissao.sort((a, b) => a.iso.localeCompare(b.iso))[0];
    dataEmissao = primeira.br;
  }

  if (!dataSorteio) {
    if (ordenadasIso.length >= 2) {
      // Com múltiplas datas (ex.: emissão 15/11/2026 e Mega da Virada 31/12/2026), a mais futura tende a ser o sorteio
      dataSorteio = unicasMap.get(ordenadasIso[ordenadasIso.length - 1]);
      if (!dataEmissao) {
        const maisAntiga = unicasMap.get(ordenadasIso[0]);
        if (maisAntiga !== dataSorteio) dataEmissao = maisAntiga;
      }
    } else if (ordenadasIso.length === 1 && datasEmissao.length === 0) {
      dataSorteio = unicasMap.get(ordenadasIso[0]);
    }
  } else if (!dataEmissao && ordenadasIso.length >= 2) {
    const outra = ordenadasIso.find(iso => unicasMap.get(iso) !== dataSorteio);
    if (outra) dataEmissao = unicasMap.get(outra);
  }

  if (dataEmissao && dataEmissao === dataSorteio) {
    dataEmissao = undefined;
  }

  return { dataSorteio, dataEmissao, multiplasDatas };
}

/**
 * Remove ruídos típicos de recibos (datas, horários, valores, CPF/CNPJ, faixas de concurso e rótulos de linha).
 */
function limparLinhaDeRuido(linha: string): { limpa: string; ehCabecalho: boolean } {
  const limpaSemFormatos = linha
    .replace(REGEX_DATA, ' ')
    .replace(REGEX_DATA_OCR, ' ')
    .replace(REGEX_HORA, ' ')
    .replace(REGEX_HORA_OCR, ' ')
    .replace(REGEX_MOEDA, ' ')
    .replace(REGEX_CPF_CNPJ, ' ')
    .replace(REGEX_CONCURSO_FAIXA, ' ')
    .replace(/(?:CONCURSO|CONC\.?|SORTEIO)\s*[:#-]?\s*\d{3,5}/gi, ' ')
    .replace(/TEIMOSINHA\s*[:#-]?\s*\d{1,2}\s*(?:CONC(?:URSOS?)?|SORT(?:EIOS?)?)?/gi, ' ')
    .replace(/#\s*\d{3,5}\b/g, ' ')
    // Remove prefixo tipo "Jogo 1:", "Aposta 02 -", "Aposta A:", "01)" no início da linha
    .replace(/^\s*(?:jogo|aposta|bilhete|comb(?:ina[cç][aã]o)?|seq)?\s*(?:\d{1,2}|[A-Za-z])\s*[:).]\s*/i, ' ')
    .trim();

  const ehCabecalho = REGEX_LINHA_LIXO.test(linha);
  return { limpa: limpaSemFormatos, ehCabecalho };
}

/**
 * Extrai dezenas válidas de uma linha, tratando tanto números separados quanto sequências coladas
 * de 2 dígitos (ex.: "041223354859" -> [4, 12, 23, 35, 48, 59]).
 */
function extrairCandidatosLinha(
  linha: string,
  min: number,
  max: number,
  numerosIgnorados: string[]
): number[] {
  const tokensBrutos = linha.split(/[\s,;.\-–—•·|/\\()\[\]{}]+/).filter(Boolean);
  const encontrados: number[] = [];

  for (const bruto of tokensBrutos) {
    const normalizado = corrigirGlifosNumericosToken(bruto);
    if (!/^\d+$/.test(normalizado)) continue;

    // Sequências muito longas (> 14 dígitos) sem tamanho par costumam ser código de barras
    if (normalizado.length >= 15 && normalizado.length % 2 !== 0) {
      numerosIgnorados.push(normalizado);
      continue;
    }

    // Sequência colada de pares (ex.: 041223354859)
    if (normalizado.length >= 6 && normalizado.length % 2 === 0) {
      const pares: number[] = [];
      let todosValidos = true;
      for (let i = 0; i < normalizado.length; i += 2) {
        const val = parseInt(normalizado.slice(i, i + 2), 10);
        if (val < min || val > max) {
          todosValidos = false;
          break;
        }
        pares.push(val);
      }
      if (todosValidos && pares.length >= 3) {
        encontrados.push(...pares);
        continue;
      }
    }

    // Número individual de 1 ou 2 dígitos (ou 3 apenas se couber na faixa)
    if (normalizado.length <= 2) {
      const val = parseInt(normalizado, 10);
      if (val >= min && val <= max) {
        encontrados.push(val);
      } else {
        numerosIgnorados.push(normalizado);
      }
    } else if (normalizado.length === 4) {
      // Dois números colados de 2 dígitos (ex.: "0412" -> 04 e 12)
      const a = parseInt(normalizado.slice(0, 2), 10);
      const b = parseInt(normalizado.slice(2, 4), 10);
      if (a >= min && a <= max && b >= min && b <= max && a !== b) {
        encontrados.push(a, b);
      } else {
        numerosIgnorados.push(normalizado);
      }
    } else {
      numerosIgnorados.push(normalizado);
    }
  }

  return encontrados;
}

function construirAviso(qtd: number, minAposta: number, maxAposta: number): { valido: boolean; aviso?: string } {
  if (qtd < minAposta) {
    const falta = minAposta - qtd;
    return {
      valido: false,
      aviso: `Falta${falta === 1 ? '' : 'm'} ${falta} dezena${falta === 1 ? '' : 's'} (mín. ${minAposta})`,
    };
  }
  if (qtd > maxAposta) {
    const excesso = qtd - maxAposta;
    return {
      valido: false,
      aviso: `${excesso} dezena${excesso === 1 ? '' : 's'} acima do limite (máx. ${maxAposta})`,
    };
  }
  return { valido: true };
}

function dedupOrdenar(nums: number[]): number[] {
  return Array.from(new Set(nums)).sort((a, b) => a - b);
}

/**
 * Parser determinístico (sem IA) para extrair jogos de loteria a partir de texto bruto
 * vindo de OCR local (foto/print/câmera) ou de texto colado (WhatsApp/Caixa).
 */
export function extrairJogosDeTexto(
  textoBruto: string,
  config: ConfiguracaoParserBilhete
): ResultadoParseBilhete {
  const faixa = obterFaixaDezenasLoteria(config.loteria);
  const tamanhoAlvo = Math.max(
    faixa.minAposta,
    Math.min(faixa.maxAposta, config.tamanhoJogo || faixa.padrao)
  );
  const modoSolicitado = config.modoAgrupamento || 'auto';

  const faixaConcursos = extrairFaixaConcursos(textoBruto);
  const datasDetectadas = extrairDataSorteioSugerida(textoBruto);
  const loteriaSugerida = extrairLoteriaSugerida(textoBruto);
  const especialSugerido = extrairConcursoEspecial(textoBruto);

  const metadadosBase = {
    concursoSugerido: faixaConcursos.inicio,
    concursoFinalSugerido:
      faixaConcursos.fim && faixaConcursos.inicio && faixaConcursos.fim > faixaConcursos.inicio
        ? faixaConcursos.fim
        : undefined,
    qtdTeimosinhaSugerida: faixaConcursos.qtdTeimosinha,
    dataSorteioSugerida: datasDetectadas.dataSorteio,
    dataEmissaoDetectada: datasDetectadas.dataEmissao,
    loteriaSugerida,
    especialSugerido,
  };

  const numerosIgnorados: string[] = [];
  let linhasIgnoradas = 0;

  if (!textoBruto || !textoBruto.trim()) {
    return {
      jogos: [],
      ...metadadosBase,
      numerosIgnorados,
      linhasIgnoradas,
      modoEfetivo: modoSolicitado === 'sequencia_continua' ? 'sequencia_continua' : 'por_linha',
    };
  }

  const linhasRaw = textoBruto
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean);

  interface LinhaCandidata {
    texto: string;
    nums: number[];
    unicos: number[];
    ehUnicoNumeroPuro?: boolean;
    ehDivisor?: boolean;
  }

  const linhasCandidatas: LinhaCandidata[] = [];
  const linhasFluxo: LinhaCandidata[] = [];

  // Identifica linhas imediatamente após cabeçalhos de concurso/data para NUNCA misturar com dezenas
  let esperarMetadataRestante = 0;
  const RX_CAB_META_VALOR =
    /\b(?:N[UO]MERO\s+DO\s+CONCURSO|CONCURSO|CONC\.?|DATA\s+(?:DA\s+)?APOSTA|DATA\s+DO\s+(?:CONCURSO|SORTEIO)|EMISSAO|EMISSÃO)\b/i;
  const RX_RESET_META =
    /^\s*(?:aposta|jogo|bilhete)\s*(?:\d{1,2}|[A-Z])(?=$|[\s:)\-|–—])|\b(?:M[EA]US|SEUS)\s+[NM](?:U|I|1|L)[MNR]{1,2}ER[O0C]S?\b/i;

  for (const raw of linhasRaw) {
    if (isLinhaDivisoriaHorizontal(raw)) {
      esperarMetadataRestante = 0;
      linhasFluxo.push({ texto: raw, nums: [], unicos: [], ehDivisor: true });
      continue;
    }

    const up = semAcentosUpper(raw);

    if (RX_RESET_META.test(raw) || RX_RESET_META.test(up)) {
      esperarMetadataRestante = 0;
    } else if (esperarMetadataRestante > 0) {
      const { limpa: limpaMeta } = limparLinhaDeRuido(raw);
      const tokensMeta = extrairCandidatosLinha(limpaMeta, faixa.min, faixa.max, []);
      const temDataOuHora =
        REGEX_DATA.test(raw) ||
        REGEX_DATA_OCR.test(raw) ||
        REGEX_HORA.test(raw) ||
        REGEX_HORA_OCR.test(raw);
      REGEX_DATA.lastIndex = 0;
      REGEX_DATA_OCR.lastIndex = 0;
      REGEX_HORA.lastIndex = 0;
      REGEX_HORA_OCR.lastIndex = 0;
      const temConcursoSplit = /\b\d{3,5}\b/.test(raw) || /^\s*\d{2}\s+\d{2}\s*$/.test(raw);
      const pareceLinhaDeJogo = tokensMeta.length >= Math.min(4, faixa.minAposta);
      if (!pareceLinhaDeJogo && (temDataOuHora || temConcursoSplit || /\b(?:N[AD]O\s+)?APURAD|ONCURSO\b/.test(up) || !limpaMeta)) {
        esperarMetadataRestante--;
        linhasIgnoradas++;
        continue;
      }
      esperarMetadataRestante = 0;
    }

    if (RX_CAB_META_VALOR.test(up) && !/\bNAO\s+APURAD|\bNDO\s+APURAD/.test(up)) {
      esperarMetadataRestante = 2;
    }

    const { limpa, ehCabecalho } = limparLinhaDeRuido(raw);
    if (!limpa) {
      linhasIgnoradas++;
      continue;
    }

    const nums = extrairCandidatosLinha(limpa, faixa.min, faixa.max, numerosIgnorados);
    const unicos = Array.from(new Set(nums));

    // Ignora linhas puramente de cabeçalho a menos que tenham muitos números válidos juntos (ex.: "Bolão: 04 12 23 35 48 59")
    if (ehCabecalho && unicos.length < Math.min(4, faixa.minAposta)) {
      linhasIgnoradas++;
      continue;
    }

    if (unicos.length === 1) {
      // Preserva dezena solta na última linha (ex.: "60" em aposta de 7 dezenas ou "58" em aposta de 13 dezenas)
      // apenas quando a linha é puramente numérica (sem letras/ruídos de cabeçalho)
      const semEspacos = raw.replace(/[\s,;.\-–—•·|()\[\]{}]+/g, '');
      const ehUnicoNumeroPuro = /^\d{1,2}$/.test(semEspacos) && nums.length === 1 && !ehCabecalho;
      if (ehUnicoNumeroPuro) {
        linhasFluxo.push({ texto: raw, nums, unicos, ehUnicoNumeroPuro: true });
      }
      linhasIgnoradas++;
      continue;
    }

    if (unicos.length < 2) {
      linhasIgnoradas++;
      continue;
    }

    const item: LinhaCandidata = { texto: raw, nums, unicos };
    linhasCandidatas.push(item);
    linhasFluxo.push(item);
  }

  const isEstritamenteCrescente = (arr: number[]): boolean => {
    for (let i = 1; i < arr.length; i++) {
      if (arr[i] <= arr[i - 1]) return false;
    }
    return true;
  };

  const montarPorLinha = (): JogoDetectado[] => {
    const jogos: JogoDetectado[] = [];
    for (let i = 0; i < linhasCandidatas.length; i++) {
      const lc = linhasCandidatas[i];
      const minimoLinha = Math.min(3, faixa.minAposta);
      if (lc.unicos.length < minimoLinha) continue;
      const dezenas = dedupOrdenar(lc.unicos);
      const { valido, aviso } = construirAviso(dezenas.length, faixa.minAposta, faixa.maxAposta);
      jogos.push({
        id: `ocr_${i}_${dezenas.join('-')}`,
        dezenas,
        linhaOrigem: lc.texto,
        selecionado: valido,
        valido,
        aviso,
      });
    }
    return jogos;
  };

  const montarSequenciaContinua = (): JogoDetectado[] => {
    const fluxo = linhasCandidatas.flatMap(lc => lc.nums);
    if (fluxo.length === 0) return [];

    const jogos: JogoDetectado[] = [];
    let buffer: number[] = [];
    let bufferSet = new Set<number>();

    const fecharBuffer = () => {
      if (buffer.length === 0) return;
      const dezenas = dedupOrdenar(buffer);
      const { valido, aviso } = construirAviso(dezenas.length, faixa.minAposta, faixa.maxAposta);
      if (dezenas.length >= Math.min(3, faixa.minAposta)) {
        jogos.push({
          id: `seq_${jogos.length}_${dezenas.join('-')}`,
          dezenas,
          linhaOrigem: `Bloco #${jogos.length + 1} (${dezenas.length} dez.)`,
          selecionado: valido,
          valido,
          aviso,
        });
      }
      buffer = [];
      bufferSet = new Set<number>();
    };

    for (const num of fluxo) {
      // Evita duplicar dentro do mesmo jogo: se já está no buffer e ele já está quase cheio, fecha o jogo anterior
      if (bufferSet.has(num)) {
        if (buffer.length >= faixa.minAposta) {
          fecharBuffer();
        } else {
          continue;
        }
      }
      buffer.push(num);
      bufferSet.add(num);
      if (buffer.length === tamanhoAlvo) {
        fecharBuffer();
      }
    }
    fecharBuffer();

    return jogos;
  };

  // Parser orientado a seções ("Aposta 1", "Aposta A:", "Jogo 03)", "Meus números")
  // ideal para prints do app Loterias Caixa com múltiplas linhas (ex.: 7, 13 ou 15 dezenas quebradas em 2–3 linhas)
  const montarPorSecoesAposta = (): JogoDetectado[] => {
    const RX_INICIO_APOSTA = /^\s*(aposta|jogo|bilhete)\s*(\d{1,2}|[A-Z])(?=$|[\s:)\-|–—])/i;
    const RX_MEUS_NUMEROS =
      /\b(?:M[EA]US|SEUS)\s+[NM](?:U|I|1|L)[MNR]{1,2}ER[O0C]S?\b|\b(?:DEZENAS|NUMEROS)\s+(?:APOSTAD[AO]S|ESCOLHID[AO]S|JOGAD[AO]S)\b/i;
    const RX_FIM_SECAO =
      /\b(CARRINHO|VALOR|TOTAL|PAGAR|PAGO|TROCO|CPF|CNPJ|AUTENTICACAO|BOLETO|PIX|CODIGO\s+DE\s+BARRAS|RATEIO|APURADO|TRANSACAO)\b/i;

    const temMarcadorSecao = linhasRaw.some(l => {
      const up = semAcentosUpper(l);
      return RX_INICIO_APOSTA.test(l) || RX_MEUS_NUMEROS.test(up);
    });
    if (!temMarcadorSecao) return [];

    interface Secao {
      rotulo?: string;
      nums: number[];
      origens: string[];
    }
    const secoes: Secao[] = [];
    let atual: Secao | null = null;
    let coletando = false;

    const fecharAtual = () => {
      if (atual && atual.nums.length > 0) {
        secoes.push(atual);
      }
      atual = null;
      coletando = false;
    };

    const extrairTokensSecao = (linha: string): number[] => {
      const { limpa } = limparLinhaDeRuido(linha);
      if (!limpa) return [];
      const tokensBrutos = limpa.split(/[\s,;.\-–—•·|/\\()\[\]{}]+/).filter(Boolean);
      const candidatos = tokensBrutos.filter(t => {
        const norm = corrigirGlifosNumericosToken(t);
        // Em linhas isoladas dentro de seção, exige pelo menos 1 dígito real para não virar "01" a partir de "|" ou "A"
        return /^\d+$/.test(norm) && /\d/.test(t);
      });
      if (candidatos.length === 0) return [];
      return extrairCandidatosLinha(candidatos.join(' '), faixa.min, faixa.max, numerosIgnorados);
    };

    for (const raw of linhasRaw) {
      if (isLinhaDivisoriaHorizontal(raw)) {
        if (atual && atual.nums.length > 0) {
          fecharAtual();
        }
        continue;
      }

      const up = semAcentosUpper(raw);

      if (RX_FIM_SECAO.test(up)) {
        fecharAtual();
        continue;
      }

      const mInicio = raw.match(RX_INICIO_APOSTA);
      if (mInicio) {
        // Ignora caso o token único seja uma palavra comum tipo "Aposta A" onde "A" é seta SVG após número —
        // distingue "Aposta 1 A" de "Aposta A: 7 - 23..." pelo separador explícito após o ID
        const prefixo = mInicio[1].charAt(0).toUpperCase() + mInicio[1].slice(1).toLowerCase();
        const idRaw = mInicio[2];
        const idNorm = /^\d+$/.test(idRaw) ? String(parseInt(idRaw, 10)) : idRaw.toUpperCase();
        const resto = raw.slice(mInicio[0].length);

        const ehLetraIsoladaSemSep = /^[A-Z]$/i.test(idRaw) && !/^\s*[:)\-–—]/.test(resto);
        if (!ehLetraIsoladaSemSep) {
          fecharAtual();
          atual = { rotulo: `${prefixo} ${idNorm}`, nums: [], origens: [] };
          coletando = true;

          const temSeparadorInline = /^\s*[:)\-–—]/.test(resto);
          const restoSemSep = resto.replace(/^\s*[:)\-–—|]+\s*/, '').trim();
          if (restoSemSep && (temSeparadorInline || !REGEX_LINHA_LIXO.test(restoSemSep))) {
            const numsInline = extrairTokensSecao(restoSemSep);
            const limiarInline = temSeparadorInline ? 1 : Math.min(3, faixa.minAposta);
            if (numsInline.length >= limiarInline) {
              atual.nums.push(...numsInline);
              atual.origens.push(raw);
            }
          }
          continue;
        }
      }

      if (RX_MEUS_NUMEROS.test(up)) {
        if (atual && atual.nums.length > 0) {
          fecharAtual();
        }
        if (!atual) {
          atual = { nums: [], origens: [] };
        }
        coletando = true;
        continue;
      }

      if (!coletando || !atual) continue;

      // Pula linhas de cabeçalho que possam aparecer antes dos números (inclusive datas/horas danificadas pelo OCR)
      if (
        REGEX_DATA.test(raw) ||
        REGEX_DATA_OCR.test(raw) ||
        REGEX_HORA.test(raw) ||
        REGEX_HORA_OCR.test(raw) ||
        REGEX_MOEDA.test(raw)
      ) {
        REGEX_DATA.lastIndex = 0;
        REGEX_DATA_OCR.lastIndex = 0;
        REGEX_HORA.lastIndex = 0;
        REGEX_HORA_OCR.lastIndex = 0;
        REGEX_MOEDA.lastIndex = 0;
        continue;
      }
      REGEX_DATA.lastIndex = 0;
      REGEX_DATA_OCR.lastIndex = 0;
      REGEX_HORA.lastIndex = 0;
      REGEX_HORA_OCR.lastIndex = 0;
      REGEX_MOEDA.lastIndex = 0;

      if (REGEX_LINHA_LIXO.test(raw)) continue;

      const nums = extrairTokensSecao(raw);
      if (nums.length > 0) {
        atual.nums.push(...nums);
        atual.origens.push(raw);
      }
    }
    fecharAtual();

    const jogos: JogoDetectado[] = [];
    const minimoSecao = Math.min(3, faixa.minAposta);
    secoes.forEach((sec, idx) => {
      const dezenas = dedupOrdenar(sec.nums);
      if (dezenas.length < minimoSecao) return;
      const { valido, aviso } = construirAviso(dezenas.length, faixa.minAposta, faixa.maxAposta);
      jogos.push({
        id: `sec_${idx}_${dezenas.join('-')}`,
        dezenas,
        linhaOrigem: sec.origens.join(' · '),
        rotuloSugerido: sec.rotulo,
        selecionado: valido,
        valido,
        aviso,
      });
    });

    return jogos;
  };

  const montarBlocoUnico = (): JogoDetectado[] => {
    const semDivisores = linhasFluxo.filter(lc => !lc.ehDivisor);
    const todos = semDivisores.flatMap(lc => lc.nums);
    if (todos.length === 0) return [];
    const dezenas = dedupOrdenar(todos);
    if (dezenas.length < Math.min(3, faixa.minAposta)) return [];
    const { valido, aviso } = construirAviso(dezenas.length, faixa.minAposta, faixa.maxAposta);
    return [
      {
        id: `bloco_0_${dezenas.join('-')}`,
        dezenas,
        linhaOrigem: semDivisores.map(l => l.texto).join(' · '),
        selecionado: valido,
        valido,
        aviso,
      },
    ];
  };

  // Detecta jogos quebrados em múltiplas linhas em ordem crescente mesmo sem cabeçalho
  // (ex.: Mega 7 dez = 6+1, 8 dez = 6+2, 13 dez = 6+6+1, 15 dez = 6+6+3, Lotofácil 15 dez = 5+5+5),
  // separando imediatamente quando há linha divisória horizontal, reinício de ordem (min <= max) ou excesso > maxAposta.
  const montarPorContinuacaoCrescente = (): { jogos: JogoDetectado[]; mesclouLinhas: boolean } => {
    if (linhasFluxo.length === 0) return { jogos: [], mesclouLinhas: false };

    interface Bloco {
      linhas: LinhaCandidata[];
      maxAtual: number;
      totalNums: number;
      delimitadoPorDivisor: boolean;
    }
    const blocos: Bloco[] = [];
    let atual: Bloco | null = null;
    let viuDivisorAnterior = false;

    const fecharBloco = (porDivisor = false) => {
      if (atual && atual.linhas.length > 0) {
        if (porDivisor) atual.delimitadoPorDivisor = true;
        blocos.push(atual);
      }
      atual = null;
    };

    for (const lc of linhasFluxo) {
      if (lc.ehDivisor) {
        fecharBloco(true);
        viuDivisorAnterior = true;
        continue;
      }

      if (lc.ehUnicoNumeroPuro) {
        const val = lc.unicos[0];
        if (
          atual &&
          atual.totalNums >= 2 &&
          atual.totalNums + 1 <= faixa.maxAposta &&
          val > atual.maxAtual &&
          atual.linhas.every(l => isEstritamenteCrescente(l.unicos))
        ) {
          atual.linhas.push(lc);
          atual.maxAtual = val;
          atual.totalNums += 1;
        }
        continue;
      }

      const linhaAsc = isEstritamenteCrescente(lc.unicos);
      const minLinha = linhaAsc ? lc.unicos[0] : Math.min(...lc.unicos);
      const maxLinha = linhaAsc ? lc.unicos[lc.unicos.length - 1] : Math.max(...lc.unicos);

      if (
        atual &&
        atual.linhas.every(l => isEstritamenteCrescente(l.unicos)) &&
        linhaAsc &&
        minLinha > atual.maxAtual &&
        atual.totalNums + lc.unicos.length <= faixa.maxAposta
      ) {
        atual.linhas.push(lc);
        atual.maxAtual = maxLinha;
        atual.totalNums += lc.unicos.length;
      } else {
        fecharBloco(false);
        atual = {
          linhas: [lc],
          maxAtual: maxLinha,
          totalNums: lc.unicos.length,
          delimitadoPorDivisor: viuDivisorAnterior,
        };
      }
      viuDivisorAnterior = false;
    }
    fecharBloco(false);

    const jogos: JogoDetectado[] = [];
    const minimoLinha = Math.min(3, faixa.minAposta);
    let mesclouLinhas = false;

    for (let bIdx = 0; bIdx < blocos.length; bIdx++) {
      const b = blocos[bIdx];
      // Quando NÃO há divisória horizontal delimitando o cartão e todas as linhas já têm >= minAposta
      // (ex.: duas apostas de 6 dez. distintas que coincidiram em ordem crescente), mantém separadas por segurança.
      // Quando HÁ divisória horizontal englobando as linhas sem traço entre elas, confirma que pertencem ao mesmo jogo (ex.: 12 dez. = 6+6).
      const todasLinhasCompletas =
        !b.delimitadoPorDivisor &&
        b.linhas.length > 1 &&
        b.linhas.every(l => l.unicos.length >= faixa.minAposta);

      if (todasLinhasCompletas) {
        for (let lIdx = 0; lIdx < b.linhas.length; lIdx++) {
          const lc = b.linhas[lIdx];
          const dezenas = dedupOrdenar(lc.unicos);
          const { valido, aviso } = construirAviso(dezenas.length, faixa.minAposta, faixa.maxAposta);
          jogos.push({
            id: `cont_${bIdx}_${lIdx}_${dezenas.join('-')}`,
            dezenas,
            linhaOrigem: lc.texto,
            selecionado: valido,
            valido,
            aviso,
          });
        }
      } else {
        if (b.linhas.length > 1) mesclouLinhas = true;
        const dezenas = dedupOrdenar(b.linhas.flatMap(l => l.nums));
        if (dezenas.length < minimoLinha) continue;
        const { valido, aviso } = construirAviso(dezenas.length, faixa.minAposta, faixa.maxAposta);
        jogos.push({
          id: `cont_${bIdx}_${dezenas.join('-')}`,
          dezenas,
          linhaOrigem: b.linhas.map(l => l.texto).join(' · '),
          selecionado: valido,
          valido,
          aviso,
        });
      }
    }

    return { jogos, mesclouLinhas };
  };

  if (modoSolicitado === 'bloco_unico') {
    return {
      jogos: montarBlocoUnico(),
      ...metadadosBase,
      numerosIgnorados,
      linhasIgnoradas,
      modoEfetivo: 'bloco_unico',
    };
  }

  if (modoSolicitado === 'por_linha') {
    return {
      jogos: montarPorLinha(),
      ...metadadosBase,
      numerosIgnorados,
      linhasIgnoradas,
      modoEfetivo: 'por_linha',
    };
  }

  if (modoSolicitado === 'sequencia_continua') {
    return {
      jogos: montarSequenciaContinua(),
      ...metadadosBase,
      numerosIgnorados,
      linhasIgnoradas,
      modoEfetivo: 'sequencia_continua',
    };
  }

  // Modo 'auto': se houver marcadores de seção ("Aposta 1", "Aposta A:", "Meus números"), agrupa respeitando cada seção
  const porSecao = montarPorSecoesAposta();
  if (porSecao.length > 0) {
    return {
      jogos: porSecao,
      ...metadadosBase,
      numerosIgnorados,
      linhasIgnoradas,
      modoEfetivo: 'por_linha',
    };
  }

  // Fallback 'auto': compara continuação crescente (preserva 7, 13, 15... dez.), por linha e sequência fixa
  const porLinha = montarPorLinha();
  const porSequencia = montarSequenciaContinua();
  const porCont = montarPorContinuacaoCrescente();

  const avaliar = (lista: JogoDetectado[], bonusEstrutural = 0) => {
    const validos = lista.filter(j => j.valido);
    const invalidos = lista.length - validos.length;
    const dezValidas = validos.reduce((acc, j) => acc + j.dezenas.length, 0);
    return {
      // Prioriza capturar mais dezenas válidas com menos fragmentos inválidos;
      // se o agrupamento por continuação/divisor não gerar inválidos, ganha prioridade sobre fatiamento simples
      score: dezValidas * 10 - invalidos * 25 + validos.length + (invalidos === 0 ? bonusEstrutural : 0),
      dezValidas,
      validosCount: validos.length,
    };
  };

  const avCont = avaliar(porCont.jogos, porCont.mesclouLinhas ? 5 : 2);
  const avLinha = avaliar(porLinha);
  const avSeq = avaliar(porSequencia);

  if (avCont.validosCount > 0 && avCont.score >= avLinha.score && avCont.score >= avSeq.score) {
    return {
      jogos: porCont.jogos,
      ...metadadosBase,
      numerosIgnorados,
      linhasIgnoradas,
      modoEfetivo: porCont.mesclouLinhas ? 'sequencia_continua' : 'por_linha',
    };
  }

  if (avLinha.validosCount > 0 && avLinha.score >= avSeq.score) {
    return {
      jogos: porLinha,
      ...metadadosBase,
      numerosIgnorados,
      linhasIgnoradas,
      modoEfetivo: 'por_linha',
    };
  }

  if (avSeq.validosCount > avLinha.validosCount) {
    return {
      jogos: porSequencia,
      ...metadadosBase,
      numerosIgnorados,
      linhasIgnoradas,
      modoEfetivo: 'sequencia_continua',
    };
  }

  // Nenhum jogo 100% válido: devolve a opção com mais dezenas aproveitáveis para o usuário ajustar manualmente
  const dezCont = porCont.jogos.reduce((a, j) => a + j.dezenas.length, 0);
  const dezLinha = porLinha.reduce((a, j) => a + j.dezenas.length, 0);
  const dezSeq = porSequencia.reduce((a, j) => a + j.dezenas.length, 0);

  if (dezCont >= dezLinha && dezCont >= dezSeq && porCont.jogos.length > 0) {
    return {
      jogos: porCont.jogos,
      ...metadadosBase,
      numerosIgnorados,
      linhasIgnoradas,
      modoEfetivo: porCont.mesclouLinhas ? 'sequencia_continua' : 'por_linha',
    };
  }

  return {
    jogos: porLinha.length >= porSequencia.length ? porLinha : porSequencia,
    ...metadadosBase,
    numerosIgnorados,
    linhasIgnoradas,
    modoEfetivo: porLinha.length >= porSequencia.length ? 'por_linha' : 'sequencia_continua',
  };
}

/**
 * Valida e atualiza manualmente uma lista de dezenas editadas pelo usuário na tela de revisão.
 */
export function validarJogoEditado(
  dezenas: number[],
  loteria: TipoLoteria
): { dezenas: number[]; valido: boolean; aviso?: string } {
  const faixa = obterFaixaDezenasLoteria(loteria);
  const limpas = dedupOrdenar(dezenas.filter(n => Number.isInteger(n) && n >= faixa.min && n <= faixa.max));
  const { valido, aviso } = construirAviso(limpas.length, faixa.minAposta, faixa.maxAposta);
  return { dezenas: limpas, valido, aviso };
}

/**
 * Formata dezena com zero à esquerda (ex.: 4 -> "04").
 */
export function formatarDezenaBilhete(n: number): string {
  return String(n).padStart(2, '0');
}

export interface ItemResultadoLote {
  id: string;
  nome: string;
  textoBruto: string;
  confiancaMedia: number;
  parse: ResultadoParseBilhete;
  thumbUrl?: string;
}

export interface JogoConsolidadoLote extends JogoDetectado {
  origemImagemId: string;
  origemImagemNome: string;
  origemIndice: number;
  concursoSugerido?: number;
  concursoFinalSugerido?: number;
  dataSorteioSugerida?: string;
  rotuloEspecialSugerido?: string;
  loteriaSugerida?: TipoLoteria;
}

export interface ResultadoConsolidadoLote {
  jogos: JogoConsolidadoLote[];
  concursoSugerido?: number;
  concursoFinalSugerido?: number;
  dataSorteioSugerida?: string;
  datasEmissaoDetectadas: string[];
  especialSugerido?: string;
  loteriaSugerida?: TipoLoteria;
  confiancaMedia: number | null;
  textoBrutoCombinado: string;
  concursosDistintos: number[];
  temConflitoConcursos: boolean;
}

/**
 * Consolida deterministicamente os resultados de 1 ou vários prints/imagens lidos em sequência,
 * preservando IDs únicos, rótulos claros por print e metadados individuais de cada imagem.
 */
export function consolidarResultadosLote(itens: ItemResultadoLote[]): ResultadoConsolidadoLote {
  if (itens.length === 0) {
    return {
      jogos: [],
      datasEmissaoDetectadas: [],
      confiancaMedia: null,
      textoBrutoCombinado: '',
      concursosDistintos: [],
      temConflitoConcursos: false,
    };
  }

  const multiplo = itens.length > 1;
  const jogos: JogoConsolidadoLote[] = [];
  const concursosSet = new Set<number>();
  const datasEmissaoSet = new Set<string>();
  const loteriasSet = new Set<TipoLoteria>();

  let concursoSugerido: number | undefined;
  let concursoFinalSugerido: number | undefined;
  let dataSorteioSugerida: string | undefined;
  let especialSugerido: string | undefined;
  let somaConf = 0;
  let qtdConf = 0;

  itens.forEach((item, idx) => {
    const { parse } = item;
    if (parse.concursoSugerido) {
      concursosSet.add(parse.concursoSugerido);
      if (concursoSugerido === undefined) concursoSugerido = parse.concursoSugerido;
    }
    if (parse.concursoFinalSugerido && concursoFinalSugerido === undefined) {
      concursoFinalSugerido = parse.concursoFinalSugerido;
    }
    if (parse.dataSorteioSugerida && dataSorteioSugerida === undefined) {
      dataSorteioSugerida = parse.dataSorteioSugerida;
    }
    if (parse.dataEmissaoDetectada) {
      datasEmissaoSet.add(parse.dataEmissaoDetectada);
    }
    if (parse.especialSugerido && especialSugerido === undefined) {
      especialSugerido = parse.especialSugerido;
    }
    if (parse.loteriaSugerida) {
      loteriasSet.add(parse.loteriaSugerida);
    }
    if (typeof item.confiancaMedia === 'number' && !Number.isNaN(item.confiancaMedia) && item.textoBruto.trim()) {
      somaConf += item.confiancaMedia;
      qtdConf++;
    }

    parse.jogos.forEach((j, jIdx) => {
      const labelBase =
        j.rotuloSugerido ||
        (parse.especialSugerido && !multiplo
          ? `${parse.especialSugerido} #${jIdx + 1}`
          : `Jogo #${jIdx + 1}`);
      const jaTemOrigem = /^(Print|Área)\s+\d+/i.test(labelBase);
      const rotuloFinal =
        multiplo && !jaTemOrigem
          ? `Print ${idx + 1} · ${labelBase}`
          : j.rotuloSugerido || labelBase;

      jogos.push({
        ...j,
        id: `${item.id}_${j.id}_${jIdx}`,
        rotuloSugerido: rotuloFinal,
        origemImagemId: item.id,
        origemImagemNome: item.nome,
        origemIndice: idx,
        concursoSugerido: parse.concursoSugerido,
        concursoFinalSugerido: parse.concursoFinalSugerido,
        dataSorteioSugerida: parse.dataSorteioSugerida,
        rotuloEspecialSugerido: parse.especialSugerido,
        loteriaSugerida: parse.loteriaSugerida,
      });
    });
  });

  const concursosDistintos = Array.from(concursosSet).sort((a, b) => a - b);
  const textoBrutoCombinado = multiplo
    ? itens
        .map((item, idx) => `--- Print ${idx + 1}: ${item.nome} ---\n${item.textoBruto.trim() || '(nenhum texto lido)'}`)
        .join('\n\n')
    : itens[0].textoBruto;

  return {
    jogos,
    concursoSugerido,
    concursoFinalSugerido,
    dataSorteioSugerida,
    datasEmissaoDetectadas: Array.from(datasEmissaoSet),
    especialSugerido,
    loteriaSugerida: loteriasSet.size === 1 ? Array.from(loteriasSet)[0] : undefined,
    confiancaMedia: qtdConf > 0 ? Math.round(somaConf / qtdConf) : null,
    textoBrutoCombinado,
    concursosDistintos,
    temConflitoConcursos: concursosDistintos.length > 1,
  };
}

