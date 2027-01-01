import React, { useState, useEffect } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronRight,
  Edit3,
  Eye,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { TipoLoteria } from '../types/lottery';
import { LOTERIAS_CONFIG } from '../data/lotteryConstants';
import {
  JogoDetectado,
  ModoAgrupamentoLeitura,
  formatarDezenaBilhete,
  obterFaixaDezenasLoteria,
} from '../services/betImageParser';
import {
  PresetPreprocessamento,
  RegiaoRecorteNormalizada,
  processarRecorteCanvas,
  resolverPresetEfetivo,
} from '../services/imagePreprocessService';
import {
  ImagemComSelecoes,
  RegiaoSelecaoImagem,
  contarJogosDaImagem,
  contarResumoConfirmacao,
  podeConfirmarImagem,
} from '../services/ocrSelectionHelper';
import { MultiRegionCropCanvas } from './MultiRegionCropCanvas';

export interface ImagemFilaCompleta extends ImagemComSelecoes {
  url: string;
  img: HTMLImageElement;
}

interface TicketRefinementStepProps {
  filaImagens: ImagemFilaCompleta[];
  imagemAtivaId: string | null;
  loteria: TipoLoteria;
  preset: PresetPreprocessamento;
  modoAgrupamento: ModoAgrupamentoLeitura;
  tamanhoSequencia: number;
  presetsInfo: Array<{ id: PresetPreprocessamento; rotulo: string; dica: string }>;
  processando: boolean;
  onSelecionarImagem: (id: string) => void;
  onSelecionarRegiao: (imgId: string, regId: string) => void;
  onAdicionarRegiao: (imgId: string, crop: RegiaoRecorteNormalizada) => void;
  onAtualizarCropRegiao: (
    imgId: string,
    regId: string,
    crop: RegiaoRecorteNormalizada,
    finalizou: boolean
  ) => void;
  onRemoverRegiao: (imgId: string, regId: string) => void;
  onRelerRegiao: (imgId: string, regId: string) => void;
  onRelerImagemInteira: (imgId: string) => void;
  onTrocarPreset: (preset: PresetPreprocessamento) => void;
  onTrocarModoAgrupamento: (modo: ModoAgrupamentoLeitura) => void;
  onTrocarTamanhoSequencia: (tam: number) => void;
  onAtualizarJogosRegiao: (
    imgId: string,
    regId: string,
    updater: (prev: JogoDetectado[]) => JogoDetectado[]
  ) => void;
  onAdicionarJogoManual: (imgId: string, regId: string) => void;
  onAlternarConfirmacao: (imgId: string, confirmar: boolean) => void;
  onVoltarEntrada: () => void;
  onAvancarParaSalvar: () => void;
  onErroMsg: (msg: string | null) => void;
}

