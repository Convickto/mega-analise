import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

// Inicialização segura do app Firebase
export const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

/* CRITICAL: O Firestore é instanciado com o firestoreDatabaseId correspondente ao projeto */
export const db = firebaseConfig.firestoreDatabaseId
  ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
  : getFirestore(app);

export const auth = getAuth(app);

/**
 * Validação de conectividade com o Cloud Firestore
 */
export async function validarConexaoFirestore(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'mural_agradecimentos', 'connection_probe'));
    return true;
  } catch (error: any) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firestore offline ou aguardando conexão com a rede.');
      return false;
    }
    // Qualquer outro retorno (inclusive document não encontrado) indica que o servidor respondeu
    return true;
  }
}
