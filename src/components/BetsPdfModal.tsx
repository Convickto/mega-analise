import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ApostaUsuario } from '../services/userBetsService';
import { LOTERIAS_CONFIG } from '../data/lotteryConstants';
import brandIcon from '../assets/brand-icon.png';
import {
  FormatoPdfApostas,
  agruparApostasPorCategoria,
  calcularLayoutBolas,
  calcularMetricasSelecao,
  estimarDimensoesPdf,
  extrairCategoriasApostas,
  gerarPdfApostas,
  sugerirTituloPdf,
} from '../services/betsPdfService';
import {
  X,
  FileText,
  Download,
  Share2,
  Smartphone,
  Printer,
  Check,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Calendar,
  Star,
} from 'lucide-react';

export interface BetsPdfModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Todas as apostas salvas disponíveis para incluir/excluir no PDF */
  todasApostas: ApostaUsuario[];
  /** IDs pré-selecionados ao abrir o modal (ex.: seleção múltipla ou filtro ativo) */
  idsIniciais: string[];
  onPdfGerado?: (msg: string) => void;
}

function formatarMoeda(valor: number): string {
  return `R$ ${valor.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export const BetsPdfModal: React.FC<BetsPdfModalProps> = ({
  isOpen,
  onClose,
  todasApostas,
  idsIniciais,
  onPdfGerado,
}) => {
  const [selecionadosIds, setSelecionadosIds] = useState<Set<string>>(() => new Set(idsIniciais));
  const [titulo, setTitulo] = useState('');
  const [tituloEditadoManual, setTituloEditadoManual] = useState(false);
  const [observacao, setObservacao] = useState('');
  const [formato, setFormato] = useState<FormatoPdfApostas>('mobile_estendido');
  const [agruparPorCategoria, setAgruparPorCategoria] = useState(true);
  const [incluirResumo, setIncluirResumo] = useState(true);
  const [mostrarValor, setMostrarValor] = useState(true);
  const [mostrarStatus, setMostrarStatus] = useState(true);
  const [gerando, setGerando] = useState(false);
  const [abaMobile, setAbaMobile] = useState<'config' | 'previa'>('config');
  const [aviso, setAviso] = useState<{ tipo: 'erro' | 'sucesso'; texto: string } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const baseIds = idsIniciais.length > 0 ? idsIniciais : todasApostas.map(a => a.id);
    const idsValidos = baseIds.filter(id => todasApostas.some(a => a.id === id));
    setSelecionadosIds(new Set(idsValidos));
    const subset = todasApostas.filter(a => idsValidos.includes(a.id));
    setTitulo(sugerirTituloPdf(subset));
    setTituloEditadoManual(false);
    setObservacao('');
    setFormato('mobile_estendido');
    setAbaMobile('config');
    setAviso(null);
  }, [isOpen, idsIniciais, todasApostas]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const categorias = useMemo(() => extrairCategoriasApostas(todasApostas), [todasApostas]);

  const apostasSelecionadas = useMemo(
    () => todasApostas.filter(a => selecionadosIds.has(a.id)),
    [todasApostas, selecionadosIds]
  );

  // Atualiza título sugerido enquanto o usuário não tiver personalizado manualmente
  useEffect(() => {
    if (!isOpen || tituloEditadoManual || apostasSelecionadas.length === 0) return;
    setTitulo(sugerirTituloPdf(apostasSelecionadas));
  }, [isOpen, tituloEditadoManual, apostasSelecionadas]);

  const metricas = useMemo(
    () => calcularMetricasSelecao(apostasSelecionadas),
    [apostasSelecionadas]
  );

  const gruposPreview = useMemo(() => {
    if (!agruparPorCategoria) {
      return [
        {
          chave: 'todos',
          rotulo: '',
          apostas: apostasSelecionadas,
          valorTotal: metricas.totalValor,
        },
      ];
    }
    return agruparApostasPorCategoria(apostasSelecionadas);
  }, [agruparPorCategoria, apostasSelecionadas, metricas.totalValor]);

  const dimensoesEstimadas = useMemo(() => {
    if (apostasSelecionadas.length === 0) return null;
    try {
      return estimarDimensoesPdf(apostasSelecionadas, {
        titulo,
        observacao,
        formato,
        agruparPorCategoria,
        incluirResumo,
        mostrarValor,
        mostrarStatus,
      });
    } catch {
      return null;
    }
  }, [
    apostasSelecionadas,
    titulo,
    observacao,
    formato,
    agruparPorCategoria,
    incluirResumo,
    mostrarValor,
    mostrarStatus,
  ]);

  const alternarId = (id: string) => {
    setAviso(null);
    setSelecionadosIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const alternarCategoria = (idsCategoria: string[]) => {
    setAviso(null);
    setSelecionadosIds(prev => {
      const next = new Set(prev);
      const todosMarcados = idsCategoria.every(id => next.has(id));
      if (todosMarcados) {
        idsCategoria.forEach(id => next.delete(id));
      } else {
        idsCategoria.forEach(id => next.add(id));
      }
      return next;
    });
  };

  const selecionarApenasCategoria = (idsCategoria: string[]) => {
    setAviso(null);
    setSelecionadosIds(new Set(idsCategoria));
    setTituloEditadoManual(false);
  };

  const baixarBlob = (blob: Blob, fileName: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handleGerar = async (acao: 'baixar' | 'compartilhar') => {
    if (apostasSelecionadas.length === 0) {
      setAviso({ tipo: 'erro', texto: 'Selecione pelo menos 1 jogo para gerar o PDF.' });
      return;
    }

    setAviso(null);
    setGerando(true);
    try {
      // Pequena pausa para permitir pintura do spinner em lotes maiores
      await new Promise(resolve => setTimeout(resolve, 16));

      let logoDataUrl: string | undefined;
      try {
        const res = await fetch(brandIcon);
        if (res.ok) {
          const blob = await res.blob();
          logoDataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => reject(reader.error);
            reader.readAsDataURL(blob);
          });
        }
      } catch {
        logoDataUrl = undefined;
      }

      const resultado = gerarPdfApostas(apostasSelecionadas, {
        titulo: titulo.trim() || sugerirTituloPdf(apostasSelecionadas),
        observacao: observacao.trim() || undefined,
        formato,
        agruparPorCategoria,
        incluirResumo,
        mostrarValor,
        mostrarStatus,
        logoDataUrl,
      });

      if (acao === 'compartilhar' && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        try {
          const pdfFile = new File([resultado.blob], resultado.fileName, {
            type: 'application/pdf',
          });
          const canShareFiles =
            typeof navigator.canShare !== 'function' || navigator.canShare({ files: [pdfFile] });

          if (canShareFiles) {
            await navigator.share({
              files: [pdfFile],
              title: titulo.trim() || sugerirTituloPdf(apostasSelecionadas),
              text: `${apostasSelecionadas.length} jogo(s) salvos em PDF (${
                formato === 'mobile_estendido' ? 'formato celular sem quebras' : 'formato A4'
              }).`,
            });
            const msg = `PDF compartilhado (${apostasSelecionadas.length} jogo(s))!`;
            onPdfGerado?.(msg);
            onClose();
            return;
          }
        } catch (err: unknown) {
          if (err && typeof err === 'object' && 'name' in err && (err as { name: string }).name === 'AbortError') {
            setGerando(false);
            return;
          }
          // Se o navegador recusou o compartilhamento nativo, cai no download direto abaixo
        }
      }

      baixarBlob(resultado.blob, resultado.fileName);
      const msg =
        acao === 'compartilhar'
          ? `PDF "${resultado.fileName}" baixado! Agora é só anexar no WhatsApp ou onde preferir.`
          : `PDF "${resultado.fileName}" baixado com sucesso (${resultado.totalJogos} jogo(s)).`;
      setAviso({ tipo: 'sucesso', texto: msg });
      onPdfGerado?.(msg);
    } catch {
      setAviso({
        tipo: 'erro',
        texto: 'Não foi possível gerar o PDF agora. Tente novamente.',
      });
    } finally {
      setGerando(false);
    }
  };

  if (!isOpen) return null;

  const tituloExibicao = titulo.trim() || sugerirTituloPdf(apostasSelecionadas);
  let idxGlobalPreview = 0;

  return createPortal(
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bets-pdf-modal-title"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-5xl max-h-[94vh] flex flex-col overflow-hidden animate-dialog">
        {/* Cabeçalho */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-slate-900 text-emerald-400 flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 id="bets-pdf-modal-title" className="text-sm sm:text-base font-bold text-slate-900 truncate">
                Compartilhar Jogos em PDF
              </h2>
              <p className="text-[11px] text-slate-500 truncate">
                {formato === 'mobile_estendido'
                  ? 'Página contínua Full Mobile sem quebras · ideal para WhatsApp'
                  : 'Formato A4 pronto para impressão sem cortar cartões'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar gerador de PDF"
            className="w-9 h-9 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 flex items-center justify-center shrink-0 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Seletor de abas no celular */}
        <div className="lg:hidden px-4 pt-3 shrink-0">
          <div className="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-xl text-xs font-semibold">
            <button
              type="button"
              onClick={() => setAbaMobile('config')}
              className={`py-2 rounded-lg transition-all ${
                abaMobile === 'config'
                  ? 'bg-white text-slate-900 shadow-xs font-bold'
                  : 'text-slate-600'
              }`}
            >
              Configurar ({apostasSelecionadas.length})
            </button>
            <button
              type="button"
              onClick={() => setAbaMobile('previa')}
              className={`py-2 rounded-lg transition-all ${
                abaMobile === 'previa'
                  ? 'bg-white text-slate-900 shadow-xs font-bold'
                  : 'text-slate-600'
              }`}
            >
              Prévia Mobile
            </button>
          </div>
        </div>

        {/* Corpo */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {aviso && (
            <div
              className={`mb-4 rounded-2xl px-4 py-2.5 text-xs font-semibold flex items-start gap-2 border ${
                aviso.tipo === 'erro'
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-900'
              }`}
            >
              {aviso.tipo === 'erro' ? (
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              )}
              <span>{aviso.texto}</span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Coluna esquerda: seleção e opções */}
            <div className={`lg:col-span-5 space-y-4 ${abaMobile === 'previa' ? 'hidden lg:block' : ''}`}>
              {/* Seleção por categoria */}
              <div className="bg-slate-50 rounded-2xl border border-slate-200 p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900">
                    Jogos incluídos ({apostasSelecionadas.length}/{todasApostas.length})
                  </span>
                  <div className="flex items-center gap-2 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => {
                        setAviso(null);
                        setSelecionadosIds(new Set(todasApostas.map(a => a.id)));
                      }}
                      className="text-emerald-700 hover:underline"
                    >
                      Todos
                    </button>
                    <span className="text-slate-300">|</span>
                    <button
                      type="button"
                      onClick={() => {
                        setAviso(null);
                        setSelecionadosIds(new Set());
                      }}
                      className="text-slate-500 hover:text-slate-800 hover:underline"
                    >
                      Limpar
                    </button>
                  </div>
                </div>

                {categorias.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="text-[10px] font-semibold text-slate-500 block">
                      Toque em uma categoria para marcar/desmarcar:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {categorias.map(cat => {
                        const marcadosNaCat = cat.ids.filter(id => selecionadosIds.has(id)).length;
                        const todosMarcados = marcadosNaCat === cat.ids.length;
                        const parcial = marcadosNaCat > 0 && !todosMarcados;
                        return (
                          <div key={cat.chave} className="inline-flex items-center">
                            <button
                              type="button"
                              onClick={() => alternarCategoria(cat.ids)}
                              onDoubleClick={() => selecionarApenasCategoria(cat.ids)}
                              title="Clique para marcar/desmarcar todos desta categoria"
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border inline-flex items-center gap-1 transition-colors tap-press ${
                                todosMarcados
                                  ? 'bg-emerald-700 border-emerald-700 text-white'
                                  : parcial
                                    ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              {todosMarcados && <Check className="w-3 h-3 shrink-0" />}
                              <span>{cat.rotulo}</span>
                              <span className={todosMarcados ? 'text-emerald-200' : 'text-slate-400'}>
                                ({cat.quantidade})
                              </span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Lista compacta individual */}
                <div className="max-h-44 overflow-y-auto space-y-1 pr-1 pt-1 border-t border-slate-200/80">
                  {todasApostas.map((a, idx) => {
                    const cfg = LOTERIAS_CONFIG[a.loteria] || LOTERIAS_CONFIG.megasena;
                    const ativo = selecionadosIds.has(a.id);
                    return (
                      <label
                        key={a.id}
                        className={`flex items-center gap-2.5 p-2 rounded-xl border cursor-pointer transition-colors ${
                          ativo
                            ? 'bg-white border-emerald-300'
                            : 'bg-transparent border-transparent hover:bg-white/70'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={ativo}
                          onChange={() => alternarId(a.id)}
                          className="w-4 h-4 accent-emerald-700 rounded shrink-0"
                        />
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: cfg.corTema.primaryHex }}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-slate-800 truncate">
                              {a.nomeRotulo || `${cfg.nome} #${idx + 1}`}
                            </span>
                            <span className="text-[10px] text-slate-500 font-medium shrink-0">
                              {a.dezenas.length} dez.
                            </span>
                          </div>
                          <span className="text-[10px] font-mono text-slate-500 block truncate">
                            {a.dezenas.map(n => String(n).padStart(2, '0')).join(' · ')}
                          </span>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Personalização */}
              <div className="bg-slate-50 rounded-2xl border border-slate-200 p-3.5 space-y-3 text-xs">
                <div>
                  <label htmlFor="pdf-titulo-input" className="font-bold text-slate-700 block mb-1">
                    Título do PDF
                  </label>
                  <input
                    id="pdf-titulo-input"
                    type="text"
                    value={titulo}
                    maxLength={60}
                    onChange={e => {
                      setTitulo(e.target.value);
                      setTituloEditadoManual(true);
                    }}
                    placeholder="Ex: Bolão da família"
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label htmlFor="pdf-obs-input" className="font-bold text-slate-700 block mb-1">
                    Observação ou recado (opcional)
                  </label>
                  <input
                    id="pdf-obs-input"
                    type="text"
                    value={observacao}
                    maxLength={120}
                    onChange={e => setObservacao(e.target.value)}
                    placeholder="Ex: Rateio de 10 cotas · Boa sorte a todos!"
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                  />
                </div>

                {/* Formato */}
                <div>
                  <span className="font-bold text-slate-700 block mb-1.5">Formato da página</span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setFormato('mobile_estendido')}
                      className={`p-2.5 rounded-xl border text-left transition-all tap-press ${
                        formato === 'mobile_estendido'
                          ? 'bg-emerald-50 border-emerald-500 text-emerald-950'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 font-bold text-xs">
                        <Smartphone className="w-3.5 h-3.5 shrink-0" />
                        <span>Mobile contínuo</span>
                      </div>
                      <span className="text-[10px] text-slate-500 block mt-0.5">
                        1 página sem quebras
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setFormato('a4')}
                      className={`p-2.5 rounded-xl border text-left transition-all tap-press ${
                        formato === 'a4'
                          ? 'bg-emerald-50 border-emerald-500 text-emerald-950'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 font-bold text-xs">
                        <Printer className="w-3.5 h-3.5 shrink-0" />
                        <span>A4 impressão</span>
                      </div>
                      <span className="text-[10px] text-slate-500 block mt-0.5">
                        Cartões inteiros/folha
                      </span>
                    </button>
                  </div>
                </div>

                {/* Toggles de conteúdo */}
                <div className="space-y-1.5 pt-2 border-t border-slate-200">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={agruparPorCategoria}
                      onChange={e => setAgruparPorCategoria(e.target.checked)}
                      className="accent-emerald-700 rounded"
                    />
                    <span className="text-slate-700 font-medium">Agrupar por categoria (título)</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={incluirResumo}
                      onChange={e => setIncluirResumo(e.target.checked)}
                      className="accent-emerald-700 rounded"
                    />
                    <span className="text-slate-700 font-medium">Incluir resumo no topo</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={mostrarValor}
                      onChange={e => setMostrarValor(e.target.checked)}
                      className="accent-emerald-700 rounded"
                    />
                    <span className="text-slate-700 font-medium">Mostrar valor pago</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={mostrarStatus}
                      onChange={e => setMostrarStatus(e.target.checked)}
                      className="accent-emerald-700 rounded"
                    />
                    <span className="text-slate-700 font-medium">Mostrar status / conferência</span>
                  </label>
                </div>
              </div>
            </div>

            {/* Coluna direita: Prévia visual em formato celular */}
            <div className={`lg:col-span-7 flex flex-col ${abaMobile === 'config' ? 'hidden lg:flex' : 'flex'}`}>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-[11px] text-slate-600">
                <span className="font-bold text-slate-800">Prévia do documento</span>
                {dimensoesEstimadas && (
                  <span className="font-mono font-semibold bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-lg text-slate-700">
                    {formato === 'mobile_estendido'
                      ? dimensoesEstimadas.paginas === 1
                        ? `1 página contínua · ${dimensoesEstimadas.larguraMm} × ${dimensoesEstimadas.alturaMm} mm`
                        : `${dimensoesEstimadas.paginas} páginas contínuas`
                      : `${dimensoesEstimadas.paginas} página(s) A4`}
                  </span>
                )}
              </div>

              <div className="flex-1 bg-slate-200/75 border border-slate-300/80 rounded-2xl p-3 sm:p-4 overflow-y-auto max-h-[520px]">
                {apostasSelecionadas.length === 0 ? (
                  <div className="h-56 flex items-center justify-center text-center text-xs text-slate-500 px-6">
                    Marque pelo menos um jogo ou categoria ao lado para visualizar o PDF.
                  </div>
                ) : (
                  <div
                    className={`mx-auto rounded-2xl overflow-hidden shadow-xl bg-slate-50 border border-slate-300 ${
                      formato === 'mobile_estendido' ? 'max-w-[360px]' : 'max-w-[460px]'
                    }`}
                  >
                    {/* Header da prévia */}
                    <div className="bg-slate-900 px-4 pt-4 pb-3.5 border-b-4 border-emerald-500 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <span className="text-[9px] font-bold tracking-wider uppercase text-emerald-300 block">
                          Loterias Analytics · Relatório de Jogos
                        </span>
                        <h3 className="text-lg font-bold text-white leading-tight mt-1">
                          {tituloExibicao}
                        </h3>
                        {observacao.trim() && (
                          <p className="text-[11px] text-slate-300 mt-1 leading-snug">
                            {observacao.trim()}
                          </p>
                        )}
                        <span className="text-[9px] text-slate-400 block mt-2">
                          Gerado em {new Date().toLocaleDateString('pt-BR')}
                        </span>
                      </div>
                      <img
                        src={brandIcon}
                        alt="Mega Sena Analytics"
                        className="w-10 h-10 rounded-xl shrink-0 object-cover shadow-md ring-1 ring-amber-400/25"
                      />
                    </div>

                    <div className="p-3.5 space-y-3">
                      {/* Resumo da prévia */}
                      {incluirResumo && (
                        <div className="bg-white rounded-xl border border-slate-200 p-2.5 grid grid-cols-3 divide-x divide-slate-200 text-center">
                          <div className="px-1">
                            <span className="text-[9px] font-bold text-slate-500 uppercase block">Jogos</span>
                            <span className="text-sm font-bold text-slate-900 font-mono">
                              {metricas.totalJogos}
                            </span>
                          </div>
                          <div className="px-1">
                            <span className="text-[9px] font-bold text-slate-500 uppercase block">Concurso</span>
                            <span className="text-[11px] font-bold text-slate-900 block truncate mt-0.5">
                              {metricas.concursosTexto}
                            </span>
                          </div>
                          <div className="px-1">
                            <span className="text-[9px] font-bold text-slate-500 uppercase block">
                              {mostrarValor ? 'Total' : 'Modalidade'}
                            </span>
                            <span className="text-[11px] font-bold text-slate-900 block truncate mt-0.5">
                              {mostrarValor
                                ? formatarMoeda(metricas.totalValor)
                                : metricas.loteriasDistintas.length === 1
                                  ? metricas.loteriasDistintas[0]
                                  : `${metricas.loteriasDistintas.length} tipos`}
                            </span>
                          </div>
                        </div>
                      )}

                      {/* Grupos e cartões */}
                      {gruposPreview.map(grupo => (
                        <div key={grupo.chave} className="space-y-2">
                          {agruparPorCategoria && (
                            <div className="bg-emerald-50 border border-emerald-200 border-l-4 border-l-emerald-700 rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-emerald-950 truncate">
                                {grupo.rotulo}
                              </span>
                              <span className="text-[10px] font-bold text-emerald-800 shrink-0">
                                {grupo.apostas.length} jogo(s)
                                {mostrarValor && grupo.valorTotal > 0
                                  ? ` · ${formatarMoeda(grupo.valorTotal)}`
                                  : ''}
                              </span>
                            </div>
                          )}

                          {grupo.apostas.map(aposta => {
                            idxGlobalPreview += 1;
                            const cfg = LOTERIAS_CONFIG[aposta.loteria] || LOTERIAS_CONFIG.megasena;
                            const layoutBolas = calcularLayoutBolas(aposta.dezenas, 89, formato);
                            const premiado = Boolean(aposta.statusConferencia?.faixaPremiada);
                            return (
                              <div
                                key={aposta.id}
                                className={`rounded-xl border p-3 space-y-2 shadow-2xs ${
                                  mostrarStatus && premiado
                                    ? 'bg-emerald-50/70 border-emerald-400'
                                    : 'bg-white border-slate-200'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span
                                      className="w-2.5 h-2.5 rounded-full shrink-0"
                                      style={{ backgroundColor: cfg.corTema.primaryHex }}
                                    />
                                    <span className="text-xs font-bold text-slate-900 truncate">
                                      {cfg.nome}
                                    </span>
                                  </div>
                                  <span className="text-[10px] font-bold font-mono bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded shrink-0">
                                    #{String(idxGlobalPreview).padStart(2, '0')} · {aposta.dezenas.length} dez.
                                  </span>
                                </div>

                                {!agruparPorCategoria && aposta.nomeRotulo && (
                                  <span className="text-[11px] text-slate-600 block truncate">
                                    {aposta.nomeRotulo}
                                  </span>
                                )}

                                <div className="flex flex-wrap gap-1 text-[9px] font-bold">
                                  {aposta.rotuloEspecial && (
                                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
                                      <Star className="w-2.5 h-2.5 shrink-0" />
                                      {aposta.rotuloEspecial}
                                    </span>
                                  )}
                                  {aposta.concursoAlvo && (
                                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 font-mono">
                                      Concurso #{aposta.concursoAlvo}
                                    </span>
                                  )}
                                  {aposta.dataSorteioAlvo && (
                                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 font-mono">
                                      <Calendar className="w-2.5 h-2.5 shrink-0" />
                                      {aposta.dataSorteioAlvo}
                                    </span>
                                  )}
                                  <span
                                    className={`px-1.5 py-0.5 rounded border ${
                                      aposta.efetivamenteJogada
                                        ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                                        : 'bg-slate-50 text-slate-500 border-slate-200'
                                    }`}
                                  >
                                    {aposta.efetivamenteJogada ? 'Jogada na lotérica' : 'Simulada'}
                                  </span>
                                </div>

                                <div className="space-y-1.5 pt-0.5">
                                  {layoutBolas.linhas.map((linha, lIdx) => (
                                    <div key={lIdx} className="flex justify-center gap-1.5">
                                      {linha.map((d, dIdx) => (
                                        <span
                                          key={`${aposta.id}-${d}-${dIdx}`}
                                          className="rounded-full text-white font-mono font-bold flex items-center justify-center shrink-0"
                                          style={{
                                            backgroundColor: cfg.corTema.primaryHex,
                                            width: layoutBolas.diametro >= 8.9 ? 28 : layoutBolas.diametro >= 7.8 ? 25 : 21,
                                            height: layoutBolas.diametro >= 8.9 ? 28 : layoutBolas.diametro >= 7.8 ? 25 : 21,
                                            fontSize: layoutBolas.diametro >= 8.9 ? 11 : layoutBolas.diametro >= 7.8 ? 10 : 9,
                                          }}
                                        >
                                          {String(d).padStart(2, '0')}
                                        </span>
                                      ))}
                                    </div>
                                  ))}
                                </div>

                                {aposta.trevos && aposta.trevos.length > 0 && (
                                  <div className="text-center">
                                    <span className="inline-block text-[10px] font-bold text-emerald-900 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md font-mono">
                                      Trevos: {aposta.trevos.map(t => String(t).padStart(2, '0')).join('  ')}
                                    </span>
                                  </div>
                                )}

                                {(mostrarStatus || (mostrarValor && (aposta.valorPago || 0) > 0)) && (
                                  <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between gap-2 text-[10px]">
                                    <span
                                      className={`truncate ${
                                        mostrarStatus && premiado
                                          ? 'text-emerald-700 font-bold'
                                          : 'text-slate-500'
                                      }`}
                                    >
                                      {mostrarStatus
                                        ? aposta.statusConferencia?.conferido
                                          ? premiado
                                            ? `Premiado: ${aposta.statusConferencia.faixaPremiada}`
                                            : `${aposta.statusConferencia.acertos} acerto(s)`
                                          : aposta.concursoAlvo
                                            ? `Aguardando sorteio #${aposta.concursoAlvo}`
                                            : 'Aguardando conferência'
                                        : ''}
                                    </span>
                                    {mostrarValor && (aposta.valorPago || 0) > 0 && (
                                      <span className="font-bold font-mono text-slate-800 shrink-0">
                                        {formatarMoeda(aposta.valorPago || 0)}
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      ))}

                      {/* Rodapé da prévia */}
                      <div className="pt-3 border-t border-slate-200 text-center space-y-1">
                        <span className="inline-flex items-center justify-center gap-1.5 text-[10px] font-bold text-slate-700">
                          <img
                            src={brandIcon}
                            alt=""
                            className="w-3.5 h-3.5 rounded-[4px] shrink-0 object-cover"
                          />
                          <span>Mega Sena Analytics · {apostasSelecionadas.length} jogo(s)</span>
                        </span>
                        <span className="text-[9px] text-slate-400 block">
                          Projeto independente · Não filiado à Caixa Econômica Federal.
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Rodapé */}
        <div className="px-4 sm:px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="hidden sm:inline-flex px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-200/70"
          >
            Fechar
          </button>

          <div className="flex flex-1 sm:flex-none items-center justify-end gap-2">
            <button
              type="button"
              disabled={gerando || apostasSelecionadas.length === 0}
              onClick={() => handleGerar('baixar')}
              className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 disabled:text-slate-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 tap-press transition-colors"
            >
              {gerando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              <span>Baixar PDF</span>
            </button>

            <button
              type="button"
              disabled={gerando || apostasSelecionadas.length === 0}
              onClick={() => handleGerar('compartilhar')}
              className="flex-1 sm:flex-none px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 disabled:text-slate-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 tap-press shadow-xs transition-colors"
            >
              {gerando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Share2 className="w-4 h-4" />}
              <span>Compartilhar PDF</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
