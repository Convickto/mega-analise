import { jsPDF } from 'jspdf';
import { LOTERIAS_CONFIG } from '../data/lotteryConstants';
import type { ApostaUsuario } from './userBetsService';

export type FormatoPdfApostas = 'mobile_estendido' | 'a4';

export interface OpcoesGeracaoPdf {
  titulo?: string;
  observacao?: string;
  formato: FormatoPdfApostas;
  agruparPorCategoria: boolean;
  incluirResumo: boolean;
  mostrarValor: boolean;
  mostrarStatus: boolean;
  dataReferencia?: Date;
  logoDataUrl?: string;
}

export interface CategoriaResumoAposta {
  chave: string;
  rotulo: string;
  quantidade: number;
  valorTotal: number;
  ids: string[];
}

export interface GrupoApostasPdf {
  chave: string;
  rotulo: string;
  apostas: ApostaUsuario[];
  valorTotal: number;
}

export interface MetricasSelecaoPdf {
  totalJogos: number;
  totalValor: number;
  loteriasDistintas: string[];
  concursosTexto: string;
  totalReais: number;
  totalPremiadas: number;
}

export interface ResultadoGeracaoPdf {
  blob: Blob;
  fileName: string;
  paginas: number;
  larguraMm: number;
  alturaMm: number;
  totalJogos: number;
}

interface LayoutBolas {
  diametro: number;
  gap: number;
  porLinha: number;
  linhas: number[][];
  alturaTotal: number;
}

interface PilulaMeta {
  texto: string;
  corFundo: [number, number, number];
  corBorda: [number, number, number];
  corTexto: [number, number, number];
  larguraMm: number;
}

export const LIMITE_ALTURA_PAGINA_MOBILE_MM = 4500;
export const LARGURA_MOBILE_MM = 108;
export const LARGURA_A4_MM = 210;
export const ALTURA_A4_MM = 297;

/**
 * Normaliza o título de categoria para agrupamento sem diferenciar maiúsculas/espaços extras.
 */
export function normalizarChaveCategoria(nomeRotulo?: string): string {
  const limpo = (nomeRotulo || '').trim().replace(/\s+/g, ' ');
  if (!limpo) return 'sem-categoria';
  return limpo
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function obterRotuloCategoriaExibicao(nomeRotulo?: string): string {
  const limpo = (nomeRotulo || '').trim().replace(/\s+/g, ' ');
  return limpo || 'Sem título';
}

/**
 * Extrai a lista de categorias distintas presentes nas apostas salvas (ex.: "Bolão da família").
 */
export function extrairCategoriasApostas(apostas: ApostaUsuario[]): CategoriaResumoAposta[] {
  const mapa = new Map<string, CategoriaResumoAposta>();

  for (const aposta of apostas) {
    const chave = normalizarChaveCategoria(aposta.nomeRotulo);
    const rotulo = obterRotuloCategoriaExibicao(aposta.nomeRotulo);
    const existente = mapa.get(chave);
    if (existente) {
      existente.quantidade += 1;
      existente.valorTotal += aposta.valorPago || 0;
      existente.ids.push(aposta.id);
    } else {
      mapa.set(chave, {
        chave,
        rotulo,
        quantidade: 1,
        valorTotal: aposta.valorPago || 0,
        ids: [aposta.id],
      });
    }
  }

  return Array.from(mapa.values()).sort((a, b) => {
    if (b.quantidade !== a.quantidade) return b.quantidade - a.quantidade;
    return a.rotulo.localeCompare(b.rotulo, 'pt-BR');
  });
}

/**
 * Agrupa apostas por categoria mantendo a ordem amigável de exibição.
 */
export function agruparApostasPorCategoria(apostas: ApostaUsuario[]): GrupoApostasPdf[] {
  const mapa = new Map<string, GrupoApostasPdf>();

  for (const aposta of apostas) {
    const chave = normalizarChaveCategoria(aposta.nomeRotulo);
    const rotulo = obterRotuloCategoriaExibicao(aposta.nomeRotulo);
    const existente = mapa.get(chave);
    if (existente) {
      existente.apostas.push(aposta);
      existente.valorTotal += aposta.valorPago || 0;
    } else {
      mapa.set(chave, {
        chave,
        rotulo,
        apostas: [aposta],
        valorTotal: aposta.valorPago || 0,
      });
    }
  }

  return Array.from(mapa.values()).sort((a, b) => {
    if (b.apostas.length !== a.apostas.length) return b.apostas.length - a.apostas.length;
    return a.rotulo.localeCompare(b.rotulo, 'pt-BR');
  });
}

/**
 * Calcula os totais e resumos exibidos no cabeçalho do PDF.
 */
export function calcularMetricasSelecao(apostas: ApostaUsuario[]): MetricasSelecaoPdf {
  const loteriaSet = new Set<string>();
  const concursoSet = new Set<string>();
  let totalValor = 0;
  let totalReais = 0;
  let totalPremiadas = 0;

  for (const a of apostas) {
    const cfg = LOTERIAS_CONFIG[a.loteria] || LOTERIAS_CONFIG.megasena;
    loteriaSet.add(cfg.nome);
    totalValor += a.valorPago || 0;
    if (a.efetivamenteJogada) totalReais += 1;
    if (a.statusConferencia?.faixaPremiada) totalPremiadas += 1;
    if (a.concursoAlvo) {
      if (a.concursoFinal && a.concursoFinal > a.concursoAlvo) {
        concursoSet.add(`#${a.concursoAlvo}-${a.concursoFinal}`);
      } else {
        concursoSet.add(`#${a.concursoAlvo}`);
      }
    }
  }

  const concursosArr = Array.from(concursoSet);
  const concursosTexto =
    concursosArr.length === 0
      ? 'A definir'
      : concursosArr.length <= 2
        ? concursosArr.join(', ')
        : `${concursosArr.length} concursos`;

  return {
    totalJogos: apostas.length,
    totalValor,
    loteriasDistintas: Array.from(loteriaSet),
    concursosTexto,
    totalReais,
    totalPremiadas,
  };
}

/**
 * Sugere automaticamente o título do PDF conforme a seleção.
 */
export function sugerirTituloPdf(apostas: ApostaUsuario[]): string {
  const categorias = extrairCategoriasApostas(apostas);
  if (categorias.length === 1 && categorias[0].chave !== 'sem-categoria') {
    return categorias[0].rotulo;
  }
  const loterias = Array.from(
    new Set(apostas.map(a => (LOTERIAS_CONFIG[a.loteria] || LOTERIAS_CONFIG.megasena).nome))
  );
  if (loterias.length === 1) {
    return `Jogos · ${loterias[0]}`;
  }
  return 'Meus Jogos Salvos';
}

/**
 * Gera um nome de arquivo seguro e legível para compartilhar no WhatsApp/celular.
 */
export function gerarNomeArquivoPdf(titulo: string, data = new Date()): string {
  const slug = (titulo || 'meus-jogos')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);

  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, '0');
  const dia = String(data.getDate()).padStart(2, '0');

  return `${slug || 'meus-jogos'}-${ano}-${mes}-${dia}.pdf`;
}

