import React, { useState, useEffect, useMemo } from 'react';
import { TipoLoteria, Concurso } from '../types/lottery';
import { LOTERIAS_CONFIG } from '../data/lotteryConstants';
import { UserBetsService, ApostaUsuario, obterAcertosDaAposta } from '../services/userBetsService';
import { DbService } from '../services/dbService';
import {
  Bookmark,
  CheckCircle2,
  Trash2,
  Download,
  Upload,
  Plus,
  RefreshCw,
  Award,
  Copy,
  Check,
  ScanLine,
  Calendar,
  Star,
  Clock,
  Pencil,
  X,
  FileText,
  Tag,
  ShieldCheck,
  Lock,
  LogOut,
  CloudUpload
} from 'lucide-react';
import { TicketScannerModal } from './TicketScannerModal';
import { BetsPdfModal } from './BetsPdfModal';
import { BetInlineEditor, DadosApostaEditada } from './BetInlineEditor';
import { extrairCategoriasApostas, normalizarChaveCategoria } from '../services/betsPdfService';
import { useCloudAuth } from '../contexts/CloudAuthContext';

const TITULOS_RAPIDOS = [
  'Bolão da empresa',
  'Bolão da família',
  'Jogo pessoal',
] as const;

interface MyBetsViewProps {
  loteriaAtual: TipoLoteria;
  onLoteriaChange: (loteria: TipoLoteria) => void;
  onNavigateToGenerator?: () => void;
  onNavigateToChecker?: () => void;
}

