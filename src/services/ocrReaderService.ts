import { TipoLoteria } from '../types/lottery';
import {
  PresetPreprocessamento,
  RegiaoRecorteNormalizada,
  processarRecorteCanvasComDivisores,
  resolverPresetEfetivo,
} from './imagePreprocessService';
import {
  LinhaOcrComPosicao,
  ModoAgrupamentoLeitura,
  ResultadoParseBilhete,
  extrairJogosDeTexto,
  injetarDivisoresHorizontais,
} from './betImageParser';

export interface ProgressoOcr {
  etapa: string;
  progresso: number; // 0 a 100
}

export interface ResultadoOcrCompleto {
  textoBruto: string;
  confiancaMedia: number;
  presetUtilizado: PresetPreprocessamento;
  parse: ResultadoParseBilhete;
}

const WHITELIST_COM_CABECALHO =
  '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-.,:/|# \n';
const WHITELIST_SO_DIGITOS = '0123456789-.,:/| \n';

let workerSingleton: any = null;
let psmSingleBlockRef: any = null;
let ultimoModoCabecalho: boolean | null = null;
let callbackProgressoAtivo: ((p: ProgressoOcr) => void) | null = null;

function traduzirStatusTesseract(status: string): string {
  const s = (status || '').toLowerCase();
  if (s.includes('loading tesseract')) return 'Preparando motor de leitura local...';
  if (s.includes('initializing tesseract')) return 'Iniciando leitor no aparelho...';
  if (s.includes('loading language')) return 'Baixando dicionário de leitura (1ª vez)...';
  if (s.includes('initializing api')) return 'Calibrando reconhecimento do bilhete...';
  if (s.includes('recognizing text')) return 'Lendo dados e números da área selecionada...';
  return 'Processando imagem no aparelho...';
}

async function obterWorker(lerCabecalho: boolean, onProgress?: (p: ProgressoOcr) => void) {
  callbackProgressoAtivo = onProgress || null;
  if (workerSingleton) {
    if (ultimoModoCabecalho !== lerCabecalho) {
      await workerSingleton.setParameters({
        tessedit_char_whitelist: lerCabecalho ? WHITELIST_COM_CABECALHO : WHITELIST_SO_DIGITOS,
        tessedit_pageseg_mode: psmSingleBlockRef,
        preserve_interword_spaces: '1',
      });
      ultimoModoCabecalho = lerCabecalho;
    }
    return workerSingleton;
  }

  // Carregamento sob demanda para não aumentar o bundle inicial do app
  const Tesseract = await import('tesseract.js');
  const createWorkerFn = Tesseract.createWorker || (Tesseract.default as any)?.createWorker;
  if (!createWorkerFn) {
    throw new Error('Motor de leitura local indisponível neste navegador.');
  }

  // Usa arquivos hospedados localmente em public/ocr (sem CDN externo, compatível com GitHub Pages/Netlify e offline)
  const basePath = `${window.location.origin}${window.location.pathname.replace(/[^/]*$/, '')}ocr`;
  const worker = await createWorkerFn('eng', 1, {
    workerPath: `${basePath}/worker.min.js`,
    corePath: `${basePath}/tesseract-core-lstm.wasm.js`,
    langPath: `${basePath}/lang`,
    workerBlobURL: false,
    logger: (m: { status?: string; progress?: number }) => {
      if (callbackProgressoAtivo && m) {
        callbackProgressoAtivo({
          etapa: traduzirStatusTesseract(m.status || ''),
          progresso: Math.round((m.progress || 0) * 100),
        });
      }
    },
  });

  // Ajustes finos específicos para bilhetes e bolões digitais (com ou sem leitura de cabeçalho)
  const psmEnum = Tesseract.PSM || (Tesseract.default as any)?.PSM;
  psmSingleBlockRef = psmEnum?.SINGLE_BLOCK;
  await worker.setParameters({
    tessedit_char_whitelist: lerCabecalho ? WHITELIST_COM_CABECALHO : WHITELIST_SO_DIGITOS,
    tessedit_pageseg_mode: psmSingleBlockRef,
    preserve_interword_spaces: '1',
  });

  workerSingleton = worker;
  ultimoModoCabecalho = lerCabecalho;
  return worker;
}

/**
 * Executa OCR 100% local (sem servidor e sem IA) em uma região recortada da imagem.
 * No modo 'auto_claro', detecta automaticamente prints coloridos/escuros (ex.: app Loterias Caixa)
 * e remove os anéis circulares brancos antes da leitura, com fallback automático se necessário.
 */