/**
 * Divide dezenas em linhas visualmente equilibradas (ex.: 13 -> 7+6, 15 -> 8+7, 20 -> 10+10).
 */
export function quebrarDezenasEmLinhas(dezenas: number[], maxPorLinha: number): number[][] {
  if (dezenas.length === 0) return [];
  const limite = Math.max(1, maxPorLinha);
  if (dezenas.length <= limite) return [dezenas];

  const qtdLinhas = Math.ceil(dezenas.length / limite);
  const tamanhoEquilibrado = Math.ceil(dezenas.length / qtdLinhas);
  const linhas: number[][] = [];

  for (let i = 0; i < dezenas.length; i += tamanhoEquilibrado) {
    linhas.push(dezenas.slice(i, i + tamanhoEquilibrado));
  }
  return linhas;
}

/**
 * Calcula dimensões das bolinhas de acordo com a quantidade de dezenas e largura útil do card.
 */
export function calcularLayoutBolas(
  dezenas: number[],
  larguraUtilMm: number,
  formato: FormatoPdfApostas
): LayoutBolas {
  const ordenadas = [...dezenas].sort((a, b) => a - b);
  const n = ordenadas.length;

  let diametro = formato === 'a4' ? 9.4 : 9.0;
  let gap = formato === 'a4' ? 2.0 : 1.7;

  if (n >= 16) {
    diametro = formato === 'a4' ? 7.6 : 6.7;
    gap = formato === 'a4' ? 1.6 : 1.25;
  } else if (n >= 9) {
    diametro = formato === 'a4' ? 8.8 : 8.1;
    gap = formato === 'a4' ? 1.8 : 1.5;
  }

  const maxPorLinha = Math.max(1, Math.floor((larguraUtilMm + gap) / (diametro + gap)));
  const linhas = quebrarDezenasEmLinhas(ordenadas, maxPorLinha);
  const alturaTotal =
    linhas.length === 0 ? 0 : linhas.length * diametro + (linhas.length - 1) * (gap + 0.5);

  return {
    diametro,
    gap,
    porLinha: maxPorLinha,
    linhas,
    alturaTotal,
  };
}

/**
 * Remove emojis/símbolos fora da codificação padrão Latin-1 do PDF para evitar caracteres quebrados.
 */
export function sanitizarTextoPdf(texto: string): string {
  return (texto || '')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2022/g, '·')
    .replace(/\u2026/g, '...')
    // Remove caracteres fora de Latin-1 / símbolos não suportados pela fonte Helvetica embutida
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function hexParaRgb(hex: string): [number, number, number] {
  const limpo = (hex || '#047857').replace('#', '');
  const full = limpo.length === 3 ? limpo.split('').map(c => c + c).join('') : limpo;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return [Number.isFinite(r) ? r : 4, Number.isFinite(g) ? g : 120, Number.isFinite(b) ? b : 87];
}

