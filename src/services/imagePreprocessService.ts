export type PresetPreprocessamento =
  | 'auto_claro'
  | 'app_caixa_colorido'
  | 'alto_contraste'
  | 'invertido_escuro'
  | 'original';

export interface InfoFundoImagem {
  r: number;
  g: number;
  b: number;
  lum: number;
  sat: number;
  pct: number;
  /** true quando o fundo dominante é colorido (verde/azul/roxo/laranja) ou escuro */
  isColoridoOuEscuro: boolean;
}

export interface RegiaoRecorteNormalizada {
  /** Posição X entre 0 e 1 */
  x: number;
  /** Posição Y entre 0 e 1 */
  y: number;
  /** Largura entre 0 e 1 */
  w: number;
  /** Altura entre 0 e 1 */
  h: number;
}

/**
 * Detecta deterministicamente a cor de fundo dominante da imagem (por histograma RGB quantizado).
 * Permite identificar na hora prints do app Loterias Caixa (fundo verde, azul, roxo, laranja ou escuro)
 * vs. comprovantes em papel/fundo branco.
 */
export function detectarFundoColorido(rgba: Uint8ClampedArray): InfoFundoImagem {
  const bins = new Uint32Array(4096);
  let total = 0;
  for (let i = 0; i < rgba.length; i += 4 * 7) {
    const k = ((rgba[i] >> 4) << 8) | ((rgba[i + 1] >> 4) << 4) | (rgba[i + 2] >> 4);
    bins[k]++;
    total++;
  }
  let bestK = 4095;
  let bestC = 0;
  for (let k = 0; k < 4096; k++) {
    if (bins[k] > bestC) {
      bestC = bins[k];
      bestK = k;
    }
  }
  const r = ((bestK >> 8) & 15) * 16 + 8;
  const g = ((bestK >> 4) & 15) * 16 + 8;
  const b = (bestK & 15) * 16 + 8;
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  const sat = Math.max(r, g, b) - Math.min(r, g, b);
  return {
    r,
    g,
    b,
    lum,
    sat,
    pct: bestC / Math.max(1, total),
    isColoridoOuEscuro: sat >= 40 || lum < 190,
  };
}

/**
 * Calcula o limiar ótimo global pelo método clássico de Otsu (determinístico, zero IA),
 * ideal para separar dígitos escuros de papel claro ou texto branco de bolinhas escuras.
 */
export function calcularThresholdOtsu(gray: Uint8ClampedArray): number {
  const hist = new Uint32Array(256);
  const total = gray.length;
  if (total === 0) return 128;

  for (let i = 0; i < total; i++) {
    hist[gray[i]]++;
  }

  let somaTotal = 0;
  for (let t = 0; t < 256; t++) {
    somaTotal += t * hist[t];
  }

  let somaFundo = 0;
  let pesoFundo = 0;
  let maxVariancia = -1;
  let threshold = 128;

  for (let t = 0; t < 256; t++) {
    pesoFundo += hist[t];
    if (pesoFundo === 0) continue;

    const pesoFrente = total - pesoFundo;
    if (pesoFrente === 0) break;

    somaFundo += t * hist[t];
    const mediaFundo = somaFundo / pesoFundo;
    const mediaFrente = (somaTotal - somaFundo) / pesoFrente;
    const diff = mediaFundo - mediaFrente;
    const variancia = pesoFundo * pesoFrente * diff * diff;

    if (variancia > maxVariancia) {
      maxVariancia = variancia;
      threshold = t;
    }
  }

  return threshold;
}

/**
 * Calcula luminância média do buffer em escala de cinza (útil para detectar se a imagem é escura/invertida).
 */
export function calcularLuminanciaMedia(rgba: Uint8ClampedArray): number {
  const totalPixels = Math.floor(rgba.length / 4);
  if (totalPixels === 0) return 255;
  let soma = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    soma += 0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2];
  }
  return soma / totalPixels;
}

/**
 * Detecta deterministicamente a posição vertical normalizada (0..1) de linhas horizontais finas
 * que separam jogos (ex.: divisórias brancas no app Loterias Caixa ou traços escuros em recibos),
 * ignorando barras sólidas grossas como "Carrinho de apostas" ou faixas de "Surpresinha".
 */
