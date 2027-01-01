import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Concurso, TipoLoteria } from '../types/lottery';
import { LOTERIAS_CONFIG } from '../data/lotteryConstants';
import { UserBetsService } from '../services/userBetsService';
import { DbService } from '../services/dbService';
import {
  ItemResultadoLote,
  JogoConsolidadoLote,
  JogoDetectado,
  ModoAgrupamentoLeitura,
  ResultadoParseBilhete,
  consolidarResultadosLote,
  extrairJogosDeTexto,
  formatarDezenaBilhete,
  normalizarDataBr,
  obterFaixaDezenasLoteria,
  validarJogoEditado,
} from '../services/betImageParser';
import {
  PresetPreprocessamento,
  RegiaoRecorteNormalizada,
  gerarThumbnailRecorte,
  processarRecorteCanvas,
  resolverPresetEfetivo,
} from '../services/imagePreprocessService';
import { ProgressoOcr, lerBilhetePorImagem } from '../services/ocrReaderService';
import {
  REGIAO_IMAGEM_INTEIRA,
  RegiaoSelecaoImagem,
  gerarResultadosLoteDeSelecoes,
  reordenarRotulosRegioes,
  todosPrintsTemRegioes,
  proximoIdNaoConfirmado,
} from '../services/ocrSelectionHelper';
import { MultiRegionCropCanvas } from './MultiRegionCropCanvas';
import { ImagemFilaCompleta, TicketRefinementStep } from './TicketRefinementStep';
import {
  Camera,
  Upload,
  ClipboardPaste,
  X,
  ScanLine,
  Check,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  Plus,
  Trash2,
  Eye,
  BookmarkPlus,
  ShieldCheck,
  Loader2,
  Maximize2,
  Edit3,
  Layers,
  Calendar,
  Star,
  Merge,
  RefreshCw,
} from 'lucide-react';

export interface TicketScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  loteriaInicial: TipoLoteria;
  concursos?: Concurso[];
  onJogosSalvos?: (quantidade: number, loteria: TipoLoteria) => void;
  /** Quando aberto a partir do Conferidor, permite carregar um único jogo direto no volante */
  onUsarJogoNoConferidor?: (dezenas: number[], loteria: TipoLoteria, concursoSugerido?: number) => void;
}

type AbaEntrada = 'imagem' | 'camera' | 'texto';

type ItemFilaImagem = ImagemFilaCompleta;

const CROP_TUDO: RegiaoRecorteNormalizada = { ...REGIAO_IMAGEM_INTEIRA };

const PRESETS_INFO: Array<{ id: PresetPreprocessamento; rotulo: string; dica: string }> = [
  { id: 'auto_claro', rotulo: 'Automático', dica: 'Detecta prints claros ou app colorido' },
  { id: 'app_caixa_colorido', rotulo: 'App Colorido', dica: 'Fundo verde/azul/roxo e bolinhas com borda' },
  { id: 'alto_contraste', rotulo: 'Alto Contraste', dica: 'Preto e branco forte para papel térmico' },
  { id: 'invertido_escuro', rotulo: 'Bolas Escuras', dica: 'Números brancos em tema escuro/bolinha cheia' },
  { id: 'original', rotulo: 'Original', dica: 'Sem filtros aplicados' },
];