function formatarMoeda(valor: number): string {
  return `R$ ${valor.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatarDataHoraBr(data: Date): string {
  const dia = String(data.getDate()).padStart(2, '0');
  const mes = String(data.getMonth() + 1).padStart(2, '0');
  const ano = data.getFullYear();
  const h = String(data.getHours()).padStart(2, '0');
  const m = String(data.getMinutes()).padStart(2, '0');
  return `${dia}/${mes}/${ano} às ${h}:${m}`;
}

function obterTextoStatusAposta(aposta: ApostaUsuario): { texto: string; premiado: boolean } {
  if (aposta.statusConferencia?.conferido) {
    if (aposta.statusConferencia.faixaPremiada) {
      const premio = aposta.statusConferencia.premioEstimado || 0;
      const sufixo = premio > 0 ? ` (${formatarMoeda(premio)})` : '';
      return {
        texto: sanitizarTextoPdf(`Premiado: ${aposta.statusConferencia.faixaPremiada}${sufixo}`),
        premiado: true,
      };
    }
    const conc = aposta.statusConferencia.concursoNumero
      ? ` · #${aposta.statusConferencia.concursoNumero}`
      : '';
    return {
      texto: `${aposta.statusConferencia.acertos} acerto(s)${conc}`,
      premiado: false,
    };
  }

  if (aposta.concursoAlvo) {
    if (aposta.concursoFinal && aposta.concursoFinal > aposta.concursoAlvo) {
      return {
        texto: `Aguardando #${aposta.concursoAlvo}-${aposta.concursoFinal}`,
        premiado: false,
      };
    }
    return {
      texto: `Aguardando sorteio #${aposta.concursoAlvo}`,
      premiado: false,
    };
  }

  if (aposta.dataSorteioAlvo) {
    return {
      texto: `Aguardando ${aposta.dataSorteioAlvo}`,
      premiado: false,
    };
  }

  return {
    texto: 'Aguardando conferência',
    premiado: false,
  };
}

function construirPilulasMeta(aposta: ApostaUsuario, doc: jsPDF): PilulaMeta[] {
  const itens: PilulaMeta[] = [];
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.2);

  const push = (
    texto: string,
    corFundo: [number, number, number],
    corBorda: [number, number, number],
    corTexto: [number, number, number]
  ) => {
    const limpo = sanitizarTextoPdf(texto);
    if (!limpo) return;
    const larguraMm = doc.getTextWidth(limpo) + 4.2;
    itens.push({ texto: limpo, corFundo, corBorda, corTexto, larguraMm });
  };

  if (aposta.rotuloEspecial) {
    push(aposta.rotuloEspecial, [254, 243, 199], [252, 211, 77], [146, 64, 14]);
  }
  if (aposta.concursoAlvo) {
    const txtConc =
      aposta.concursoFinal && aposta.concursoFinal > aposta.concursoAlvo
        ? `Conc. #${aposta.concursoAlvo}-${aposta.concursoFinal}`
        : `Concurso #${aposta.concursoAlvo}`;
    push(txtConc, [241, 245, 249], [203, 213, 225], [51, 65, 85]);
  }
  if (aposta.dataSorteioAlvo) {
    push(aposta.dataSorteioAlvo, [241, 245, 249], [203, 213, 225], [51, 65, 85]);
  }
  if (aposta.efetivamenteJogada) {
    push('Jogada na lotérica', [209, 250, 229], [110, 231, 183], [6, 95, 70]);
  } else {
    push('Simulada', [248, 250, 252], [203, 213, 225], [100, 116, 139]);
  }

  return itens;
}

function quebrarPilulasEmLinhas(pilulas: PilulaMeta[], larguraUtilMm: number, gap = 1.4): PilulaMeta[][] {
  if (pilulas.length === 0) return [];
  const linhas: PilulaMeta[][] = [];
  let atual: PilulaMeta[] = [];
  let larguraAtual = 0;

  for (const p of pilulas) {
    const soma = atual.length === 0 ? p.larguraMm : larguraAtual + gap + p.larguraMm;
    if (atual.length > 0 && soma > larguraUtilMm) {
      linhas.push(atual);
      atual = [p];
      larguraAtual = p.larguraMm;
    } else {
      atual.push(p);
      larguraAtual = soma;
    }
  }
  if (atual.length > 0) linhas.push(atual);
  return linhas;
}

interface CardMedido {
  aposta: ApostaUsuario;
  indiceGlobal: number;
  mostrarSubtitulo: boolean;
  linhasPilulas: PilulaMeta[][];
  layoutBolas: LayoutBolas;
  temTrevos: boolean;
  temRodape: boolean;
  alturaMm: number;
  status: { texto: string; premiado: boolean };
}

interface BlocoMedido {
  tipo: 'grupo' | 'card';
  alturaMm: number;
  grupo?: GrupoApostasPdf;
  card?: CardMedido;
}

interface DimensoesLayout {
  larguraPagina: number;
  margemX: number;
  larguraConteudo: number;
  padCard: number;
  larguraUtilCard: number;
  alturaHeader: number;
  linhasTitulo: string[];
  linhasObs: string[];
  alturaResumo: number;
  alturaRodapeDoc: number;
  blocos: BlocoMedido[];
  alturaTotalEstimada: number;
}

