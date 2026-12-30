import React, { useState, useEffect } from 'react';
import { TipoLoteria, Concurso } from '../types/lottery';
import { LOTERIAS_CONFIG } from '../data/lotteryConstants';
import { DbService } from '../services/dbService';
import { LoteriasApiService } from '../services/loteriasApiService';
import { RefreshCw, Download, CheckCircle2, AlertCircle, ExternalLink, Zap, Server, Database, Globe, HardDrive, X, WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

interface ApiSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  loteriaAtual: TipoLoteria;
  onLoteriaChange: (novaLoteria: TipoLoteria) => void;
  onSincronizacaoConcluida: () => void;
}

export const ApiSyncModal: React.FC<ApiSyncModalProps> = ({
  isOpen,
  onClose,
  loteriaAtual,
  onLoteriaChange,
  onSincronizacaoConcluida
}) => {
  const [carregando, setCarregando] = useState(false);
  const [carregandoCompleta, setCarregandoCompleta] = useState(false);
  const [carregandoTudo, setCarregandoTudo] = useState(false);
  const [progressoMsg, setProgressoMsg] = useState('');
  const [progressoPct, setProgressoPct] = useState<number | undefined>(undefined);
  const [ultimoRemoto, setUltimoRemoto] = useState<Concurso | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [sucesso, setSucesso] = useState<string | null>(null);

  const isOnline = useOnlineStatus();
  const configLoteria = LOTERIAS_CONFIG[loteriaAtual];
  const concursosLocais = DbService.getConcursos(loteriaAtual);
  const ultimoLocal = concursosLocais[0];
  const isProcessando = carregando || carregandoCompleta || carregandoTudo;

  // Fechar com ESC quando não estiver processando
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isProcessando) onClose();
    };
    if (isOpen) window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isProcessando, onClose]);

  // Verificar status remoto ao abrir ou trocar modalidade
  useEffect(() => {
    if (!isOpen) return;
    setErro(null);
    setSucesso(null);
    setUltimoRemoto(null);

    if (!isOnline) {
      return;
    }

    let cancelado = false;
    const checarStatusRemoto = async () => {
      try {
        const remoto = await LoteriasApiService.obterUltimoConcurso(loteriaAtual);
        if (!cancelado) {
          setUltimoRemoto(remoto);
        }
      } catch (err: any) {
        if (!cancelado) {
          setErro('Não foi possível consultar o concurso mais recente da API no momento.');
        }
      }
    };

    checarStatusRemoto();
    return () => { cancelado = true; };
  }, [isOpen, loteriaAtual, isOnline]);

  if (!isOpen) return null;

  const handleSincronizarUltimo = async () => {
    if (!isOnline) {
      setErro('Você está offline no momento. Conecte-se à internet para sincronizar com a API.');
      return;
    }
    setCarregando(true);
    setErro(null);
    setSucesso(null);
    try {
      const res = await DbService.sincronizarUltimoViaApi(loteriaAtual);
      setSucesso(
        res.novo
          ? `Novo concurso #${res.concurso.numero} importado com sucesso da API!`
          : `Concurso mais recente #${res.concurso.numero} já estava atualizado na base local.`
      );
      setUltimoRemoto(res.concurso);
      onSincronizacaoConcluida();
    } catch (err: any) {
      setErro(`Erro na sincronização: ${err.message || 'Falha na conexão.'}`);
    } finally {
      setCarregando(false);
    }
  };

  const handleBaixarBaseCompleta = async () => {
    if (!isOnline) {
      setErro('Você está offline no momento. Conecte-se à internet para baixar da API.');
      return;
    }
    setCarregandoCompleta(true);
    setErro(null);
    setSucesso(null);
    setProgressoMsg('Iniciando conexão com a API...');
    setProgressoPct(5);

    try {
      const res = await DbService.sincronizarBaseCompletaViaApi(loteriaAtual, (msg, pct) => {
        setProgressoMsg(msg);
        setProgressoPct(pct);
      });
      setSucesso(`Histórico integral carregado! Total de ${res.total.toLocaleString('pt-BR')} concursos salvos no IndexedDB.`);
      onSincronizacaoConcluida();
    } catch (err: any) {
      setErro(`Erro ao baixar histórico completo: ${err.message || 'Falha no download.'}`);
    } finally {
      setCarregandoCompleta(false);
      setProgressoPct(undefined);
    }
  };

  const handleBaixarTodasLoterias = async () => {
    if (!isOnline) {
      setErro('Você está offline no momento. Conecte-se à internet para sincronizar.');
      return;
    }
    setCarregandoTudo(true);
    setErro(null);
    setSucesso(null);
    setProgressoMsg('Iniciando sincronização massiva de todas as loterias...');
    setProgressoPct(2);

    try {
      const totais = await DbService.sincronizarTodasLoteriasViaApi((lot, msg, pct) => {
        setProgressoMsg(msg);
        setProgressoPct(pct);
      });

      const totalGeral = Object.values(totais).reduce((acc, curr) => acc + curr, 0);
      setSucesso(`Todas as loterias foram sincronizadas! Total de ${totalGeral.toLocaleString('pt-BR')} concursos gravados no IndexedDB.`);
      onSincronizacaoConcluida();
    } catch (err: any) {
      setErro(`Erro na sincronização geral: ${err.message || 'Falha na conexão.'}`);
    } finally {
      setCarregandoTudo(false);
      setProgressoPct(undefined);
    }
  };

  const haNovoConcurso = ultimoRemoto && ultimoLocal && ultimoRemoto.numero > ultimoLocal.numero;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[92vh] overflow-y-auto animate-dialog">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-slate-900 text-white flex items-center justify-center font-bold">
              <Server className="w-4 h-4 text-emerald-400" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 tracking-tight">
                Sincronização de Dados via API Oficial
              </h3>
              <span className="text-[11px] text-slate-500 font-mono">
                API guto-alves/loterias-api · CAIXA Oficial
              </span>
            </div>
          </div>
          <button
            disabled={isProcessando}
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors disabled:opacity-30"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Badge Informativo IndexedDB */}
        <div className="flex items-center justify-between bg-slate-50 rounded-xl px-3.5 py-2 text-[11px] text-slate-600 border border-slate-200/80">
          <span className="flex items-center gap-2 font-medium">
            <HardDrive className="w-3.5 h-3.5 text-emerald-700" />
            <span>Armazenamento local persistente: <strong>IndexedDB</strong></span>
          </span>
          <span className="font-mono text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200/80 font-semibold">
            Capacidade Ilimitada
          </span>
        </div>

        {/* Alerta de Modo Offline */}
        {!isOnline && (
          <div className="bg-amber-50 border border-amber-300 rounded-xl p-3.5 flex items-start gap-3 text-xs">
            <WifiOff className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-amber-900">Dispositivo em Modo Offline</p>
              <p className="text-amber-800 text-[11px] mt-0.5 leading-relaxed">
                A sincronização remota via API da CAIXA requer conexão à internet. Todas as outras ferramentas analíticas e matemáticas continuam funcionando normalmente com a base de dados salva de maneira persistente no seu navegador (inclusive os últimos 10% dos resultados).
              </p>
            </div>
          </div>
        )}

        {/* Seletor de Loteria para Sincronização */}
        <div>
          <label className="text-xs font-semibold text-slate-700 block mb-1.5">
            Modalidade Ativa para Sincronização:
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-xs font-medium">
            {(Object.keys(LOTERIAS_CONFIG) as TipoLoteria[]).map(tipo => {
              const cfg = LOTERIAS_CONFIG[tipo];
              const ativo = tipo === loteriaAtual;
              return (
                <button
                  key={tipo}
                  type="button"
                  disabled={isProcessando}
                  onClick={() => onLoteriaChange(tipo)}
                  className={`py-2 px-1.5 rounded-xl border text-center transition-all tap-press disabled:opacity-50 ${
                    ativo
                      ? 'bg-slate-900 text-white border-slate-900 shadow-xs font-bold'
                      : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200/80'
                  }`}
                >
                  <div className="flex items-center justify-center gap-1">
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: cfg.corTema.primaryHex }}
                    />
                    <span className="truncate">{cfg.nome}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Status Comparativo: Local vs Remoto */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          {/* Base Local */}
          <div className="bg-slate-50/80 p-3.5 rounded-xl border border-slate-200/80 space-y-1">
            <div className="flex items-center justify-between text-slate-500">
              <span className="flex items-center gap-1 font-semibold text-slate-700">
                <Database className="w-3.5 h-3.5 text-slate-500" /> Base Local ({configLoteria.nome})
              </span>
              <span className="font-mono text-[11px] font-bold text-slate-900 tabular-nums">
                {concursosLocais.length.toLocaleString('pt-BR')}
              </span>
            </div>
            {ultimoLocal ? (
              <div className="pt-1">
                <span className="text-base font-bold text-slate-900 font-mono block">
                  Concurso #{ultimoLocal.numero}
                </span>
                <span className="text-[11px] text-slate-500 font-mono">
                  Data: {ultimoLocal.data}
                </span>
              </div>
            ) : (
              <span className="text-slate-400 italic block pt-1">Nenhum concurso armazenado</span>
            )}
          </div>

          {/* Servidor Remoto da API */}
          <div className={`${isOnline ? 'bg-emerald-50/70 border-emerald-200' : 'bg-slate-100 border-slate-200'} p-3.5 rounded-xl border space-y-1`}>
            <div className={`flex items-center justify-between ${isOnline ? 'text-emerald-900' : 'text-slate-600'}`}>
              <span className="flex items-center gap-1 font-semibold">
                <Zap className={`w-3.5 h-3.5 ${isOnline ? 'text-emerald-700' : 'text-slate-500'}`} /> API Remota (CAIXA)
              </span>
              <span className={`font-mono text-[11px] font-semibold ${isOnline ? 'text-emerald-800' : 'text-amber-700'}`}>
                {isOnline ? 'Online' : 'Offline'}
              </span>
            </div>
            {isOnline ? (
              ultimoRemoto ? (
                <div className="pt-1">
                  <span className="text-base font-bold text-emerald-950 font-mono block">
                    Concurso #{ultimoRemoto.numero}
                  </span>
                  <span className="text-[11px] text-emerald-800 font-mono">
                    Data: {ultimoRemoto.data} {ultimoRemoto.acumulado ? '(Acumulou)' : '(Premiado)'}
                  </span>
                </div>
              ) : (
                <span className="text-slate-400 italic block pt-1">Consultando API...</span>
              )
            ) : (
              <span className="text-slate-500 text-[11px] block pt-1">
                Conexão à internet indisponível no momento
              </span>
            )}
          </div>
        </div>

        {/* Alerta de Novo Concurso Disponível */}
        {haNovoConcurso && (
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-950 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                Novo sorteio <strong>#{ultimoRemoto.numero}</strong> disponível na API!
              </span>
            </div>
            <button
              type="button"
              onClick={handleSincronizarUltimo}
              disabled={isProcessando || !isOnline}
              className="px-3 py-1 bg-amber-700 hover:bg-amber-800 text-white rounded-lg font-semibold text-[11px] shrink-0 disabled:opacity-50 tap-press"
            >
              Baixar Agora
            </button>
          </div>
        )}

        {/* Feedback de Sucesso ou Erro */}
        {sucesso && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-950 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{sucesso}</span>
          </div>
        )}

        {erro && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-950 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-700 shrink-0" />
            <span>{erro}</span>
          </div>
        )}

        {/* Barra de Progresso durante Download */}
        {(carregandoCompleta || carregandoTudo) && (
          <div className="p-4 bg-slate-900 text-white rounded-xl space-y-2 text-xs">
            <div className="flex items-center justify-between font-mono text-[11px]">
              <span className="flex items-center gap-2">
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-emerald-400" />
                <span>{progressoMsg}</span>
              </span>
              {progressoPct !== undefined && (
                <span className="text-emerald-400 font-bold">{progressoPct}%</span>
              )}
            </div>
            <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
              <div
                className="bg-emerald-500 h-full rounded-full transition-all duration-300"
                style={{ width: `${progressoPct || 20}%` }}
              />
            </div>
          </div>
        )}

        {/* Carga Integral da Base */}
        <div className="border border-emerald-200/90 bg-emerald-50/40 rounded-2xl p-4 space-y-3">
          <div className="flex items-start gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-700 text-white shrink-0 mt-0.5">
              <Download className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                Carga Histórica Integral (100% da API CAIXA)
              </h4>
              <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                Importa todos os milhares de concursos oficiais da história da loteria e grava no banco local IndexedDB para análises com tamanho de amostra máximo.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              disabled={isProcessando || !isOnline}
              onClick={handleBaixarBaseCompleta}
              className="py-2.5 px-3 bg-emerald-800 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all tap-press disabled:opacity-50 shadow-xs"
              title={!isOnline ? 'Indisponível em modo offline' : undefined}
            >
              <Download className="w-3.5 h-3.5" />
              <span>Baixar Todos da {configLoteria.nome}</span>
            </button>

            <button
              type="button"
              disabled={isProcessando || !isOnline}
              onClick={handleBaixarTodasLoterias}
              className="py-2.5 px-3 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all tap-press disabled:opacity-50 shadow-xs"
              title={!isOnline ? 'Indisponível em modo offline' : undefined}
            >
              <Globe className="w-3.5 h-3.5 text-emerald-400" />
              <span>Baixar Todas as 8 Loterias</span>
            </button>
          </div>
        </div>

        {/* Ação Rápida: Último Concurso */}
        <div className="pt-1">
          <button
            type="button"
            disabled={isProcessando || !isOnline}
            onClick={handleSincronizarUltimo}
            className="w-full py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all tap-press disabled:opacity-50 border border-slate-200/80"
            title={!isOnline ? 'Indisponível em modo offline' : undefined}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${carregando ? 'animate-spin text-emerald-700' : 'text-slate-600'}`} />
            <span>Atualizar Apenas o Último Concurso ({configLoteria.nome})</span>
          </button>
        </div>

        {/* Rodapé */}
        <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
          <a
            href="https://github.com/guto-alves/loterias-api"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 hover:text-emerald-800 transition-colors"
          >
            <span>GitHub: guto-alves/loterias-api</span>
            <ExternalLink className="w-3 h-3" />
          </a>
          <button
            type="button"
            disabled={isProcessando}
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold tap-press transition-colors disabled:opacity-50"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
