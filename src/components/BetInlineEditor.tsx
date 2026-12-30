import React, { useState, useMemo } from 'react';
import { ApostaUsuario } from '../services/userBetsService';
import { LOTERIAS_CONFIG } from '../data/lotteryConstants';
import {
  formatarDezenaBilhete,
  normalizarDataBr,
  obterFaixaDezenasLoteria,
  validarJogoEditado,
} from '../services/betImageParser';
import {
  adicionarDezenaAoJogo,
  formatarDezenasParaTexto,
  parseDezenasTextoLivre,
  trocarDezenaNoJogo,
  validarTrevos,
} from '../services/betEditHelper';
import {
  Check,
  X,
  Plus,
  Trash2,
  AlertCircle,
  CheckCircle2,
  ArrowLeftRight,
  SlidersHorizontal,
} from 'lucide-react';

export interface DadosApostaEditada {
  dezenas: number[];
  trevos?: number[];
  concursoAlvo?: number;
  concursoFinal?: number;
  dataSorteioAlvo?: string;
  rotuloEspecial?: string;
}

interface BetInlineEditorProps {
  aposta: ApostaUsuario;
  onSalvar: (dados: DadosApostaEditada) => void;
  onCancelar: () => void;
}

export const BetInlineEditor: React.FC<BetInlineEditorProps> = ({
  aposta,
  onSalvar,
  onCancelar,
}) => {
  const configLoteria = LOTERIAS_CONFIG[aposta.loteria] || LOTERIAS_CONFIG.megasena;
  const faixa = obterFaixaDezenasLoteria(aposta.loteria);

  const [modo, setModo] = useState<'bolinhas' | 'texto'>('bolinhas');
  const [dezenas, setDezenas] = useState<number[]>(() =>
    [...aposta.dezenas].sort((a, b) => a - b)
  );
  const [textoLivre, setTextoLivre] = useState<string>(() =>
    formatarDezenasParaTexto(aposta.dezenas)
  );
  const [trevos, setTrevos] = useState<number[]>(() =>
    aposta.trevos ? [...aposta.trevos].sort((a, b) => a - b) : []
  );

  // Trocar uma bolinha selecionada
  const [dezenaEmTroca, setDezenaEmTroca] = useState<number | null>(null);
  const [valorTroca, setValorTroca] = useState('');

  // Adicionar dezena faltante
  const [valorNovo, setValorNovo] = useState('');

  // Mensagem de erro contextual
  const [erroLocal, setErroLocal] = useState<string | null>(null);

  // Metadados de sorteio opcionais
  const [mostrarMetadados, setMostrarMetadados] = useState(false);
  const [concursoAlvoStr, setConcursoAlvoStr] = useState(
    aposta.concursoAlvo ? String(aposta.concursoAlvo) : ''
  );
  const [concursoFinalStr, setConcursoFinalStr] = useState(
    aposta.concursoFinal ? String(aposta.concursoFinal) : ''
  );
  const [dataSorteioStr, setDataSorteioStr] = useState(aposta.dataSorteioAlvo || '');
  const [rotuloEspecialStr, setRotuloEspecialStr] = useState(aposta.rotuloEspecial || '');

  const parsedTexto = useMemo(
    () => parseDezenasTextoLivre(textoLivre, aposta.loteria),
    [textoLivre, aposta.loteria]
  );

  const dezenasAtuais = modo === 'texto' ? parsedTexto.dezenas : dezenas;
  const validacaoDezenas = useMemo(
    () => validarJogoEditado(dezenasAtuais, aposta.loteria),
    [dezenasAtuais, aposta.loteria]
  );
  const validacaoTrevos = useMemo(() => {
    if (aposta.loteria !== 'maismilionaria') return { trevos: [], valido: true };
    return validarTrevos(trevos);
  }, [aposta.loteria, trevos]);

  const podeSalvar = validacaoDezenas.valido && validacaoTrevos.valido;

  const custoNovo =
    dezenasAtuais.length !== aposta.dezenas.length && validacaoDezenas.valido
      ? configLoteria.tabelaApostas[dezenasAtuais.length]?.custo
      : undefined;

  const alternarModo = (novoModo: 'bolinhas' | 'texto') => {
    if (novoModo === modo) return;
    setErroLocal(null);
    setDezenaEmTroca(null);
    setValorTroca('');
    if (novoModo === 'texto') {
      setTextoLivre(formatarDezenasParaTexto(dezenas));
    } else {
      setDezenas(parsedTexto.dezenas);
    }
    setModo(novoModo);
  };

  const abrirTrocaDezena = (d: number) => {
    setErroLocal(null);
    if (dezenaEmTroca === d) {
      setDezenaEmTroca(null);
      setValorTroca('');
    } else {
      setDezenaEmTroca(d);
      setValorTroca(formatarDezenaBilhete(d));
    }
  };

  const confirmarTrocaDezena = () => {
    if (dezenaEmTroca === null) return;
    const raw = valorTroca.trim();
    if (!raw || !/^\d+$/.test(raw)) {
      setErroLocal(
        `Digite um número entre ${formatarDezenaBilhete(faixa.min)} e ${formatarDezenaBilhete(faixa.max)}.`
      );
      return;
    }
    const nova = parseInt(raw, 10);
    const res = trocarDezenaNoJogo(dezenas, dezenaEmTroca, nova, aposta.loteria);
    if (!res.ok) {
      setErroLocal(res.erro || 'Não foi possível trocar este número.');
      return;
    }
    setDezenas(res.dezenas);
    setDezenaEmTroca(null);
    setValorTroca('');
    setErroLocal(null);
  };

  const removerDezena = (d: number) => {
    setErroLocal(null);
    setDezenaEmTroca(null);
    setValorTroca('');
    setDezenas(prev => prev.filter(n => n !== d));
  };

  const handleAdicionarDezena = () => {
    const raw = valorNovo.trim();
    if (!raw || !/^\d+$/.test(raw)) {
      setErroLocal(
        `Digite um número entre ${formatarDezenaBilhete(faixa.min)} e ${formatarDezenaBilhete(faixa.max)}.`
      );
      return;
    }
    const nova = parseInt(raw, 10);
    const res = adicionarDezenaAoJogo(dezenas, nova, aposta.loteria);
    if (!res.ok) {
      setErroLocal(res.erro || 'Não foi possível adicionar este número.');
      return;
    }
    setDezenas(res.dezenas);
    setValorNovo('');
    setErroLocal(null);
  };

  const toggleTrevo = (t: number) => {
    setTrevos(prev => {
      const existe = prev.includes(t);
      const next = existe ? prev.filter(x => x !== t) : [...prev, t];
      return next.sort((a, b) => a - b);
    });
  };

  const handleSalvar = () => {
    if (!podeSalvar) return;

    const concStr = concursoAlvoStr.trim();
    const concNum = concStr ? parseInt(concStr, 10) : NaN;
    const concursoAlvo = !isNaN(concNum) && concNum > 0 ? concNum : undefined;

    const concFimStr = concursoFinalStr.trim();
    const concFimNum = concFimStr ? parseInt(concFimStr, 10) : NaN;
    const concursoFinal =
      concursoAlvo && !isNaN(concFimNum) && concFimNum > concursoAlvo
        ? concFimNum
        : undefined;

    const dataBrRaw = dataSorteioStr.trim();
    const dataSorteioAlvo = dataBrRaw
      ? normalizarDataBr(dataBrRaw) || dataBrRaw
      : undefined;

    const rotuloEspecial = rotuloEspecialStr.trim() || undefined;

    onSalvar({
      dezenas: validacaoDezenas.dezenas,
      trevos: aposta.loteria === 'maismilionaria' ? validacaoTrevos.trevos : undefined,
      concursoAlvo: mostrarMetadados ? concursoAlvo : aposta.concursoAlvo,
      concursoFinal: mostrarMetadados ? concursoFinal : aposta.concursoFinal,
      dataSorteioAlvo: mostrarMetadados ? dataSorteioAlvo : aposta.dataSorteioAlvo,
      rotuloEspecial: mostrarMetadados ? rotuloEspecial : aposta.rotuloEspecial,
    });
  };

  return (
    <div
      className="mt-3 rounded-2xl border border-emerald-300 bg-emerald-50/40 p-3 sm:p-4 space-y-3"
      onKeyDown={e => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onCancelar();
        }
      }}
    >
      {/* Topo do editor: título + alternador de modo */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <span className="text-xs font-bold text-slate-900 block">
            Editar números deste jogo
          </span>
          <span className="text-[11px] text-slate-600 block">
            {modo === 'bolinhas'
              ? 'Toque em uma bolinha para trocar ou remover, ou adicione um número faltante.'
              : 'Digite ou cole os números separados por espaço, vírgula ou traço.'}
          </span>
        </div>

        <div className="inline-flex items-center bg-white border border-slate-200 rounded-xl p-0.5 text-[11px] font-semibold shrink-0">
          <button
            type="button"
            onClick={() => alternarModo('bolinhas')}
            className={`px-2.5 py-1 rounded-lg transition-colors ${
              modo === 'bolinhas'
                ? 'bg-emerald-700 text-white font-bold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Bolinhas
          </button>
          <button
            type="button"
            onClick={() => alternarModo('texto')}
            className={`px-2.5 py-1 rounded-lg transition-colors ${
              modo === 'texto'
                ? 'bg-emerald-700 text-white font-bold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Texto
          </button>
        </div>
      </div>

      {/* Erro local */}
      {erroLocal && (
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-rose-800 bg-rose-50 border border-rose-200 rounded-xl px-2.5 py-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-600" />
          <span>{erroLocal}</span>
        </div>
      )}

      {modo === 'bolinhas' ? (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {dezenas.map(d => {
              const selecionada = dezenaEmTroca === d;
              return (
                <button
                  key={`edit-bola-${aposta.id}-${d}`}
                  type="button"
                  onClick={() => abrirTrocaDezena(d)}
                  aria-label={`Editar ou remover dezena ${formatarDezenaBilhete(d)}`}
                  aria-pressed={selecionada}
                  className={`relative w-9 h-9 rounded-full font-mono font-bold text-xs text-white flex items-center justify-center shadow-xs transition-all cursor-pointer ${
                    selecionada
                      ? 'ring-2 ring-offset-2 ring-slate-900 scale-105'
                      : 'hover:scale-105 opacity-95 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: configLoteria.corTema.primaryHex }}
                >
                  {formatarDezenaBilhete(d)}
                </button>
              );
            })}
            {dezenas.length === 0 && (
              <span className="text-[11px] text-amber-800 font-medium">
                Nenhuma dezena no momento. Adicione os números abaixo.
              </span>
            )}
          </div>

          {/* Barra rápida de troca / remoção da bolinha selecionada */}
          {dezenaEmTroca !== null && (
            <div className="flex flex-wrap items-center gap-2 bg-white border border-slate-300 rounded-xl p-2.5 text-xs">
              <span className="inline-flex items-center gap-1 font-bold text-slate-800">
                <ArrowLeftRight className="w-3.5 h-3.5 text-emerald-700" />
                <span>Trocar {formatarDezenaBilhete(dezenaEmTroca)} por:</span>
              </span>
              <input
                type="number"
                inputMode="numeric"
                min={faixa.min}
                max={faixa.max}
                value={valorTroca}
                onChange={e => setValorTroca(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    confirmarTrocaDezena();
                  }
                }}
                aria-label={`Novo número para substituir ${formatarDezenaBilhete(dezenaEmTroca)}`}
                autoFocus
                className="w-16 bg-slate-50 border border-slate-300 rounded-lg px-2 py-1 font-mono font-bold text-center text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600"
              />
              <button
                type="button"
                onClick={confirmarTrocaDezena}
                className="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold inline-flex items-center gap-1"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Trocar</span>
              </button>
              <button
                type="button"
                onClick={() => removerDezena(dezenaEmTroca)}
                className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-semibold inline-flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Remover</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDezenaEmTroca(null);
                  setValorTroca('');
                  setErroLocal(null);
                }}
                aria-label="Fechar troca de dezena"
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 ml-auto"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Adicionar número faltante */}
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <label
              htmlFor={`add-dez-${aposta.id}`}
              className="text-[11px] font-semibold text-slate-700"
            >
              Adicionar número ({formatarDezenaBilhete(faixa.min)}–{formatarDezenaBilhete(faixa.max)}):
            </label>
            <div className="inline-flex items-center gap-1.5">
              <input
                id={`add-dez-${aposta.id}`}
                type="number"
                inputMode="numeric"
                min={faixa.min}
                max={faixa.max}
                value={valorNovo}
                onChange={e => setValorNovo(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAdicionarDezena();
                  }
                }}
                placeholder="Ex: 48"
                aria-label="Adicionar dezena faltante"
                className="w-20 bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-xs font-mono font-bold text-slate-900 text-center focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600"
              />
              <button
                type="button"
                onClick={handleAdicionarDezena}
                className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Adicionar</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <textarea
            value={textoLivre}
            onChange={e => setTextoLivre(e.target.value)}
            rows={2}
            aria-label="Dezenas do jogo em texto livre"
            placeholder="Ex: 03 09 13 32 37 44"
            autoFocus
            className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600"
          />
          {(parsedTexto.ignorados.length > 0 || parsedTexto.duplicados.length > 0) && (
            <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-2.5 py-1.5 space-y-0.5">
              {parsedTexto.ignorados.length > 0 && (
                <p>
                  Ignorados (fora de {formatarDezenaBilhete(faixa.min)}–{formatarDezenaBilhete(faixa.max)}):{' '}
                  <span className="font-mono font-bold">{parsedTexto.ignorados.join(', ')}</span>
                </p>
              )}
              {parsedTexto.duplicados.length > 0 && (
                <p>
                  Repetidos removidos:{' '}
                  <span className="font-mono font-bold">
                    {parsedTexto.duplicados.map(formatarDezenaBilhete).join(', ')}
                  </span>
                </p>
              )}
            </div>
          )}
          {parsedTexto.dezenas.length > 0 && (
            <div className="flex flex-wrap items-center gap-1">
              {parsedTexto.dezenas.map(d => (
                <span
                  key={`preview-txt-${d}`}
                  className="w-7 h-7 rounded-full text-white font-mono font-bold text-[11px] flex items-center justify-center"
                  style={{ backgroundColor: configLoteria.corTema.primaryHex }}
                >
                  {formatarDezenaBilhete(d)}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Trevos (+Milionária) */}
      {aposta.loteria === 'maismilionaria' && (
        <div className="pt-2 border-t border-emerald-200/70 space-y-1.5">
          <span className="text-[11px] font-bold text-slate-700 block">
            Trevos (+Milionária — selecione de 2 a 6):
          </span>
          <div className="flex flex-wrap gap-1.5">
            {[1, 2, 3, 4, 5, 6].map(t => {
              const ativo = trevos.includes(t);
              return (
                <button
                  key={`trevo-${t}`}
                  type="button"
                  onClick={() => toggleTrevo(t)}
                  aria-pressed={ativo}
                  className={`w-8 h-8 rounded-lg font-mono text-xs font-bold border transition-colors ${
                    ativo
                      ? 'bg-emerald-700 border-emerald-700 text-white'
                      : 'bg-white border-slate-300 text-slate-700 hover:bg-emerald-50'
                  }`}
                >
                  {t}
                </button>
              );
            })}
          </div>
          {!validacaoTrevos.valido && (
            <p className="text-[11px] font-semibold text-amber-800">{validacaoTrevos.aviso}</p>
          )}
        </div>
      )}

      {/* Toggle para corrigir concurso / data / especial */}
      <div className="pt-1 border-t border-emerald-200/70">
        <button
          type="button"
          onClick={() => setMostrarMetadados(prev => !prev)}
          aria-expanded={mostrarMetadados}
          className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700 hover:text-emerald-800"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>{mostrarMetadados ? 'Ocultar concurso e data' : 'Corrigir concurso ou data'}</span>
        </button>

        {mostrarMetadados && (
          <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 text-[11px] block">Concurso inicial</span>
              <input
                type="number"
                inputMode="numeric"
                value={concursoAlvoStr}
                onChange={e => setConcursoAlvoStr(e.target.value)}
                placeholder="Ex: 3100"
                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono font-bold text-slate-900"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 text-[11px] block">Concurso final (Teimosinha)</span>
              <input
                type="number"
                inputMode="numeric"
                value={concursoFinalStr}
                onChange={e => setConcursoFinalStr(e.target.value)}
                placeholder="Opcional"
                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono font-bold text-slate-900 placeholder:font-sans placeholder:font-normal"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 text-[11px] block">Data do sorteio</span>
              <input
                type="text"
                value={dataSorteioStr}
                onChange={e => setDataSorteioStr(e.target.value)}
                placeholder="DD/MM/AAAA"
                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono font-semibold text-slate-900"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 text-[11px] block">Sorteio especial</span>
              <input
                type="text"
                value={rotuloEspecialStr}
                onChange={e => setRotuloEspecialStr(e.target.value)}
                placeholder="Ex: Mega da Virada"
                maxLength={60}
                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 font-semibold text-slate-900"
              />
            </label>
          </div>
        )}
      </div>

      {/* Status de validação + botões Salvar / Cancelar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-emerald-200/70">
        <div className="text-[11px] space-y-0.5 min-w-0">
          {validacaoDezenas.valido ? (
            <span className="inline-flex items-center gap-1 font-bold text-emerald-800">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>
                {dezenasAtuais.length} dez. ({dezenasAtuais.length > faixa.minAposta ? 'múltipla' : 'simples'}) · válida
              </span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 font-bold text-amber-800">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>
                {dezenasAtuais.length} dez. · {validacaoDezenas.aviso}
              </span>
            </span>
          )}
          {custoNovo !== undefined && (
            <span className="block text-[10px] text-slate-600">
              Valor tabelado atualizado para R${' '}
              {custoNovo.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}.
            </span>
          )}
          {aposta.statusConferencia?.conferido && (
            <span className="block text-[10px] text-slate-600">
              Ao salvar, a conferência anterior será atualizada.
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onCancelar}
            className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-semibold"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleSalvar}
            disabled={!podeSalvar}
            className="px-3.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 disabled:text-slate-500 text-white text-xs font-bold inline-flex items-center gap-1 tap-press shadow-xs"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Salvar alterações</span>
          </button>
        </div>
      </div>
    </div>
  );
};