export function detectarLinhasDivisoriasHorizontais(
  bin: Uint8Array,
  width: number,
  height: number
): number[] {
  if (width < 40 || height < 40) return [];
  const ys: number[] = [];
  const minRun = width * 0.45;
  const gapCheck = Math.max(4, Math.round(height * 0.008));

  for (let y = 0; y < height; y++) {
    let run = 0;
    let maxRun = 0;
    const row = y * width;
    for (let x = 0; x < width; x++) {
      if (bin[row + x] === 1) {
        run++;
        if (run > maxRun) maxRun = run;
      } else {
        run = 0;
      }
    }
    if (maxRun < minRun) continue;

    // Garante que é uma linha FINA (pouca tinta logo acima e logo abaixo, descartando barras sólidas)
    let inkAbove = 0;
    let inkBelow = 0;
    let amostras = 0;
    const yA = y - gapCheck;
    const yB = y + gapCheck;
    for (let x = 0; x < width; x += 2) {
      amostras++;
      if (yA >= 0 && bin[yA * width + x] === 1) inkAbove++;
      if (yB < height && bin[yB * width + x] === 1) inkBelow++;
    }
    if (amostras > 0 && inkAbove < amostras * 0.28 && inkBelow < amostras * 0.28) {
      const yNorm = y / height;
      if (ys.length === 0 || yNorm - ys[ys.length - 1] > 0.025) {
        ys.push(Number(yNorm.toFixed(4)));
      }
    }
  }
  return ys;
}

/**
 * Remove deterministicamente (zero IA) blocos sólidos grandes (ex.: barra branca de navegação inferior),
 * linhas divisórias horizontais e anéis circulares ocos que envolvem os números no app Loterias Caixa,
 * preservando apenas os dígitos internos nítidos para o OCR.
 */
export function removerAneisEBlocosBinario(
  bin: Uint8Array,
  width: number,
  height: number
): { limpo: Uint8Array; aneisRemovidos: number } {
  const n = width * height;
  const compId = new Int32Array(n);
  const stack = new Int32Array(n);
  const apagar = new Set<number>();
  const candidatosAnel: Array<{
    id: number;
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    bw: number;
    bh: number;
  }> = [];

  let nextId = 1;
  // Permite remover anéis mesmo quando o usuário recorta bem justo em volta de 1 única linha de dezenas
  const maxLadoAnel = Math.min(width, height) * 0.95;

  for (let p = 0; p < n; p++) {
    if (bin[p] !== 1 || compId[p] !== 0) continue;
    const id = nextId++;
    let top = 0;
    stack[top++] = p;
    compId[p] = id;

    let minX = width;
    let maxX = 0;
    let minY = height;
    let maxY = 0;
    let area = 0;

    while (top > 0) {
      const cur = stack[--top];
      const y = (cur / width) | 0;
      const x = cur - y * width;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      area++;

      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= height) continue;
        const row = ny * width;
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = x + dx;
          if (nx < 0 || nx >= width) continue;
          const np = row + nx;
          if (bin[np] === 1 && compId[np] === 0) {
            compId[np] = id;
            stack[top++] = np;
          }
        }
      }
    }

    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    const fill = area / (bw * bh);
    const aspect = bw / bh;

    // 1) Blocos sólidos gigantes (ex.: barra inferior "Carrinho de apostas")
    if (area > n * 0.045 || (bw > width * 0.65 && bh > height * 0.07)) {
      apagar.add(id);
      continue;
    }

    // 2) Linhas divisórias horizontais finas
    if (bw > width * 0.25 && bh <= Math.max(8, height * 0.015) && aspect > 10) {
      apagar.add(id);
      continue;
    }

    // 3) Candidato a borda circular oca envolvendo um par de dígitos
    if (
      bw >= 24 &&
      bh >= 24 &&
      bw <= maxLadoAnel &&
      bh <= maxLadoAnel &&
      aspect >= 0.72 &&
      aspect <= 1.38 &&
      fill <= 0.36
    ) {
      candidatosAnel.push({ id, minX, maxX, minY, maxY, bw, bh });
    }
  }

  let aneisRemovidos = 0;
  for (const c of candidatosAnel) {
    const x0 = Math.floor(c.minX + c.bw * 0.22);
    const x1 = Math.ceil(c.maxX - c.bw * 0.22);
    const y0 = Math.floor(c.minY + c.bh * 0.22);
    const y1 = Math.ceil(c.maxY - c.bh * 0.22);
    let tintaInternaOutra = 0;

    for (let y = y0; y <= y1; y++) {
      const row = y * width;
      for (let x = x0; x <= x1; x++) {
        const cid = compId[row + x];
        if (cid !== 0 && cid !== c.id && !apagar.has(cid)) {
          tintaInternaOutra++;
        }
      }
    }

    // Só remove o anel se houver de fato dígitos internos (não apaga a letra "O" ou o dígito "0")
    if (tintaInternaOutra >= 10) {
      apagar.add(c.id);
      aneisRemovidos++;
    }
  }

  const limpo = new Uint8Array(n);
  for (let p = 0; p < n; p++) {
    limpo[p] = bin[p] === 1 && !apagar.has(compId[p]) ? 1 : 0;
  }
  return { limpo, aneisRemovidos };
}