function medirLayout(
  docMedicao: jsPDF,
  apostas: ApostaUsuario[],
  opcoes: OpcoesGeracaoPdf,
  tituloFinal: string,
  obsFinal: string
): DimensoesLayout {
  const isMobile = opcoes.formato === 'mobile_estendido';
  const larguraPagina = isMobile ? LARGURA_MOBILE_MM : LARGURA_A4_MM;
  const margemX = isMobile ? 5.5 : 12;
  const larguraConteudo = larguraPagina - margemX * 2;
  const padCard = isMobile ? 3.8 : 4.8;
  const larguraUtilCard = larguraPagina - margemX * 2 - padCard * 2;

  docMedicao.setFont('helvetica', 'bold');
  docMedicao.setFontSize(isMobile ? 14.5 : 17);
  const linhasTitulo = docMedicao.splitTextToSize(tituloFinal, larguraConteudo) as string[];

  let linhasObs: string[] = [];
  if (obsFinal) {
    docMedicao.setFont('helvetica', 'normal');
    docMedicao.setFontSize(isMobile ? 7.4 : 8.5);
    linhasObs = docMedicao.splitTextToSize(obsFinal, larguraConteudo) as string[];
  }

  const alturaHeader =
    (isMobile ? 15.5 : 17) +
    linhasTitulo.length * (isMobile ? 5.6 : 6.4) +
    (linhasObs.length > 0 ? 1.8 + linhasObs.length * (isMobile ? 3.3 : 3.8) : 0) +
    5.5;

  const alturaResumo = opcoes.incluirResumo ? (isMobile ? 19.5 : 18.5) : 0;
  const alturaRodapeDoc = isMobile ? 17 : 15;

  const grupos: GrupoApostasPdf[] = opcoes.agruparPorCategoria
    ? agruparApostasPorCategoria(apostas)
    : [{ chave: 'todos', rotulo: '', apostas, valorTotal: 0 }];

  const blocos: BlocoMedido[] = [];
  let indiceGlobal = 1;

  for (const grupo of grupos) {
    if (opcoes.agruparPorCategoria) {
      blocos.push({
        tipo: 'grupo',
        alturaMm: 8.6,
        grupo,
      });
    }

    for (const aposta of grupo.apostas) {
      const pilulas = construirPilulasMeta(aposta, docMedicao);
      const linhasPilulas = quebrarPilulasEmLinhas(pilulas, larguraUtilCard, 1.4);
      const layoutBolas = calcularLayoutBolas(aposta.dezenas, larguraUtilCard, opcoes.formato);
      const temTrevos = Boolean(aposta.trevos && aposta.trevos.length > 0);
      const status = obterTextoStatusAposta(aposta);
      const temRodape = opcoes.mostrarStatus || (opcoes.mostrarValor && (aposta.valorPago || 0) > 0);
      const mostrarSubtitulo = !opcoes.agruparPorCategoria && Boolean((aposta.nomeRotulo || '').trim());

      let h = padCard;
      h += 5.0; // Linha 1: bolinha modalidade + nome + badge de dezenas
      if (mostrarSubtitulo) h += 3.6;
      if (linhasPilulas.length > 0) {
        h += 1.0 + linhasPilulas.length * 4.2 + (linhasPilulas.length - 1) * 1.1;
      }
      h += 2.6 + layoutBolas.alturaTotal;
      if (temTrevos) h += 5.2;
      if (temRodape) h += 6.2;
      h += padCard;

      blocos.push({
        tipo: 'card',
        alturaMm: h,
        card: {
          aposta,
          indiceGlobal: indiceGlobal++,
          mostrarSubtitulo,
          linhasPilulas,
          layoutBolas,
          temTrevos,
          temRodape,
          alturaMm: h,
          status,
        },
      });
    }
  }

  let somaBlocos = 0;
  for (let i = 0; i < blocos.length; i++) {
    somaBlocos += blocos[i].alturaMm;
    const prox = blocos[i + 1];
    if (prox) {
      if (blocos[i].tipo === 'grupo') {
        somaBlocos += 2.2;
      } else if (prox.tipo === 'grupo') {
        somaBlocos += 4.2;
      } else {
        somaBlocos += 2.8;
      }
    }
  }

  const alturaTotalEstimada =
    alturaHeader +
    4.5 +
    (alturaResumo > 0 ? alturaResumo + 4.5 : 0) +
    somaBlocos +
    5.5 +
    alturaRodapeDoc +
    3.5;

  return {
    larguraPagina,
    margemX,
    larguraConteudo,
    padCard,
    larguraUtilCard,
    alturaHeader,
    linhasTitulo,
    linhasObs,
    alturaResumo,
    alturaRodapeDoc,
    blocos,
    alturaTotalEstimada,
  };
}

/**
 * Calcula quantas páginas serão necessárias para um conjunto de apostas e opções (útil para UI e testes).
 */
export function estimarDimensoesPdf(
  apostas: ApostaUsuario[],
  opcoes: OpcoesGeracaoPdf
): { larguraMm: number; alturaMm: number; paginas: number } {
  const tituloFinal = sanitizarTextoPdf(opcoes.titulo?.trim() || sugerirTituloPdf(apostas));
  const obsFinal = sanitizarTextoPdf(opcoes.observacao?.trim() || '');
  const docTemp = new jsPDF({ unit: 'mm', format: [LARGURA_MOBILE_MM, 200] });
  const layout = medirLayout(docTemp, apostas, opcoes, tituloFinal, obsFinal);

  if (opcoes.formato === 'mobile_estendido') {
    if (layout.alturaTotalEstimada <= LIMITE_ALTURA_PAGINA_MOBILE_MM) {
      return {
        larguraMm: layout.larguraPagina,
        alturaMm: Math.ceil(layout.alturaTotalEstimada),
        paginas: 1,
      };
    }
    const paginas = Math.ceil(layout.alturaTotalEstimada / LIMITE_ALTURA_PAGINA_MOBILE_MM);
    return {
      larguraMm: layout.larguraPagina,
      alturaMm: LIMITE_ALTURA_PAGINA_MOBILE_MM,
      paginas,
    };
  }

  const utilPaginaA4 = ALTURA_A4_MM - 12 - layout.alturaRodapeDoc;
  let y = layout.alturaHeader + 4.5 + (layout.alturaResumo > 0 ? layout.alturaResumo + 4.5 : 0);
  let paginas = 1;
  for (let i = 0; i < layout.blocos.length; i++) {
    const b = layout.blocos[i];
    const prox = layout.blocos[i + 1];
    const reservaGrupo = b.tipo === 'grupo' && prox ? 2.2 + prox.alturaMm : 0;
    if (y + b.alturaMm + reservaGrupo > utilPaginaA4 && y > 20) {
      paginas += 1;
      y = 12;
    }
    y += b.alturaMm + (prox?.tipo === 'grupo' ? 4.2 : b.tipo === 'grupo' ? 2.2 : 2.8);
  }
  return {
    larguraMm: LARGURA_A4_MM,
    alturaMm: ALTURA_A4_MM,
    paginas,
  };
}

