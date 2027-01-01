import React, { useRef, useState } from 'react';
import { X, AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import {
  CantoRedimensionamento,
  PontoNormalizado,
  RegiaoSelecaoImagem,
  TAMANHO_MINIMO_REGIAO_H,
  TAMANHO_MINIMO_REGIAO_W,
  criarRegiaoPorPontos,
  encontrarRegiaoNoPonto,
  moverRegiao,
  redimensionarRegiao,
  regioesIguais,
} from '../services/ocrSelectionHelper';
import { RegiaoRecorteNormalizada } from '../services/imagePreprocessService';

interface MultiRegionCropCanvasProps {
  imagemUrl: string;
  alt?: string;
  regioes: RegiaoSelecaoImagem[];
  regiaoAtivaId: string | null;
  modoDesenho?: 'auto' | 'nova';
  maxHeightClass?: string;
  onSelecionarRegiao: (id: string) => void;
  onAdicionarRegiao: (crop: RegiaoRecorteNormalizada) => void;
  onAtualizarCropRegiao: (id: string, crop: RegiaoRecorteNormalizada, finalizou: boolean) => void;
  onRemoverRegiao: (id: string) => void;
  onFinalizarNovaRegiao?: () => void;
}

type EstadoInteracao =
  | { tipo: 'desenhar'; start: PontoNormalizado; atual: PontoNormalizado }
  | {
      tipo: 'mover';
      regiaoId: string;
      start: PontoNormalizado;
      cropInicial: RegiaoRecorteNormalizada;
      houveMovimento: boolean;
    }
  | {
      tipo: 'redimensionar';
      regiaoId: string;
      canto: CantoRedimensionamento;
      cropInicial: RegiaoRecorteNormalizada;
      houveMovimento: boolean;
    };

const CANTOS: Array<{ id: CantoRedimensionamento; cls: string; cursor: string }> = [
  { id: 'nw', cls: '-top-2 -left-2', cursor: 'nwse-resize' },
  { id: 'ne', cls: '-top-2 -right-2', cursor: 'nesw-resize' },
  { id: 'sw', cls: '-bottom-2 -left-2', cursor: 'nesw-resize' },
  { id: 'se', cls: '-bottom-2 -right-2', cursor: 'nwse-resize' },
];

export const MultiRegionCropCanvas: React.FC<MultiRegionCropCanvasProps> = ({
  imagemUrl,
  alt = 'Print carregado para seleção de áreas',
  regioes,
  regiaoAtivaId,
  modoDesenho = 'auto',
  maxHeightClass = 'max-h-[420px]',
  onSelecionarRegiao,
  onAdicionarRegiao,
  onAtualizarCropRegiao,
  onRemoverRegiao,
  onFinalizarNovaRegiao,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const interacaoRef = useRef<EstadoInteracao | null>(null);
  const [rascunho, setRascunho] = useState<RegiaoRecorteNormalizada | null>(null);

  const obterPonto = (e: React.PointerEvent<HTMLElement>): PontoNormalizado | null => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return null;
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handleContainerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    // Ignora cliques em botões internos (ex.: remover área)
    if ((e.target as HTMLElement)?.closest('button')) return;

    const pt = obterPonto(e);
    if (!pt) return;

    e.currentTarget.setPointerCapture(e.pointerId);

    if (modoDesenho === 'auto') {
      const atingida = encontrarRegiaoNoPonto(regioes, pt);
      if (atingida) {
        onSelecionarRegiao(atingida.id);
        interacaoRef.current = {
          tipo: 'mover',
          regiaoId: atingida.id,
          start: pt,
          cropInicial: { ...atingida.crop },
          houveMovimento: false,
        };
        return;
      }
    }

    interacaoRef.current = {
      tipo: 'desenhar',
      start: pt,
      atual: pt,
    };
    setRascunho({ x: pt.x, y: pt.y, w: 0.005, h: 0.005 });
  };

  const handleCantoPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    regiao: RegiaoSelecaoImagem,
    canto: CantoRedimensionamento
  ) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.stopPropagation();
    const pt = obterPonto(e);
    if (!pt) return;

    containerRef.current?.setPointerCapture(e.pointerId);
    onSelecionarRegiao(regiao.id);
    interacaoRef.current = {
      tipo: 'redimensionar',
      regiaoId: regiao.id,
      canto,
      cropInicial: { ...regiao.crop },
      houveMovimento: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const inter = interacaoRef.current;
    if (!inter) return;
    const pt = obterPonto(e);
    if (!pt) return;

    if (inter.tipo === 'desenhar') {
      inter.atual = pt;
      setRascunho({
        x: Math.min(inter.start.x, pt.x),
        y: Math.min(inter.start.y, pt.y),
        w: Math.abs(pt.x - inter.start.x),
        h: Math.abs(pt.y - inter.start.y),
      });
      return;
    }

    if (inter.tipo === 'mover') {
      const dx = pt.x - inter.start.x;
      const dy = pt.y - inter.start.y;
      if (Math.abs(dx) < 0.003 && Math.abs(dy) < 0.003 && !inter.houveMovimento) return;
      inter.houveMovimento = true;
      const novoCrop = moverRegiao(inter.cropInicial, dx, dy);
      onAtualizarCropRegiao(inter.regiaoId, novoCrop, false);
      return;
    }

    if (inter.tipo === 'redimensionar') {
      inter.houveMovimento = true;
      const novoCrop = redimensionarRegiao(inter.cropInicial, inter.canto, pt);
      onAtualizarCropRegiao(inter.regiaoId, novoCrop, false);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const inter = interacaoRef.current;
    if (!inter) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Silencioso
    }
    interacaoRef.current = null;

    if (inter.tipo === 'desenhar') {
      const nova = criarRegiaoPorPontos(inter.start, inter.atual, 'tmp', 'tmp');
      setRascunho(null);
      if (nova) {
        onAdicionarRegiao(nova.crop);
        onFinalizarNovaRegiao?.();
      }
      return;
    }

    if (inter.tipo === 'mover' || inter.tipo === 'redimensionar') {
      if (inter.houveMovimento) {
        const atual = regioes.find(r => r.id === inter.regiaoId);
        if (atual && !regioesIguais(atual.crop, inter.cropInicial)) {
          onAtualizarCropRegiao(inter.regiaoId, atual.crop, true);
        }
      }
    }
  };

  return (
    <div className="rounded-2xl bg-slate-900 p-2 sm:p-3 flex items-center justify-center overflow-hidden">
      <div
        ref={containerRef}
        onPointerDown={handleContainerPointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{ touchAction: 'none' }}
        className={`relative inline-block max-w-full select-none overflow-hidden rounded-lg ${
          modoDesenho === 'nova' ? 'cursor-crosshair' : 'cursor-crosshair'
        }`}
      >
        <img
          src={imagemUrl}
          alt={alt}
          draggable={false}
          className={`block ${maxHeightClass} max-w-full w-auto h-auto pointer-events-none`}
        />

        {/* Camada escura leve quando há regiões selecionadas para destacar os recortes */}
        {regioes.length > 0 && (
          <div className="absolute inset-0 bg-slate-950/30 pointer-events-none" />
        )}

        {/* Regiões já selecionadas */}
        {regioes.map((reg, idx) => {
          const ativa = reg.id === regiaoAtivaId;
          const precisaReler = Boolean(reg.recorteAlterado);
          const lida = reg.status === 'lido' && !precisaReler;
          const erro = reg.status === 'erro';
          const lendo = reg.status === 'lendo';

          const borderClass = ativa
            ? precisaReler
              ? 'border-amber-400 bg-amber-300/10 ring-2 ring-amber-400/40'
              : 'border-emerald-400 bg-emerald-400/10 ring-2 ring-emerald-400/45'
            : precisaReler
              ? 'border-amber-300 border-dashed bg-amber-300/10'
              : erro
                ? 'border-rose-400 bg-rose-400/10'
                : lida
                  ? 'border-sky-300 bg-sky-300/10'
                  : 'border-white/90 border-dashed bg-white/10';

          const badgeClass = ativa
            ? precisaReler
              ? 'bg-amber-400 text-slate-950'
              : 'bg-emerald-400 text-slate-950'
            : precisaReler
              ? 'bg-amber-300 text-slate-950'
              : erro
                ? 'bg-rose-500 text-white'
                : lida
                  ? 'bg-sky-400 text-slate-950'
                  : 'bg-slate-900/90 text-white';

          // Mantém o selo dentro da imagem se a seleção começar muito perto do topo
          const badgePosClass = reg.crop.y < 0.08 ? 'top-0.5 left-0.5' : '-top-5 left-0';

          return (
            <div
              key={reg.id}
              data-regiao-id={reg.id}
              style={{
                left: `${reg.crop.x * 100}%`,
                top: `${reg.crop.y * 100}%`,
                width: `${reg.crop.w * 100}%`,
                height: `${reg.crop.h * 100}%`,
                zIndex: ativa ? 20 : 10 + idx,
              }}
              className={`absolute border-2 rounded-[2px] transition-colors ${borderClass} ${
                modoDesenho === 'auto' ? 'cursor-move' : 'pointer-events-none'
              }`}
            >
              {/* Rótulo numerado */}
              <span
                className={`absolute ${badgePosClass} inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-bold rounded-t whitespace-nowrap pointer-events-none shadow-xs ${badgeClass}`}
              >
                {lendo && <Loader2 className="w-2.5 h-2.5 animate-spin" />}
                {lida && !lendo && <CheckCircle2 className="w-2.5 h-2.5" />}
                {(precisaReler || erro) && !lendo && <AlertCircle className="w-2.5 h-2.5" />}
                <span>
                  {reg.rotuloPersonalizado ? `#${idx + 1} ${reg.rotulo}` : reg.rotulo}
                </span>
              </span>

              {/* Botão rápido de remover região (apenas quando ativa e em modo auto) */}
              {ativa && modoDesenho === 'auto' && (
                <button
                  type="button"
                  onClick={e => {
                    e.stopPropagation();
                    onRemoverRegiao(reg.id);
                  }}
                  aria-label={`Remover ${reg.rotulo}`}
                  title={`Remover ${reg.rotulo}`}
                  className="absolute -top-2.5 -right-2.5 w-5 h-5 rounded-full bg-slate-950 hover:bg-rose-600 text-white border border-white flex items-center justify-center shadow-sm z-30"
                >
                  <X className="w-3 h-3" />
                </button>
              )}

              {/* Alças de redimensionamento nos 4 cantos da região ativa */}
              {ativa && modoDesenho === 'auto' &&
                CANTOS.map(c => (
                  <div
                    key={c.id}
                    onPointerDown={e => handleCantoPointerDown(e, reg, c.id)}
                    style={{ cursor: c.cursor, touchAction: 'none' }}
                    aria-label={`Redimensionar ${reg.rotulo} pelo canto ${c.id}`}
                    className={`absolute ${c.cls} w-4 h-4 rounded-full bg-white border-2 ${
                      precisaReler ? 'border-amber-500' : 'border-emerald-600'
                    } shadow-md z-20`}
                  />
                ))}
            </div>
          );
        })}

        {/* Rascunho enquanto usuário arrasta uma nova área */}
        {rascunho && (
          <div
            style={{
              left: `${rascunho.x * 100}%`,
              top: `${rascunho.y * 100}%`,
              width: `${rascunho.w * 100}%`,
              height: `${rascunho.h * 100}%`,
              zIndex: 30,
            }}
            className="absolute border-2 border-dashed border-emerald-300 bg-emerald-400/20 pointer-events-none"
          >
            {(rascunho.w >= TAMANHO_MINIMO_REGIAO_W && rascunho.h >= TAMANHO_MINIMO_REGIAO_H) && (
              <span className="absolute -top-5 left-0 bg-emerald-400 text-slate-950 text-[10px] font-bold px-1.5 py-0.5 rounded-t whitespace-nowrap">
                Nova Área #{regioes.length + 1}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