/**
 * Aplica pipeline determinístico de pré-processamento de imagem em pixels RGBA:
 * - app_caixa_colorido: isola texto branco sobre fundos coloridos/escuros (verde Mega, azul Quina, roxo Lotofácil) e remove anéis circulares
 * - auto_claro: cinza + esticamento de contraste (percentil 2%–98%) + Otsu suave
 * - alto_contraste: binarização preta-e-branca pura por Otsu (ótimo para recibos térmicos)
 * - invertido_escuro: inverte luminância antes do Otsu (ótimo para números brancos em bolinhas cheias ou modo escuro)
 * - original: retorna cópia sem alterações
 */
export function aplicarPreprocessamentoPixels(
  rgba: Uint8ClampedArray,
  preset: PresetPreprocessamento,
  width?: number,
  height?: number
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba.length);
  if (preset === 'original') {
    out.set(rgba);
    return out;
  }

  const totalPixels = Math.floor(rgba.length / 4);

  if (preset === 'app_caixa_colorido') {
    const bg = detectarFundoColorido(rgba);
    const thrLum = Math.max(180, bg.lum + 55);
    const bin = new Uint8Array(totalPixels);

    for (let p = 0, i = 0; p < totalPixels; p++, i += 4) {
      const r = rgba[i];
      const g = rgba[i + 1];
      const b = rgba[i + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      if ((lum >= thrLum && sat <= 105) || (lum >= 225 && sat <= 135)) {
        bin[p] = 1;
      }
    }

    const processado =
      width && height && width * height === totalPixels
        ? removerAneisEBlocosBinario(bin, width, height).limpo
        : bin;

    for (let p = 0, i = 0; p < totalPixels; p++, i += 4) {
      const v = processado[p] === 1 ? 0 : 255;
      out[i] = v;
      out[i + 1] = v;
      out[i + 2] = v;
      out[i + 3] = 255;
    }
    return out;
  }

  const gray = new Uint8ClampedArray(totalPixels);
  const hist = new Uint32Array(256);

  for (let i = 0, p = 0; i < rgba.length; i += 4, p++) {
    const lum = Math.round(0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]);
    gray[p] = lum;
    hist[lum]++;
  }

  // Esticamento de contraste pelos percentis 2% e 98% (ignora pixels extremos de ruído)
  const corteBaixo = Math.floor(totalPixels * 0.02);
  const corteAlto = Math.floor(totalPixels * 0.98);
  let acum = 0;
  let minVal = 0;
  let maxVal = 255;

  for (let i = 0; i < 256; i++) {
    acum += hist[i];
    if (acum >= corteBaixo) {
      minVal = i;
      break;
    }
  }
  acum = 0;
  for (let i = 255; i >= 0; i--) {
    acum += hist[i];
    if (totalPixels - acum <= corteAlto) {
      maxVal = i;
      break;
    }
  }

  const span = Math.max(1, maxVal - minVal);
  const stretched = new Uint8ClampedArray(totalPixels);
  const deveInverter = preset === 'invertido_escuro';

  for (let p = 0; p < totalPixels; p++) {
    const norm = Math.max(0, Math.min(255, Math.round(((gray[p] - minVal) / span) * 255)));
    stretched[p] = deveInverter ? 255 - norm : norm;
  }

  if (preset === 'alto_contraste' || preset === 'invertido_escuro') {
    const thr = calcularThresholdOtsu(stretched);
    for (let p = 0, i = 0; p < totalPixels; p++, i += 4) {
      const bin = stretched[p] > thr ? 255 : 0;
      out[i] = bin;
      out[i + 1] = bin;
      out[i + 2] = bin;
      out[i + 3] = 255;
    }
    return out;
  }

  // 'auto_claro': contraste realçado com leve push no limiar Otsu (mantém bordas anti-aliased de prints)
  const thrAuto = calcularThresholdOtsu(stretched);
  for (let p = 0, i = 0; p < totalPixels; p++, i += 4) {
    const v = stretched[p];
    const ajustado = v > thrAuto + 18 ? 255 : v < thrAuto - 22 ? 0 : v;
    out[i] = ajustado;
    out[i + 1] = ajustado;
    out[i + 2] = ajustado;
    out[i + 3] = 255;
  }
  return out;
}