function desenharHeader(
  doc: jsPDF,
  layout: DimensoesLayout,
  isMobile: boolean,
  dataGeracao: Date,
  logoDataUrl?: string
): void {
  const { larguraPagina, margemX, alturaHeader, linhasTitulo, linhasObs } = layout;

  // Fundo escuro elegante
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(0, 0, larguraPagina, alturaHeader, 'F');

  // Faixa sutil esmeralda na base do cabeçalho
  doc.setFillColor(16, 185, 129); // emerald-500
  doc.rect(0, alturaHeader - 1.3, larguraPagina, 1.3, 'F');

  // Assinatura visual da marca no canto superior direito
  if (logoDataUrl) {
    try {
      const logoSize = isMobile ? 11 : 14;
      doc.addImage(
        logoDataUrl,
        'PNG',
        larguraPagina - margemX - logoSize,
        4.6,
        logoSize,
        logoSize
      );
    } catch {
      // Silencioso caso o ambiente não suporte a imagem
    }
  }

  let y = 7.2;
  // Eyebrow
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(isMobile ? 5.9 : 6.8);
  doc.setTextColor(110, 231, 183); // emerald-300
  doc.text('LOTERIAS ANALYTICS  ·  RELATÓRIO DE JOGOS', margemX, y);

  // Título
  y += isMobile ? 6.8 : 7.8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(isMobile ? 14.5 : 17);
  doc.setTextColor(255, 255, 255);
  for (const linha of linhasTitulo) {
    doc.text(linha, margemX, y);
    y += isMobile ? 5.6 : 6.4;
  }

  // Observação opcional
  if (linhasObs.length > 0) {
    y += 0.2;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(isMobile ? 7.4 : 8.5);
    doc.setTextColor(203, 213, 225); // slate-300
    for (const linha of linhasObs) {
      doc.text(linha, margemX, y);
      y += isMobile ? 3.3 : 3.8;
    }
  }

  // Data de geração
  y += 1.0;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(isMobile ? 5.9 : 6.5);
  doc.setTextColor(148, 163, 184); // slate-400
  doc.text(`Gerado em ${formatarDataHoraBr(dataGeracao)}`, margemX, alturaHeader - 3.6);
}

function desenharResumo(
  doc: jsPDF,
  y: number,
  layout: DimensoesLayout,
  metricas: MetricasSelecaoPdf,
  opcoes: OpcoesGeracaoPdf
): void {
  const { margemX, larguraConteudo, alturaResumo } = layout;

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.roundedRect(margemX, y, larguraConteudo, alturaResumo, 2.4, 2.4, 'FD');

  const colunas = [
    { rotulo: 'JOGOS', valor: `${metricas.totalJogos}` },
    {
      rotulo: 'CONCURSO',
      valor: sanitizarTextoPdf(metricas.concursosTexto),
    },
    opcoes.mostrarValor
      ? { rotulo: 'VALOR TOTAL', valor: formatarMoeda(metricas.totalValor) }
      : {
          rotulo: 'MODALIDADE',
          valor:
            metricas.loteriasDistintas.length === 1
              ? metricas.loteriasDistintas[0]
              : `${metricas.loteriasDistintas.length} tipos`,
        },
  ];

  const colW = larguraConteudo / colunas.length;
  colunas.forEach((col, i) => {
    const cx = margemX + colW * i;
    if (i > 0) {
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.25);
      doc.line(cx, y + 3.4, cx, y + alturaResumo - 3.4);
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.5);
    doc.setTextColor(100, 116, 139);
    doc.text(col.rotulo, cx + colW / 2, y + 6.3, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    const fontSizeValor =
      col.valor.length > 13 ? 7.2 : col.valor.length > 9 ? 8.2 : 9.4;
    doc.setFontSize(fontSizeValor);
    doc.setTextColor(15, 23, 42);
    const exibicao = doc.splitTextToSize(col.valor, colW - 3.0)[0] || col.valor;
    doc.text(exibicao, cx + colW / 2, y + (alturaResumo > 18.8 ? 12.8 : 12.2), { align: 'center' });
  });

  if (metricas.loteriasDistintas.length > 0 && opcoes.mostrarValor) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.5);
    doc.setTextColor(100, 116, 139);
    const linhaLoterias = sanitizarTextoPdf(metricas.loteriasDistintas.join('  ·  '));
    const cortada = doc.splitTextToSize(linhaLoterias, larguraConteudo - 6)[0] || linhaLoterias;
    doc.text(cortada, margemX + larguraConteudo / 2, y + alturaResumo - 2.3, { align: 'center' });
  } else if (!opcoes.mostrarValor && metricas.loteriasDistintas.length > 1) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.5);
    doc.setTextColor(100, 116, 139);
    const linhaLoterias = sanitizarTextoPdf(metricas.loteriasDistintas.join('  ·  '));
    const cortada = doc.splitTextToSize(linhaLoterias, larguraConteudo - 6)[0] || linhaLoterias;
    doc.text(cortada, margemX + larguraConteudo / 2, y + alturaResumo - 2.3, { align: 'center' });
  }
}

