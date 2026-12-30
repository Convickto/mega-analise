import {
  GoogleAuthProvider,
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db } from './firebaseConfig';
import { handleFirestoreError, OperationType } from './firestoreErrorHandler';
import { ApostaUsuario } from './userBetsService';
import {
  normalizarApostaParaFirestore,
  sanitizarDocId,
} from './cloudBetsHelpers';

const LIMITE_APOSTAS_CONSULTA = 200;
const TAMANHO_LOTE_BATCH = 400;

export function formatarErroAuthGoogle(error: unknown): string {
  const code = (error as { code?: string })?.code || '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Login cancelado antes de concluir.';
  }
  if (code === 'auth/popup-blocked') {
    return 'O navegador bloqueou a janela de login. Libere pop-ups para este site e tente novamente.';
  }
  if (code === 'auth/unauthorized-domain') {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'este domínio';
    return `Domínio não autorizado no Firebase Auth. Adicione "${host}" em Firebase Console → Authentication → Settings → Authorized domains.`;
  }
  if (code === 'auth/network-request-failed') {
    return 'Sem conexão com a internet para entrar com Google.';
  }
  return 'Não foi possível entrar com sua conta Google agora. Tente novamente.';
}

export function observarUsuarioGoogle(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}

export async function entrarComGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  return cred.user;
}

export async function sairDaContaGoogle(): Promise<void> {
  await signOut(auth);
}

function docParaApostaUsuario(raw: Record<string, unknown>): ApostaUsuario | null {
  if (!raw || typeof raw.id !== 'string' || typeof raw.loteria !== 'string' || !Array.isArray(raw.dezenas)) {
    return null;
  }
  return {
    id: raw.id,
    loteria: raw.loteria as ApostaUsuario['loteria'],
    dezenas: raw.dezenas.map(n => Number(n)),
    trevos: Array.isArray(raw.trevos) ? raw.trevos.map(n => Number(n)) : undefined,
    timeCoracao: typeof raw.timeCoracao === 'string' ? raw.timeCoracao : undefined,
    mesSorte: typeof raw.mesSorte === 'string' ? raw.mesSorte : undefined,
    dataCriacao: typeof raw.dataCriacao === 'string' ? raw.dataCriacao : new Date().toISOString(),
    concursoAlvo: typeof raw.concursoAlvo === 'number' ? raw.concursoAlvo : undefined,
    concursoFinal: typeof raw.concursoFinal === 'number' ? raw.concursoFinal : undefined,
    dataSorteioAlvo: typeof raw.dataSorteioAlvo === 'string' ? raw.dataSorteioAlvo : undefined,
    rotuloEspecial: typeof raw.rotuloEspecial === 'string' ? raw.rotuloEspecial : undefined,
    efetivamenteJogada: Boolean(raw.efetivamenteJogada),
    valorPago: typeof raw.valorPago === 'number' ? raw.valorPago : undefined,
    nomeRotulo: typeof raw.nomeRotulo === 'string' ? raw.nomeRotulo : undefined,
    statusConferencia:
      raw.statusConferencia && typeof raw.statusConferencia === 'object'
        ? (raw.statusConferencia as ApostaUsuario['statusConferencia'])
        : undefined,
  };
}

export function assinarApostasPrivadas(
  uid: string,
  onData: (apostas: ApostaUsuario[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = `users/${uid}/apostas`;
  const q = query(
    collection(db, 'users', uid, 'apostas'),
    where('ownerId', '==', uid),
    limit(LIMITE_APOSTAS_CONSULTA)
  );

  return onSnapshot(
    q,
    snapshot => {
      const lista: ApostaUsuario[] = [];
      snapshot.forEach(d => {
        const aposta = docParaApostaUsuario(d.data() as Record<string, unknown>);
        if (aposta) lista.push(aposta);
      });
      lista.sort((a, b) => (b.dataCriacao || '').localeCompare(a.dataCriacao || ''));
      onData(lista);
    },
    error => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        // Já registrado pelo handler estruturado
      }
    }
  );
}

export async function sincronizarAlteracoesNuvem(
  uid: string,
  salvar: ApostaUsuario[],
  removerIds: string[]
): Promise<void> {
  if (salvar.length === 0 && removerIds.length === 0) return;
  const path = `users/${uid}/apostas`;

  type Operacao =
    | { tipo: 'set'; id: string; payload: Record<string, unknown> }
    | { tipo: 'delete'; id: string };

  const ops: Operacao[] = [];
  for (const aposta of salvar) {
    const payload = normalizarApostaParaFirestore(aposta, uid);
    if (!payload) continue;
    ops.push({
      tipo: 'set',
      id: payload.id as string,
      payload: { ...payload, updatedAt: serverTimestamp() },
    });
  }
  for (const id of removerIds) {
    ops.push({ tipo: 'delete', id: sanitizarDocId(id) });
  }

  for (let i = 0; i < ops.length; i += TAMANHO_LOTE_BATCH) {
    const fatia = ops.slice(i, i + TAMANHO_LOTE_BATCH);
    const batch = writeBatch(db);
    for (const op of fatia) {
      const ref = doc(db, 'users', uid, 'apostas', op.id);
      if (op.tipo === 'set') {
        batch.set(ref, op.payload);
      } else {
        batch.delete(ref);
      }
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }
}

export async function migrarApostasLocaisParaNuvem(
  uid: string,
  locais: ApostaUsuario[],
  idsJaNaNuvem: Set<string>
): Promise<number> {
  const pendentes = locais.filter(a => !idsJaNaNuvem.has(sanitizarDocId(a.id)));
  if (pendentes.length === 0) return 0;
  await sincronizarAlteracoesNuvem(uid, pendentes, []);
  return pendentes.length;
}