export const MyBetsView: React.FC<MyBetsViewProps> = ({
  loteriaAtual,
  onLoteriaChange,
  onNavigateToGenerator,
  onNavigateToChecker,
}) => {
  const {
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
  } = useCloudAuth();
  const [apostas, setApostas] = useState<ApostaUsuario[]>(() => UserBetsService.listarApostas());
  const [filtroTipo, setFiltroTipo] = useState<'todas' | 'reais' | 'simuladas'>('todas');
  const [filtroSituacao, setFiltroSituacao] = useState<'todas' | 'aguardando' | 'conferidas' | 'premiadas' | 'especiais'>('todas');
  const [filtroLoteria, setFiltroLoteria] = useState<string>('todas');
  const [filtroCategoria, setFiltroCategoria] = useState<string>('todas');
  const [selecionadosIds, setSelecionadosIds] = useState<Set<string>>(() => new Set());
  const [modalPdfAberto, setModalPdfAberto] = useState(false);
  const [idsParaPdf, setIdsParaPdf] = useState<string[]>([]);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [copiadoId, setCopiadoId] = useState<string | null>(null);
  const [copiadoTodas, setCopiadoTodas] = useState(false);
  const [modalLeitorAberto, setModalLeitorAberto] = useState(false);
  const [editandoTituloId, setEditandoTituloId] = useState<string | null>(null);
  const [tituloDraft, setTituloDraft] = useState('');
  const [editandoNumerosId, setEditandoNumerosId] = useState<string | null>(null);

  // Recarregar apostas sempre que o storage mudar
  useEffect(() => {
    const unsubscribe = UserBetsService.addChangeListener(() => {
      const atualizadas = UserBetsService.listarApostas();
      setApostas(atualizadas);
      const validIds = new Set(atualizadas.map(a => a.id));
      setSelecionadosIds(prev => {
        if (prev.size === 0) return prev;
        let mudou = false;
        const next = new Set<string>();
        prev.forEach(id => {
          if (validIds.has(id)) next.add(id);
          else mudou = true;
        });
        return mudou ? next : prev;
      });
    });
    return () => unsubscribe();
  }, []);

  const mostrarFeedback = (msg: string) => {
    setFeedbackMsg(msg);
    setTimeout(() => setFeedbackMsg(null), 3500);
  };

  const categoriasDisponiveis = useMemo(
    () => extrairCategoriasApostas(apostas),
    [apostas]
  );

  // Mapa de dezenas/trevos acertados para destaque visual em laranja nas apostas conferidas
  const acertosPorApostaId = useMemo(() => {
    const mapa = new Map<string, { dezenasAcertadas: Set<number>; trevosAcertados: Set<number> }>();
    const cacheConcursos = new Map<TipoLoteria, Concurso[]>();

    for (const aposta of apostas) {
      if (!aposta.statusConferencia?.conferido || !aposta.statusConferencia.concursoNumero) {
        continue;
      }
      let concursos = cacheConcursos.get(aposta.loteria);
      if (!concursos) {
        concursos = DbService.getConcursos(aposta.loteria);
        cacheConcursos.set(aposta.loteria, concursos);
      }
      const acertos = obterAcertosDaAposta(aposta, concursos);
      if (acertos) {
        mapa.set(aposta.id, acertos);
      }
    }

    return mapa;
  }, [apostas]);

  // Filtragem
  const apostasFiltradas = useMemo(() => {
    return apostas.filter(a => {
      if (filtroTipo === 'reais' && !a.efetivamenteJogada) return false;
      if (filtroTipo === 'simuladas' && a.efetivamenteJogada) return false;
      if (filtroLoteria !== 'todas' && a.loteria !== filtroLoteria) return false;
      if (filtroSituacao === 'aguardando' && a.statusConferencia?.conferido) return false;
      if (filtroSituacao === 'conferidas' && !a.statusConferencia?.conferido) return false;
      if (filtroSituacao === 'premiadas' && !a.statusConferencia?.faixaPremiada) return false;
      if (filtroSituacao === 'especiais' && !a.rotuloEspecial) return false;
      if (filtroCategoria !== 'todas' && normalizarChaveCategoria(a.nomeRotulo) !== filtroCategoria) return false;
      return true;
    });
  }, [apostas, filtroTipo, filtroLoteria, filtroSituacao, filtroCategoria]);

  const todosVisiveisSelecionados =
    apostasFiltradas.length > 0 && apostasFiltradas.every(a => selecionadosIds.has(a.id));

  const alternarSelecionado = (id: string) => {
    setSelecionadosIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const alternarSelecionarVisiveis = () => {
    setSelecionadosIds(prev => {
      const next = new Set(prev);
      if (todosVisiveisSelecionados) {
        apostasFiltradas.forEach(a => next.delete(a.id));
      } else {
        apostasFiltradas.forEach(a => next.add(a.id));
      }
      return next;
    });
  };

  const abrirGeradorPdf = (idsOverride?: string[]) => {
    if (idsOverride && idsOverride.length > 0) {
      setIdsParaPdf(idsOverride);
    } else if (selecionadosIds.size > 0) {
      setIdsParaPdf(Array.from(selecionadosIds));
    } else if (apostasFiltradas.length > 0) {
      setIdsParaPdf(apostasFiltradas.map(a => a.id));
    } else {
      setIdsParaPdf(apostas.map(a => a.id));
    }
    setModalPdfAberto(true);
  };

  const contadoresSituacao = useMemo(() => {
    return {
      aguardando: apostas.filter(a => !a.statusConferencia?.conferido).length,
      conferidas: apostas.filter(a => a.statusConferencia?.conferido).length,
      premiadas: apostas.filter(a => Boolean(a.statusConferencia?.faixaPremiada)).length,
      especiais: apostas.filter(a => Boolean(a.rotuloEspecial)).length,
    };
  }, [apostas]);

  // Totais
  const totalInvestidoReais = useMemo(() => {
    return apostas
      .filter(a => a.efetivamenteJogada)
      .reduce((acc, a) => acc + (a.valorPago || 0), 0);
  }, [apostas]);

  const totalPremiosEstimados = useMemo(() => {
    return apostas
      .filter(a => a.efetivamenteJogada && a.statusConferencia?.premioEstimado)
      .reduce((acc, a) => acc + (a.statusConferencia?.premioEstimado || 0), 0);
  }, [apostas]);

  // Ações
  const handleAlternarJogada = (id: string) => {
    UserBetsService.alternarEfetivamenteJogada(id);
  };

  const handleRemover = (id: string) => {
    if (editandoTituloId === id) {
      setEditandoTituloId(null);
      setTituloDraft('');
    }
    if (editandoNumerosId === id) {
      setEditandoNumerosId(null);
    }
    UserBetsService.removerAposta(id);
    mostrarFeedback('Aposta removida com sucesso.');
  };

  const iniciarEdicaoTitulo = (aposta: ApostaUsuario, fallbackTitulo: string) => {
    setEditandoNumerosId(null);
    setEditandoTituloId(aposta.id);
    setTituloDraft(aposta.nomeRotulo || fallbackTitulo);
  };

  const cancelarEdicaoTitulo = () => {
    setEditandoTituloId(null);
    setTituloDraft('');
  };

  const salvarTitulo = (id: string, novoTitulo?: string) => {
    const valor = (novoTitulo ?? tituloDraft).trim();
    if (!valor) {
      mostrarFeedback('Digite um título ou escolha uma das opções rápidas.');
      return;
    }
    const atualizada = UserBetsService.atualizarRotuloAposta(id, valor);
    if (atualizada) {
      setEditandoTituloId(null);
      setTituloDraft('');
      mostrarFeedback(`Título atualizado para "${atualizada.nomeRotulo}".`);
    }
  };

  const alternarEdicaoNumeros = (id: string) => {
    setEditandoTituloId(null);
    setTituloDraft('');
    setEditandoNumerosId(prev => (prev === id ? null : id));
  };

  const salvarNumerosEditados = (aposta: ApostaUsuario, dados: DadosApostaEditada) => {
    const estavaConferida = Boolean(aposta.statusConferencia?.conferido);
    const atualizada = UserBetsService.atualizarAposta(aposta.id, dados);
    if (!atualizada) {
      mostrarFeedback('Verifique os números informados antes de salvar.');
      return;
    }
    setEditandoNumerosId(null);
    if (estavaConferida) {
      const concursos = DbService.getConcursos(atualizada.loteria);
      if (concursos.length > 0) {
        UserBetsService.conferirApostasPorIds([atualizada.id], concursos);
      }
      mostrarFeedback('Números atualizados e conferência recalculada.');
      return;
    }
    mostrarFeedback('Números da aposta atualizados com sucesso.');
  };

  const handleConferirTodas = () => {
    const alvoApostas =
      filtroLoteria !== 'todas'
        ? apostas.filter(a => a.loteria === filtroLoteria)
        : apostas;

    if (alvoApostas.length === 0) {
      mostrarFeedback('Nenhuma aposta para conferir.');
      return;
    }

    const loteriasPresentes = Array.from(new Set(alvoApostas.map(a => a.loteria)));
    let totalConferidas = 0;
    for (const lot of loteriasPresentes) {
      const concursos = DbService.getConcursos(lot);
      if (concursos.length > 0) {
        totalConferidas += UserBetsService.conferirTodas(concursos, lot);
      }
    }

    const pendentes = Math.max(0, alvoApostas.length - totalConferidas);
    if (totalConferidas === 0 && pendentes > 0) {
      mostrarFeedback(
        `${pendentes} aposta(s) aguardam o sorteio oficial (ainda não sincronizado ou futuro).`
      );
    } else if (pendentes > 0) {
      mostrarFeedback(
        `${totalConferidas} aposta(s) conferida(s). ${pendentes} sorteio(s) futuro(s) permanece(m) aguardando.`
      );
    } else {
      mostrarFeedback(`${totalConferidas} aposta(s) conferida(s) contra os resultados correspondentes.`);
    }
  };

  const handleConferirIndividual = (aposta: ApostaUsuario) => {
    const concursos = DbService.getConcursos(aposta.loteria);
    if (concursos.length === 0) {
      mostrarFeedback('Nenhum concurso encontrado para conferência.');
      return;
    }

    const qtd = UserBetsService.conferirApostasPorIds([aposta.id], concursos);
    if (qtd === 0) {
      const alvoDesc = aposta.concursoAlvo
        ? aposta.concursoFinal
          ? `concursos #${aposta.concursoAlvo}–#${aposta.concursoFinal}`
          : `concurso #${aposta.concursoAlvo}`
        : aposta.dataSorteioAlvo
          ? `data ${aposta.dataSorteioAlvo}`
          : 'sorteio alvo';
      mostrarFeedback(`Aguardando ${alvoDesc}: sorteio ainda não foi realizado ou sincronizado.`);
      return;
    }

    const atualizada = UserBetsService.listarApostas().find(a => a.id === aposta.id);
    const concNum = atualizada?.statusConferencia?.concursoNumero;
    mostrarFeedback(
      concNum
        ? `Aposta conferida contra o concurso #${concNum}.`
        : 'Aposta conferida e salva.'
    );
  };

  const handleExportarJSON = () => {
    const conteudo = UserBetsService.exportarJSON();
    const blob = new Blob([conteudo], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `minhas_apostas_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    mostrarFeedback('Backup JSON exportado com sucesso.');
  };

  const handleExportarCSV = () => {
    const conteudo = UserBetsService.exportarCSV();
    const blob = new Blob([conteudo], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `minhas_apostas_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    mostrarFeedback('Planilha CSV exportada com sucesso.');
  };

  const handleImportarArquivo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = ev => {
      const texto = ev.target?.result as string;
      if (texto) {
        const res = UserBetsService.importarJSON(texto);
        if (res.erros.length > 0) {
          mostrarFeedback(`Erro: ${res.erros[0]}`);
        } else {
          mostrarFeedback(`${res.importadas} aposta(s) importada(s) com sucesso!`);
        }
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const copiarTexto = async (texto: string) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(texto);
      } else {
        const el = document.createElement('textarea');
        el.value = texto;
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      }
    } catch {
      // Silencioso
    }
  };

  const handleCopiarAposta = async (aposta: ApostaUsuario) => {
    const txt = aposta.dezenas.map(n => String(n).padStart(2, '0')).join(' - ');
    await copiarTexto(txt);
    setCopiadoId(aposta.id);
    setTimeout(() => setCopiadoId(prev => (prev === aposta.id ? null : prev)), 2000);
  };

  const handleCopiarTodasApostas = async () => {
    if (apostasFiltradas.length === 0) return;
    const linhas = apostasFiltradas.map((a, idx) => {
      const cfg = LOTERIAS_CONFIG[a.loteria] || LOTERIAS_CONFIG.megasena;
      return `${a.nomeRotulo || `Jogo ${idx + 1}`} (${cfg.nome}): ${a.dezenas.map(n => String(n).padStart(2, '0')).join(' - ')}`;
    });
    await copiarTexto(linhas.join('\n'));
    setCopiadoTodas(true);
    mostrarFeedback(`${apostasFiltradas.length} jogo(s) copiados para a área de transferência.`);
    setTimeout(() => setCopiadoTodas(false), 2000);
  };

  return (
    <div className="space-y-6 pb-20">
      {/* Cabeçalho */}
      <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Bookmark className="w-5 h-5 text-emerald-700" />
            <h1 className="text-lg font-bold text-slate-900 tracking-tight">
              Minhas Apostas Salvas
            </h1>
            <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
              {apostas.length} bilhete(s)
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {modoNuvemAtivo
              ? 'Suas apostas estão protegidas na sua conta Google e bloqueadas contra acesso de terceiros.'
              : 'Os jogos abaixo ficam salvos apenas neste aparelho até você entrar na sua conta Google.'}
          </p>
        </div>

        {/* Ações Globais */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs shrink-0">
          {apostas.length > 0 && (
            <button
              type="button"
              onClick={() => abrirGeradorPdf()}
              title="Gerar PDF Full Mobile sem quebras para compartilhar no WhatsApp"
              className="px-3 py-2 bg-emerald-800 hover:bg-emerald-900 text-white font-bold rounded-xl transition-all tap-press flex items-center gap-1.5 shadow-xs whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span>{selecionadosIds.size > 0 ? `PDF (${selecionadosIds.size})` : 'PDF'}</span>
            </button>
          )}

          {apostasFiltradas.length > 0 && (
            <button
              type="button"
              onClick={handleCopiarTodasApostas}
              className="px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl transition-all tap-press flex items-center gap-1.5 shadow-xs whitespace-nowrap"
            >
              {copiadoTodas ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiadoTodas ? 'Copiadas!' : 'Copiar'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setModalLeitorAberto(true)}
            title="Ler bilhete por foto, câmera, print ou texto"
            className="px-3 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-xl transition-all tap-press flex items-center gap-1.5 shadow-xs whitespace-nowrap"
          >
            <ScanLine className="w-3.5 h-3.5 shrink-0" />
            <span>Ler Bilhete</span>
          </button>

          <button
            type="button"
            onClick={handleConferirTodas}
            className="px-3 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl transition-all tap-press flex items-center gap-1.5 shadow-xs whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5 shrink-0" />
            <span>Conferir Todas</span>
          </button>

          <button
            type="button"
            onClick={handleExportarJSON}
            className="px-2.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl transition-colors tap-press flex items-center gap-1 border border-slate-200/80 whitespace-nowrap"
            title="Salvar backup em JSON"
          >
            <Download className="w-3.5 h-3.5" />
            <span>JSON</span>
          </button>

          <button
            type="button"
            onClick={handleExportarCSV}
            className="px-2.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl transition-colors tap-press flex items-center gap-1 border border-slate-200/80 whitespace-nowrap"
            title="Exportar para Excel (CSV)"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>

          <label
            className="px-2.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl transition-colors tap-press flex items-center gap-1 border border-slate-200/80 cursor-pointer whitespace-nowrap"
            title="Importar backup JSON"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Importar</span>
            <input
              type="file"
              accept=".json"
              onChange={handleImportarArquivo}
              className="hidden"
            />
          </label>
        </div>
      </div>

      {/* Proteção e Sincronização Privada (Firebase Auth + Firestore) */}
      <div
        className={`rounded-2xl border p-4 flex flex-col gap-3 ${
          modoNuvemAtivo
            ? 'bg-emerald-50/70 border-emerald-200'
            : 'bg-slate-50 border-slate-200/90'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                modoNuvemAtivo
                  ? 'bg-emerald-700 text-white'
                  : 'bg-slate-900 text-white'
              }`}
            >
              {modoNuvemAtivo ? (
                <ShieldCheck className="w-4 h-4" />
              ) : (
                <Lock className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-slate-900">
                {modoNuvemAtivo
                  ? sincronizandoNuvem
                    ? 'Sincronizando seus jogos protegidos...'
                    : `Jogos protegidos na conta ${usuario?.email || ''}`
                  : 'Proteja seus jogos salvos com sua conta Google'}
              </p>
              <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                {modoNuvemAtivo
                  ? 'Somente você pode visualizar, editar ou excluir as apostas salvas nesta conta.'
                  : 'Sem login, cada visitante vê apenas o armazenamento isolado do próprio navegador. Ao entrar, seus jogos ficam privados e sincronizados entre aparelhos.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {modoNuvemAtivo ? (
              <button
                type="button"
                onClick={sair}
                disabled={carregandoAuth}
                className="px-3 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold text-xs rounded-xl transition-colors tap-press flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sair</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={entrar}
                disabled={carregandoAuth}
                className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl transition-colors tap-press flex items-center gap-1.5 shadow-xs whitespace-nowrap disabled:opacity-60"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>{carregandoAuth ? 'Entrando...' : 'Entrar com Google'}</span>
              </button>
            )}
          </div>
        </div>

        {modoNuvemAtivo && totalLocaisPendentes > 0 && (
          <div className="pt-3 border-t border-emerald-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <p className="text-[11px] font-medium text-emerald-950">
              Encontramos <strong>{totalLocaisPendentes}</strong> jogo(s) salvo(s) apenas neste navegador. Deseja enviar para sua conta protegida e limpar a cópia local?
            </p>
            <button
              type="button"
              onClick={async () => {
                const qtd = await enviarLocaisParaNuvem();
                if (qtd > 0) {
                  mostrarFeedback(`${qtd} jogo(s) enviados e protegidos na sua conta Google!`);
                }
              }}
              disabled={migrandoLocais}
              className="px-3 py-1.5 bg-emerald-800 hover:bg-emerald-900 text-white font-bold text-[11px] rounded-xl transition-colors tap-press flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <CloudUpload className="w-3.5 h-3.5" />
              <span>{migrandoLocais ? 'Enviando...' : 'Enviar para minha conta'}</span>
            </button>
          </div>
        )}

        {(erroAuth || erroNuvem) && (
          <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-3 py-2 text-[11px] flex items-start justify-between gap-2">
            <span>{erroAuth || erroNuvem}</span>
            {erroAuth && (
              <button
                type="button"
                onClick={limparErroAuth}
                aria-label="Fechar aviso"
                className="text-amber-700 hover:text-amber-900 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Feedback Toast */}
      {feedbackMsg && (
        <div className="bg-emerald-800 text-white text-xs font-semibold px-4 py-2.5 rounded-2xl shadow-md flex items-center gap-2 animate-dialog">
          <CheckCircle2 className="w-4 h-4 text-emerald-300" />
          <span>{feedbackMsg}</span>
        </div>
      )}

      {/* Resumo Financeiro das Apostas Reais */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
          <span className="text-[11px] text-slate-500 font-medium block">Total de Bilhetes</span>
          <span className="text-xl font-bold font-mono text-slate-900 mt-1 block">
            {apostas.length}
          </span>
          <span className="text-[10px] text-slate-400">
            {apostas.filter(a => a.efetivamenteJogada).length} jogados na lotérica
          </span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
          <span className="text-[11px] text-slate-500 font-medium block">Investimento Real</span>
          <span className="text-xl font-bold font-mono text-slate-900 mt-1 block">
            R$ {totalInvestidoReais.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
          </span>
          <span className="text-[10px] text-slate-400">
            gasto com jogos na lotérica
          </span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
          <span className="text-[11px] text-slate-500 font-medium block">Prêmios Acumulados</span>
          <span className="text-xl font-bold font-mono text-emerald-800 mt-1 block">
            R$ {totalPremiosEstimados.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
          </span>
          <span className="text-[10px] text-emerald-600 font-semibold">
            em acertos oficiais
          </span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
          <span className="text-[11px] text-slate-500 font-medium block">Balanço Líquido</span>
          <span className={`text-xl font-bold font-mono mt-1 block ${
            totalPremiosEstimados - totalInvestidoReais >= 0 ? 'text-emerald-800' : 'text-slate-700'
          }`}>
            R$ {(totalPremiosEstimados - totalInvestidoReais).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
          </span>
          <span className="text-[10px] text-slate-400">
            retorno menos custo
          </span>
        </div>
      </div>

      {/* Barra de Filtros de Visualização */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Filtro por Categoria */}
          <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs">
            <button
              type="button"
              onClick={() => setFiltroTipo('todas')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-all tap-press ${
                filtroTipo === 'todas'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Todas ({apostas.length})
            </button>
            <button
              type="button"
              onClick={() => setFiltroTipo('reais')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-all tap-press ${
                filtroTipo === 'reais'
                  ? 'bg-white text-emerald-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Joguei na Lotérica ({apostas.filter(a => a.efetivamenteJogada).length})
            </button>
            <button
              type="button"
              onClick={() => setFiltroTipo('simuladas')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-all tap-press ${
                filtroTipo === 'simuladas'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Apenas Simuladas ({apostas.filter(a => !a.efetivamenteJogada).length})
            </button>
          </div>

          {/* Filtro por Loteria */}
          <div className="flex items-center gap-2 text-xs">
            <label className="text-slate-500 font-medium">Loteria:</label>
            <select
              value={filtroLoteria}
              onChange={e => setFiltroLoteria(e.target.value)}
              className="bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-1 text-slate-800 text-xs font-semibold focus:ring-2 focus:ring-emerald-500/30"
            >
              <option value="todas">Todas as Loterias</option>
              {Object.keys(LOTERIAS_CONFIG).map(k => (
                <option key={k} value={k}>
                  {LOTERIAS_CONFIG[k as TipoLoteria].nome}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Filtro rápido por Situação do Sorteio */}
        {apostas.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 text-[11px]">
            <span className="text-slate-500 font-semibold mr-1">Situação:</span>
            {[
              { id: 'todas' as const, label: 'Todas', count: apostas.length },
              { id: 'aguardando' as const, label: 'Aguardando sorteio', count: contadoresSituacao.aguardando },
              { id: 'conferidas' as const, label: 'Conferidas', count: contadoresSituacao.conferidas },
              { id: 'premiadas' as const, label: 'Premiadas', count: contadoresSituacao.premiadas },
              { id: 'especiais' as const, label: 'Especiais', count: contadoresSituacao.especiais },
            ].map(item => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFiltroSituacao(item.id)}
                className={`px-2.5 py-1 rounded-lg font-semibold border transition-colors tap-press ${
                  filtroSituacao === item.id
                    ? item.id === 'especiais'
                      ? 'bg-amber-100 border-amber-400 text-amber-950 font-bold'
                      : 'bg-emerald-50 border-emerald-400 text-emerald-900 font-bold'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {item.label} ({item.count})
              </button>
            ))}
          </div>
        )}

        {/* Filtro e seleção rápida por Categoria (título do jogo) */}
        {apostas.length > 0 && categoriasDisponiveis.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px]">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-slate-500 font-semibold mr-0.5">
                <Tag className="w-3 h-3 shrink-0" />
                <span>Categoria:</span>
              </span>
              <button
                type="button"
                onClick={() => setFiltroCategoria('todas')}
                className={`px-2.5 py-1 rounded-lg font-semibold border transition-colors tap-press ${
                  filtroCategoria === 'todas'
                    ? 'bg-slate-900 border-slate-900 text-white font-bold'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                Todas ({apostas.length})
              </button>
              {categoriasDisponiveis.map(cat => (
                <button
                  key={cat.chave}
                  type="button"
                  onClick={() => setFiltroCategoria(cat.chave)}
                  className={`px-2.5 py-1 rounded-lg font-semibold border transition-colors tap-press ${
                    filtroCategoria === cat.chave
                      ? 'bg-emerald-700 border-emerald-700 text-white font-bold'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-emerald-50 hover:border-emerald-300'
                  }`}
                >
                  {cat.rotulo} ({cat.quantidade})
                </button>
              ))}
            </div>

            {apostasFiltradas.length > 0 && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={alternarSelecionarVisiveis}
                  className="text-emerald-700 hover:underline font-bold"
                >
                  {todosVisiveisSelecionados ? 'Desmarcar visíveis' : 'Selecionar visíveis'}
                </button>
                {filtroCategoria !== 'todas' && (
                  <button
                    type="button"
                    onClick={() => abrirGeradorPdf(apostasFiltradas.map(a => a.id))}
                    className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-300 font-bold inline-flex items-center gap-1 tap-press"
                  >
                    <FileText className="w-3 h-3 shrink-0" />
                    <span>PDF da categoria</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Lista de Apostas */}
      {apostasFiltradas.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200/90 p-12 text-center text-slate-500 shadow-xs space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <Bookmark className="w-6 h-6" />
          </div>
          <div>
            <h3 className="font-bold text-slate-800 text-sm">Nenhuma aposta encontrada</h3>
            <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
              Você pode gerar novos palpites no gerador ou marcar os números que jogou na lotérica na tela de conferência.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setModalLeitorAberto(true)}
              className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs rounded-xl transition-all tap-press inline-flex items-center gap-1.5"
            >
              <ScanLine className="w-3.5 h-3.5" />
              <span>Ler Bilhete (Foto/Câmera)</span>
            </button>
            {onNavigateToGenerator && (
              <button
                type="button"
                onClick={onNavigateToGenerator}
                className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl transition-all tap-press"
              >
                Ir para o Gerador
              </button>
            )}
            {onNavigateToChecker && (
              <button
                type="button"
                onClick={onNavigateToChecker}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl transition-all tap-press border border-slate-200"
              >
                Conferir Bilhete
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {apostasFiltradas.map((aposta, aIdx) => {
            const configLoteria = LOTERIAS_CONFIG[aposta.loteria] || LOTERIAS_CONFIG.megasena;
            const conferido = aposta.statusConferencia?.conferido;
            const acertos = aposta.statusConferencia?.acertos ?? 0;
            const premiado = Boolean(aposta.statusConferencia?.faixaPremiada);
            const acertosAposta = acertosPorApostaId.get(aposta.id);
            const temAcertosDestacados = Boolean(
              acertosAposta &&
                (acertosAposta.dezenasAcertadas.size > 0 || acertosAposta.trevosAcertados.size > 0)
            );

            const selecionado = selecionadosIds.has(aposta.id);

            return (
              <div
                key={aposta.id}
                className={`bg-white rounded-2xl border p-4 shadow-2xs transition-all flex flex-col gap-4 ${
                  selecionado
                    ? 'border-emerald-500 ring-2 ring-emerald-200/80 bg-emerald-50/20'
                    : premiado
                      ? 'border-emerald-300 ring-1 ring-emerald-200/70'
                      : 'border-slate-200/90'
                }`}
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                {/* Lado Esquerdo: Identificação e Dezenas */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="checkbox"
                      checked={selecionado}
                      onChange={() => alternarSelecionado(aposta.id)}
                      aria-label={`Selecionar ${aposta.nomeRotulo || `Aposta #${aIdx + 1}`} para PDF`}
                      className="w-4 h-4 accent-emerald-700 rounded shrink-0 cursor-pointer"
                    />
                    <span
                      className="w-3 h-3 rounded-full inline-block shrink-0"
                      style={{ backgroundColor: configLoteria.corTema.primaryHex }}
                    />
                    <span className="font-bold text-sm text-slate-900">
                      {configLoteria.nome}
                    </span>
                    <span className="text-[11px] text-slate-400">·</span>
                    <button
                      type="button"
                      onClick={() => iniciarEdicaoTitulo(aposta, `Aposta #${aIdx + 1}`)}
                      title="Editar título deste jogo"
                      className="group inline-flex items-center gap-1 text-xs text-slate-700 hover:text-emerald-800 font-medium px-1.5 py-0.5 -mx-1.5 rounded-lg hover:bg-emerald-50 transition-colors cursor-pointer"
                    >
                      <span>{aposta.nomeRotulo || `Aposta #${aIdx + 1}`}</span>
                      <Pencil className="w-3 h-3 text-slate-400 group-hover:text-emerald-700 shrink-0" />
                    </button>

                    {/* Badge Real vs Simulada */}
                    <button
                      type="button"
                      onClick={() => handleAlternarJogada(aposta.id)}
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-md transition-colors tap-press ${
                        aposta.efetivamenteJogada
                          ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200 border border-slate-200'
                      }`}
                      title="Toque para alternar entre aposta real e simulada"
                    >
                      {aposta.efetivamenteJogada ? '✓ Joguei na Lotérica' : 'Apenas Simulada (Clique se jogou)'}
                    </button>

                    {aposta.rotuloEspecial && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-100 text-amber-950 border border-amber-300">
                        <Star className="w-3 h-3 text-amber-600 shrink-0" />
                        {aposta.rotuloEspecial}
                      </span>
                    )}

                    {aposta.concursoAlvo && (
                      <span className="text-[10px] font-mono font-semibold text-slate-600 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md">
                        {aposta.concursoFinal && aposta.concursoFinal > aposta.concursoAlvo
                          ? `Concursos #${aposta.concursoAlvo}–#${aposta.concursoFinal}`
                          : `Concurso #${aposta.concursoAlvo}`}
                      </span>
                    )}

                    {aposta.dataSorteioAlvo && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-mono font-semibold text-slate-600 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md">
                        <Calendar className="w-3 h-3 text-slate-400 shrink-0" />
                        {aposta.dataSorteioAlvo}
                      </span>
                    )}
                  </div>

                  {/* Editor inline de título do jogo */}
                  {editandoTituloId === aposta.id && (
                    <div className="bg-slate-50 border border-emerald-300/80 rounded-xl p-2.5 space-y-2 max-w-lg">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {TITULOS_RAPIDOS.map(opcao => {
                          const ativo = aposta.nomeRotulo === opcao;
                          return (
                            <button
                              key={opcao}
                              type="button"
                              onClick={() => salvarTitulo(aposta.id, opcao)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors tap-press ${
                                ativo
                                  ? 'bg-emerald-700 border-emerald-700 text-white'
                                  : 'bg-white border-slate-200 text-slate-700 hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-900'
                              }`}
                            >
                              {opcao}
                            </button>
                          );
                        })}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={tituloDraft}
                          onChange={e => setTituloDraft(e.target.value)}
                          onKeyDown={e => {
                            if (e.key === 'Enter') salvarTitulo(aposta.id);
                            if (e.key === 'Escape') cancelarEdicaoTitulo();
                          }}
                          placeholder="Ou digite um título personalizado..."
                          maxLength={60}
                          autoFocus
                          aria-label="Título personalizado do jogo"
                          className="flex-1 min-w-0 bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                        />
                        <button
                          type="button"
                          onClick={() => salvarTitulo(aposta.id)}
                          className="px-2.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-lg inline-flex items-center gap-1 tap-press shrink-0"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Salvar</span>
                        </button>
                        <button
                          type="button"
                          onClick={cancelarEdicaoTitulo}
                          aria-label="Cancelar edição do título"
                          className="p-1.5 bg-white hover:bg-slate-100 border border-slate-200 text-slate-500 rounded-lg tap-press shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Dezenas */}
                  <div className="flex flex-wrap gap-1.5 items-center">
                    {aposta.dezenas.map((d, dIdx) => {
                      const acertou = Boolean(acertosAposta?.dezenasAcertadas.has(d));
                      return (
                        <span
                          key={`minha-dezena-${aposta.id}-${d}-${dIdx}`}
                          className={`w-8 h-8 rounded-full text-white font-mono font-bold text-xs flex items-center justify-center lottery-ball transition-all ${
                            acertou
                              ? 'bg-orange-500 ring-2 ring-orange-300 scale-105 shadow-md'
                              : 'shadow-xs'
                          }`}
                          style={acertou ? undefined : { backgroundColor: configLoteria.corTema.primaryHex }}
                          title={acertou ? `Acerto: ${String(d).padStart(2, '0')}` : undefined}
                        >
                          {String(d).padStart(2, '0')}
                        </span>
                      );
                    })}
                    {aposta.trevos && aposta.trevos.length > 0 && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold text-emerald-800 bg-emerald-50 px-2 py-1 rounded-lg border border-emerald-200 ml-1">
                        <span>🍀</span>
                        {aposta.trevos.map((t, tIdx) => {
                          const acertouTrevo = Boolean(acertosAposta?.trevosAcertados.has(t));
                          return (
                            <span
                              key={`trevo-${aposta.id}-${t}-${tIdx}`}
                              className={
                                acertouTrevo
                                  ? 'px-1.5 py-0.5 rounded-full bg-orange-500 text-white ring-1 ring-orange-300'
                                  : ''
                              }
                              title={acertouTrevo ? `Trevo acertado: ${t}` : undefined}
                            >
                              {t}
                            </span>
                          );
                        })}
                      </span>
                    )}
                    {temAcertosDestacados && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-orange-700 ml-1">
                        <span className="w-2 h-2 rounded-full bg-orange-500 inline-block" />
                        Acertos
                      </span>
                    )}
                  </div>
                </div>

                {/* Lado Direito: Status de Conferência e Botões */}
                <div className="flex flex-wrap items-center justify-between md:justify-end gap-3 pt-3 md:pt-0 border-t md:border-t-0 border-slate-100">
                  {conferido ? (
                    <div className="text-right">
                      <div className="flex items-center gap-1.5">
                        <Award className={`w-4 h-4 ${premiado ? 'text-emerald-700' : 'text-slate-400'}`} />
                        <span className={`text-xs font-bold ${premiado ? 'text-emerald-800' : 'text-slate-700'}`}>
                          {premiado ? `🎉 ${aposta.statusConferencia?.faixaPremiada}` : `${acertos} acertos`}
                        </span>
                      </div>
                      <span className="text-[10px] text-slate-400 block font-mono">
                        {aposta.statusConferencia?.premioEstimado && aposta.statusConferencia.premioEstimado > 0
                          ? `Prêmio: R$ ${aposta.statusConferencia.premioEstimado.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
                          : `Concurso #${aposta.statusConferencia?.concursoNumero}`}
                      </span>
                    </div>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg">
                      <Clock className="w-3 h-3 text-amber-600 shrink-0" />
                      <span>
                        {aposta.concursoAlvo
                          ? aposta.concursoFinal && aposta.concursoFinal > aposta.concursoAlvo
                            ? `Aguardando #${aposta.concursoAlvo}–#${aposta.concursoFinal}`
                            : `Aguardando sorteio #${aposta.concursoAlvo}`
                          : aposta.dataSorteioAlvo
                            ? `Aguardando ${aposta.dataSorteioAlvo}`
                            : 'Aguardando conferência'}
                      </span>
                    </span>
                  )}

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => alternarEdicaoNumeros(aposta.id)}
                      aria-label={`Editar números de ${aposta.nomeRotulo || `Aposta #${aIdx + 1}`}`}
                      aria-expanded={editandoNumerosId === aposta.id}
                      className={`px-3 py-1.5 font-semibold text-xs rounded-xl transition-colors tap-press flex items-center gap-1 border ${
                        editandoNumerosId === aposta.id
                          ? 'bg-emerald-700 border-emerald-700 text-white'
                          : 'bg-white hover:bg-emerald-50 hover:text-emerald-900 hover:border-emerald-300 text-slate-700 border-slate-200'
                      }`}
                    >
                      <Pencil className="w-3 h-3" />
                      <span>Editar números</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCopiarAposta(aposta)}
                      className={`px-3 py-1.5 font-semibold text-xs rounded-xl transition-colors tap-press flex items-center gap-1 border ${
                        copiadoId === aposta.id
                          ? 'bg-emerald-700 border-emerald-700 text-white'
                          : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
                      }`}
                    >
                      {copiadoId === aposta.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      <span>{copiadoId === aposta.id ? 'Copiado!' : 'Copiar'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleConferirIndividual(aposta)}
                      className="px-3 py-1.5 bg-slate-100 hover:bg-emerald-50 hover:text-emerald-900 text-slate-700 font-semibold text-xs rounded-xl transition-colors tap-press flex items-center gap-1 border border-slate-200"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Conferir</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleRemover(aposta.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-xl hover:bg-rose-50 transition-colors tap-press"
                      title="Excluir aposta"
                      aria-label={`Excluir ${aposta.nomeRotulo || `Aposta #${aIdx + 1}`}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                </div>

                {editandoNumerosId === aposta.id && (
                  <BetInlineEditor
                    aposta={aposta}
                    onSalvar={dados => salvarNumerosEditados(aposta, dados)}
                    onCancelar={() => setEditandoNumerosId(null)}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}

      <TicketScannerModal
        isOpen={modalLeitorAberto}
        onClose={() => setModalLeitorAberto(false)}
        loteriaInicial={filtroLoteria !== 'todas' ? (filtroLoteria as TipoLoteria) : loteriaAtual}
        concursos={DbService.getConcursos(
          filtroLoteria !== 'todas' ? (filtroLoteria as TipoLoteria) : loteriaAtual
        )}
        onJogosSalvos={(qtd, lot) => {
          const nome = (LOTERIAS_CONFIG[lot] || LOTERIAS_CONFIG.megasena).nome;
          mostrarFeedback(`${qtd} jogo(s) de ${nome} salvos pelo leitor!`);
        }}
      />

      {/* Barra flutuante de ação quando há seleção múltipla */}
      {selecionadosIds.size > 0 && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-1.5rem)] max-w-lg">
          <div className="bg-slate-900 text-white rounded-2xl shadow-2xl border border-slate-700 px-3.5 py-2.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="text-xs font-bold block truncate">
                {selecionadosIds.size} jogo{selecionadosIds.size === 1 ? '' : 's'} selecionado{selecionadosIds.size === 1 ? '' : 's'}
              </span>
              <span className="text-[10px] text-slate-400 block">
                Pronto para gerar PDF sem quebras
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setSelecionadosIds(new Set())}
                className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors"
              >
                Limpar
              </button>
              <button
                type="button"
                onClick={() => abrirGeradorPdf(Array.from(selecionadosIds))}
                className="px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 tap-press transition-colors"
              >
                <FileText className="w-3.5 h-3.5 shrink-0" />
                <span>Gerar PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <BetsPdfModal
        isOpen={modalPdfAberto}
        onClose={() => setModalPdfAberto(false)}
        todasApostas={apostas}
        idsIniciais={idsParaPdf}
        onPdfGerado={msg => mostrarFeedback(msg)}
      />
    </div>
  );
};
