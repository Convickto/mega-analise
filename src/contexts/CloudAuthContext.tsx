import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { User } from 'firebase/auth';
import { UserBetsService } from '../services/userBetsService';
import { calcularDiffApostas, sanitizarDocId } from '../services/cloudBetsHelpers';
import {
  assinarApostasPrivadas,
  entrarComGoogle,
  formatarErroAuthGoogle,
  migrarApostasLocaisParaNuvem,
  observarUsuarioGoogle,
  sairDaContaGoogle,
  sincronizarAlteracoesNuvem,
} from '../services/cloudBetsService';

export interface CloudAuthState {
  authPronto: boolean;
  usuario: User | null;
  modoNuvemAtivo: boolean;
  carregandoAuth: boolean;
  sincronizandoNuvem: boolean;
  migrandoLocais: boolean;
  totalLocaisPendentes: number;
  erroAuth: string | null;
  erroNuvem: string | null;
  entrar: () => Promise<boolean>;
  sair: () => Promise<void>;
  enviarLocaisParaNuvem: () => Promise<number>;
  limparErroAuth: () => void;
}

const CloudAuthContext = createContext<CloudAuthState | null>(null);

export const CloudAuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authPronto, setAuthPronto] = useState(false);
  const [usuario, setUsuario] = useState<User | null>(null);
  const [modoNuvemAtivo, setModoNuvemAtivo] = useState(false);
  const [carregandoAuth, setCarregandoAuth] = useState(false);
  const [sincronizandoNuvem, setSincronizandoNuvem] = useState(false);
  const [migrandoLocais, setMigrandoLocais] = useState(false);
  const [totalLocaisPendentes, setTotalLocaisPendentes] = useState(
    () => UserBetsService.listarApostasLocais().length
  );
  const [erroAuth, setErroAuth] = useState<string | null>(null);
  const [erroNuvem, setErroNuvem] = useState<string | null>(null);
  const activeUidRef = useRef<string | null>(null);

  const atualizarContagemLocais = useCallback(() => {
    setTotalLocaisPendentes(UserBetsService.listarApostasLocais().length);
  }, []);

  useEffect(() => {
    let unsubSnapshot: (() => void) | null = null;
    const unsubBets = UserBetsService.addChangeListener(atualizarContagemLocais);

    const unsubAuth = observarUsuarioGoogle(user => {
      if (unsubSnapshot) {
        unsubSnapshot();
        unsubSnapshot = null;
      }

      if (!user || !user.emailVerified) {
        activeUidRef.current = null;
        UserBetsService.setCloudMutationHandler(null);
        if (UserBetsService.estaEmModoNuvem()) {
          UserBetsService.desativarModoNuvem();
        }
        setUsuario(user && !user.emailVerified ? user : null);
        setModoNuvemAtivo(false);
        setSincronizandoNuvem(false);
        setErroNuvem(null);
        if (user && !user.emailVerified) {
          setErroAuth('Sua conta Google precisa estar com o e-mail verificado para proteger as apostas.');
        }
        setAuthPronto(true);
        atualizarContagemLocais();
        return;
      }

      const uid = user.uid;
      activeUidRef.current = uid;
      setUsuario(user);
      setErroAuth(null);
      setErroNuvem(null);
      setSincronizandoNuvem(true);
      UserBetsService.ativarModoNuvem(uid, []);
      setModoNuvemAtivo(true);
      setAuthPronto(true);
      atualizarContagemLocais();

      UserBetsService.setCloudMutationHandler((mutUid, anteriores, atuais) => {
        if (activeUidRef.current !== mutUid) return;
        const { salvar, removerIds } = calcularDiffApostas(anteriores, atuais, mutUid);
        if (salvar.length === 0 && removerIds.length === 0) return;

        setErroNuvem(null);
        sincronizarAlteracoesNuvem(mutUid, salvar, removerIds).catch(() => {
          setErroNuvem(
            'Não foi possível salvar uma alteração na nuvem. Verifique sua conexão e tente novamente.'
          );
        });
      });

      unsubSnapshot = assinarApostasPrivadas(
        uid,
        apostas => {
          if (activeUidRef.current !== uid) return;
          UserBetsService.sincronizarListaNuvem(uid, apostas);
          setSincronizandoNuvem(false);
          setErroNuvem(null);
        },
        () => {
          if (activeUidRef.current !== uid) return;
          setSincronizandoNuvem(false);
          setErroNuvem(
            'Não foi possível carregar suas apostas da nuvem agora. Verifique sua conexão ou permissões.'
          );
        }
      );
    });

    return () => {
      unsubAuth();
      unsubBets();
      if (unsubSnapshot) unsubSnapshot();
      UserBetsService.setCloudMutationHandler(null);
    };
  }, [atualizarContagemLocais]);

  const entrar = useCallback(async (): Promise<boolean> => {
    setCarregandoAuth(true);
    setErroAuth(null);
    try {
      await entrarComGoogle();
      return true;
    } catch (err) {
      setErroAuth(formatarErroAuthGoogle(err));
      return false;
    } finally {
      setCarregandoAuth(false);
    }
  }, []);

  const sair = useCallback(async (): Promise<void> => {
    setCarregandoAuth(true);
    setErroAuth(null);
    try {
      await sairDaContaGoogle();
    } catch {
      setErroAuth('Não foi possível encerrar a sessão agora.');
    } finally {
      setCarregandoAuth(false);
    }
  }, []);

  const enviarLocaisParaNuvem = useCallback(async (): Promise<number> => {
    if (!usuario || !modoNuvemAtivo) return 0;
    const locais = UserBetsService.listarApostasLocais();
    if (locais.length === 0) return 0;

    setMigrandoLocais(true);
    setErroNuvem(null);
    try {
      const idsNuvem = new Set(UserBetsService.listarApostas().map(a => sanitizarDocId(a.id)));
      const enviadas = await migrarApostasLocaisParaNuvem(usuario.uid, locais, idsNuvem);
      UserBetsService.limparApostasLocais();
      atualizarContagemLocais();
      return enviadas;
    } catch {
      setErroNuvem('Não foi possível enviar os jogos deste aparelho para sua conta. Nenhum jogo foi apagado.');
      return 0;
    } finally {
      setMigrandoLocais(false);
    }
  }, [usuario, modoNuvemAtivo, atualizarContagemLocais]);

  const limparErroAuth = useCallback(() => setErroAuth(null), []);

  return (
    <CloudAuthContext.Provider
      value={{
        authPronto,
        usuario,
        modoNuvemAtivo,
        carregandoAuth,
        sincronizandoNuvem,
        migrandoLocais,
        totalLocaisPendentes,
        erroAuth,
        erroNuvem,
        entrar,
        sair,
        enviarLocaisParaNuvem,
        limparErroAuth,
      }}
    >
      {children}
    </CloudAuthContext.Provider>
  );
};

export function useCloudAuth(): CloudAuthState {
  const ctx = useContext(CloudAuthContext);
  if (!ctx) {
    throw new Error('useCloudAuth precisa estar dentro de CloudAuthProvider.');
  }
  return ctx;
}