export const TicketRefinementStep: React.FC<TicketRefinementStepProps> = ({
  filaImagens,
  imagemAtivaId,
  loteria,
  preset,
  modoAgrupamento,
  tamanhoSequencia,
  presetsInfo,
  processando,
  onSelecionarImagem,
  onSelecionarRegiao,
  onAdicionarRegiao,
  onAtualizarCropRegiao,
  onRemoverRegiao,
  onRelerRegiao,
  onRelerImagemInteira,
  onTrocarPreset,
  onTrocarModoAgrupamento,
  onTrocarTamanhoSequencia,
  onAtualizarJogosRegiao,
  onAdicionarJogoManual,
  onAlternarConfirmacao,
  onVoltarEntrada,
  onAvancarParaSalvar,
  onErroMsg,
}) => {
  const [modoDesenho, setModoDesenho] = useState<'auto' | 'nova'>('auto');
  const [mostrarPeB, setMostrarPeB] = useState(false);
  const [previaPeBUrl, setPreviaPeBUrl] = useState<string | null>(null);
  const [mostrarTextoRegiaoId, setMostrarTextoRegiaoId] = useState<string | null>(null);
  const [inputAddNumero, setInputAddNumero] = useState<Record<string, string>>({});
  const [editandoLinhaKey, setEditandoLinhaKey] = useState<string | null>(null);
  const [editandoLinhaTexto, setEditandoLinhaTexto] = useState('');

  const configLoteria = LOTERIAS_CONFIG[loteria] || LOTERIAS_CONFIG.megasena;
  const faixaLoteria = obterFaixaDezenasLoteria(loteria);

  const imgAtiva =
    filaImagens.find(it => it.id === imagemAtivaId) || filaImagens[0] || null;
  const idxAtiva = imgAtiva
    ? filaImagens.findIndex(it => it.id === imgAtiva.id)
    : -1;
  const regAtiva: RegiaoSelecaoImagem | null =
    imgAtiva?.regioes.find(r => r.id === imgAtiva.regiaoAtivaId) ||
    imgAtiva?.regioes[0] ||
    null;

  const resumoConfirmacao = contarResumoConfirmacao(filaImagens);
  const statusConfirmarAtiva = imgAtiva
    ? podeConfirmarImagem(imgAtiva)
    : { pode: false, motivo: 'Nenhuma imagem carregada.' };

  // Limpa edição de texto se trocar de imagem
  useEffect(() => {
    setEditandoLinhaKey(null);
    setEditandoLinhaTexto('');
    setMostrarTextoRegiaoId(null);
  }, [imgAtiva?.id]);

  // Atualiza prévia em alto contraste (P&B) da área selecionada ativa
  useEffect(() => {
    if (!mostrarPeB || !imgAtiva || !regAtiva) {
      setPreviaPeBUrl(null);
      return;
    }
    try {
      const presetEfetivo = resolverPresetEfetivo(imgAtiva.img, regAtiva.crop, preset);
      const canvas = processarRecorteCanvas(imgAtiva.img, regAtiva.crop, presetEfetivo);
      setPreviaPeBUrl(canvas.toDataURL('image/png'));
    } catch {
      setPreviaPeBUrl(null);
    }
  }, [mostrarPeB, imgAtiva, regAtiva, preset]);

  if (!imgAtiva) return null;

  const jogosResumoImg = contarJogosDaImagem(imgAtiva);
  const temPendenteOuAlterada = imgAtiva.regioes.some(
    r => r.status === 'pendente' || r.recorteAlterado
  );

  const validarEAtualizar = (nums: number[]): { dezenas: number[]; valido: boolean; aviso?: string } => {
    const unicos = Array.from(new Set(nums)).sort((a, b) => a - b);
    const dentroFaixa = unicos.filter(n => n >= faixaLoteria.min && n <= faixaLoteria.max);
    if (dentroFaixa.length !== unicos.length) {
      return {
        dezenas: dentroFaixa,
        valido: false,
        aviso: `Use números de ${formatarDezenaBilhete(faixaLoteria.min)} a ${formatarDezenaBilhete(faixaLoteria.max)}.`,
      };
    }
    if (dentroFaixa.length < faixaLoteria.minAposta) {
      return {
        dezenas: dentroFaixa,
        valido: false,
        aviso: `Faltam ${faixaLoteria.minAposta - dentroFaixa.length} dezena(s).`,
      };
    }
    if (dentroFaixa.length > faixaLoteria.maxAposta) {
      return {
        dezenas: dentroFaixa,
        valido: false,
        aviso: `Máximo de ${faixaLoteria.maxAposta} dezenas nesta modalidade.`,
      };
    }
    return { dezenas: dentroFaixa, valido: true };
  };

  const removerDezena = (regId: string, jogoId: string, num: number) => {
    onAtualizarJogosRegiao(imgAtiva.id, regId, prev =>
      prev.map(j => {
        if (j.id !== jogoId) return j;
        const v = validarEAtualizar(j.dezenas.filter(d => d !== num));
        return {
          ...j,
          dezenas: v.dezenas,
          valido: v.valido,
          aviso: v.aviso,
          selecionado: v.valido ? j.selecionado : false,
        };
      })
    );
  };

  const adicionarDezena = (regId: string, jogoId: string) => {
    const chave = `${regId}:${jogoId}`;
    const raw = (inputAddNumero[chave] || '').trim();
    if (!raw) return;
    const num = parseInt(raw, 10);
    if (isNaN(num) || num < faixaLoteria.min || num > faixaLoteria.max) {
      onErroMsg(
        `Informe um número entre ${formatarDezenaBilhete(faixaLoteria.min)} e ${formatarDezenaBilhete(faixaLoteria.max)} para ${configLoteria.nome}.`
      );
      return;
    }
    onErroMsg(null);
    onAtualizarJogosRegiao(imgAtiva.id, regId, prev =>
      prev.map(j => {
        if (j.id !== jogoId) return j;
        const v = validarEAtualizar([...j.dezenas, num]);
        return {
          ...j,
          dezenas: v.dezenas,
          valido: v.valido,
          aviso: v.aviso,
          selecionado: v.valido ? true : j.selecionado,
        };
      })
    );
    setInputAddNumero(prev => ({ ...prev, [chave]: '' }));
  };

  const confirmarEdicaoLinha = (regId: string, jogoId: string) => {
    const matches = editandoLinhaTexto.match(/\d+/g) || [];
    const nums = matches.map(m => parseInt(m, 10));
    const v = validarEAtualizar(nums);
    onAtualizarJogosRegiao(imgAtiva.id, regId, prev =>
      prev.map(j =>
        j.id === jogoId
          ? { ...j, dezenas: v.dezenas, valido: v.valido, aviso: v.aviso, selecionado: v.valido }
          : j
      )
    );
    setEditandoLinhaKey(null);
    setEditandoLinhaTexto('');
  };

  return (
    <div className="space-y-4">
      {/* Barra superior: voltar + indicador obrigatório de confirmação por print */}
      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onVoltarEntrada}
              className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 font-bold text-xs inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>Voltar às áreas</span>
            </button>
            <div className="text-xs min-w-0">
              <span className="font-bold text-slate-900 block">
                Refinamento manual obrigatório
              </span>
              <span className="text-[11px] text-slate-500">
                Confira o print, a área recortada e os números de cada imagem antes de confirmar.
              </span>
            </div>
          </div>

          <span
            className={`px-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap ${
              resumoConfirmacao.podeAvancar
                ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                : 'bg-amber-100 text-amber-900 border border-amber-300'
            }`}
          >
            {resumoConfirmacao.podeAvancar ? (
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
            ) : (
              <AlertCircle className="w-3.5 h-3.5 text-amber-700" />
            )}
            <span>
              {resumoConfirmacao.confirmadas} de {resumoConfirmacao.total}{' '}
              {resumoConfirmacao.total === 1
                ? 'print confirmado'
                : `prints confirmado${resumoConfirmacao.confirmadas === 1 ? '' : 's'}`}
            </span>
          </span>
        </div>

        {/* Navegação entre prints com status de confirmação */}
        {filaImagens.length > 1 && (
          <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-200/80">
            {filaImagens.map((it, idx) => {
              const ativo = it.id === imgAtiva.id;
              const stats = contarJogosDaImagem(it);
              const precisaReler = it.regioes.some(r => r.status === 'pendente' || r.recorteAlterado);
              return (
                <button
                  key={it.id}
                  type="button"
                  onClick={() => onSelecionarImagem(it.id)}
                  className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-all ${
                    ativo
                      ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                      : it.confirmada
                        ? 'bg-emerald-50 text-emerald-900 border-emerald-300 hover:bg-emerald-100'
                        : precisaReler
                          ? 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {it.confirmada ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  ) : (
                    <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
                  )}
                  <span>Print {idx + 1}</span>
                  <span
                    className={`text-[10px] font-medium ${
                      ativo ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    ({it.regioes.length} área{it.regioes.length === 1 ? '' : 's'} · {stats.validos} jogo
                    {stats.validos === 1 ? '' : 's'})
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Layout principal sempre exibindo: (1) Print completo + (2) Área recortada + (3) Prévia dos números */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Coluna Esquerda: Print completo com áreas + Recorte ampliado */}
        <div className="lg:col-span-6 space-y-3">
          <div className="bg-white rounded-2xl border border-slate-200 p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-900 truncate">
                Print {idxAtiva + 1} de {filaImagens.length}: {imgAtiva.nome}
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setModoDesenho(prev => (prev === 'nova' ? 'auto' : 'nova'))}
                  className={`px-2.5 py-1 rounded-lg font-bold inline-flex items-center gap-1 border transition-colors ${
                    modoDesenho === 'nova'
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{modoDesenho === 'nova' ? 'Desenhando área...' : 'Nova área'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onRelerImagemInteira(imgAtiva.id)}
                  disabled={processando || imgAtiva.regioes.length === 0}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-800 font-semibold inline-flex items-center gap-1"
                  title="Executar OCR novamente em todas as áreas deste print"
                >
                  <RefreshCw className={`w-3 h-3 ${processando ? 'animate-spin' : ''}`} />
                  <span>Re-ler print</span>
                </button>
              </div>
            </div>

            <MultiRegionCropCanvas
              imagemUrl={imgAtiva.url}
              alt={`Print ${idxAtiva + 1} com áreas selecionadas`}
              regioes={imgAtiva.regioes}
              regiaoAtivaId={regAtiva?.id || null}
              modoDesenho={modoDesenho}
              maxHeightClass="max-h-[340px]"
              onSelecionarRegiao={regId => onSelecionarRegiao(imgAtiva.id, regId)}
              onAdicionarRegiao={crop => onAdicionarRegiao(imgAtiva.id, crop)}
              onAtualizarCropRegiao={(regId, crop, finalizou) =>
                onAtualizarCropRegiao(imgAtiva.id, regId, crop, finalizou)
              }
              onRemoverRegiao={regId => onRemoverRegiao(imgAtiva.id, regId)}
              onFinalizarNovaRegiao={() => setModoDesenho('auto')}
            />

            <p className="text-[11px] text-slate-500">
              Clique em uma área para focar, arraste para mover ou puxe os cantos para refinar o recorte.
              {modoDesenho === 'nova' && (
                <strong className="text-emerald-700"> Arraste na imagem para marcar a nova área.</strong>
              )}
            </p>
          </div>

          {/* Card dedicado da Área Selecionada (recorte exato enviado ao OCR) */}
          <div className="bg-slate-50 rounded-2xl border border-slate-200 p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-800">
                {regAtiva
                  ? `Área selecionada: ${regAtiva.rotulo}`
                  : 'Nenhuma área selecionada neste print'}
              </span>
              {regAtiva && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setMostrarPeB(prev => !prev)}
                    className={`px-2 py-1 rounded-lg font-semibold inline-flex items-center gap-1 border ${
                      mostrarPeB
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    <Eye className="w-3 h-3" />
                    <span>{mostrarPeB ? 'Ver original' : 'Ver P&B'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRelerRegiao(imgAtiva.id, regAtiva.id)}
                    disabled={processando}
                    className={`px-2.5 py-1 rounded-lg font-bold inline-flex items-center gap-1 ${
                      regAtiva.recorteAlterado || regAtiva.status === 'pendente'
                        ? 'bg-amber-500 hover:bg-amber-600 text-slate-950'
                        : 'bg-emerald-700 hover:bg-emerald-800 text-white'
                    } disabled:opacity-50`}
                  >
                    {regAtiva.status === 'lendo' ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3 h-3" />
                    )}
                    <span>
                      {regAtiva.recorteAlterado ? 'Re-ler área' : 'Ler área'}
                    </span>
                  </button>
                </div>
              )}
            </div>

            {regAtiva ? (
              <>
                <div className="bg-white border border-slate-200 rounded-xl p-2 flex items-center justify-center min-h-[100px]">
                  {mostrarPeB && previaPeBUrl ? (
                    <img
                      src={previaPeBUrl}
                      alt={`Prévia P&B de ${regAtiva.rotulo}`}
                      className="max-h-40 w-auto object-contain rounded"
                    />
                  ) : regAtiva.thumbUrl ? (
                    <img
                      src={regAtiva.thumbUrl}
                      alt={`Recorte de ${regAtiva.rotulo}`}
                      className="max-h-40 w-auto object-contain rounded"
                    />
                  ) : (
                    <span className="text-xs text-slate-400">
                      Recorte ainda sem prévia processada.
                    </span>
                  )}
                </div>

                {/* Ajuste rápido de filtro / agrupamento para re-ler se precisar */}
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <select
                    value={preset}
                    onChange={e => onTrocarPreset(e.target.value as PresetPreprocessamento)}
                    aria-label="Filtro de imagem para leitura"
                    className="bg-white border border-slate-300 rounded-lg px-2 py-1 font-semibold text-slate-800"
                  >
                    {presetsInfo.map(p => (
                      <option key={p.id} value={p.id}>
                        Filtro: {p.rotulo}
                      </option>
                    ))}
                  </select>
                  <select
                    value={modoAgrupamento}
                    onChange={e => onTrocarModoAgrupamento(e.target.value as ModoAgrupamentoLeitura)}
                    aria-label="Agrupamento de números"
                    className="bg-white border border-slate-300 rounded-lg px-2 py-1 font-semibold text-slate-800"
                  >
                    <option value="auto">Agrupar: Automático</option>
                    <option value="bloco_unico">Agrupar: 1 único jogo</option>
                    <option value="por_linha">Agrupar: 1 jogo por linha</option>
                    <option value="sequencia_continua">Agrupar: Fixar N dez.</option>
                  </select>
                  {modoAgrupamento === 'sequencia_continua' && (
                    <input
                      type="number"
                      min={faixaLoteria.minAposta}
                      max={faixaLoteria.maxAposta}
                      value={tamanhoSequencia}
                      onChange={e =>
                        onTrocarTamanhoSequencia(
                          Math.max(
                            faixaLoteria.minAposta,
                            Math.min(
                              faixaLoteria.maxAposta,
                              Number(e.target.value) || faixaLoteria.minAposta
                            )
                          )
                        )
                      }
                      aria-label="Quantidade de dezenas por jogo"
                      className="w-14 bg-white border border-slate-300 rounded-lg px-2 py-1 font-mono font-bold text-center"
                    />
                  )}
                </div>
              </>
            ) : (
              <p className="text-xs text-slate-500">
                Desenhe pelo menos uma área no print acima para ver a prévia recortada e extrair os números.
              </p>
            )}
          </div>
        </div>

        {/* Coluna Direita: Prévia dos números extraídos por área + edição manual */}
        <div className="lg:col-span-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-slate-900">
              Prévia dos números extraídos ({jogosResumoImg.validos} jogo
              {jogosResumoImg.validos === 1 ? '' : 's'} válido
              {jogosResumoImg.validos === 1 ? '' : 's'})
            </span>
            {temPendenteOuAlterada && (
              <span className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                Há área alterada/pendente
              </span>
            )}
          </div>

          {imgAtiva.regioes.length === 0 ? (
            <div className="border-2 border-dashed border-slate-300 rounded-2xl p-6 text-center text-xs text-slate-500">
              Marque as áreas onde os jogos estão no print ao lado.
            </div>
          ) : (
            <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
              {imgAtiva.regioes.map((reg, regIdx) => {
                const ativa = reg.id === regAtiva?.id;
                const precisaReler = Boolean(reg.recorteAlterado) || reg.status === 'pendente';

                return (
                  <div
                    key={reg.id}
                    onClick={() => onSelecionarRegiao(imgAtiva.id, reg.id)}
                    className={`rounded-2xl border p-3 transition-all space-y-2.5 cursor-pointer ${
                      ativa
                        ? 'bg-emerald-50/40 border-emerald-500 shadow-xs'
                        : precisaReler
                          ? 'bg-amber-50/50 border-amber-300'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    {/* Cabeçalho da área */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-6 h-6 rounded-lg text-[11px] font-bold flex items-center justify-center shrink-0 ${
                            ativa
                              ? 'bg-emerald-700 text-white'
                              : precisaReler
                                ? 'bg-amber-400 text-slate-950'
                                : 'bg-slate-200 text-slate-800'
                          }`}
                        >
                          {regIdx + 1}
                        </span>
                        <div className="min-w-0">
                          <span className="font-bold text-xs text-slate-900 block truncate">
                            {reg.rotulo}
                          </span>
                          <span className="text-[10px] text-slate-500 block">
                            {reg.status === 'lendo'
                              ? 'Lendo números...'
                              : reg.recorteAlterado
                                ? 'Recorte ajustado — clique em Re-ler'
                                : reg.status === 'pendente'
                                  ? 'Aguardando leitura OCR'
                                  : reg.status === 'erro'
                                    ? 'Falha na leitura — re-leia ou digite abaixo'
                                    : `${reg.jogos.length} jogo(s)${
                                        typeof reg.confianca === 'number' && reg.confianca > 0
                                          ? ` · Confiança ${reg.confianca}%`
                                          : ''
                                      }`}
                          </span>
                        </div>
                      </div>

                      <div
                        className="flex flex-wrap items-center gap-1"
                        onClick={e => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => onRelerRegiao(imgAtiva.id, reg.id)}
                          disabled={processando}
                          className={`px-2 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 ${
                            precisaReler
                              ? 'bg-amber-500 hover:bg-amber-600 text-slate-950'
                              : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                          } disabled:opacity-50`}
                          title="Re-ler apenas esta área"
                        >
                          <RefreshCw
                            className={`w-3 h-3 ${reg.status === 'lendo' ? 'animate-spin' : ''}`}
                          />
                          <span>{precisaReler ? 'Re-ler' : 'Ler'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onAdicionarJogoManual(imgAtiva.id, reg.id)}
                          className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1"
                          title="Adicionar um jogo manualmente nesta área"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Jogo</span>
                        </button>
                        {reg.textoBruto && (
                          <button
                            type="button"
                            onClick={() =>
                              setMostrarTextoRegiaoId(prev =>
                                prev === reg.id ? null : reg.id
                              )
                            }
                            className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-slate-900 text-[11px] font-semibold"
                          >
                            Texto
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onRemoverRegiao(imgAtiva.id, reg.id)}
                          aria-label={`Remover ${reg.rotulo}`}
                          className="p-1 rounded-lg hover:bg-rose-100 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {mostrarTextoRegiaoId === reg.id && reg.textoBruto && (
                      <pre
                        onClick={e => e.stopPropagation()}
                        className="bg-slate-900 text-emerald-300 rounded-xl p-2 text-[10px] font-mono whitespace-pre-wrap overflow-x-auto max-h-24"
                      >
                        {reg.textoBruto}
                      </pre>
                    )}

                    {/* Miniatura da própria área + jogos detectados */}
                    {reg.jogos.length === 0 ? (
                      <div className="text-[11px] text-slate-500 bg-slate-50 rounded-xl px-3 py-2 border border-dashed border-slate-300">
                        {reg.status === 'lendo'
                          ? 'Extraindo números desta área...'
                          : reg.status === 'pendente'
                            ? 'Clique em "Ler" para extrair os números desta área.'
                            : 'Nenhum jogo válido extraído. Ajuste o recorte, troque o filtro ou clique em "+ Jogo" para digitar.'}
                      </div>
                    ) : (
                      <div className="space-y-2" onClick={e => e.stopPropagation()}>
                        {reg.jogos.map((j, jIdx) => {
                          const editKey = `${reg.id}:${j.id}`;
                          const editando = editandoLinhaKey === editKey;
                          return (
                            <div
                              key={j.id}
                              className={`rounded-xl border p-2.5 space-y-2 ${
                                j.selecionado && j.valido
                                  ? 'bg-white border-emerald-300'
                                  : j.valido
                                    ? 'bg-slate-50 border-slate-200'
                                    : 'bg-amber-50 border-amber-300'
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                <label className="flex items-center gap-1.5 font-bold text-slate-800 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={j.selecionado && j.valido}
                                    disabled={!j.valido}
                                    onChange={() =>
                                      onAtualizarJogosRegiao(imgAtiva.id, reg.id, prev =>
                                        prev.map(item =>
                                          item.id === j.id
                                            ? { ...item, selecionado: !item.selecionado }
                                            : item
                                        )
                                      )
                                    }
                                    className="w-3.5 h-3.5 accent-emerald-700 rounded"
                                  />
                                  <span>Jogo {jIdx + 1}</span>
                                  {j.valido ? (
                                    <span className="text-emerald-700 font-semibold">
                                      ({j.dezenas.length} dez.)
                                    </span>
                                  ) : (
                                    <span className="text-amber-800 font-semibold">
                                      ({j.dezenas.length} dez. · {j.aviso})
                                    </span>
                                  )}
                                </label>
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditandoLinhaKey(editKey);
                                      setEditandoLinhaTexto(
                                        j.dezenas.map(formatarDezenaBilhete).join(' ')
                                      );
                                    }}
                                    aria-label={`Editar números do jogo ${jIdx + 1} de ${reg.rotulo}`}
                                    className="p-1 rounded-md hover:bg-slate-100 text-slate-600"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onAtualizarJogosRegiao(imgAtiva.id, reg.id, prev =>
                                        prev.filter(item => item.id !== j.id)
                                      )
                                    }
                                    aria-label={`Remover jogo ${jIdx + 1} de ${reg.rotulo}`}
                                    className="p-1 rounded-md hover:bg-rose-100 text-slate-400 hover:text-rose-600"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              {editando ? (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <input
                                    type="text"
                                    value={editandoLinhaTexto}
                                    onChange={e => setEditandoLinhaTexto(e.target.value)}
                                    onKeyDown={e => {
                                      if (e.key === 'Enter') confirmarEdicaoLinha(reg.id, j.id);
                                      if (e.key === 'Escape') {
                                        e.stopPropagation();
                                        setEditandoLinhaKey(null);
                                        setEditandoLinhaTexto('');
                                      }
                                    }}
                                    placeholder="Ex: 04 12 23 35 48 59"
                                    autoFocus
                                    className="flex-1 min-w-[140px] bg-white border border-emerald-500 rounded-lg px-2.5 py-1 text-xs font-mono text-slate-900"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => confirmarEdicaoLinha(reg.id, j.id)}
                                    className="px-2.5 py-1 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-[11px] font-bold inline-flex items-center gap-1"
                                  >
                                    <Check className="w-3 h-3" />
                                    <span>Aplicar</span>
                                  </button>
                                </div>
                              ) : (
                                <div className="flex flex-wrap items-center gap-1">
                                  {j.dezenas.map(d => (
                                    <button
                                      key={`${j.id}-${d}`}
                                      type="button"
                                      onClick={() => removerDezena(reg.id, j.id, d)}
                                      title="Toque para remover este número"
                                      className="w-7 h-7 rounded-full font-mono text-[11px] font-bold text-white flex items-center justify-center shadow-2xs hover:bg-rose-600 transition-colors"
                                      style={{ backgroundColor: configLoteria.corTema.primaryHex }}
                                    >
                                      {formatarDezenaBilhete(d)}
                                    </button>
                                  ))}
                                  <div className="inline-flex items-center gap-1 ml-0.5">
                                    <input
                                      type="number"
                                      min={faixaLoteria.min}
                                      max={faixaLoteria.max}
                                      value={inputAddNumero[editKey] || ''}
                                      onChange={e =>
                                        setInputAddNumero(prev => ({
                                          ...prev,
                                          [editKey]: e.target.value,
                                        }))
                                      }
                                      onKeyDown={e => {
                                        if (e.key === 'Enter') adicionarDezena(reg.id, j.id);
                                      }}
                                      placeholder="+"
                                      aria-label={`Adicionar dezena no jogo ${jIdx + 1} de ${reg.rotulo}`}
                                      className="w-10 h-7 rounded-full border border-dashed border-slate-400 bg-white text-center text-[11px] font-mono font-bold text-slate-800 focus:border-emerald-600 focus:outline-none"
                                    />
                                    {(inputAddNumero[editKey] || '').trim() && (
                                      <button
                                        type="button"
                                        onClick={() => adicionarDezena(reg.id, j.id)}
                                        className="px-1.5 h-7 rounded-full bg-slate-900 text-white text-[10px] font-bold"
                                      >
                                        Add
                                      </button>
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Bloco obrigatório de confirmação deste print */}
          <div
            className={`rounded-2xl border p-3.5 space-y-2.5 ${
              imgAtiva.confirmada
                ? 'bg-emerald-50 border-emerald-400'
                : statusConfirmarAtiva.pode
                  ? 'bg-white border-emerald-300'
                  : 'bg-amber-50/70 border-amber-300'
            }`}
          >
            {!statusConfirmarAtiva.pode && (
              <p className="text-[11px] text-amber-900 font-semibold flex items-start gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                <span>{statusConfirmarAtiva.motivo}</span>
              </p>
            )}

            <button
              type="button"
              disabled={!statusConfirmarAtiva.pode || processando}
              onClick={() => onAlternarConfirmacao(imgAtiva.id, !imgAtiva.confirmada)}
              className={`w-full py-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 transition-all tap-press ${
                imgAtiva.confirmada
                  ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                  : statusConfirmarAtiva.pode
                    ? 'bg-slate-900 hover:bg-emerald-700 text-white'
                    : 'bg-slate-200 text-slate-500 cursor-not-allowed'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {imgAtiva.confirmada
                  ? `Print ${idxAtiva + 1} confirmado (clique para revisar novamente)`
                  : `Confirmar Print ${idxAtiva + 1} de ${filaImagens.length} (${jogosResumoImg.selecionados} jogo${jogosResumoImg.selecionados === 1 ? '' : 's'})`}
              </span>
            </button>

            <button
              type="button"
              disabled={!resumoConfirmacao.podeAvancar || processando}
              onClick={onAvancarParaSalvar}
              className="w-full py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-200 disabled:text-slate-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all tap-press shadow-xs"
            >
              <span>
                {resumoConfirmacao.podeAvancar
                  ? 'Concluir Refinamento e Ir para Salvar'
                  : `Confirme todos os prints para avançar (${resumoConfirmacao.confirmadas}/${resumoConfirmacao.total})`}
              </span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