function desenharGrupo(
  doc: jsPDF,
  y: number,
  layout: DimensoesLayout,
  grupo: GrupoApostasPdf,
  opcoes: OpcoesGeracaoPdf
): void {
  const { margemX, larguraConteudo } = layout;
  const h = 8.6;

  doc.setFillColor(236, 253, 245); // emerald-50
  doc.setDrawColor(167, 243, 208); // emerald-200
  doc.setLineWidth(0.25);
  doc.roundedRect(margemX, y, larguraConteudo, h, 1.8, 1.8, 'FD');

  // Barra lateral esquerda de destaque
  doc.setFillColor(4, 120, 87); // emerald-700
  doc.roundedRect(margemX, y, 1.4, h, 0.7, 0.7, 'F');

  const direita = opcoes.mostrarValor && grupo.valorTotal > 0
    ? `${grupo.apostas.length} jogo(s)  ·  ${formatarMoeda(grupo.valorTotal)}`
    : `${grupo.apostas.length} jogo(s)`;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.6);
  const wDireita = doc.getTextWidth(direita);
  doc.setTextColor(6, 95, 70);
  doc.text(direita, margemX + larguraConteudo - 3.0, y + 5.3, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.0);
  doc.setTextColor(6, 78, 59);
  const maxWRotulo = Math.max(20, larguraConteudo - wDireita - 9);
  const rotuloSeguro = sanitizarTextoPdf(grupo.rotulo);
  const rotuloLinha = (doc.splitTextToSize(rotuloSeguro, maxWRotulo) as string[])[0] || rotuloSeguro;
  doc.text(rotuloLinha, margemX + 3.4, y + 5.4);
}

