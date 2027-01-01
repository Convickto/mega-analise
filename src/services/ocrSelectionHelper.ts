import {
  ItemResultadoLote,
  JogoDetectado,
  ResultadoParseBilhete,
} from './betImageParser';
import {
  PresetPreprocessamento,
  RegiaoRecorteNormalizada,
} from './imagePreprocessService';

export type CantoRedimensionamento = 'nw' | 'ne' | 'sw' | 'se';

export interface PontoNormalizado {
  x: number;
  y: number;
}

export interface RegiaoSelecaoImagem {
  id: string;
  /** Nome amigável (ex.: "Área 1", "Área 2") */
  rotulo: string;
  /** Indica se o usuário renomeou manualmente o rótulo */
  rotuloPersonalizado?: boolean;
  crop: RegiaoRecorteNormalizada;
  status: 'pendente' | 'lendo' | 'lido' | 'erro';
  /** true quando o recorte foi movido/redimensionado após a última leitura OCR */
  recorteAlterado?: boolean;
  textoBruto?: string;
  confianca?: number;
  presetUsado?: PresetPreprocessamento;
  thumbUrl?: string;
  parse?: ResultadoParseBilhete;
  /** Lista de jogos após o OCR e refinamentos manuais do usuário nesta área */
  jogos: JogoDetectado[];
}

export interface MetadadosImagemRefinamento {
  concursoSugerido?: number;
  concursoFinalSugerido?: number;
  dataSorteioSugerida?: string;
  especialSugerido?: string;
}

export interface ImagemComSelecoes {
  id: string;
  nome: string;
  regioes: RegiaoSelecaoImagem[];
  regiaoAtivaId: string | null;
  /** Confirmação manual obrigatória do usuário para liberar o avanço */
  confirmada: boolean;
  /** Timestamp ISO ou ms da última confirmação */
  confirmadaEm?: number;
  metadados?: MetadadosImagemRefinamento;
}

export const TAMANHO_MINIMO_REGIAO_W = 0.05;
export const TAMANHO_MINIMO_REGIAO_H = 0.035;

export const REGIAO_IMAGEM_INTEIRA: RegiaoRecorteNormalizada = {
  x: 0,
  y: 0,
  w: 1,
  h: 1,
};

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

/**
 * Garante que a região esteja sempre dentro dos limites [0, 1] com dimensões válidas.
 */
export function normalizarRegiao(crop: RegiaoRecorteNormalizada): RegiaoRecorteNormalizada {
  const w = Math.max(TAMANHO_MINIMO_REGIAO_W, Math.min(1, crop.w));
  const h = Math.max(TAMANHO_MINIMO_REGIAO_H, Math.min(1, crop.h));
  const x = Math.max(0, Math.min(1 - w, crop.x));
  const y = Math.max(0, Math.min(1 - h, crop.y));
  return {
    x: Number(x.toFixed(4)),
    y: Number(y.toFixed(4)),
    w: Number(w.toFixed(4)),
    h: Number(h.toFixed(4)),
  };
}

/**
 * Cria uma nova região normalizada a partir do ponto inicial e final de arraste.
 * Retorna null se o arraste foi curto demais (clique acidental).
 */
export function criarRegiaoPorPontos(
  p1: PontoNormalizado,
  p2: PontoNormalizado,
  id: string,
  rotulo: string
): RegiaoSelecaoImagem | null {
  const x1 = clamp01(p1.x);
  const y1 = clamp01(p1.y);
  const x2 = clamp01(p2.x);
  const y2 = clamp01(p2.y);

  const w = Math.abs(x2 - x1);
  const h = Math.abs(y2 - y1);
  if (w < TAMANHO_MINIMO_REGIAO_W || h < TAMANHO_MINIMO_REGIAO_H) {
    return null;
  }

  return {
    id,
    rotulo,
    crop: normalizarRegiao({
      x: Math.min(x1, x2),
      y: Math.min(y1, y2),
      w,
      h,
    }),
    status: 'pendente',
    recorteAlterado: false,
    jogos: [],
  };
}

/**
 * Translada uma região mantendo-a inteiramente dentro da imagem.
 */
export function moverRegiao(
  crop: RegiaoRecorteNormalizada,
  dx: number,
  dy: number
): RegiaoRecorteNormalizada {
  return normalizarRegiao({
    x: crop.x + dx,
    y: crop.y + dy,
    w: crop.w,
    h: crop.h,
  });
}