export const TicketScannerModal: React.FC<TicketScannerModalProps> = ({
  isOpen,
  onClose,
  loteriaInicial,
  concursos = [],
  onJogosSalvos,
  onUsarJogoNoConferidor,
}) => {
  const [loteria, setLoteria] = useState<TipoLoteria>(loteriaInicial);
  const [aba, setAba] = useState<AbaEntrada>('imagem');
  const [etapa, setEtapa] = useState<'entrada' | 'refinamento' | 'revisao'>('entrada');
  const [origemRevisao, setOrigemRevisao] = useState<'imagem' | 'texto'>('imagem');

  // Fila de imagens carregadas / capturadas (suporta 1 ou vários prints, cada um com múltiplas seleções)
  const [filaImagens, setFilaImagens] = useState<ItemFilaImagem[]>([]);
  const [imagemAtivaId, setImagemAtivaId] = useState<string | null>(null);
  const [modoDesenhoEntrada, setModoDesenhoEntrada] = useState<'auto' | 'nova'>('auto');
  const [resultadosLote, setResultadosLote] = useState<ItemResultadoLote[]>([]);
  const [revisaoThumbId, setRevisaoThumbId] = useState<string | null>(null);
  const [temConflitoConcursos, setTemConflitoConcursos] = useState(false);
  const [concursosDistintos, setConcursosDistintos] = useState<number[]>([]);
  const [preset, setPreset] = useState<PresetPreprocessamento>('auto_claro');
  const [mostrarPreviaTratada, setMostrarPreviaTratada] = useState(false);
  const [previaTratadaUrl, setPreviaTratadaUrl] = useState<string | null>(null);
  const [thumbnailRecorteUrl, setThumbnailRecorteUrl] = useState<string | null>(null);

  const itemAtivo = filaImagens.find(it => it.id === imagemAtivaId) || filaImagens[0] || null;
  const imagemUrl = itemAtivo?.url || null;
  const regiaoAtivaEntrada =
    itemAtivo?.regioes.find(r => r.id === itemAtivo.regiaoAtivaId) ||
    itemAtivo?.regioes[0] ||
    null;
  const crop = regiaoAtivaEntrada?.crop || CROP_TUDO;
  const imagemObjRef = useRef<HTMLImageElement | null>(null);
  imagemObjRef.current = itemAtivo?.img || null;
  const fileSeqRef = useRef(0);
  const regiaoSeqRef = useRef(0);

  // Câmera ao vivo
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraAtiva, setCameraAtiva] = useState(false);
  const [erroCamera, setErroCamera] = useState<string | null>(null);

  // Texto colado
  const [textoColado, setTextoColado] = useState('');

  // Opções de parser
  const configLoteria = LOTERIAS_CONFIG[loteria] || LOTERIAS_CONFIG.megasena;
  const faixaLoteria = obterFaixaDezenasLoteria(loteria);
  const [modoAgrupamento, setModoAgrupamento] = useState<ModoAgrupamentoLeitura>('auto');
  const [tamanhoSequencia, setTamanhoSequencia] = useState<number>(configLoteria.minAposta);
  const [lerCabecalho, setLerCabecalho] = useState(true);

  // Estado de OCR e erros
  const [processando, setProcessando] = useState(false);
  const [progresso, setProgresso] = useState<ProgressoOcr | null>(null);
  const [erroMsg, setErroMsg] = useState<string | null>(null);
  const [textoOcrBruto, setTextoOcrBruto] = useState('');
  const [confiancaOcr, setConfiancaOcr] = useState<number | null>(null);
  const [mostrarTextoBruto, setMostrarTextoBruto] = useState(false);

  // Revisão e salvamento
  const [jogosDetectados, setJogosDetectados] = useState<Array<JogoDetectado & Partial<JogoConsolidadoLote>>>([]);
  const [rotulosJogos, setRotulosJogos] = useState<Record<string, string>>({});
  const [concursoAlvoStr, setConcursoAlvoStr] = useState('');
  const [concursoFinalStr, setConcursoFinalStr] = useState('');
  const [dataSorteioStr, setDataSorteioStr] = useState('');
  const [dataEmissaoNota, setDataEmissaoNota] = useState<string | null>(null);
  const [rotuloEspecialStr, setRotuloEspecialStr] = useState('');
  const [cabecalhoAutoDetectado, setCabecalhoAutoDetectado] = useState(false);
  const [loteriaAutoNota, setLoteriaAutoNota] = useState<string | null>(null);
  const [efetivamenteJogada, setEfetivamenteJogada] = useState(true);
  const [conferirAoSalvar, setConferirAoSalvar] = useState(true);
  const [inputAddNumero, setInputAddNumero] = useState<Record<string, string>>({});
  const [editandoLinhaId, setEditandoLinhaId] = useState<string | null>(null);
  const [editandoLinhaTexto, setEditandoLinhaTexto] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mobileCameraInputRef = useRef<HTMLInputElement | null>(null);

  const pararCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraAtiva(false);
  }, []);

  // Sincroniza loteria inicial e reinicia fluxo ao abrir modal; limpa câmera ao fechar
  useEffect(() => {
    if (isOpen) {
      setLoteria(loteriaInicial);
      setTamanhoSequencia((LOTERIAS_CONFIG[loteriaInicial] || LOTERIAS_CONFIG.megasena).minAposta);
      setAba('imagem');
      setEtapa('entrada');
      setOrigemRevisao('imagem');
      setFilaImagens([]);
      setImagemAtivaId(null);
      setModoDesenhoEntrada('auto');
      setResultadosLote([]);
      setRevisaoThumbId(null);
      setTemConflitoConcursos(false);
      setConcursosDistintos([]);
      setMostrarPreviaTratada(false);
      setPreviaTratadaUrl(null);
      setThumbnailRecorteUrl(null);
      setTextoColado('');
      setTextoOcrBruto('');
      setConfiancaOcr(null);
      setMostrarTextoBruto(false);
      setJogosDetectados([]);
      setRotulosJogos({});
      setConcursoAlvoStr('');
      setConcursoFinalStr('');
      setDataSorteioStr('');
      setDataEmissaoNota(null);
      setRotuloEspecialStr('');
      setCabecalhoAutoDetectado(false);
      setLoteriaAutoNota(null);
      setErroMsg(null);
    } else {
      pararCamera();
    }
  }, [isOpen, loteriaInicial, pararCamera]);

  useEffect(() => {
    setTamanhoSequencia(configLoteria.minAposta);
  }, [loteria, configLoteria.minAposta]);

  useEffect(() => {
    return () => {
      pararCamera();
    };
  }, [pararCamera]);

  // Fecha com Escape (mas se estiver editando uma linha, cancela apenas a edição)
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (editandoLinhaId) {
          setEditandoLinhaId(null);
          setEditandoLinhaTexto('');
          return;
        }
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose, editandoLinhaId]);

  const carregarImagemDeDataUrl = useCallback(
    (url: string, nome = 'Captura.png', substituir = false) => {
      setErroMsg(null);
      const img = new Image();
      img.onload = () => {
        const novoItem: ItemFilaImagem = {
          id: `img_${Date.now()}_${++fileSeqRef.current}`,
          nome,
          url,
          img,
          regioes: [],
          regiaoAtivaId: null,
          confirmada: false,
        };
        setFilaImagens(prev => (substituir ? [novoItem] : [...prev, novoItem]));
        setImagemAtivaId(novoItem.id);
        setEtapa('entrada');
        setAba('imagem');
        setMostrarPreviaTratada(false);
      };
      img.onerror = () => {
        setErroMsg('Não foi possível abrir esta imagem. Tente um arquivo PNG, JPG ou WebP.');
      };
      img.src = url;
    },
    []
  );

  const carregarArquivosImagens = useCallback(
    (files: FileList | File[] | null | undefined, substituir = false) => {
      if (!files) return;
      const lista = Array.from(files).filter(f => f && f.type.startsWith('image/'));
      if (lista.length === 0) {
        setErroMsg('Selecione pelo menos um arquivo de imagem (PNG, JPG ou WebP).');
        return;
      }
      setErroMsg(null);
      pararCamera();

      const leituras = lista.map(
        file =>
          new Promise<ItemFilaImagem | null>(resolve => {
            const reader = new FileReader();
            reader.onload = ev => {
              const res = ev.target?.result;
              if (typeof res !== 'string') {
                resolve(null);
                return;
              }
              const img = new Image();
              img.onload = () => {
                resolve({
                  id: `img_${Date.now()}_${++fileSeqRef.current}`,
                  nome: file.name || `Print ${fileSeqRef.current}`,
                  url: res,
                  img,
                  regioes: [],
                  regiaoAtivaId: null,
                  confirmada: false,
                });
              };
              img.onerror = () => resolve(null);
              img.src = res;
            };
            reader.onerror = () => resolve(null);
            reader.readAsDataURL(file);
          })
      );

      Promise.all(leituras).then(resultados => {
        const validos = resultados.filter((it): it is ItemFilaImagem => it !== null);
        if (validos.length === 0) {
          setErroMsg('Não foi possível abrir as imagens selecionadas. Tente arquivos PNG, JPG ou WebP.');
          return;
        }
        setFilaImagens(prev => {
          const prox = substituir ? validos : [...prev, ...validos];
          return prox;
        });
        setImagemAtivaId(prevId => (substituir || !prevId ? validos[0].id : prevId));
        setEtapa('entrada');
        setAba('imagem');
        setMostrarPreviaTratada(false);
      });
    },
    [pararCamera]
  );

  const removerImagemFila = useCallback((idRemover: string) => {
    setFilaImagens(prev => {
      const filtrados = prev.filter(it => it.id !== idRemover);
      setImagemAtivaId(curr => (curr === idRemover ? filtrados[0]?.id || null : curr));
      return filtrados;
    });
    setMostrarPreviaTratada(false);
  }, []);

  // Suporte global a Ctrl+V de 1 ou vários prints enquanto o modal estiver aberto
  useEffect(() => {
    if (!isOpen) return;
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      const estaEmInputTexto =
        target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT');

      const items = e.clipboardData?.items;
      if (!items) return;
      const imagensColadas: File[] = [];
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const blob = items[i].getAsFile();
          if (blob) imagensColadas.push(blob);
        }
      }
      if (imagensColadas.length > 0) {
        e.preventDefault();
        carregarArquivosImagens(imagensColadas, false);
        return;
      }
      // Se não está digitando em campo de texto e colou texto puro, vai para aba de texto
      if (!estaEmInputTexto) {
        const txt = e.clipboardData?.getData('text/plain');
        if (txt && txt.trim()) {
          setTextoColado(txt);
          setAba('texto');
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [isOpen, carregarArquivosImagens]);

  // Atualiza prévia tratada quando o usuário liga "Ver imagem tratada" ou ajusta filtro/recorte/imagem ativa
  useEffect(() => {
    if (!mostrarPreviaTratada || !itemAtivo) {
      setPreviaTratadaUrl(null);
      return;
    }
    try {
      const presetEfetivo = resolverPresetEfetivo(itemAtivo.img, crop, preset);
      const canvas = processarRecorteCanvas(itemAtivo.img, crop, presetEfetivo);
      setPreviaTratadaUrl(canvas.toDataURL('image/png'));
    } catch {
      setPreviaTratadaUrl(null);
    }
  }, [mostrarPreviaTratada, itemAtivo, crop, preset]);

  // Iniciar câmera ao vivo
  const iniciarCamera = useCallback(async () => {
    setErroCamera(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setErroCamera(
        'Seu navegador não liberou câmera ao vivo neste endereço. Use o botão abaixo para tirar foto ou enviar imagem.'
      );
      return;
    }
    try {
      pararCamera();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraAtiva(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 50);
    } catch {
      setErroCamera(
        'Permissão de câmera negada ou câmera indisponível. Você pode usar o botão "Tirar Foto / Galeria" ou colar um print (Ctrl+V).'
      );
    }
  }, [pararCamera]);

  useEffect(() => {
    if (isOpen && aba === 'camera' && etapa === 'entrada') {
      iniciarCamera();
    } else {
      pararCamera();
    }
  }, [isOpen, aba, etapa, iniciarCamera, pararCamera]);

  const capturarQuadroCamera = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);
    const dataUrl = canvas.toDataURL('image/png');
    pararCamera();
    carregarImagemDeDataUrl(dataUrl, `Foto câmera ${filaImagens.length + 1}.png`, false);
  };

  // Gerenciamento de múltiplas regiões de seleção por imagem
  const selecionarRegiaoImagem = useCallback((imgId: string, regId: string) => {
    setFilaImagens(prev =>
      prev.map(it => (it.id === imgId ? { ...it, regiaoAtivaId: regId } : it))
    );
  }, []);

  const adicionarRegiaoImagem = useCallback(
    (imgId: string, novoCrop: RegiaoRecorteNormalizada) => {
      setErroMsg(null);
      const regId = `reg_${Date.now()}_${++regiaoSeqRef.current}`;
      setFilaImagens(prev =>
        prev.map(it => {
          if (it.id !== imgId) return it;
          let thumbUrl: string | undefined;
          try {
            thumbUrl = gerarThumbnailRecorte(it.img, novoCrop, 700);
          } catch {
            thumbUrl = undefined;
          }
          const novaRegiao: RegiaoSelecaoImagem = {
            id: regId,
            rotulo: `Área ${it.regioes.length + 1}`,
            crop: novoCrop,
            status: 'pendente',
            recorteAlterado: false,
            thumbUrl,
            jogos: [],
          };
          const regioesAtualizadas = reordenarRotulosRegioes([...it.regioes, novaRegiao]);
          return {
            ...it,
            regioes: regioesAtualizadas,
            regiaoAtivaId: regId,
            confirmada: false,
          };
        })
      );
    },
    []
  );

  const atualizarCropRegiaoImagem = useCallback(
    (imgId: string, regId: string, novoCrop: RegiaoRecorteNormalizada, finalizou: boolean) => {
      setFilaImagens(prev =>
        prev.map(it => {
          if (it.id !== imgId) return it;
          let novaThumb: string | undefined;
          if (finalizou) {
            try {
              novaThumb = gerarThumbnailRecorte(it.img, novoCrop, 700);
            } catch {
              novaThumb = undefined;
            }
          }
          const regioes = it.regioes.map(r => {
            if (r.id !== regId) return r;
            return {
              ...r,
              crop: novoCrop,
              thumbUrl: finalizou ? novaThumb ?? r.thumbUrl : r.thumbUrl,
              recorteAlterado: finalizou
                ? r.status === 'lido' || r.status === 'erro'
                  ? true
                  : r.recorteAlterado
                : r.recorteAlterado,
            };
          });
          return {
            ...it,
            regioes,
            confirmada: finalizou ? false : it.confirmada,
          };
        })
      );
    },
    []
  );

  const removerRegiaoImagem = useCallback((imgId: string, regId: string) => {
    setFilaImagens(prev =>
      prev.map(it => {
        if (it.id !== imgId) return it;
        const filtradas = reordenarRotulosRegioes(it.regioes.filter(r => r.id !== regId));
        return {
          ...it,
          regioes: filtradas,
          regiaoAtivaId:
            it.regiaoAtivaId === regId ? filtradas[0]?.id || null : it.regiaoAtivaId,
          confirmada: false,
        };
      })
    );
  }, []);

  const usarImagemInteiraComoRegiao = useCallback((imgId: string) => {
    setErroMsg(null);
    const regId = `reg_${Date.now()}_${++regiaoSeqRef.current}`;
    setFilaImagens(prev =>
      prev.map(it => {
        if (it.id !== imgId) return it;
        let thumbUrl: string | undefined;
        try {
          thumbUrl = gerarThumbnailRecorte(it.img, CROP_TUDO, 700);
        } catch {
          thumbUrl = undefined;
        }
        return {
          ...it,
          regioes: [
            {
              id: regId,
              rotulo: 'Área 1',
              crop: { ...CROP_TUDO },
              status: 'pendente',
              recorteAlterado: false,
              thumbUrl,
              jogos: [],
            },
          ],
          regiaoAtivaId: regId,
          confirmada: false,
        };
      })
    );
  }, []);

  const limparRegioesImagem = useCallback((imgId: string) => {
    setFilaImagens(prev =>
      prev.map(it =>
        it.id === imgId
          ? { ...it, regioes: [], regiaoAtivaId: null, confirmada: false }
          : it
      )
    );
  }, []);

  const aplicarConsolidadoLote = (
    itens: ItemResultadoLote[],
    permitirTrocaLoteria = true
  ) => {
    let itensEfetivos = itens;
    let consolidado = consolidarResultadosLote(itensEfetivos);
    let loteriaAlteradaNome: string | null = null;

    if (
      permitirTrocaLoteria &&
      consolidado.loteriaSugerida &&
      consolidado.loteriaSugerida !== loteria
    ) {
      const cfgNova = LOTERIAS_CONFIG[consolidado.loteriaSugerida];
      if (cfgNova) {
        const novaLot = consolidado.loteriaSugerida;
        setLoteria(novaLot);
        loteriaAlteradaNome = cfgNova.nome;
        itensEfetivos = itens.map(it => ({
          ...it,
          parse: extrairJogosDeTexto(it.textoBruto, {
            loteria: novaLot,
            tamanhoJogo: cfgNova.minAposta,
            modoAgrupamento,
          }),
        }));
        consolidado = consolidarResultadosLote(itensEfetivos);
      }
    }

    setResultadosLote(itensEfetivos);
    setRevisaoThumbId(itensEfetivos[0]?.id || null);
    setTemConflitoConcursos(consolidado.temConflitoConcursos);
    setConcursosDistintos(consolidado.concursosDistintos);
    setTextoOcrBruto(consolidado.textoBrutoCombinado);
    setConfiancaOcr(consolidado.confiancaMedia);
    setThumbnailRecorteUrl(itensEfetivos[0]?.thumbUrl || null);
    setJogosDetectados(consolidado.jogos);

    const labels: Record<string, string> = {};
    consolidado.jogos.forEach((j, idx) => {
      labels[j.id] = j.rotuloSugerido || `Bilhete #${idx + 1}`;
    });
    setRotulosJogos(labels);

    const achouMetadado = Boolean(
      consolidado.concursoSugerido ||
        consolidado.concursoFinalSugerido ||
        consolidado.dataSorteioSugerida ||
        consolidado.especialSugerido
    );
    setCabecalhoAutoDetectado(achouMetadado);
    setLoteriaAutoNota(loteriaAlteradaNome);

    setConcursoAlvoStr(consolidado.concursoSugerido ? String(consolidado.concursoSugerido) : '');
    setConcursoFinalStr(
      consolidado.concursoFinalSugerido ? String(consolidado.concursoFinalSugerido) : ''
    );
    setDataSorteioStr(consolidado.dataSorteioSugerida || '');
    setDataEmissaoNota(
      consolidado.datasEmissaoDetectadas.length > 0
        ? consolidado.datasEmissaoDetectadas.join(', ')
        : null
    );
    setRotuloEspecialStr(consolidado.especialSugerido || '');

    setEtapa('revisao');
    return consolidado;
  };

  const aplicarResultadoParse = (
    texto: string,
    parse: ResultadoParseBilhete,
    confianca?: number | null,
    thumb?: string | null,
    permitirTrocaLoteria = true
  ) => {
    return aplicarConsolidadoLote(
      [
        {
          id: 'unico',
          nome: 'Texto colado',
          textoBruto: texto,
          confiancaMedia: confianca ?? 0,
          parse,
          thumbUrl: thumb ?? undefined,
        },
      ],
      permitirTrocaLoteria
    );
  };

  // Executa o mesmo motor OCR local preservando 100% da precisão em uma lista de (imagem, região)
  const executarOcrEmAlvos = async (
    alvos: Array<{ imgId: string; regId: string }>,
    irParaRefinamento: boolean
  ) => {
    if (alvos.length === 0) return;

    setErroMsg(null);
    setProcessando(true);
    const total = alvos.length;
    let falhas = 0;

    try {
      for (let i = 0; i < total; i++) {
        const { imgId, regId } = alvos[i];
        const imgItem = filaImagens.find(it => it.id === imgId);
        const regItem = imgItem?.regioes.find(r => r.id === regId);
        if (!imgItem || !regItem) continue;

        const idxPrint = filaImagens.findIndex(it => it.id === imgId) + 1;
        const prefixo =
          total > 1
            ? `Print ${idxPrint} · ${regItem.rotulo} (${i + 1}/${total}) · `
            : `${regItem.rotulo} · `;

        setFilaImagens(prev =>
          prev.map(it =>
            it.id === imgId
              ? {
                  ...it,
                  confirmada: false,
                  regioes: it.regioes.map(r =>
                    r.id === regId ? { ...r, status: 'lendo' } : r
                  ),
                }
              : it
          )
        );
        setProgresso({
          etapa: `${prefixo}Preparando imagem...`,
          progresso: Math.round((i / total) * 100),
        });

        await new Promise(resolve => setTimeout(resolve, 0));

        try {
          const thumb = gerarThumbnailRecorte(imgItem.img, regItem.crop, 700);
          const res = await lerBilhetePorImagem(
            imgItem.img,
            regItem.crop,
            {
              loteria,
              preset,
              tamanhoJogo: tamanhoSequencia,
              modoAgrupamento,
              lerCabecalho,
            },
            p =>
              setProgresso({
                etapa: `${prefixo}${p.etapa}`,
                progresso: Math.min(
                  99,
                  Math.round(((i + (p.progresso || 0) / 100) / total) * 100)
                ),
              })
          );

          // Mantém auto-detecção de loteria quando houver apenas 1 seleção inicial sem edições
          let parseFinal = res.parse;
          if (
            irParaRefinamento &&
            filaImagens.length === 1 &&
            imgItem.regioes.length === 1 &&
            res.parse.loteriaSugerida &&
            res.parse.loteriaSugerida !== loteria
          ) {
            const cfgNova = LOTERIAS_CONFIG[res.parse.loteriaSugerida];
            if (cfgNova) {
              setLoteria(res.parse.loteriaSugerida);
              parseFinal = extrairJogosDeTexto(res.textoBruto, {
                loteria: res.parse.loteriaSugerida,
                tamanhoJogo: cfgNova.minAposta,
                modoAgrupamento,
              });
            }
          }

          setFilaImagens(prev =>
            prev.map(it =>
              it.id === imgId
                ? {
                    ...it,
                    confirmada: false,
                    regioes: it.regioes.map(r =>
                      r.id === regId
                        ? {
                            ...r,
                            status: 'lido',
                            recorteAlterado: false,
                            textoBruto: res.textoBruto,
                            confianca: res.confiancaMedia,
                            presetUsado: res.presetUtilizado,
                            thumbUrl: thumb,
                            parse: parseFinal,
                            jogos: parseFinal.jogos,
                          }
                        : r
                    ),
                  }
                : it
            )
          );
        } catch {
          falhas++;
          setFilaImagens(prev =>
            prev.map(it =>
              it.id === imgId
                ? {
                    ...it,
                    confirmada: false,
                    regioes: it.regioes.map(r =>
                      r.id === regId
                        ? {
                            ...r,
                            status: 'erro',
                            recorteAlterado: false,
                          }
                        : r
                    ),
                  }
                : it
            )
          );
        }
      }

      if (irParaRefinamento) {
        setImagemAtivaId(prev => prev || filaImagens[0]?.id || null);
        setEtapa('refinamento');
      }

      if (falhas > 0) {
        setErroMsg(
          `${falhas} área(s) falharam na leitura. Ajuste o recorte ou digite os números manualmente na etapa de refinamento.`
        );
      }
    } catch {
      setErroMsg(
        'Não foi possível executar o leitor local de imagem neste navegador. Você ainda pode colar o texto ou digitar os números.'
      );
    } finally {
      setProcessando(false);
      setProgresso(null);
    }
  };

  const handleLerTodasEAvancarRefinamento = async () => {
    if (!todosPrintsTemRegioes(filaImagens)) {
      setErroMsg(
        'Selecione pelo menos 1 área com números em cada print antes de avançar para o refinamento.'
      );
      return;
    }
    const alvos: Array<{ imgId: string; regId: string }> = [];
    for (const it of filaImagens) {
      for (const reg of it.regioes) {
        if (reg.status === 'pendente' || reg.recorteAlterado || reg.status === 'erro') {
          alvos.push({ imgId: it.id, regId: reg.id });
        }
      }
    }
    if (alvos.length === 0) {
      setEtapa('refinamento');
      return;
    }
    await executarOcrEmAlvos(alvos, true);
  };

  const handleLerAreaUnica = async (imgId: string, regId: string) => {
    await executarOcrEmAlvos([{ imgId, regId }], false);
  };

  const handleRelerImagemRefinamento = async (imgId: string) => {
    const imgItem = filaImagens.find(it => it.id === imgId);
    if (!imgItem || imgItem.regioes.length === 0) return;
    await executarOcrEmAlvos(
      imgItem.regioes.map(r => ({ imgId, regId: r.id })),
      false
    );
  };

  const handleAtualizarJogosRegiao = (
    imgId: string,
    regId: string,
    updater: (prev: JogoDetectado[]) => JogoDetectado[]
  ) => {
    setFilaImagens(prev =>
      prev.map(it =>
        it.id === imgId
          ? {
              ...it,
              confirmada: false,
              regioes: it.regioes.map(r =>
                r.id === regId ? { ...r, jogos: updater(r.jogos) } : r
              ),
            }
          : it
      )
    );
  };

  const handleAdicionarJogoManualRegiao = (imgId: string, regId: string) => {
    const novoId = `manual_${Date.now()}_${++regiaoSeqRef.current}`;
    const novo: JogoDetectado = {
      id: novoId,
      dezenas: [],
      linhaOrigem: 'Adicionado manualmente',
      selecionado: false,
      valido: false,
      aviso: `Adicione ${faixaLoteria.minAposta} a ${faixaLoteria.maxAposta} dezenas`,
    };
    handleAtualizarJogosRegiao(imgId, regId, prev => [...prev, novo]);
  };

  const handleAlternarConfirmacaoImagem = (imgId: string, confirmar: boolean) => {
    setErroMsg(null);
    const proximaLista = filaImagens.map(it =>
      it.id === imgId
        ? { ...it, confirmada: confirmar, confirmadaEm: confirmar ? Date.now() : undefined }
        : it
    );
    setFilaImagens(proximaLista);
    if (confirmar) {
      const proxId = proximoIdNaoConfirmado(proximaLista, imgId);
      if (proxId) setImagemAtivaId(proxId);
    }
  };

  const handleConcluirRefinamento = () => {
    if (filaImagens.length === 0 || !filaImagens.every(it => it.confirmada)) {
      setErroMsg('Confirme manualmente todas as imagens antes de avançar para salvar.');
      return;
    }
    setErroMsg(null);
    const itensLote = gerarResultadosLoteDeSelecoes(filaImagens);
    setOrigemRevisao('imagem');
    aplicarConsolidadoLote(itensLote, false);
  };

  const handleLerTextoColado = () => {
    setErroMsg(null);
    if (!textoColado.trim()) {
      setErroMsg('Cole os números do bolão ou comprovante antes de identificar.');
      return;
    }
    const res = extrairJogosDeTexto(textoColado, {
      loteria,
      tamanhoJogo: tamanhoSequencia,
      modoAgrupamento,
    });
    setOrigemRevisao('texto');
    const parseFinal = aplicarResultadoParse(textoColado, res, null, null);
    if (parseFinal.jogos.length === 0) {
      setErroMsg('Não encontrei dezenas válidas no texto colado. Você pode ajustar ou adicionar um jogo manualmente.');
    }
  };

  // Reprocessa cada print separadamente quando o usuário troca modalidade ou agrupamento na revisão
  const reprocessarTextoBruto = (novaLoteria: TipoLoteria, novoModo: ModoAgrupamentoLeitura) => {
    if (resultadosLote.length > 0) {
      const reprocessados = resultadosLote.map(it => ({
        ...it,
        parse: extrairJogosDeTexto(it.textoBruto, {
          loteria: novaLoteria,
          tamanhoJogo: novoModo === 'sequencia_continua' ? tamanhoSequencia : undefined,
          modoAgrupamento: novoModo,
        }),
      }));
      aplicarConsolidadoLote(reprocessados, false);
      return;
    }
    if (!textoOcrBruto.trim()) return;
    const res = extrairJogosDeTexto(textoOcrBruto, {
      loteria: novaLoteria,
      tamanhoJogo: novoModo === 'sequencia_continua' ? tamanhoSequencia : undefined,
      modoAgrupamento: novoModo,
    });
    aplicarResultadoParse(textoOcrBruto, res, confiancaOcr, thumbnailRecorteUrl, false);
  };

  // Edições manuais na etapa de revisão
  const alternarSelecaoJogo = (id: string) => {
    setJogosDetectados(prev =>
      prev.map(j => (j.id === id ? { ...j, selecionado: !j.selecionado } : j))
    );
  };

  const removerDezenaJogo = (id: string, num: number) => {
    setJogosDetectados(prev =>
      prev.map(j => {
        if (j.id !== id) return j;
        const v = validarJogoEditado(
          j.dezenas.filter(d => d !== num),
          loteria
        );
        return { ...j, dezenas: v.dezenas, valido: v.valido, aviso: v.aviso, selecionado: v.valido ? j.selecionado : false };
      })
    );
  };

  const adicionarDezenaJogo = (id: string) => {
    const raw = (inputAddNumero[id] || '').trim();
    if (!raw) return;
    const num = parseInt(raw, 10);
    if (isNaN(num) || num < faixaLoteria.min || num > faixaLoteria.max) {
      setErroMsg(
        `Informe um número entre ${formatarDezenaBilhete(faixaLoteria.min)} e ${formatarDezenaBilhete(faixaLoteria.max)} para ${configLoteria.nome}.`
      );
      return;
    }
    setErroMsg(null);
    setJogosDetectados(prev =>
      prev.map(j => {
        if (j.id !== id) return j;
        const v = validarJogoEditado([...j.dezenas, num], loteria);
        return { ...j, dezenas: v.dezenas, valido: v.valido, aviso: v.aviso, selecionado: v.valido ? true : j.selecionado };
      })
    );
    setInputAddNumero(prev => ({ ...prev, [id]: '' }));
  };

  const iniciarEdicaoLinha = (j: JogoDetectado) => {
    setEditandoLinhaId(j.id);
    setEditandoLinhaTexto(j.dezenas.map(formatarDezenaBilhete).join(' '));
  };

  const confirmarEdicaoLinha = (id: string) => {
    const matches = editandoLinhaTexto.match(/\d+/g) || [];
    const nums = matches.map(m => parseInt(m, 10));
    const v = validarJogoEditado(nums, loteria);
    setJogosDetectados(prev =>
      prev.map(j =>
        j.id === id
          ? { ...j, dezenas: v.dezenas, valido: v.valido, aviso: v.aviso, selecionado: v.valido }
          : j
      )
    );
    setEditandoLinhaId(null);
    setEditandoLinhaTexto('');
  };

  const removerJogo = (id: string) => {
    setJogosDetectados(prev => prev.filter(j => j.id !== id));
  };

  const juntarComAnterior = (id: string) => {
    setJogosDetectados(prev => {
      const idx = prev.findIndex(j => j.id === id);
      if (idx <= 0) return prev;
      const anterior = prev[idx - 1];
      const atual = prev[idx];
      const v = validarJogoEditado([...anterior.dezenas, ...atual.dezenas], loteria);
      const mesclado = {
        ...anterior,
        dezenas: v.dezenas,
        linhaOrigem: `${anterior.linhaOrigem} · ${atual.linhaOrigem}`,
        valido: v.valido,
        aviso: v.aviso,
        selecionado: v.valido,
      };
      return [...prev.slice(0, idx - 1), mesclado, ...prev.slice(idx + 1)];
    });
  };

  const adicionarJogoManual = () => {
    const novoId = `manual_${Date.now()}`;
    const novo: JogoDetectado = {
      id: novoId,
      dezenas: [],
      linhaOrigem: 'Adicionado manualmente',
      selecionado: false,
      valido: false,
      aviso: `Adicione ${faixaLoteria.minAposta} a ${faixaLoteria.maxAposta} dezenas`,
    };
    setJogosDetectados(prev => [...prev, novo]);
    setRotulosJogos(prev => ({ ...prev, [novoId]: `Bilhete #${jogosDetectados.length + 1}` }));
    setEditandoLinhaId(novoId);
    setEditandoLinhaTexto('');
  };

  const jogosSelecionados = jogosDetectados.filter(j => j.selecionado && j.valido);
  const resumoTamanhos = Array.from(
    jogosDetectados.reduce((acc, j) => {
      const len = j.dezenas.length;
      if (len > 0) acc.set(len, (acc.get(len) || 0) + 1);
      return acc;
    }, new Map<number, number>())
  )
    .sort((a, b) => a[0] - b[0])
    .map(([tam, qtd]) => `${qtd} de ${tam} dez.`)
    .join(' · ');

  const handleSalvarSelecionados = () => {
    if (jogosSelecionados.length === 0) {
      setErroMsg('Selecione pelo menos 1 jogo válido para salvar.');
      return;
    }

    const concursoNum = parseInt(concursoAlvoStr.trim(), 10);
    const concursoAlvo = !isNaN(concursoNum) && concursoNum > 0 ? concursoNum : undefined;

    const concursoFimNum = parseInt(concursoFinalStr.trim(), 10);
    const concursoFinal =
      concursoAlvo && !isNaN(concursoFimNum) && concursoFimNum > concursoAlvo
        ? concursoFimNum
        : undefined;

    const dataSorteioBr = dataSorteioStr.trim()
      ? normalizarDataBr(dataSorteioStr.trim()) || dataSorteioStr.trim()
      : undefined;

    const rotuloEspecial = rotuloEspecialStr.trim() || undefined;

    const criadasIds: string[] = [];

    if (temConflitoConcursos) {
      // Quando os prints têm concursos diferentes, salva cada jogo respeitando o concurso da sua imagem de origem
      const grupos = new Map<
        string,
        {
          concursoAlvo?: number;
          concursoFinal?: number;
          dataSorteioAlvo?: string;
          rotuloEspecial?: string;
          itens: Array<{ dezenas: number[]; nomeRotulo: string }>;
        }
      >();

      jogosSelecionados.forEach((j, idx) => {
        const conc = j.concursoSugerido ?? concursoAlvo;
        const concFim = j.concursoFinalSugerido ?? concursoFinal;
        const dataS = j.dataSorteioSugerida ?? dataSorteioBr;
        const esp = j.rotuloEspecialSugerido ?? rotuloEspecial;
        const chave = `${conc ?? ''}|${concFim ?? ''}|${dataS ?? ''}|${esp ?? ''}`;
        if (!grupos.has(chave)) {
          grupos.set(chave, {
            concursoAlvo: conc,
            concursoFinal: concFim,
            dataSorteioAlvo: dataS,
            rotuloEspecial: esp,
            itens: [],
          });
        }
        grupos.get(chave)!.itens.push({
          dezenas: j.dezenas,
          nomeRotulo: rotulosJogos[j.id]?.trim() || `Bilhete lido #${idx + 1}`,
        });
      });

      grupos.forEach(grupo => {
        const salvas = UserBetsService.salvarLoteApostas(
          grupo.itens,
          loteria,
          efetivamenteJogada,
          grupo.concursoAlvo,
          {
            concursoFinal: grupo.concursoFinal,
            dataSorteioAlvo: grupo.dataSorteioAlvo,
            rotuloEspecial: grupo.rotuloEspecial,
          }
        );
        criadasIds.push(...salvas.map(c => c.id));
      });
    } else {
      const criadas = UserBetsService.salvarLoteApostas(
        jogosSelecionados.map((j, idx) => ({
          dezenas: j.dezenas,
          nomeRotulo: rotulosJogos[j.id]?.trim() || `Bilhete lido #${idx + 1}`,
        })),
        loteria,
        efetivamenteJogada,
        concursoAlvo,
        {
          concursoFinal,
          dataSorteioAlvo: dataSorteioBr,
          rotuloEspecial,
        }
      );
      criadasIds.push(...criadas.map(c => c.id));
    }

    if (conferirAoSalvar && criadasIds.length > 0) {
      const concursosDaLoteria =
        loteria === loteriaInicial && concursos.length > 0
          ? concursos
          : DbService.getConcursos(loteria);
      if (concursosDaLoteria.length > 0) {
        UserBetsService.conferirApostasPorIds(criadasIds, concursosDaLoteria);
      }
    }

    onJogosSalvos?.(criadasIds.length, loteria);
    onClose();
  };

  const handleUsarPrimeiroNoConferidor = () => {
    const alvo = jogosSelecionados[0] || jogosDetectados.find(j => j.dezenas.length > 0);
    if (!alvo || !onUsarJogoNoConferidor) return;
    const concursoNum = parseInt(concursoAlvoStr.trim(), 10);
    onUsarJogoNoConferidor(
      alvo.dezenas,
      loteria,
      !isNaN(concursoNum) && concursoNum > 0 ? concursoNum : undefined
    );
    onClose();
  };

  const handleColarClipboardNoTextarea = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.readText) {
        const txt = await navigator.clipboard.readText();
        if (txt) setTextoColado(txt);
      }
    } catch {
      // Silencioso caso usuário não permita clipboard
    }
  };

  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="scanner-modal-title"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[94vh] flex flex-col overflow-hidden animate-dialog">
        {/* Cabeçalho */}
        <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 shrink-0 bg-slate-50/60">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-700 text-white flex items-center justify-center shrink-0">
              <ScanLine className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 id="scanner-modal-title" className="text-base font-bold text-slate-900 truncate">
                Ler Bilhete ou Print Digital
              </h2>
              <div className="flex items-center gap-2 text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  100% no seu aparelho
                </span>
                <span aria-hidden="true">·</span>
                <span>Sem envio para servidor</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={loteria}
              onChange={e => {
                const nova = e.target.value as TipoLoteria;
                setLoteria(nova);
                if (etapa === 'revisao') {
                  reprocessarTextoBruto(nova, modoAgrupamento);
                }
              }}
              aria-label="Modalidade do bilhete"
              className="bg-white border border-slate-300 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-800"
            >
              {Object.keys(LOTERIAS_CONFIG).map(k => (
                <option key={k} value={k}>
                  {LOTERIAS_CONFIG[k as TipoLoteria].nome}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar leitor"
              className="w-9 h-9 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 flex items-center justify-center transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Corpo rolável */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Alerta de erro/aviso */}
          {erroMsg && (
            <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-2xl px-4 py-3 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>{erroMsg}</span>
            </div>
          )}

          {etapa === 'entrada' ? (
            <>
              {/* Abas de entrada */}
              <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-2xl text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setAba('imagem')}
                  className={`flex-1 min-w-[110px] py-2 px-3 rounded-xl inline-flex items-center justify-center gap-1.5 transition-all tap-press ${
                    aba === 'imagem' ? 'bg-white text-slate-900 shadow-xs font-bold' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5 shrink-0" />
                  <span>Print / Foto</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAba('camera')}
                  className={`flex-1 min-w-[110px] py-2 px-3 rounded-xl inline-flex items-center justify-center gap-1.5 transition-all tap-press ${
                    aba === 'camera' ? 'bg-white text-slate-900 shadow-xs font-bold' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Camera className="w-3.5 h-3.5 shrink-0" />
                  <span>Câmera ao Vivo</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAba('texto')}
                  className={`flex-1 min-w-[110px] py-2 px-3 rounded-xl inline-flex items-center justify-center gap-1.5 transition-all tap-press ${
                    aba === 'texto' ? 'bg-white text-slate-900 shadow-xs font-bold' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ClipboardPaste className="w-3.5 h-3.5 shrink-0" />
                  <span>Colar Texto</span>
                </button>
              </div>

              {/* ABA 1: PRINT / FOTO + RECORTE INTERATIVO */}
              {aba === 'imagem' && (
                <div className="space-y-4">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={e => {
                      carregarArquivosImagens(e.target.files, false);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                  <input
                    ref={mobileCameraInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={e => {
                      carregarArquivosImagens(e.target.files, false);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />

                  {!imagemUrl ? (
                    <div
                      onDragOver={e => e.preventDefault()}
                      onDrop={e => {
                        e.preventDefault();
                        carregarArquivosImagens(e.dataTransfer.files, false);
                      }}
                      className="border-2 border-dashed border-slate-300 hover:border-emerald-500 rounded-3xl p-8 sm:p-10 text-center bg-slate-50/70 transition-colors space-y-4"
                    >
                      <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto">
                        <Upload className="w-7 h-7" />
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm font-bold text-slate-900">
                          Envie um ou vários prints, fotos ou aperte <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-300 text-[11px] font-mono">Ctrl+V</kbd>
                        </p>
                        <p className="text-xs text-slate-500 max-w-md mx-auto">
                          Selecione vários prints do app Caixa, bolões do WhatsApp ou fotos de uma só vez. Você pode conferir o recorte de cada um antes de ler tudo junto.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-bold text-xs inline-flex items-center gap-2 tap-press shadow-xs"
                        >
                          <Upload className="w-4 h-4" />
                          <span>Escolher Print(s) / Foto(s)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => mobileCameraInputRef.current?.click()}
                          className="px-4 py-2.5 bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 rounded-xl font-semibold text-xs inline-flex items-center gap-2 tap-press"
                        >
                          <Camera className="w-4 h-4" />
                          <span>Fotografar agora</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div
                      className="space-y-3"
                      onDragOver={e => e.preventDefault()}
                      onDrop={e => {
                        e.preventDefault();
                        carregarArquivosImagens(e.dataTransfer.files, false);
                      }}
                    >
                      {/* Fila de prints carregados */}
                      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-2.5 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs px-1">
                          <span className="font-bold text-slate-800">
                            {filaImagens.length === 1
                              ? '1 imagem carregada'
                              : `${filaImagens.length} imagens na fila`}
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => fileInputRef.current?.click()}
                              className="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold inline-flex items-center gap-1"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Adicionar mais prints</span>
                            </button>
                            {filaImagens.length > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setFilaImagens([]);
                                  setImagemAtivaId(null);
                                  setMostrarPreviaTratada(false);
                                }}
                                className="px-2.5 py-1 rounded-lg bg-white hover:bg-rose-50 border border-slate-200 text-slate-600 hover:text-rose-700 font-semibold"
                              >
                                Limpar fila
                              </button>
                            )}
                          </div>
                        </div>

                        {filaImagens.length > 1 && (
                          <div className="flex gap-2 overflow-x-auto pb-1">
                            {filaImagens.map((it, idx) => {
                              const ativo = it.id === itemAtivo?.id;
                              const qtdAreas = it.regioes.length;
                              return (
                                <div
                                  key={it.id}
                                  className={`relative shrink-0 w-24 rounded-xl border-2 p-1 bg-white transition-all ${
                                    ativo ? 'border-emerald-600 shadow-xs' : 'border-slate-200 hover:border-slate-300'
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setImagemAtivaId(it.id);
                                      setMostrarPreviaTratada(false);
                                    }}
                                    className="w-full text-left block"
                                    title={`Selecionar ${it.nome}`}
                                  >
                                    <img
                                      src={it.url}
                                      alt={`Print ${idx + 1}: ${it.nome}`}
                                      className="w-full h-14 object-cover rounded-lg bg-slate-100"
                                    />
                                    <span className="block text-[10px] font-bold text-slate-800 truncate mt-1">
                                      Print {idx + 1}
                                    </span>
                                    <span
                                      className={`block text-[9px] font-semibold truncate ${
                                        it.confirmada
                                          ? 'text-emerald-700'
                                          : qtdAreas > 0
                                            ? 'text-sky-700'
                                            : 'text-amber-700'
                                      }`}
                                    >
                                      {it.confirmada
                                        ? 'Confirmado'
                                        : qtdAreas > 0
                                          ? `${qtdAreas} área${qtdAreas === 1 ? '' : 's'}`
                                          : 'Marcar áreas'}
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => removerImagemFila(it.id)}
                                    aria-label={`Remover print ${idx + 1}`}
                                    className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-slate-900 hover:bg-rose-600 text-white flex items-center justify-center shadow-xs"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-700 max-w-lg">
                          Arraste sobre cada jogo para criar <strong>múltiplas áreas</strong> (ex.: Área 1, Área 2, Área 3) — recortar só os números aumenta muito a precisão!
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {itemAtivo && (
                            <>
                              <button
                                type="button"
                                onClick={() => setModoDesenhoEntrada(prev => (prev === 'nova' ? 'auto' : 'nova'))}
                                className={`px-2.5 py-1 rounded-lg font-bold inline-flex items-center gap-1 border transition-colors ${
                                  modoDesenhoEntrada === 'nova'
                                    ? 'bg-emerald-700 text-white border-emerald-700'
                                    : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-100'
                                }`}
                              >
                                <Plus className="w-3 h-3" />
                                <span>{modoDesenhoEntrada === 'nova' ? 'Desenhando...' : 'Nova área'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => usarImagemInteiraComoRegiao(itemAtivo.id)}
                                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold inline-flex items-center gap-1"
                              >
                                <Maximize2 className="w-3 h-3" />
                                <span>Imagem inteira</span>
                              </button>
                              {itemAtivo.regioes.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => limparRegioesImagem(itemAtivo.id)}
                                  className="px-2.5 py-1 rounded-lg bg-white hover:bg-rose-50 border border-slate-200 text-slate-600 hover:text-rose-700 font-semibold"
                                >
                                  Limpar áreas
                                </button>
                              )}
                            </>
                          )}
                          {filaImagens.length === 1 && itemAtivo && (
                            <button
                              type="button"
                              onClick={() => {
                                removerImagemFila(itemAtivo.id);
                                fileInputRef.current?.click();
                              }}
                              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold"
                            >
                              Trocar imagem
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Canvas de múltiplas seleções */}
                      {itemAtivo && (
                        <MultiRegionCropCanvas
                          imagemUrl={itemAtivo.url}
                          alt="Bilhete carregado para seleção de múltiplas áreas"
                          regioes={itemAtivo.regioes}
                          regiaoAtivaId={regiaoAtivaEntrada?.id || null}
                          modoDesenho={modoDesenhoEntrada}
                          maxHeightClass="max-h-[400px]"
                          onSelecionarRegiao={regId => selecionarRegiaoImagem(itemAtivo.id, regId)}
                          onAdicionarRegiao={novoCrop => adicionarRegiaoImagem(itemAtivo.id, novoCrop)}
                          onAtualizarCropRegiao={(regId, novoCrop, finalizou) =>
                            atualizarCropRegiaoImagem(itemAtivo.id, regId, novoCrop, finalizou)
                          }
                          onRemoverRegiao={regId => removerRegiaoImagem(itemAtivo.id, regId)}
                          onFinalizarNovaRegiao={() => setModoDesenhoEntrada('auto')}
                        />
                      )}

                      {/* Lista rápida das áreas selecionadas neste print + prévia de leitura */}
                      {itemAtivo && (
                        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-2 text-xs min-h-[76px]">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-slate-800">
                              Áreas marcadas neste print ({itemAtivo.regioes.length}):
                            </span>
                            {itemAtivo.regioes.length === 0 && (
                              <span className="text-[11px] font-semibold text-amber-800">
                                Arraste sobre os jogos na imagem acima para marcar pelo menos 1 área
                              </span>
                            )}
                          </div>

                          {itemAtivo.regioes.length > 0 && (
                            <div className="flex flex-wrap gap-2">
                              {itemAtivo.regioes.map((reg, rIdx) => {
                                const ativa = reg.id === regiaoAtivaEntrada?.id;
                                return (
                                  <div
                                    key={reg.id}
                                    onClick={() => selecionarRegiaoImagem(itemAtivo.id, reg.id)}
                                    className={`inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl border cursor-pointer transition-all ${
                                      ativa
                                        ? 'bg-emerald-50 border-emerald-500 text-emerald-950 font-bold'
                                        : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                                    }`}
                                  >
                                    <span className="w-5 h-5 rounded-md bg-slate-900 text-white text-[10px] font-bold flex items-center justify-center">
                                      {rIdx + 1}
                                    </span>
                                    <span>{reg.rotulo}</span>
                                    <span className="text-[10px] font-medium text-slate-500">
                                      {reg.status === 'lendo'
                                        ? 'Lendo...'
                                        : reg.recorteAlterado
                                          ? 'Alterada'
                                          : reg.status === 'lido'
                                            ? `${reg.jogos.length} jogo(s)`
                                            : 'Pronta'}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={e => {
                                        e.stopPropagation();
                                        handleLerAreaUnica(itemAtivo.id, reg.id);
                                      }}
                                      disabled={processando}
                                      title={`Testar leitura OCR em ${reg.rotulo}`}
                                      className="p-1 rounded-md hover:bg-emerald-100 text-emerald-700 disabled:opacity-40"
                                    >
                                      <RefreshCw className={`w-3 h-3 ${reg.status === 'lendo' ? 'animate-spin' : ''}`} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={e => {
                                        e.stopPropagation();
                                        removerRegiaoImagem(itemAtivo.id, reg.id);
                                      }}
                                      aria-label={`Remover ${reg.rotulo}`}
                                      className="p-1 rounded-md hover:bg-rose-100 text-slate-400 hover:text-rose-600"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Ajustes finos determinísticos */}
                      <div className="bg-slate-50 rounded-2xl border border-slate-200 p-3.5 space-y-3 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-slate-800">Ajuste fino da leitura:</span>
                          <button
                            type="button"
                            onClick={() => setMostrarPreviaTratada(prev => !prev)}
                            className={`px-2.5 py-1 rounded-lg font-semibold inline-flex items-center gap-1 border transition-colors ${
                              mostrarPreviaTratada
                                ? 'bg-emerald-700 text-white border-emerald-700'
                                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                            }`}
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>{mostrarPreviaTratada ? 'Ocultar prévia P&B' : 'Ver como o leitor enxerga'}</span>
                          </button>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5">
                          {PRESETS_INFO.map(p => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => setPreset(p.id)}
                              title={p.dica}
                              className={`py-2 px-2.5 rounded-xl border text-left transition-all tap-press ${
                                preset === p.id
                                  ? 'bg-emerald-50 border-emerald-500 text-emerald-900 font-bold'
                                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              <span className="block text-xs">{p.rotulo}</span>
                              <span className="block text-[10px] text-slate-500 font-normal leading-tight mt-0.5">
                                {p.dica}
                              </span>
                            </button>
                          ))}
                        </div>

                        <div className="flex flex-wrap items-center gap-3 pt-1">
                          <label className="flex items-center gap-1.5 font-semibold text-slate-700">
                            <Layers className="w-3.5 h-3.5 text-slate-500" />
                            <span>Agrupar:</span>
                            <select
                              value={modoAgrupamento}
                              onChange={e => setModoAgrupamento(e.target.value as ModoAgrupamentoLeitura)}
                              className="bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-semibold text-slate-800"
                            >
                              <option value="auto">Automático (detecta 6, 7, 13, 15... dez.)</option>
                              <option value="bloco_unico">Todo o print em 1 único jogo</option>
                              <option value="por_linha">Forçar 1 jogo por linha</option>
                              <option value="sequencia_continua">Fixar N dezenas por jogo</option>
                            </select>
                          </label>

                          {modoAgrupamento === 'sequencia_continua' && (
                            <label className="flex items-center gap-1.5 font-semibold text-slate-700">
                              <span>Dezenas/jogo:</span>
                              <input
                                type="number"
                                min={faixaLoteria.minAposta}
                                max={faixaLoteria.maxAposta}
                                value={tamanhoSequencia}
                                onChange={e =>
                                  setTamanhoSequencia(
                                    Math.max(
                                      faixaLoteria.minAposta,
                                      Math.min(faixaLoteria.maxAposta, Number(e.target.value) || faixaLoteria.minAposta)
                                    )
                                  )
                                }
                                className="w-16 bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-mono font-bold text-center"
                              />
                            </label>
                          )}

                          <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer ml-auto">
                            <input
                              type="checkbox"
                              checked={lerCabecalho}
                              onChange={e => setLerCabecalho(e.target.checked)}
                              className="accent-emerald-700 rounded"
                            />
                            <span>Ler também cabeçalho (concurso, data e especial)</span>
                          </label>
                        </div>

                        {mostrarPreviaTratada && previaTratadaUrl && (
                          <div className="bg-white border border-slate-200 rounded-xl p-2 text-center space-y-1">
                            <span className="text-[10px] text-slate-500 block">
                              Prévia processada (ideal: números bem pretos sobre fundo bem branco)
                            </span>
                            <img
                              src={previaTratadaUrl}
                              alt="Prévia processada em alto contraste"
                              className="max-h-40 mx-auto rounded border border-slate-100"
                            />
                          </div>
                        )}
                      </div>

                      {/* Botão Ler Áreas e Avançar para Refinamento Obrigatório */}
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={handleLerTodasEAvancarRefinamento}
                          disabled={processando || !todosPrintsTemRegioes(filaImagens)}
                          className="flex-1 min-w-[220px] py-3.5 min-h-[48px] bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 disabled:text-slate-600 text-white rounded-2xl font-bold text-sm inline-flex items-center justify-center gap-2 transition-all tap-press shadow-sm"
                        >
                          {processando ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" />
                              <span>
                                {progresso?.etapa || 'Lendo números...'}
                                {progresso?.progresso ? ` (${progresso.progresso}%)` : ''}
                              </span>
                            </>
                          ) : (
                            <>
                              <ScanLine className="w-4 h-4" />
                              <span>
                                {todosPrintsTemRegioes(filaImagens)
                                  ? `Ler Áreas e Refinar (${filaImagens.reduce(
                                      (acc, it) => acc + it.regioes.length,
                                      0
                                    )} área${
                                      filaImagens.reduce((acc, it) => acc + it.regioes.length, 0) === 1
                                        ? ''
                                        : 's'
                                    })`
                                  : 'Marque pelo menos 1 área em cada print'}
                              </span>
                            </>
                          )}
                        </button>
                      </div>

                      {processando && progresso && (
                        <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-emerald-600 transition-all duration-200"
                            style={{ width: `${Math.max(8, progresso.progresso)}%` }}
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* ABA 2: CÂMERA AO VIVO */}
              {aba === 'camera' && (
                <div className="space-y-3">
                  {erroCamera ? (
                    <div className="rounded-3xl bg-slate-50 border border-slate-200 p-8 text-center space-y-3">
                      <Camera className="w-10 h-10 text-slate-400 mx-auto" />
                      <p className="text-xs text-slate-700 max-w-md mx-auto">{erroCamera}</p>
                      <button
                        type="button"
                        onClick={() => mobileCameraInputRef.current?.click()}
                        className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-bold text-xs inline-flex items-center gap-2 tap-press"
                      >
                        <Camera className="w-4 h-4" />
                        <span>Tirar Foto / Abrir Galeria</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="relative rounded-2xl overflow-hidden bg-slate-950 aspect-video max-h-[380px] flex items-center justify-center">
                        <video
                          ref={videoRef}
                          autoPlay
                          playsInline
                          muted
                          className="w-full h-full object-cover"
                        />
                        {cameraAtiva && (
                          <div className="absolute inset-x-8 inset-y-10 border-2 border-emerald-400/90 rounded-2xl pointer-events-none shadow-[0_0_0_9999px_rgba(15,23,42,0.35)] flex items-end justify-center pb-2">
                            <span className="text-[11px] font-bold text-white bg-slate-950/75 px-2.5 py-1 rounded-full">
                              Enquadre apenas os números do bilhete
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-center gap-2.5">
                        <button
                          type="button"
                          onClick={capturarQuadroCamera}
                          disabled={!cameraAtiva}
                          className="px-6 py-3 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white rounded-2xl font-bold text-sm inline-flex items-center gap-2 tap-press shadow-sm"
                        >
                          <Camera className="w-4 h-4" />
                          <span>Capturar Print Instantâneo</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* ABA 3: COLAR TEXTO (WHATSAPP / APP CAIXA) */}
              {aba === 'texto' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700">
                      Cole os jogos do WhatsApp, PDF ou comprovante digital:
                    </span>
                    <button
                      type="button"
                      onClick={handleColarClipboardNoTextarea}
                      className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold inline-flex items-center gap-1"
                    >
                      <ClipboardPaste className="w-3.5 h-3.5" />
                      <span>Colar agora</span>
                    </button>
                  </div>
                  <textarea
                    value={textoColado}
                    onChange={e => setTextoColado(e.target.value)}
                    rows={6}
                    placeholder={
                      'Exemplo:\nMEGA DA VIRADA\nCONCURSO 2950\nEMISSAO: 15/11/2026\nSORTEIO: 31/12/2026\nJogo 1: 04 12 23 35 48 59'
                    }
                    className="w-full rounded-2xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-emerald-600 focus:outline-none p-3.5 text-xs font-mono text-slate-900"
                  />
                  <button
                    type="button"
                    onClick={handleLerTextoColado}
                    className="w-full py-3 bg-emerald-700 hover:bg-emerald-800 text-white rounded-2xl font-bold text-sm inline-flex items-center justify-center gap-2 tap-press shadow-sm"
                  >
                    <ScanLine className="w-4 h-4" />
                    <span>Identificar Jogos do Texto</span>
                  </button>
                </div>
              )}
            </>
          ) : etapa === 'refinamento' ? (
            /* ETAPA 2: REFINAMENTO MANUAL OBRIGATÓRIO E CONFIRMAÇÃO POR PRINT */
            <TicketRefinementStep
              filaImagens={filaImagens}
              imagemAtivaId={imagemAtivaId}
              loteria={loteria}
              preset={preset}
              modoAgrupamento={modoAgrupamento}
              tamanhoSequencia={tamanhoSequencia}
              presetsInfo={PRESETS_INFO}
              processando={processando}
              onSelecionarImagem={setImagemAtivaId}
              onSelecionarRegiao={selecionarRegiaoImagem}
              onAdicionarRegiao={adicionarRegiaoImagem}
              onAtualizarCropRegiao={atualizarCropRegiaoImagem}
              onRemoverRegiao={removerRegiaoImagem}
              onRelerRegiao={handleLerAreaUnica}
              onRelerImagemInteira={handleRelerImagemRefinamento}
              onTrocarPreset={setPreset}
              onTrocarModoAgrupamento={setModoAgrupamento}
              onTrocarTamanhoSequencia={setTamanhoSequencia}
              onAtualizarJogosRegiao={handleAtualizarJogosRegiao}
              onAdicionarJogoManual={handleAdicionarJogoManualRegiao}
              onAlternarConfirmacao={handleAlternarConfirmacaoImagem}
              onVoltarEntrada={() => {
                setEtapa('entrada');
                setErroMsg(null);
              }}
              onAvancarParaSalvar={handleConcluirRefinamento}
              onErroMsg={setErroMsg}
            />
          ) : (
            /* ETAPA 3: RESUMO FINAL E SALVAMENTO */
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEtapa(origemRevisao === 'imagem' ? 'refinamento' : 'entrada');
                    setErroMsg(null);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>
                    {origemRevisao === 'imagem'
                      ? 'Voltar ao refinamento'
                      : 'Voltar ao texto'}
                  </span>
                </button>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {confiancaOcr !== null && (
                    <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 font-mono font-semibold">
                      Confiança OCR: {confiancaOcr}%
                    </span>
                  )}
                  {textoOcrBruto && (
                    <button
                      type="button"
                      onClick={() => setMostrarTextoBruto(prev => !prev)}
                      className="text-slate-600 hover:text-slate-900 underline font-semibold"
                    >
                      {mostrarTextoBruto ? 'Ocultar texto lido' : 'Ver texto lido'}
                    </button>
                  )}
                </div>
              </div>

              {mostrarTextoBruto && textoOcrBruto && (
                <pre className="bg-slate-900 text-emerald-300 rounded-2xl p-3 text-[11px] font-mono overflow-x-auto max-h-32 whitespace-pre-wrap">
                  {textoOcrBruto}
                </pre>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                {/* Coluna esquerda: thumbnail recortada + opções */}
                <div className="lg:col-span-4 space-y-3">
                  {(resultadosLote.some(r => r.thumbUrl) || thumbnailRecorteUrl) && (
                    <div className="bg-slate-50 rounded-2xl border border-slate-200 p-2.5 space-y-2">
                      <span className="text-[11px] font-bold text-slate-600 block">
                        {resultadosLote.length > 1
                          ? `Compare com os ${resultadosLote.length} recortes confirmados:`
                          : 'Compare com sua área recortada:'}
                      </span>
                      {resultadosLote.length > 1 && (
                        <div className="flex flex-wrap gap-1">
                          {resultadosLote.map(r => {
                            const sel = (revisaoThumbId || resultadosLote[0]?.id) === r.id;
                            return (
                              <button
                                key={r.id}
                                type="button"
                                onClick={() => setRevisaoThumbId(r.id)}
                                className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition-colors ${
                                  sel
                                    ? 'bg-emerald-700 text-white border-emerald-700'
                                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                                }`}
                              >
                                {r.nome} ({r.parse.jogos.length})
                              </button>
                            );
                          })}
                        </div>
                      )}
                      {(() => {
                        const itemThumb =
                          resultadosLote.find(r => r.id === revisaoThumbId) ||
                          resultadosLote.find(r => r.thumbUrl);
                        const src = itemThumb?.thumbUrl || thumbnailRecorteUrl;
                        if (!src) return null;
                        return (
                          <img
                            src={src}
                            alt="Área recortada do bilhete"
                            className="w-full rounded-xl border border-slate-200 max-h-60 object-contain bg-white"
                          />
                        );
                      })()}
                    </div>
                  )}

                  <div className="bg-slate-50 rounded-2xl border border-slate-200 p-3.5 space-y-3 text-xs">
                    {cabecalhoAutoDetectado && (
                      <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-2.5 py-2 text-[11px] text-emerald-900 flex items-start gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                        <span>
                          <strong>Cabeçalho identificado automaticamente.</strong>
                          {loteriaAutoNota ? ` Modalidade ajustada para ${loteriaAutoNota}.` : ' Confira os dados abaixo.'}
                        </span>
                      </div>
                    )}

                    {temConflitoConcursos && (
                      <div className="bg-amber-50 border border-amber-200 rounded-xl px-2.5 py-2 text-[11px] text-amber-900 flex items-start gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                        <span>
                          Foram detectados concursos diferentes ({concursosDistintos.map(n => `#${n}`).join(', ')}). Cada jogo manterá o concurso do seu print ao salvar.
                        </span>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="font-bold text-slate-700 block mb-1">
                          Concurso inicial:
                        </label>
                        <input
                          type="number"
                          value={concursoAlvoStr}
                          onChange={e => setConcursoAlvoStr(e.target.value)}
                          placeholder={concursos[0]?.numero ? `${concursos[0].numero}` : '2950'}
                          className="w-full bg-white border border-slate-300 rounded-xl px-2.5 py-1.5 font-mono font-bold text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="font-bold text-slate-700 block mb-1" title="Preencha apenas se for Teimosinha com vários concursos">
                          Concurso final:
                        </label>
                        <input
                          type="number"
                          value={concursoFinalStr}
                          onChange={e => setConcursoFinalStr(e.target.value)}
                          placeholder="Teimosinha"
                          className="w-full bg-white border border-slate-300 rounded-xl px-2.5 py-1.5 font-mono font-bold text-slate-900 placeholder:font-sans placeholder:font-normal"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="font-bold text-slate-700 flex items-center gap-1 mb-1">
                        <Calendar className="w-3.5 h-3.5 text-slate-500" />
                        <span>Data do sorteio (opcional):</span>
                      </label>
                      <input
                        type="text"
                        value={dataSorteioStr}
                        onChange={e => setDataSorteioStr(e.target.value)}
                        placeholder="DD/MM/AAAA (ex: 31/12/2026)"
                        className="w-full bg-white border border-slate-300 rounded-xl px-3 py-1.5 font-mono font-semibold text-slate-900"
                      />
                      {dataEmissaoNota && (
                        <span className="text-[10px] text-emerald-700 font-medium block mt-1">
                          {dataSorteioStr
                            ? `Data de compra (${dataEmissaoNota}) separada da data do sorteio.`
                            : `Data da aposta (${dataEmissaoNota}) ignorada como data do sorteio.`}
                        </span>
                      )}
                    </div>

                    <div>
                      <label className="font-bold text-slate-700 flex items-center gap-1 mb-1">
                        <Star className="w-3.5 h-3.5 text-amber-500" />
                        <span>Sorteio especial (opcional):</span>
                      </label>
                      <input
                        type="text"
                        list="sorteios-especiais-datalist"
                        value={rotuloEspecialStr}
                        onChange={e => setRotuloEspecialStr(e.target.value)}
                        placeholder="Ex: Mega da Virada"
                        className="w-full bg-white border border-slate-300 rounded-xl px-3 py-1.5 font-semibold text-slate-900"
                      />
                      <datalist id="sorteios-especiais-datalist">
                        <option value="Mega da Virada" />
                        <option value="Lotofácil da Independência" />
                        <option value="Quina de São João" />
                        <option value="Dupla de Páscoa" />
                      </datalist>
                    </div>

                    <span className="text-[10px] text-slate-500 block leading-snug">
                      Apostas com concurso ou data futura ficam aguardando o sorteio oficial sem misturar com concursos comuns anteriores.
                    </span>

                    <div className="space-y-1.5 pt-1 border-t border-slate-200">
                      <span className="font-bold text-slate-700 block">Como salvar:</span>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="radio"
                          checked={efetivamenteJogada}
                          onChange={() => setEfetivamenteJogada(true)}
                          className="accent-emerald-700"
                        />
                        <span className="text-slate-800 font-medium">Joguei na lotérica (real)</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="radio"
                          checked={!efetivamenteJogada}
                          onChange={() => setEfetivamenteJogada(false)}
                          className="accent-emerald-700"
                        />
                        <span className="text-slate-800 font-medium">Apenas acompanhar / simular</span>
                      </label>
                    </div>

                    <label className="flex items-center gap-2 pt-2 border-t border-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={conferirAoSalvar}
                        onChange={e => setConferirAoSalvar(e.target.checked)}
                        className="accent-emerald-700 rounded"
                      />
                      <span className="text-slate-700 font-semibold">
                        Conferir se o sorteio já saiu
                      </span>
                    </label>

                    {textoOcrBruto && (
                      <div className="pt-2 border-t border-slate-200">
                        <label className="font-semibold text-slate-600 block mb-1">
                          Se a quebra de linhas ficou errada:
                        </label>
                        <select
                          value={modoAgrupamento}
                          onChange={e => {
                            const novoModo = e.target.value as ModoAgrupamentoLeitura;
                            setModoAgrupamento(novoModo);
                            reprocessarTextoBruto(loteria, novoModo);
                          }}
                          className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-xs font-semibold"
                        >
                          <option value="auto">Automático (detecta tamanho real)</option>
                          <option value="bloco_unico">Todo o print em 1 único jogo</option>
                          <option value="por_linha">Forçar 1 jogo por linha</option>
                          <option value="sequencia_continua">Fixar N dezenas por jogo</option>
                        </select>
                      </div>
                    )}
                  </div>
                </div>

                {/* Coluna direita: lista selecionável e editável de jogos */}
                <div className="lg:col-span-8 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="space-y-0.5">
                      <span className="font-bold text-slate-900 block">
                        {jogosDetectados.length} jogo(s) encontrado(s) ·{' '}
                        <span className="text-emerald-700">{jogosSelecionados.length} selecionado(s)</span>
                      </span>
                      {resumoTamanhos && (
                        <span className="text-[11px] font-medium text-slate-600 block">
                          Tamanhos detectados: {resumoTamanhos}
                        </span>
                      )}
                      <span className="text-[11px] text-slate-500 block">
                        Você também pode corrigir qualquer número depois de salvar em <strong>Minhas Apostas → Editar números</strong>.
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setJogosDetectados(prev =>
                            prev.map(j => ({ ...j, selecionado: j.valido }))
                          )
                        }
                        className="text-emerald-700 hover:underline font-semibold"
                      >
                        Selecionar válidos
                      </button>
                      <span className="text-slate-300">|</span>
                      <button
                        type="button"
                        onClick={adicionarJogoManual}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold inline-flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Adicionar jogo</span>
                      </button>
                    </div>
                  </div>

                  {jogosDetectados.length === 0 ? (
                    <div className="border border-dashed border-slate-300 rounded-2xl p-8 text-center text-xs text-slate-500 space-y-3">
                      <p>Nenhum jogo listado ainda.</p>
                      <button
                        type="button"
                        onClick={adicionarJogoManual}
                        className="px-4 py-2 rounded-xl bg-slate-900 text-white font-bold inline-flex items-center gap-1.5"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Digitar um jogo manualmente</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2.5 max-h-[390px] overflow-y-auto pr-1">
                      {jogosDetectados.map((j, idx) => (
                        <div
                          key={j.id}
                          className={`rounded-2xl border p-3.5 transition-all space-y-2.5 ${
                            j.selecionado && j.valido
                              ? 'bg-emerald-50/40 border-emerald-400'
                              : j.valido
                                ? 'bg-white border-slate-200'
                                : 'bg-amber-50/50 border-amber-300'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <label className="flex items-center gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={j.selecionado && j.valido}
                                disabled={!j.valido}
                                onChange={() => alternarSelecaoJogo(j.id)}
                                className="w-4 h-4 accent-emerald-700 rounded"
                              />
                              <input
                                type="text"
                                value={rotulosJogos[j.id] ?? `Bilhete #${idx + 1}`}
                                onChange={e =>
                                  setRotulosJogos(prev => ({ ...prev, [j.id]: e.target.value }))
                                }
                                aria-label={`Nome do jogo ${idx + 1}`}
                                className="text-xs font-bold text-slate-900 bg-transparent border-b border-transparent focus:border-emerald-600 focus:outline-none w-44 sm:w-52"
                              />
                              {temConflitoConcursos && j.concursoSugerido ? (
                                <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-200 text-slate-700">
                                  #{j.concursoSugerido}
                                </span>
                              ) : (
                                resultadosLote.length > 1 &&
                                !j.concursoSugerido &&
                                !temConflitoConcursos &&
                                concursoAlvoStr.trim() && (
                                  <span
                                    title="Este print não tinha número de concurso próprio; usará o concurso informado ao lado."
                                    className="text-[10px] font-mono font-medium px-1.5 py-0.5 rounded bg-emerald-100/80 text-emerald-800"
                                  >
                                    → #{concursoAlvoStr.trim()}
                                  </span>
                                )
                              )}
                            </label>

                            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                              {j.valido ? (
                                <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  {j.dezenas.length} dez.
                                  <span className="font-medium text-emerald-700/80">
                                    ({j.dezenas.length > faixaLoteria.minAposta ? 'múltipla' : 'simples'})
                                  </span>
                                </span>
                              ) : (
                                <span className="text-amber-800 font-bold">
                                  {j.dezenas.length} dez. · {j.aviso}
                                </span>
                              )}

                              {(() => {
                                if (idx <= 0) return null;
                                const ant = jogosDetectados[idx - 1];
                                const mesmoPrint =
                                  !j.origemImagemId ||
                                  !ant.origemImagemId ||
                                  j.origemImagemId === ant.origemImagemId;
                                const algumIncompleto = !j.valido || !ant.valido;
                                const cabeNoLimite =
                                  new Set([...ant.dezenas, ...j.dezenas]).size <= faixaLoteria.maxAposta;
                                if (!cabeNoLimite || (!mesmoPrint && !algumIncompleto)) return null;
                                return (
                                  <button
                                    type="button"
                                    onClick={() => juntarComAnterior(j.id)}
                                    title={
                                      mesmoPrint
                                        ? 'Unir as dezenas deste bloco com o jogo acima (mesmo print)'
                                        : 'Unir fragmento incompleto com o final do print anterior'
                                    }
                                    className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-emerald-100 text-slate-700 hover:text-emerald-800 font-semibold inline-flex items-center gap-1 transition-colors"
                                  >
                                    <Merge className="w-3 h-3" />
                                    <span>{mesmoPrint ? 'Juntar acima' : 'Unir prints'}</span>
                                  </button>
                                );
                              })()}

                              <button
                                type="button"
                                onClick={() => iniciarEdicaoLinha(j)}
                                title="Editar todos os números deste jogo"
                                aria-label={`Editar números do jogo ${idx + 1}`}
                                className="p-1.5 rounded-lg hover:bg-slate-200/70 text-slate-600"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => removerJogo(j.id)}
                                title="Remover este jogo da lista"
                                aria-label={`Remover jogo ${idx + 1}`}
                                className="p-1.5 rounded-lg hover:bg-rose-100 text-slate-500 hover:text-rose-600"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {editandoLinhaId === j.id ? (
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="text"
                                value={editandoLinhaTexto}
                                onChange={e => setEditandoLinhaTexto(e.target.value)}
                                onKeyDown={e => {
                                  if (e.key === 'Enter') confirmarEdicaoLinha(j.id);
                                  if (e.key === 'Escape') {
                                    e.stopPropagation();
                                    setEditandoLinhaId(null);
                                    setEditandoLinhaTexto('');
                                  }
                                }}
                                placeholder="Ex: 04 12 23 35 48 59"
                                aria-label={`Editar dezenas do jogo ${idx + 1}`}
                                autoFocus
                                className="flex-1 min-w-[180px] bg-white border border-emerald-500 rounded-xl px-3 py-1.5 text-xs font-mono text-slate-900"
                              />
                              <button
                                type="button"
                                onClick={() => confirmarEdicaoLinha(j.id)}
                                className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Aplicar</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditandoLinhaId(null);
                                  setEditandoLinhaTexto('');
                                }}
                                className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 rounded-xl text-xs font-semibold"
                              >
                                Cancelar
                              </button>
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-center gap-1.5">
                              {j.dezenas.map(d => (
                                <button
                                  key={`${j.id}-${d}`}
                                  type="button"
                                  onClick={() => removerDezenaJogo(j.id, d)}
                                  title="Toque para remover este número se foi lido errado"
                                  aria-label={`Remover dezena ${formatarDezenaBilhete(d)} do jogo ${idx + 1}`}
                                  className="group relative w-8 h-8 rounded-full font-mono text-xs font-bold text-white flex items-center justify-center shadow-2xs transition-transform hover:scale-105 hover:bg-rose-600"
                                  style={{ backgroundColor: configLoteria.corTema.primaryHex }}
                                >
                                  <span>{formatarDezenaBilhete(d)}</span>
                                </button>
                              ))}

                              {/* Adicionar número individual rapidamente */}
                              <div className="inline-flex items-center gap-1 ml-1">
                                <input
                                  type="number"
                                  min={faixaLoteria.min}
                                  max={faixaLoteria.max}
                                  value={inputAddNumero[j.id] || ''}
                                  onChange={e =>
                                    setInputAddNumero(prev => ({ ...prev, [j.id]: e.target.value }))
                                  }
                                  onKeyDown={e => {
                                    if (e.key === 'Enter') adicionarDezenaJogo(j.id);
                                  }}
                                  placeholder="+"
                                  aria-label={`Adicionar dezena no jogo ${idx + 1}`}
                                  className="w-11 h-8 rounded-full border border-dashed border-slate-400 bg-white text-center text-xs font-mono font-bold text-slate-800 focus:border-emerald-600 focus:outline-none"
                                />
                                {(inputAddNumero[j.id] || '').trim() && (
                                  <button
                                    type="button"
                                    onClick={() => adicionarDezenaJogo(j.id)}
                                    className="px-2 h-8 rounded-full bg-slate-900 text-white text-[11px] font-bold"
                                  >
                                    Add
                                  </button>
                                )}
                              </div>
                            </div>
                          )}

                          <p className="text-[10px] text-slate-400">
                            Toque em uma bolinha para remover, use &quot;+&quot; para incluir ou o lápis para editar todos os números.
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Rodapé da etapa de revisão */}
        {etapa === 'revisao' && (
          <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-200/70"
            >
              Cancelar
            </button>
            <div className="flex flex-wrap items-center gap-2">
              {onUsarJogoNoConferidor && (jogosSelecionados.length > 0 || jogosDetectados.some(j => j.dezenas.length > 0)) && (
                <button
                  type="button"
                  onClick={handleUsarPrimeiroNoConferidor}
                  className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 tap-press"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Conferir no Volante</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleSalvarSelecionados}
                disabled={jogosSelecionados.length === 0}
                className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 disabled:text-slate-500 text-white text-xs font-bold inline-flex items-center gap-1.5 tap-press shadow-xs"
              >
                <BookmarkPlus className="w-4 h-4" />
                <span>
                  Salvar {jogosSelecionados.length} jogo{jogosSelecionados.length === 1 ? '' : 's'} em Minhas Apostas
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
