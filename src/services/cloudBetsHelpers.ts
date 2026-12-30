import { ApostaUsuario } from './userBetsService';

export const DOC_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

const LOTERIAS_VALIDAS = new Set([
  'megasena',
  'lotofacil',
  'quina',
  'maismilionaria',
  'timemania',
  'diadesorte',
  'lotomania',
  'duplasena',
]);

export function sanitizarDocId(id: string): string {
  const limpo = String(id || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
  if (!limpo || !DOC_ID_REGEX.test(limpo)) {
    return `aposta_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  }
  return limpo;
}

function truncar(val: string, max: number): string {
  return val.trim().slice(0, max);
}

/**
 * Converte uma ApostaUsuario para o formato estrito de firebase-blueprint.json / firestore.rules,
 * removendo valores undefined e garantindo limites de tamanho e tipo antes de gravar.
 */
export function normalizarApostaParaFirestore(
  aposta: ApostaUsuario,
  ownerId: string
): Record<string, unknown> | null {
  if (!aposta || !LOTERIAS_VALIDAS.has(aposta.loteria)) return null;
  if (!Array.isArray(aposta.dezenas) || aposta.dezenas.length < 5 || aposta.dezenas.length > 50) {
    return null;
  }
  const dezenas = aposta.dezenas
    .map(n => Number(n))
    .filter(n => Number.isFinite(n));
  if (dezenas.length < 5 || dezenas.length > 50) return null;

  const id = sanitizarDocId(aposta.id);
  const cleanOwnerId = sanitizarDocId(ownerId);
  const dataCriacao = truncar(aposta.dataCriacao || new Date().toISOString(), 40);

  const docData: Record<string, unknown> = {
    id,
    ownerId: cleanOwnerId,
    loteria: aposta.loteria,
    dezenas,
    dataCriacao,
    efetivamenteJogada: Boolean(aposta.efetivamenteJogada),
  };

  if (Array.isArray(aposta.trevos) && aposta.trevos.length >= 2 && aposta.trevos.length <= 6) {
    const trevos = aposta.trevos.map(n => Number(n)).filter(n => Number.isFinite(n));
    if (trevos.length >= 2 && trevos.length <= 6) {
      docData.trevos = trevos;
    }
  }
  if (typeof aposta.timeCoracao === 'string' && aposta.timeCoracao.trim()) {
    docData.timeCoracao = truncar(aposta.timeCoracao, 80);
  }
  if (typeof aposta.mesSorte === 'string' && aposta.mesSorte.trim()) {
    docData.mesSorte = truncar(aposta.mesSorte, 30);
  }
  if (typeof aposta.concursoAlvo === 'number' && Number.isFinite(aposta.concursoAlvo) && aposta.concursoAlvo >= 1) {
    docData.concursoAlvo = Math.min(999999, Math.round(aposta.concursoAlvo));
  }
  if (typeof aposta.concursoFinal === 'number' && Number.isFinite(aposta.concursoFinal) && aposta.concursoFinal >= 1) {
    docData.concursoFinal = Math.min(999999, Math.round(aposta.concursoFinal));
  }
  if (typeof aposta.dataSorteioAlvo === 'string' && aposta.dataSorteioAlvo.trim()) {
    docData.dataSorteioAlvo = truncar(aposta.dataSorteioAlvo, 20);
  }
  if (typeof aposta.rotuloEspecial === 'string' && aposta.rotuloEspecial.trim()) {
    docData.rotuloEspecial = truncar(aposta.rotuloEspecial, 80);
  }
  if (typeof aposta.valorPago === 'number' && Number.isFinite(aposta.valorPago) && aposta.valorPago >= 0) {
    docData.valorPago = Math.min(1000000, aposta.valorPago);
  }
  if (typeof aposta.nomeRotulo === 'string' && aposta.nomeRotulo.trim()) {
    docData.nomeRotulo = truncar(aposta.nomeRotulo, 120);
  }
  if (aposta.statusConferencia && typeof aposta.statusConferencia.conferido === 'boolean') {
    const sc = aposta.statusConferencia;
    const scLimpo: Record<string, unknown> = {
      conferido: sc.conferido,
      acertos: Math.max(0, Math.min(50, Number(sc.acertos) || 0)),
      premioEstimado: Math.max(0, Math.min(10000000000, Number(sc.premioEstimado) || 0)),
    };
    if (typeof sc.concursoNumero === 'number' && Number.isFinite(sc.concursoNumero) && sc.concursoNumero >= 1) {
      scLimpo.concursoNumero = Math.min(999999, Math.round(sc.concursoNumero));
    }
    if (typeof sc.dataSorteio === 'string' && sc.dataSorteio.trim()) {
      scLimpo.dataSorteio = truncar(sc.dataSorteio, 20);
    }
    if (typeof sc.acertosTrevos === 'number' && Number.isFinite(sc.acertosTrevos)) {
      scLimpo.acertosTrevos = Math.max(0, Math.min(6, sc.acertosTrevos));
    }
    if (typeof sc.faixaPremiada === 'string' && sc.faixaPremiada.trim()) {
      scLimpo.faixaPremiada = truncar(sc.faixaPremiada, 80);
    }
    docData.statusConferencia = scLimpo;
  }

  return docData;
}

function assinaturaCanonica(aposta: ApostaUsuario, ownerId: string): string {
  const norm = normalizarApostaParaFirestore(aposta, ownerId);
  if (!norm) return '';
  const keys = Object.keys(norm).sort();
  const ordenado: Record<string, unknown> = {};
  for (const k of keys) {
    const v = norm[k];
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      const sub = v as Record<string, unknown>;
      const subOrd: Record<string, unknown> = {};
      for (const sk of Object.keys(sub).sort()) {
        subOrd[sk] = sub[sk];
      }
      ordenado[k] = subOrd;
    } else {
      ordenado[k] = v;
    }
  }
  return JSON.stringify(ordenado);
}

export function calcularDiffApostas(
  anteriores: ApostaUsuario[],
  atuais: ApostaUsuario[],
  ownerId: string
): { salvar: ApostaUsuario[]; removerIds: string[] } {
  const mapAnt = new Map<string, string>();
  for (const a of anteriores) {
    mapAnt.set(a.id, assinaturaCanonica(a, ownerId));
  }

  const idsAtuais = new Set<string>();
  const salvar: ApostaUsuario[] = [];
  for (const a of atuais) {
    idsAtuais.add(a.id);
    const sigAtual = assinaturaCanonica(a, ownerId);
    if (!sigAtual) continue;
    const sigAnt = mapAnt.get(a.id);
    if (sigAnt !== sigAtual) {
      salvar.push(a);
    }
  }

  const removerIds: string[] = [];
  for (const id of mapAnt.keys()) {
    if (!idsAtuais.has(id)) {
      removerIds.push(id);
    }
  }

  return { salvar, removerIds };
}
