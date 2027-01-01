import React, { useState, useMemo } from 'react';
import { Concurso, TipoLoteria } from '../types/lottery';
import { LOTERIAS_CONFIG } from '../data/lotteryConstants';
import { UserBetsService } from '../services/userBetsService';
import {
  CheckCircle2,
  Calendar,
  Search,
  Award,
  ChevronLeft,
  ChevronRight,
  BookmarkPlus,
  Check,
  RotateCcw,
  Copy,
  ClipboardPaste,
  ScanLine
} from 'lucide-react';
import { TicketScannerModal } from './TicketScannerModal';

interface ResultsAndCheckerViewProps {
  concursos: Concurso[];
  loteriaAtual: TipoLoteria;
  onLoteriaChange: (loteria: TipoLoteria) => void;
  onNavigateToMyBets?: () => void;
}

export const ResultsAndCheckerView: React.FC<ResultsAndCheckerViewProps> = ({
  concursos,
  loteriaAtual,
  onLoteriaChange,
  onNavigateToMyBets,
}) => {
  const config = LOTERIAS_CONFIG[loteriaAtual] || LOTERIAS_CONFIG.megasena;

  // Estado da Conferência Rápida
  const [dezenasUsuario, setDezenasUsuario] = useState<number[]>([]);
  const [concursoSelecionadoIndex, setConcursoSelecionadoIndex] = useState<number>(0);
  const [salvoComSucesso, setSalvoComSucesso] = useState(false);
  const [filtroNumeroConcurso, setFiltroNumeroConcurso] = useState('');
  const [textoColar, setTextoColar] = useState('');
  const [copiadoOficial, setCopiadoOficial] = useState(false);
  const [modalLeitorAberto, setModalLeitorAberto] = useState(false);
  const [feedbackLeitor, setFeedbackLeitor] = useState<string | null>(null);

  const concursoAtual: Concurso | undefined = useMemo(() => {
    if (filtroNumeroConcurso.trim()) {
      const num = parseInt(filtroNumeroConcurso.trim(), 10);
      const achado = concursos.find(c => c.numero === num);
      if (achado) return achado;
    }
    return concursos[concursoSelecionadoIndex] || concursos[0];
  }, [concursos, concursoSelecionadoIndex, filtroNumeroConcurso]);

  // Alternar dezena no volante interativo de conferência
  const alternarDezena = (num: number) => {
    if (dezenasUsuario.includes(num)) {
      setDezenasUsuario(dezenasUsuario.filter(d => d !== num));
    } else {
      if (dezenasUsuario.length < config.maxAposta) {
        setDezenasUsuario([...dezenasUsuario, num].sort((a, b) => a - b));
      }
    }
  };

  const limparSelecao = () => {
    setDezenasUsuario([]);
    setTextoColar('');
  };

  const aplicarNumerosColados = (texto: string) => {
    setTextoColar(texto);
    const matches = texto.match(/\d+/g);
    if (!matches) return;
    const minNum = loteriaAtual === 'lotomania' ? 0 : 1;
    const maxNum = loteriaAtual === 'lotomania' ? 99 : config.totalNumeros;
    const unicos = Array.from(
      new Set(
        matches
          .map(n => parseInt(n, 10))
          .filter(n => !isNaN(n) && n >= minNum && n <= maxNum)
      )
    ).slice(0, config.maxAposta);
    if (unicos.length > 0) {
      setDezenasUsuario(unicos.sort((a, b) => a - b));
    }
  };

  const handleColarAreaTransferencia = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.readText) {
        const txt = await navigator.clipboard.readText();
        if (txt) aplicarNumerosColados(txt);
      }
    } catch {
      // Silencioso caso usuário não conceda permissão de leitura do clipboard
    }
  };

  const handleCopiarOficial = async () => {
    if (!concursoAtual) return;
    const txt = concursoAtual.dezenas.map(n => String(n).padStart(2, '0')).join(' - ');
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(txt);
      }
      setCopiadoOficial(true);
      setTimeout(() => setCopiadoOficial(false), 2000);
    } catch {
      // Ignora erro
    }
  };

  // Comparação das dezenas do usuário com o concurso ativo
  const resultadoConferencia = useMemo(() => {
    if (!concursoAtual || dezenasUsuario.length === 0) return null;

    const sorteioSet = new Set(concursoAtual.dezenas);
    const acertos = dezenasUsuario.filter(d => sorteioSet.has(d));

    // Para Dupla Sena, checar 2º sorteio
    let acertos2: number[] = [];
    if (loteriaAtual === 'duplasena' && concursoAtual.segundoSorteio) {
      const sorteio2Set = new Set(concursoAtual.segundoSorteio);
      acertos2 = dezenasUsuario.filter(d => sorteio2Set.has(d));
    }

    const maxHits = Math.max(acertos.length, acertos2.length);

    // Identificar faixa premiada
    let faixaPremiada: string | undefined;
    let premioValor = 0;

    for (const f of config.faixasPremiacao) {
      if (maxHits >= f.acertos) {
        faixaPremiada = f.nomeFaixa;
        if (f.acertos === config.dezenasSorteadas && concursoAtual.rateioSena > 0) {
          premioValor = concursoAtual.rateioSena;
        } else if (f.acertos === config.dezenasSorteadas - 1 && concursoAtual.rateioQuina > 0) {
          premioValor = concursoAtual.rateioQuina;
        } else if (f.acertos === config.dezenasSorteadas - 2 && concursoAtual.rateioQuadra > 0) {
          premioValor = concursoAtual.rateioQuadra;
        } else {
          premioValor = f.rateioEstimadoBase ?? 0;
        }
        break;
      }
    }

    return {
      acertos,
      acertos2,
      maxHits,
      faixaPremiada,
      premioValor,
      premiado: Boolean(faixaPremiada),
    };
  }, [concursoAtual, dezenasUsuario, config, loteriaAtual]);

  // Salvar o bilhete em "Minhas Apostas" como aposta realizada
  const salvarEmMinhasApostas = (efetivamenteJogada: boolean) => {
    if (dezenasUsuario.length < config.minAposta) return;

    UserBetsService.salvarAposta({
      loteria: loteriaAtual,
      dezenas: dezenasUsuario,
      concursoAlvo: concursoAtual?.numero,
      efetivamenteJogada,
      nomeRotulo: `Aposta ${config.nome}`,
    });

    setSalvoComSucesso(true);
    setTimeout(() => setSalvoComSucesso(false), 2500);
  };

  const proximoConcurso = () => {
    if (concursoSelecionadoIndex > 0) {
      setConcursoSelecionadoIndex(concursoSelecionadoIndex - 1);
      setFiltroNumeroConcurso('');
    }
  };

  const concursoAnterior = () => {
    if (concursoSelecionadoIndex < concursos.length - 1) {
      setConcursoSelecionadoIndex(concursoSelecionadoIndex + 1);
      setFiltroNumeroConcurso('');
    }
  };

  return (
    <div className="space-y-6 pb-20">
      {/* Cabeçalho */}
      <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span
              className="w-3.5 h-3.5 rounded-full inline-block shadow-xs"
              style={{ backgroundColor: config.corTema.primaryHex }}
            />
            <h1 className="text-lg font-bold text-slate-900 tracking-tight">
              Resultados & Conferência Oficial · {config.nome}
            </h1>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Confira se seu bilhete foi premiado ou pesquise o histórico de qualquer concurso da {config.nome}.
          </p>
        </div>

        {/* Seletor rápido de modalidade */}
        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-slate-600">Loteria:</label>
          <select
            value={loteriaAtual}
            onChange={e => onLoteriaChange(e.target.value as TipoLoteria)}
            className="bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-800 focus:ring-2 focus:ring-emerald-500/30"
          >
            {Object.keys(LOTERIAS_CONFIG).map(key => (
              <option key={key} value={key}>
                {LOTERIAS_CONFIG[key as TipoLoteria].nome}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* COLUNA 1: Conferidor Rápido de Apostas (7 Colunas) */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-700" />
                <h2 className="text-sm font-bold text-slate-900">
                  Conferidor de Bilhete
                </h2>
              </div>
              <div className="flex items-center gap-2">
                {dezenasUsuario.length > 0 && (
                  <button
                    type="button"
                    onClick={limparSelecao}
                    className="text-xs font-semibold text-slate-400 hover:text-rose-600 flex items-center gap-1 tap-press transition-colors"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Limpar</span>
                  </button>
                )}
                <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-900 border border-emerald-200">
                  {dezenasUsuario.length} marcadas (mín {config.minAposta})
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-500">
              Cole seus números direto aqui ou toque no volante abaixo para conferir na hora:
            </p>

            {/* Campo Rápido para Colar Números Copiados */}
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={textoColar}
                onChange={e => aplicarNumerosColados(e.target.value)}
                placeholder="Ex: 04 12 23 38 45 57 (cole aqui seus números)"
                className="flex-1 bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 min-h-[40px] text-xs font-mono text-slate-900 focus:bg-white focus:border-emerald-600 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleColarAreaTransferencia}
                className="px-3.5 py-2 min-h-[40px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 tap-press whitespace-nowrap"
              >
                <ClipboardPaste className="w-3.5 h-3.5 shrink-0" />
                <span>Colar</span>
              </button>
              <button
                type="button"
                onClick={() => setModalLeitorAberto(true)}
                className="px-3.5 py-2 min-h-[40px] rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 tap-press whitespace-nowrap"
                title="Ler print, foto ou câmera de um bilhete ou bolão digital"
              >
                <ScanLine className="w-3.5 h-3.5 shrink-0" />
                <span>Ler Print/Câmera</span>
              </button>
            </div>
            {feedbackLeitor && (
              <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-3 py-2 text-xs font-semibold flex items-center justify-between gap-2">
                <span>{feedbackLeitor}</span>
                {onNavigateToMyBets && (
                  <button
                    type="button"
                    onClick={onNavigateToMyBets}
                    className="underline font-bold text-emerald-800 whitespace-nowrap"
                  >
                    Ver apostas
                  </button>
                )}
              </div>
            )}

            {/* Dezenas Selecionadas no Topo do Volante */}
            <div className="min-h-[44px] p-2.5 bg-slate-50 rounded-2xl border border-slate-200/80 flex flex-wrap items-center gap-1.5">
              {dezenasUsuario.length === 0 ? (
                <span className="text-xs text-slate-400 italic">
                  Nenhum número marcado ainda. Toque nos números abaixo.
                </span>
              ) : (
                dezenasUsuario.map(d => {
                  const acertou =
                    concursoAtual?.dezenas.includes(d) ||
                    (loteriaAtual === 'duplasena' &&
                      Boolean(concursoAtual?.segundoSorteio?.includes(d)));
                  return (
                    <button
                      key={`sel-${d}`}
                      type="button"
                      onClick={() => alternarDezena(d)}
                      className={`w-8 h-8 rounded-full font-mono font-bold text-xs flex items-center justify-center transition-transform hover:scale-110 shadow-xs ${
                        acertou
                          ? 'bg-orange-500 text-white ring-2 ring-orange-300'
                          : 'bg-slate-700 text-white'
                      }`}
                    >
                      {String(d).padStart(2, '0')}
                    </button>
                  );
                })
              )}
            </div>

            {/* Volante Tátil dos Números */}
            <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5 max-w-xl mx-auto py-2">
              {Array.from({ length: config.totalNumeros }, (_, i) => i + 1).map(num => {
                const selecionado = dezenasUsuario.includes(num);
                const acertouNoConcurso =
                  selecionado &&
                  (concursoAtual?.dezenas.includes(num) ||
                    (loteriaAtual === 'duplasena' &&
                      Boolean(concursoAtual?.segundoSorteio?.includes(num))));

                return (
                  <button
                    key={`volante-${num}`}
                    type="button"
                    onClick={() => alternarDezena(num)}
                    className={`h-9 sm:h-10 rounded-xl font-mono text-xs font-bold transition-all tap-press flex items-center justify-center ${
                      acertouNoConcurso
                        ? 'bg-orange-500 text-white shadow-xs ring-2 ring-orange-300'
                        : selecionado
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                  >
                    {String(num).padStart(2, '0')}
                  </button>
                );
              })}
            </div>

            {/* Painel de Resultado da Conferência */}
            {resultadoConferencia && (
              <div className={`p-4 rounded-2xl border transition-all ${
                resultadoConferencia.premiado
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                  : 'bg-slate-50 border-slate-200 text-slate-800'
              }`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <Award className={`w-5 h-5 ${resultadoConferencia.premiado ? 'text-emerald-700' : 'text-slate-400'}`} />
                      <span className="font-bold text-sm">
                        {resultadoConferencia.premiado
                          ? `🎉 PARABÉNS! ${resultadoConferencia.faixaPremiada}`
                          : `${resultadoConferencia.maxHits} acertos no Concurso #${concursoAtual?.numero}`}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1">
                      {resultadoConferencia.premiado
                        ? `Você acertou ${resultadoConferencia.maxHits} dezenas! Prêmio oficial estimado: R$ ${resultadoConferencia.premioValor.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
                        : `Para esta loteria, a faixa mínima de premiação exige ${config.faixasPremiacao[config.faixasPremiacao.length - 1].acertos} acertos.`}
                    </p>
                  </div>

                  {/* Ações para Salvar */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => salvarEmMinhasApostas(true)}
                      className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl transition-all tap-press flex items-center gap-1.5 shadow-xs"
                    >
                      {salvoComSucesso ? <Check className="w-4 h-4" /> : <BookmarkPlus className="w-4 h-4" />}
                      <span>{salvoComSucesso ? 'Salvo!' : 'Joguei na Lotérica'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => salvarEmMinhasApostas(false)}
                      className="px-3 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 font-semibold text-xs rounded-xl transition-all tap-press"
                      title="Salvar apenas para simulação futura"
                    >
                      Salvar Simulado
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* COLUNA 2: Detalhes do Concurso Selecionado (5 Colunas) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
            {/* Navegador de Concursos */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={concursoAnterior}
                  disabled={concursoSelecionadoIndex >= concursos.length - 1}
                  className="p-1.5 rounded-xl hover:bg-slate-100 disabled:opacity-30 transition-colors tap-press"
                  title="Concurso mais antigo"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="font-bold font-mono text-sm text-slate-900">
                  #{concursoAtual?.numero || '-'}
                </span>
                <button
                  type="button"
                  onClick={proximoConcurso}
                  disabled={concursoSelecionadoIndex <= 0}
                  className="p-1.5 rounded-xl hover:bg-slate-100 disabled:opacity-30 transition-colors tap-press"
                  title="Concurso mais recente"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {/* Busca por Número */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Nº concurso..."
                  value={filtroNumeroConcurso}
                  onChange={e => setFiltroNumeroConcurso(e.target.value)}
                  className="text-xs pl-8 pr-2.5 py-1 bg-slate-50 border border-slate-200 rounded-xl w-28 font-mono focus:bg-white transition-all"
                />
              </div>
            </div>

            {concursoAtual ? (
              <div className="space-y-4">
                {/* Data e Status */}
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500 flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    {concursoAtual.data}
                  </span>
                  <span className={`px-2.5 py-0.5 rounded-full font-bold text-[11px] ${
                    concursoAtual.acumulado
                      ? 'bg-amber-100 text-amber-900'
                      : 'bg-emerald-100 text-emerald-900'
                  }`}>
                    {concursoAtual.acumulado ? 'Acumulou!' : 'Teve Ganhador!'}
                  </span>
                </div>

                {/* Dezenas Sorteadas Oficiais */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Dezenas Sorteadas:
                      </span>
                      {resultadoConferencia && resultadoConferencia.maxHits > 0 && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-orange-700">
                          <span className="w-2 h-2 rounded-full bg-orange-500 inline-block" />
                          Acertos
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={handleCopiarOficial}
                      className="text-xs font-semibold text-slate-600 hover:text-emerald-800 inline-flex items-center gap-1 tap-press"
                    >
                      {copiadoOficial ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiadoOficial ? 'Copiado!' : 'Copiar'}</span>
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {concursoAtual.dezenas.map((num, idx) => {
                      const acertou = dezenasUsuario.includes(num);
                      return (
                        <span
                          key={`concurso-dezena-${num}-${idx}`}
                          className={`w-10 h-10 rounded-full text-white font-mono font-bold text-sm flex items-center justify-center lottery-ball transition-all ${
                            acertou
                              ? 'bg-orange-500 ring-2 ring-orange-300 scale-105 shadow-md'
                              : 'shadow-xs'
                          }`}
                          style={acertou ? undefined : { backgroundColor: config.corTema.primaryHex }}
                          title={acertou ? `Acerto: ${String(num).padStart(2, '0')}` : undefined}
                        >
                          {String(num).padStart(2, '0')}
                        </span>
                      );
                    })}
                  </div>

                  {/* Segundo sorteio para Dupla Sena */}
                  {concursoAtual.segundoSorteio && concursoAtual.segundoSorteio.length > 0 && (
                    <div className="mt-3 pt-3 border-t border-slate-100">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-2">
                        2º Sorteio:
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {concursoAtual.segundoSorteio.map((num, idx) => {
                          const acertou = dezenasUsuario.includes(num);
                          return (
                            <span
                              key={`concurso-segundo-${num}-${idx}`}
                              className={`w-9 h-9 rounded-full text-white font-mono font-bold text-xs flex items-center justify-center lottery-ball transition-all ${
                                acertou
                                  ? 'bg-orange-500 ring-2 ring-orange-300 scale-105 shadow-md'
                                  : 'bg-slate-700'
                              }`}
                              title={acertou ? `Acerto no 2º sorteio: ${String(num).padStart(2, '0')}` : undefined}
                            >
                              {String(num).padStart(2, '0')}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Tabela Oficial de Premiação da CAIXA */}
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                    Rateio Oficial das Faixas:
                  </span>
                  <div className="divide-y divide-slate-100 text-xs">
                    {config.faixasPremiacao.map((f, fIdx) => {
                      let ganhadores = 0;
                      let valorPremio: number = f.rateioEstimadoBase ?? 0;

                      if (fIdx === 0) {
                        ganhadores = concursoAtual.ganhadoresSena;
                        valorPremio = concursoAtual.rateioSena > 0 ? concursoAtual.rateioSena : (concursoAtual.premioEstimado || (f.rateioEstimadoBase ?? 0));
                      } else if (fIdx === 1) {
                        ganhadores = concursoAtual.ganhadoresQuina || 0;
                        valorPremio = concursoAtual.rateioQuina || (f.rateioEstimadoBase ?? 0);
                      } else if (fIdx === 2) {
                        ganhadores = concursoAtual.ganhadoresQuadra || 0;
                        valorPremio = concursoAtual.rateioQuadra || (f.rateioEstimadoBase ?? 0);
                      }

                      return (
                        <div key={`faixa-${f.acertos}-${fIdx}`} className="py-2 flex items-center justify-between">
                          <div>
                            <span className="font-semibold text-slate-800">{f.nomeFaixa}</span>
                            <span className="text-[10px] text-slate-400 block">
                              {ganhadores > 0 ? `${ganhadores} aposta(s) ganhadora(s)` : 'Nenhum ganhador'}
                            </span>
                          </div>
                          <span className="font-mono font-bold text-emerald-800">
                            R$ {(valorPremio ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-400 py-6 text-center">
                Concurso não encontrado.
              </p>
            )}
          </div>
        </div>
      </div>

      <TicketScannerModal
        isOpen={modalLeitorAberto}
        onClose={() => setModalLeitorAberto(false)}
        loteriaInicial={loteriaAtual}
        concursos={concursos}
        onUsarJogoNoConferidor={(dezenas, lot, concursoSugerido) => {
          if (lot !== loteriaAtual) {
            onLoteriaChange(lot);
          }
          setDezenasUsuario(dezenas);
          setTextoColar(dezenas.map(d => String(d).padStart(2, '0')).join(' '));
          if (concursoSugerido) {
            setFiltroNumeroConcurso(String(concursoSugerido));
          }
        }}
        onJogosSalvos={(qtd, lot) => {
          const nome = (LOTERIAS_CONFIG[lot] || LOTERIAS_CONFIG.megasena).nome;
          setFeedbackLeitor(`${qtd} jogo(s) de ${nome} salvos em Minhas Apostas!`);
          setTimeout(() => setFeedbackLeitor(null), 5000);
        }}
      />
    </div>
  );
};