/**
 * Redimensiona uma região a partir de um dos 4 cantos, respeitando limites da imagem
 * e tamanho mínimo de leitura.
 */
export function redimensionarRegiao(
  crop: RegiaoRecorteNormalizada,
  canto: CantoRedimensionamento,
  ponto: PontoNormalizado
): RegiaoRecorteNormalizada {
  const px = clamp01(ponto.x);
  const py = clamp01(ponto.y);

  let left = crop.x;
  let right = crop.x + crop.w;
  let top = crop.y;
  let bottom = crop.y + crop.h;

  if (canto === 'nw' || canto === 'sw') {
    left = Math.min(px, right - TAMANHO_MINIMO_REGIAO_W);
  } else {
    right = Math.max(px, left + TAMANHO_MINIMO_REGIAO_W);
  }

  if (canto === 'nw' || canto === 'ne') {
    top = Math.min(py, bottom - TAMANHO_MINIMO_REGIAO_H);
  } else {
    bottom = Math.max(py, top + TAMANHO_MINIMO_REGIAO_H);
  }

  return normalizarRegiao({
    x: left,
    y: top,
    w: right - left,
    h: bottom - top,
  });
}

/**
 * Retorna a região mais acima (última desenhada) que contém o ponto informado.
 */
export function encontrarRegiaoNoPonto(
  regioes: RegiaoSelecaoImagem[],
  ponto: PontoNormalizado
): RegiaoSelecaoImagem | null {
  for (let i = regioes.length - 1; i >= 0; i--) {
    const r = regioes[i];
    const { x, y, w, h } = r.crop;
    if (ponto.x >= x && ponto.x <= x + w && ponto.y >= y && ponto.y <= y + h) {
      return r;
    }
  }
  return null;
}

/**
 * Mantém numeração sequencial amigável ("Área 1", "Área 2"...) nas regiões não renomeadas.
 */
export function reordenarRotulosRegioes(
  regioes: RegiaoSelecaoImagem[]
): RegiaoSelecaoImagem[] {
  return regioes.map((r, idx) =>
    r.rotuloPersonalizado ? r : { ...r, rotulo: `Área ${idx + 1}` }
  );
}

/**
 * Verifica se duas regiões são praticamente idênticas (útil para evitar marcar alteração falsa no clique simples).
 */
export function regioesIguais(
  a: RegiaoRecorteNormalizada,
  b: RegiaoRecorteNormalizada,
  tolerancia = 0.002
): boolean {
  return (
    Math.abs(a.x - b.x) <= tolerancia &&
    Math.abs(a.y - b.y) <= tolerancia &&
    Math.abs(a.w - b.w) <= tolerancia &&
    Math.abs(a.h - b.h) <= tolerancia
  );
}

/**
 * Verifica se todas as imagens da fila têm pelo menos 1 área selecionada.
 */
export function todosPrintsTemRegioes(itens: ImagemComSelecoes[]): boolean {
  return itens.length > 0 && itens.every(it => it.regioes.length > 0);
}

/**
 * Conta o status obrigatório de confirmação por imagem.
 */
export function contarResumoConfirmacao(itens: ImagemComSelecoes[]): {
  total: number;
  confirmadas: number;
  pendentes: number;
  podeAvancar: boolean;
} {
  const total = itens.length;
  const confirmadas = itens.filter(it => it.confirmada).length;
  const pendentes = Math.max(0, total - confirmadas);
  return {
    total,
    confirmadas,
    pendentes,
    podeAvancar: total > 0 && confirmadas === total,
  };
}

/**
 * Verifica se o usuário pode confirmar uma imagem específica no refinamento:
 * - precisa ter pelo menos 1 área selecionada
 * - nenhuma área pode estar sendo lida no momento ou aguardando primeira leitura/re-leitura
 */
export function podeConfirmarImagem(imagem: ImagemComSelecoes): {
  pode: boolean;
  motivo?: string;
} {
  if (imagem.regioes.length === 0) {
    return {
      pode: false,
      motivo: 'Selecione pelo menos 1 área com números neste print.',
    };
  }
  const emLeitura = imagem.regioes.some(r => r.status === 'lendo');
  if (emLeitura) {
    return {
      pode: false,
      motivo: 'Aguarde a leitura das áreas terminar.',
    };
  }
  const pendente = imagem.regioes.some(r => r.status === 'pendente');
  if (pendente) {
    return {
      pode: false,
      motivo: 'Leia todas as áreas selecionadas antes de confirmar este print.',
    };
  }
  const alterada = imagem.regioes.some(r => r.recorteAlterado);
  if (alterada) {
    return {
      pode: false,
      motivo: 'Você ajustou o recorte de uma área. Clique em "Re-ler área" antes de confirmar.',
    };
  }
  return { pode: true };
}