function desenharCard(
  doc: jsPDF,
  y: number,
  layout: DimensoesLayout,
  card: CardMedido,
  opcoes: OpcoesGeracaoPdf
): void {
  const { margemX, larguraConteudo, padCard, larguraUtilCard } = layout;
  const { aposta, indiceGlobal, mostrarSubtitulo, linhasPilulas, layoutBolas, temTrevos, temRodape, alturaMm, status } = card;
  const cfg = LOTERIAS_CONFIG[aposta.loteria] || LOTERIAS_CONFIG.megasena;
  const [r, g, b] = hexParaRgb(cfg.corTema.primaryHex);
  const destaquePremiado = opcoes.mostrarStatus && status.premiado;

  // Cartão base
  if (destaquePremiado) {
    doc.setFillColor(240, 253, 244);
    doc.setDrawColor(16, 185, 129);
    doc.setLineWidth(0.45);
  } else {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.28);
  }
  doc.roundedRect(margemX, y, larguraConteudo, alturaMm, 2.5, 2.5, 'FD');

  let cursorY = y + padCard;

  // Linha 1: Indicador de cor + Loteria + badge quantidade de dezenas
  const centroL1 = cursorY + 2.2;
  doc.setFillColor(r, g, b);
  doc.circle(margemX + padCard + 1.4, centroL1, 1.4, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(15, 23, 42);
  const nomeLoteria = sanitizarTextoPdf(cfg.nome);
  doc.text(nomeLoteria, margemX + padCard + 4.1, cursorY + 3.2);

  // Badge à direita: "#01 · 7 dez."
  const badgeTexto = `#${String(indiceGlobal).padStart(2, '0')} · ${aposta.dezenas.length} dez.`;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.2);
  const badgeW = doc.getTextWidth(badgeTexto) + 4.0;
  const badgeX = margemX + larguraConteudo - padCard - badgeW;
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(badgeX, cursorY + 0.2, badgeW, 4.1, 1.1, 1.1, 'F');
  doc.setTextColor(51, 65, 85);
  doc.text(badgeTexto, badgeX + badgeW / 2, cursorY + 2.95, { align: 'center' });

  cursorY += 5.0;

  // Subtítulo quando não agrupado por categoria
  if (mostrarSubtitulo) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(71, 85, 105);
    const sub = sanitizarTextoPdf(aposta.nomeRotulo || '');
    const subCortado = (doc.splitTextToSize(sub, larguraUtilCard) as string[])[0] || sub;
    doc.text(subCortado, margemX + padCard, cursorY + 2.4);
    cursorY += 3.6;
  }

  // Pílulas de metadados (Mega da Virada, Concurso, Data, Real/Simulada)
  if (linhasPilulas.length > 0) {
    cursorY += 1.0;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.2);

    for (let li = 0; li < linhasPilulas.length; li++) {
      let px = margemX + padCard;
      for (const p of linhasPilulas[li]) {
        doc.setFillColor(p.corFundo[0], p.corFundo[1], p.corFundo[2]);
        doc.setDrawColor(p.corBorda[0], p.corBorda[1], p.corBorda[2]);
        doc.setLineWidth(0.2);
        doc.roundedRect(px, cursorY, p.larguraMm, 4.2, 1.1, 1.1, 'FD');
        doc.setTextColor(p.corTexto[0], p.corTexto[1], p.corTexto[2]);
        doc.text(p.texto, px + p.larguraMm / 2, cursorY + 2.85, { align: 'center' });
        px += p.larguraMm + 1.4;
      }
      cursorY += 4.2 + (li < linhasPilulas.length - 1 ? 1.1 : 0);
    }
  }

  // Dezenas (bolinhas vetoriais nítidas)
  cursorY += 2.6;
  const raio = layoutBolas.diametro / 2;
  const fontSizeBola =
    layoutBolas.diametro >= 8.9 ? 8.8 : layoutBolas.diametro >= 7.8 ? 7.9 : 6.7;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(fontSizeBola);

  for (let li = 0; li < layoutBolas.linhas.length; li++) {
    const linha = layoutBolas.linhas[li];
    const larguraLinha =
      linha.length * layoutBolas.diametro + (linha.length - 1) * layoutBolas.gap;
    let bx = margemX + padCard + (larguraUtilCard - larguraLinha) / 2;
    const cy = cursorY + raio;

    for (const num of linha) {
      doc.setFillColor(r, g, b);
      doc.circle(bx + raio, cy, raio, 'F');
      doc.setTextColor(255, 255, 255);
      const numStr = String(num).padStart(2, '0');
      doc.text(numStr, bx + raio, cy + 0.12, { align: 'center', baseline: 'middle' });
      bx += layoutBolas.diametro + layoutBolas.gap;
    }

    cursorY += layoutBolas.diametro + (li < layoutBolas.linhas.length - 1 ? layoutBolas.gap + 0.5 : 0);
  }

  // Trevos (+Milionária)
  if (temTrevos && aposta.trevos) {
    cursorY += 1.4;
    const txtTrevos = `Trevos: ${aposta.trevos.map(t => String(t).padStart(2, '0')).join('  ')}`;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    const wTrevos = doc.getTextWidth(txtTrevos) + 5;
    const xTrevos = margemX + padCard + (larguraUtilCard - wTrevos) / 2;
    doc.setFillColor(236, 253, 245);
    doc.setDrawColor(167, 243, 208);
    doc.setLineWidth(0.2);
    doc.roundedRect(xTrevos, cursorY, wTrevos, 3.8, 1.1, 1.1, 'FD');
    doc.setTextColor(6, 95, 70);
    doc.text(txtTrevos, xTrevos + wTrevos / 2, cursorY + 2.6, { align: 'center' });
    cursorY += 3.8;
  }

  // Rodapé do cartão (status e/ou valor pago)
  if (temRodape) {
    cursorY += 1.8;
    doc.setDrawColor(241, 245, 249);
    doc.setLineWidth(0.25);
    doc.line(margemX + padCard, cursorY, margemX + larguraConteudo - padCard, cursorY);

    const yTexto = cursorY + 3.4;
    if (opcoes.mostrarStatus) {
      doc.setFont('helvetica', status.premiado ? 'bold' : 'normal');
      doc.setFontSize(6.3);
      if (status.premiado) {
        doc.setTextColor(4, 120, 87);
      } else {
        doc.setTextColor(100, 116, 139);
      }
      const statusTexto = sanitizarTextoPdf(status.texto);
      const maxWStatus = opcoes.mostrarValor ? larguraUtilCard - 24 : larguraUtilCard;
      const linhaStatus = (doc.splitTextToSize(statusTexto, maxWStatus) as string[])[0] || statusTexto;
      doc.text(linhaStatus, margemX + padCard, yTexto);
    }

    if (opcoes.mostrarValor && (aposta.valorPago || 0) > 0) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.6);
      doc.setTextColor(30, 41, 59);
      doc.text(
        formatarMoeda(aposta.valorPago || 0),
        margemX + larguraConteudo - padCard,
        yTexto,
        { align: 'right' }
      );
    }
  }
}

function desenharRodapeDoc(
  doc: jsPDF,
  y: number,
  layout: DimensoesLayout,
  totalJogos: number,
  dataGeracao: Date,
  paginaAtual?: number,
  totalPaginas?: number
): void {
  const { margemX, larguraConteudo } = layout;
  const cx = margemX + larguraConteudo / 2;

  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.25);
  doc.line(margemX, y, margemX + larguraConteudo, y);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.2);
  doc.setTextColor(51, 65, 85);
  const sufixoPag =
    paginaAtual && totalPaginas && totalPaginas > 1 ? `  ·  Pág. ${paginaAtual}/${totalPaginas}` : '';
  doc.text(
    `Mega Sena Analytics  ·  ${totalJogos} jogo(s)${sufixoPag}`,
    cx,
    y + 4.4,
    { align: 'center' }
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`Gerado em ${formatarDataHoraBr(dataGeracao)}`, cx, y + 7.7, { align: 'center' });

  doc.setFontSize(5.2);
  doc.setTextColor(148, 163, 184);
  doc.text(
    'Projeto independente · Não filiado à Caixa Econômica Federal.',
    cx,
    y + 10.9,
    { align: 'center' }
  );
}

/**
 * Gera o PDF vetorial (Mobile contínuo sem quebras ou A4 para impressão) das apostas selecionadas.
 */