export async function lerBilhetePorImagem(
  source: HTMLImageElement | HTMLCanvasElement,
  crop: RegiaoRecorteNormalizada,
  opcoes: {
    loteria: TipoLoteria;
    preset: PresetPreprocessamento;
    tamanhoJogo?: number;
    modoAgrupamento?: ModoAgrupamentoLeitura;
    lerCabecalho?: boolean;
  },
  onProgress?: (p: ProgressoOcr) => void
): Promise<ResultadoOcrCompleto> {
  const lerCabecalho = opcoes.lerCabecalho !== false;
  const presetInicial = resolverPresetEfetivo(source, crop, opcoes.preset);
  const worker = await obterWorker(lerCabecalho, onProgress);

  const rodarPassagem = async (presetAlvo: PresetPreprocessamento): Promise<ResultadoOcrCompleto> => {
    const { canvas, linhasDivisoriasY, pad, destH } = processarRecorteCanvasComDivisores(
      source,
      crop,
      presetAlvo
    );
    const { data } = await worker.recognize(canvas, {}, { blocks: true });

    let textoBruto = (data?.text || '').trim();
    if (linhasDivisoriasY.length > 0 && Array.isArray(data?.blocks) && destH > 0) {
      const linhasComY: LinhaOcrComPosicao[] = [];
      for (const blk of data.blocks) {
        for (const par of blk?.paragraphs || []) {
          for (const ln of par?.lines || []) {
            const txt = (ln?.text || '').trim();
            if (!txt || !ln?.bbox) continue;
            const yMid = ((ln.bbox.y0 + ln.bbox.y1) / 2 - pad) / destH;
            linhasComY.push({ text: txt, y: yMid });
          }
        }
      }
      if (linhasComY.length > 0) {
        textoBruto = injetarDivisoresHorizontais(linhasComY, linhasDivisoriasY);
      }
    }

    const confiancaMedia = Math.round(data?.confidence || 0);
    const parse = extrairJogosDeTexto(textoBruto, {
      loteria: opcoes.loteria,
      tamanhoJogo: opcoes.tamanhoJogo,
      modoAgrupamento: opcoes.modoAgrupamento,
    });
    return {
      textoBruto,
      confiancaMedia,
      presetUtilizado: presetAlvo,
      parse,
    };
  };

  const pontuar = (r: ResultadoOcrCompleto) => {
    const validos = r.parse.jogos.filter(j => j.valido);
    const invalidos = r.parse.jogos.length - validos.length;
    const dezValidas = validos.reduce((acc, j) => acc + j.dezenas.length, 0);
    return (
      dezValidas * 20 -
      invalidos * 25 +
      validos.length * 10 +
      (r.parse.concursoSugerido ? 12 : 0) +
      (r.parse.dataSorteioSugerida ? 10 : 0) +
      (r.parse.especialSugerido ? 8 : 0) +
      r.confiancaMedia * 0.1
    );
  };

  try {
    if (opcoes.preset === 'auto_claro' && presetInicial === 'app_caixa_colorido') {
      onProgress?.({ etapa: 'Limpando fundo colorido e bordas dos números...', progresso: 25 });
    }

    let melhor = await rodarPassagem(presetInicial);

    // Se o usuário deixou em Automático e não encontrou nenhum jogo válido, tenta alternativa oposta
    if (opcoes.preset === 'auto_claro' && !melhor.parse.jogos.some(j => j.valido)) {
      const alternativo: PresetPreprocessamento =
        presetInicial === 'app_caixa_colorido' ? 'invertido_escuro' : 'app_caixa_colorido';
      onProgress?.({ etapa: 'Testando ajuste alternativo para melhorar a leitura...', progresso: 60 });
      const resAlt = await rodarPassagem(alternativo);
      if (pontuar(resAlt) > pontuar(melhor)) {
        melhor = resAlt;
      }
    }

    return melhor;
  } finally {
    callbackProgressoAtivo = null;
  }
}

/**
 * Libera recursos de memória do worker caso o usuário feche definitivamente o app.
 */
export async function terminarWorkerOcr(): Promise<void> {
  if (workerSingleton) {
    try {
      await workerSingleton.terminate();
    } catch {
      // Silencioso
    }
    workerSingleton = null;
    ultimoModoCabecalho = null;
  }
}