/**
 * Após confirmar a imagem atual, encontra a próxima imagem ainda pendente de confirmação.
 */
export function proximoIdNaoConfirmado(
  itens: ImagemComSelecoes[],
  atualId: string
): string | null {
  const idxAtual = itens.findIndex(it => it.id === atualId);
  if (idxAtual === -1) {
    return itens.find(it => !it.confirmada)?.id || null;
  }
  for (let offset = 1; offset <= itens.length; offset++) {
    const candidato = itens[(idxAtual + offset) % itens.length];
    if (!candidato.confirmada) return candidato.id;
  }
  return null;
}

/**
 * Converte todas as imagens e suas regiões já refinadas manualmente em ItemResultadoLote[]
 * preservando exatamente os jogos editados, miniaturas recortadas e metadados de cada print.
 */
export function gerarResultadosLoteDeSelecoes(
  itens: ImagemComSelecoes[]
): ItemResultadoLote[] {
  const saida: ItemResultadoLote[] = [];

  itens.forEach((img, imgIdx) => {
    const prefixoPrint = itens.length > 1 ? `Print ${imgIdx + 1}` : img.nome;
    img.regioes.forEach((reg, regIdx) => {
      const parseBase: ResultadoParseBilhete = reg.parse || {
        jogos: [],
        numerosIgnorados: [],
        linhasIgnoradas: 0,
        modoEfetivo: 'por_linha',
      };
      const rotuloOrigem =
        itens.length > 1
          ? `${prefixoPrint} · ${reg.rotulo}`
          : img.regioes.length > 1
            ? `${reg.rotulo}`
            : prefixoPrint;

      const prefixoRotulo =
        itens.length > 1 ? `Print ${imgIdx + 1} · ${reg.rotulo}` : reg.rotulo;

      const jogosComOrigem: JogoDetectado[] = reg.jogos.map((j, jIdx) => ({
        ...j,
        id: j.id || `${img.id}_${reg.id}_${jIdx}`,
        rotuloSugerido:
          j.rotuloSugerido ||
          (img.regioes.length > 1 || itens.length > 1
            ? `${prefixoRotulo}${reg.jogos.length > 1 ? ` (#${jIdx + 1})` : ''}`
            : undefined),
      }));

      // Propaga metadados manuais definidos para a imagem (sobrepondo apenas se preenchido)
      const meta = img.metadados;
      const concursoSugerido =
        meta?.concursoSugerido ?? parseBase.concursoSugerido;
      const concursoFinalSugerido =
        meta?.concursoFinalSugerido ?? parseBase.concursoFinalSugerido;
      const dataSorteioSugerida =
        meta?.dataSorteioSugerida ?? parseBase.dataSorteioSugerida;
      const especialSugerido =
        meta?.especialSugerido ?? parseBase.especialSugerido;

      saida.push({
        id: `${img.id}__${reg.id}`,
        nome: rotuloOrigem,
        textoBruto: reg.textoBruto || '',
        confiancaMedia: reg.confianca ?? 0,
        thumbUrl: reg.thumbUrl,
        parse: {
          ...parseBase,
          jogos: jogosComOrigem,
          concursoSugerido,
          concursoFinalSugerido,
          dataSorteioSugerida,
          especialSugerido,
          // Se só a região não tem nome único e já vem numerada, mantém metadados
          loteriaSugerida: regIdx === 0 ? parseBase.loteriaSugerida : parseBase.loteriaSugerida,
        },
      });
    });
  });

  return saida;
}

/**
 * Totaliza jogos válidos/selecionados em uma imagem ou em toda a fila.
 */
export function contarJogosDaImagem(imagem: ImagemComSelecoes): {
  total: number;
  validos: number;
  selecionados: number;
} {
  let total = 0;
  let validos = 0;
  let selecionados = 0;
  for (const r of imagem.regioes) {
    for (const j of r.jogos) {
      total++;
      if (j.valido) validos++;
      if (j.valido && j.selecionado) selecionados++;
    }
  }
  return { total, validos, selecionados };
}