export function gerarPdfApostas(
  apostas: ApostaUsuario[],
  opcoes: OpcoesGeracaoPdf
): ResultadoGeracaoPdf {
  if (apostas.length === 0) {
    throw new Error('Selecione pelo menos um jogo para gerar o PDF.');
  }

  const dataGeracao = opcoes.dataReferencia || new Date();
  const isMobile = opcoes.formato === 'mobile_estendido';
  const tituloFinal = sanitizarTextoPdf(opcoes.titulo?.trim() || sugerirTituloPdf(apostas));
  const obsFinal = sanitizarTextoPdf(opcoes.observacao?.trim() || '');
  const metricas = calcularMetricasSelecao(apostas);

  // Primeira passada: mede exatamente cada bloco com a instância real de jsPDF
  const docMedicao = new jsPDF({ unit: 'mm', format: [LARGURA_MOBILE_MM, 200] });
  const layout = medirLayout(docMedicao, apostas, opcoes, tituloFinal, obsFinal);

  const fileName = gerarNomeArquivoPdf(tituloFinal, dataGeracao);

  if (isMobile && layout.alturaTotalEstimada <= LIMITE_ALTURA_PAGINA_MOBILE_MM) {
    const alturaFinal = Math.ceil(layout.alturaTotalEstimada);
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: [layout.larguraPagina, alturaFinal],
      compress: true,
    });

    // Fundo da página levemente suave para destacar os cartões brancos
    doc.setFillColor(248, 250, 252);
    doc.rect(0, 0, layout.larguraPagina, alturaFinal, 'F');

    desenharHeader(doc, layout, true, dataGeracao, opcoes.logoDataUrl);
    let y = layout.alturaHeader + 4.5;

    if (opcoes.incluirResumo) {
      desenharResumo(doc, y, layout, metricas, opcoes);
      y += layout.alturaResumo + 4.5;
    }

    for (let i = 0; i < layout.blocos.length; i++) {
      const b = layout.blocos[i];
      if (b.tipo === 'grupo' && b.grupo) {
        desenharGrupo(doc, y, layout, b.grupo, opcoes);
      } else if (b.tipo === 'card' && b.card) {
        desenharCard(doc, y, layout, b.card, opcoes);
      }
      const prox = layout.blocos[i + 1];
      if (prox) {
        y += b.alturaMm + (b.tipo === 'grupo' ? 2.2 : prox.tipo === 'grupo' ? 4.2 : 2.8);
      } else {
        y += b.alturaMm;
      }
    }

    desenharRodapeDoc(doc, y + 5.0, layout, apostas.length, dataGeracao, 1, 1);

    const blob = doc.output('blob');
    return {
      blob,
      fileName,
      paginas: 1,
      larguraMm: layout.larguraPagina,
      alturaMm: alturaFinal,
      totalJogos: apostas.length,
    };
  }

  // Modo A4 (ou Mobile muito longo que excede o limite de 1 página do formato PDF)
  const larguraPg = isMobile ? layout.larguraPagina : LARGURA_A4_MM;
  const alturaPg = isMobile ? LIMITE_ALTURA_PAGINA_MOBILE_MM : ALTURA_A4_MM;
  const margemTopoCont = isMobile ? 6 : 12;
  const limiteInferior = alturaPg - layout.alturaRodapeDoc - 4;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [larguraPg, alturaPg],
    compress: true,
  });

  const pintarFundoPagina = () => {
    doc.setFillColor(248, 250, 252);
    doc.rect(0, 0, larguraPg, alturaPg, 'F');
  };

  pintarFundoPagina();
  desenharHeader(doc, layout, isMobile, dataGeracao, opcoes.logoDataUrl);
  let y = layout.alturaHeader + 4.5;

  if (opcoes.incluirResumo) {
    desenharResumo(doc, y, layout, metricas, opcoes);
    y += layout.alturaResumo + 4.5;
  }

  for (let i = 0; i < layout.blocos.length; i++) {
    const b = layout.blocos[i];
    const prox = layout.blocos[i + 1];
    // Evita deixar cabeçalho de grupo órfão no fim da página
    const alturaMinima = b.tipo === 'grupo' && prox ? b.alturaMm + 2.2 + prox.alturaMm : b.alturaMm;

    if (y + alturaMinima > limiteInferior && y > margemTopoCont + 10) {
      doc.addPage([larguraPg, alturaPg], 'portrait');
      pintarFundoPagina();
      y = margemTopoCont;
    }

    if (b.tipo === 'grupo' && b.grupo) {
      desenharGrupo(doc, y, layout, b.grupo, opcoes);
    } else if (b.tipo === 'card' && b.card) {
      desenharCard(doc, y, layout, b.card, opcoes);
    }

    if (prox) {
      y += b.alturaMm + (b.tipo === 'grupo' ? 2.2 : prox.tipo === 'grupo' ? 4.2 : 2.8);
    }
  }

  const totalPaginas = doc.getNumberOfPages();
  for (let p = 1; p <= totalPaginas; p++) {
    doc.setPage(p);
    desenharRodapeDoc(doc, alturaPg - layout.alturaRodapeDoc, layout, apostas.length, dataGeracao, p, totalPaginas);
  }

  const blob = doc.output('blob');
  return {
    blob,
    fileName,
    paginas: totalPaginas,
    larguraMm: larguraPg,
    alturaMm: alturaPg,
    totalJogos: apostas.length,
  };
}