/**
 * Resolve o preset efetivo no modo automático detectando se o recorte é um print colorido/escuro.
 */
export function resolverPresetEfetivo(
  source: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement,
  crop: RegiaoRecorteNormalizada,
  preset: PresetPreprocessamento
): PresetPreprocessamento {
  if (preset !== 'auto_claro') return preset;

  const srcW =
    source instanceof HTMLVideoElement
      ? source.videoWidth
      : source instanceof HTMLImageElement
        ? source.naturalWidth || source.width
        : source.width;
  const srcH =
    source instanceof HTMLVideoElement
      ? source.videoHeight
      : source instanceof HTMLImageElement
        ? source.naturalHeight || source.height
        : source.height;

  const sx = Math.max(0, Math.round(crop.x * srcW));
  const sy = Math.max(0, Math.round(crop.y * srcH));
  const sw = Math.max(16, Math.min(srcW - sx, Math.round(crop.w * srcW)));
  const sh = Math.max(16, Math.min(srcH - sy, Math.round(crop.h * srcH)));

  const amostraW = Math.min(200, sw);
  const amostraH = Math.min(200, sh);
  const canvas = document.createElement('canvas');
  canvas.width = amostraW;
  canvas.height = amostraH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return 'auto_claro';

  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, amostraW, amostraH);
  const data = ctx.getImageData(0, 0, amostraW, amostraH).data;
  const info = detectarFundoColorido(data);
  return info.isColoridoOuEscuro ? 'app_caixa_colorido' : 'auto_claro';
}

export interface ResultadoPreprocessamentoCanvas {
  canvas: HTMLCanvasElement;
  linhasDivisoriasY: number[];
  pad: number;
  destW: number;
  destH: number;
}

/**
 * Igual a processarRecorteCanvas, mas também retorna as posições verticais normalizadas (0..1)
 * das linhas divisórias horizontais detectadas antes da limpeza, para separar jogos com precisão.
 */
export function processarRecorteCanvasComDivisores(
  source: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement,
  crop: RegiaoRecorteNormalizada,
  preset: PresetPreprocessamento
): ResultadoPreprocessamentoCanvas {
  const srcW =
    source instanceof HTMLVideoElement
      ? source.videoWidth
      : source instanceof HTMLImageElement
        ? source.naturalWidth || source.width
        : source.width;
  const srcH =
    source instanceof HTMLVideoElement
      ? source.videoHeight
      : source instanceof HTMLImageElement
        ? source.naturalHeight || source.height
        : source.height;

  const sx = Math.max(0, Math.round(crop.x * srcW));
  const sy = Math.max(0, Math.round(crop.y * srcH));
  const sw = Math.max(16, Math.min(srcW - sx, Math.round(crop.w * srcW)));
  const sh = Math.max(16, Math.min(srcH - sy, Math.round(crop.h * srcH)));

  // Para prints do app Caixa coloridos, manter resolução nativa evita engrossar anéis antes da remoção
  let scale = 1;
  if (preset === 'app_caixa_colorido') {
    if (sw < 520) scale = Math.min(2, 720 / sw);
    else if (sw > 1400) scale = 1400 / sw;
  } else {
    if (sw < 700) scale = Math.min(3, 950 / sw);
    else if (sw > 1800) scale = 1800 / sw;
  }

  const destW = Math.max(32, Math.round(sw * scale));
  const destH = Math.max(32, Math.round(sh * scale));
  const pad = 20;

  const canvas = document.createElement('canvas');
  canvas.width = destW + pad * 2;
  canvas.height = destH + pad * 2;

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { canvas, linhasDivisoriasY: [], pad, destW, destH };

  // Fundo branco para não colar glifos na borda
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, sx, sy, sw, sh, pad, pad, destW, destH);

  let linhasDivisoriasY: number[] = [];

  if (preset !== 'original') {
    const imgData = ctx.getImageData(pad, pad, destW, destH);

    // Captura linhas divisórias horizontais antes de apagá-las no pré-processamento
    const binMask = new Uint8Array(destW * destH);
    if (preset === 'app_caixa_colorido') {
      const bg = detectarFundoColorido(imgData.data);
      const thrLum = Math.max(180, bg.lum + 55);
      for (let p = 0, i = 0; p < binMask.length; p++, i += 4) {
        const r = imgData.data[i];
        const g = imgData.data[i + 1];
        const b = imgData.data[i + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const sat = Math.max(r, g, b) - Math.min(r, g, b);
        if ((lum >= thrLum && sat <= 105) || (lum >= 225 && sat <= 135)) {
          binMask[p] = 1;
        }
      }
      linhasDivisoriasY = detectarLinhasDivisoriasHorizontais(binMask, destW, destH);
    }

    const processados = aplicarPreprocessamentoPixels(imgData.data, preset, destW, destH);

    if (preset !== 'app_caixa_colorido') {
      // Em recibos claros/alto contraste, linhas divisórias aparecem como traços pretos (v < 120)
      for (let p = 0, i = 0; p < binMask.length; p++, i += 4) {
        if (processados[i] < 120) binMask[p] = 1;
      }
      linhasDivisoriasY = detectarLinhasDivisoriasHorizontais(binMask, destW, destH);
    }

    imgData.data.set(processados);
    ctx.putImageData(imgData, pad, pad);
  }

  return { canvas, linhasDivisoriasY, pad, destW, destH };
}

/**
 * Recorta a região selecionada, faz upscale quando pequena para melhor leitura no Tesseract,
 * aplica o preset de pré-processamento e adiciona borda branca segura (margin padding).
 */
export function processarRecorteCanvas(
  source: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement,
  crop: RegiaoRecorteNormalizada,
  preset: PresetPreprocessamento
): HTMLCanvasElement {
  return processarRecorteCanvasComDivisores(source, crop, preset).canvas;
}

/**
 * Gera thumbnail colorido da região recortada para revisão visual lado a lado.
 */
export function gerarThumbnailRecorte(
  source: HTMLImageElement | HTMLCanvasElement,
  crop: RegiaoRecorteNormalizada,
  maxWidth = 720
): string {
  const srcW =
    source instanceof HTMLImageElement ? source.naturalWidth || source.width : source.width;
  const srcH =
    source instanceof HTMLImageElement ? source.naturalHeight || source.height : source.height;

  const sx = Math.max(0, Math.round(crop.x * srcW));
  const sy = Math.max(0, Math.round(crop.y * srcH));
  const sw = Math.max(16, Math.min(srcW - sx, Math.round(crop.w * srcW)));
  const sh = Math.max(16, Math.min(srcH - sy, Math.round(crop.h * srcH)));

  const scale = sw > maxWidth ? maxWidth / sw : 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(16, Math.round(sw * scale));
  canvas.height = Math.max(16, Math.round(sh * scale));

  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/png');
}
