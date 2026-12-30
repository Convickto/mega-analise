import React, { useState, useMemo } from 'react';
import { TipoLoteria, Concurso, JogoAposta } from '../types/lottery';
import { LOTERIAS_CONFIG } from '../data/lotteryConstants';
import { DbService } from '../services/dbService';
import { BetEngine } from '../services/betEngine';
import { UserBetsService } from '../services/userBetsService';
import {
  Sparkles,
  CheckCircle2,
  Bookmark,
  Copy,
  Check,
  RefreshCw,
  Share2,
  Users,
  Heart,
  Layers,
  ArrowRight,
  SlidersHorizontal,
  BookmarkPlus
} from 'lucide-react';

interface HomeDashboardViewProps {
  onSelectLoteria: (loteria: TipoLoteria, telaDestino?: 'modality' | 'results' | 'generator' | 'analytics' | 'mybets') => void;
  onOpenDonation: () => void;
  onOpenMethodology: () => void;
  onOpenLanding?: () => void;
  totalApostasSalvas: number;
  dbRevision?: number;
}

const LOTERIAS_POPULARES: TipoLoteria[] = ['megasena', 'lotofacil', 'quina', 'maismilionaria'];

export const HomeDashboardView: React.FC<HomeDashboardViewProps> = ({
  onSelectLoteria,
  onOpenDonation,
  onOpenMethodology,
  onOpenLanding,
  totalApostasSalvas,
  dbRevision: _dbRevision,
}) => {
  const loteriasDisponiveis: TipoLoteria[] = [
    'megasena',
    'lotofacil',
    'quina',
    'timemania',
    'diadesorte',
    'lotomania',
    'duplasena',
    'maismilionaria',
  ];

  // Gerador Instantâneo na Home ("Mano, eu só quero os números")
  const [loteriaRapida, setLoteriaRapida] = useState<TipoLoteria>('megasena');
  const [qtdJogosRapidos, setQtdJogosRapidos] = useState<number>(3);
  const [jogosRapidos, setJogosRapidos] = useState<JogoAposta[]>(() => {
    const concursosInicial = DbService.getConcursos('megasena');
    const cfg = LOTERIAS_CONFIG.megasena;
    return BetEngine.gerarLoteJogos(
      {
        quantidadeJogos: 3,
        tamanhoJogo: cfg.dezenasSorteadas,
        modo: 'padroes_ouro',
        dezenasFixas: [],
        dezenasExcluidas: [],
        distribuirSomasNoRange: true,
      },
      concursosInicial,
      'megasena'
    );
  });

  const [copiadoId, setCopiadoId] = useState<string | null>(null);
  const [copiadoTodos, setCopiadoTodos] = useState(false);
  const [salvosFeedback, setSalvosFeedback] = useState(false);

  const configRapida = LOTERIAS_CONFIG[loteriaRapida] || LOTERIAS_CONFIG.megasena;

  const gerarJogosRapidos = (novaLoteria?: TipoLoteria, novaQtd?: number) => {
    const lot = novaLoteria ?? loteriaRapida;
    const qtd = novaQtd ?? qtdJogosRapidos;
    const cfg = LOTERIAS_CONFIG[lot] || LOTERIAS_CONFIG.megasena;
    const concursos = DbService.getConcursos(lot);

    const novos = BetEngine.gerarLoteJogos(
      {
        quantidadeJogos: qtd,
        tamanhoJogo: cfg.dezenasSorteadas,
        modo: 'padroes_ouro',
        dezenasFixas: [],
        dezenasExcluidas: [],
        distribuirSomasNoRange: true,
      },
      concursos,
      lot
    );

    setJogosRapidos(novos);
    setCopiadoTodos(false);
    setCopiadoId(null);
    setSalvosFeedback(false);
  };

  const handleTrocarLoteriaRapida = (lot: TipoLoteria) => {
    setLoteriaRapida(lot);
    gerarJogosRapidos(lot, qtdJogosRapidos);
  };

  const handleTrocarQtdRapida = (qtd: number) => {
    setQtdJogosRapidos(qtd);
    gerarJogosRapidos(loteriaRapida, qtd);
  };

  const formatarDezenas = (dezenas: number[]) =>
    dezenas.map(n => String(n).padStart(2, '0')).join(' - ');

  const copiarTexto = async (texto: string) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(texto);
      } else {
        const area = document.createElement('textarea');
        area.value = texto;
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        document.execCommand('copy');
        document.body.removeChild(area);
      }
    } catch {
      // Silencioso caso bloqueado por contexto
    }
  };

  const handleCopiarUmJogo = async (jogo: JogoAposta) => {
    await copiarTexto(formatarDezenas(jogo.dezenas));
    setCopiadoId(jogo.id);
    setTimeout(() => setCopiadoId(prev => (prev === jogo.id ? null : prev)), 2000);
  };

  const textoWhatsApp = useMemo(() => {
    const linhas = jogosRapidos.map(
      (j, idx) => `Jogo ${idx + 1}: ${formatarDezenas(j.dezenas)}`
    );
    const custoTotal = (configRapida.precoBase * jogosRapidos.length)
      .toFixed(2)
      .replace('.', ',');
    return `Palpites ${configRapida.nome} (${jogosRapidos.length} ${jogosRapidos.length === 1 ? 'jogo' : 'jogos'} · R$ ${custoTotal}):\n\n${linhas.join('\n')}`;
  }, [jogosRapidos, configRapida]);

  const handleCopiarTodos = async () => {
    await copiarTexto(textoWhatsApp);
    setCopiadoTodos(true);
    setTimeout(() => setCopiadoTodos(false), 2400);
  };

  const handleSalvarTodos = () => {
    const formatados = jogosRapidos.map((j, idx) => ({
      dezenas: j.dezenas,
      nomeRotulo: `Palpite Rápido #${idx + 1}`,
    }));
    UserBetsService.salvarLoteApostas(formatados, loteriaRapida, false);
    setSalvosFeedback(true);
    setTimeout(() => setSalvosFeedback(false), 2600);
  };

  const linkWhatsApp = `https://wa.me/?text=${encodeURIComponent(textoWhatsApp)}`;
  const custoTotalRapido = configRapida.precoBase * jogosRapidos.length;

  // Último concurso disponível de cada modalidade
  const dadosLoterias = loteriasDisponiveis.map(loteriaKey => {
    const config = LOTERIAS_CONFIG[loteriaKey];
    const concursos = DbService.getConcursos(loteriaKey);
    const ultimoConcurso: Concurso | undefined = concursos[0];
    return {
      id: loteriaKey,
      config,
      totalConcursos: concursos.length,
      ultimoConcurso,
    };
  });

  return (
    <div className="space-y-8 pb-20">
      {/* BLOCO 1 (FOCO PRINCIPAL): GERADOR INSTANTÂNEO "SÓ QUERO OS NÚMEROS" */}
      <section className="rounded-3xl bg-white border border-slate-200/90 shadow-sm overflow-hidden">
        {/* Topo de Boas-vindas Direto ao Ponto */}
        <div className="bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 text-white p-5 sm:p-8">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-semibold text-emerald-400">
                Gerador de Palpites & Bolão da Turma
              </p>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white leading-tight text-balance">
                Escolha seus números em 1 clique e copie para apostar
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Sem complicação: os palpites já nascem prontos e equilibrados. É só gerar, copiar e mandar no grupo ou preencher o volante da lotérica.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => onSelectLoteria(loteriaRapida, 'generator')}
                className="px-4 py-2.5 min-h-[44px] bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl transition-all tap-press inline-flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <Users className="w-4 h-4 shrink-0" />
                <span>Montar Bolão (Rateio)</span>
              </button>
              <button
                type="button"
                onClick={() => onSelectLoteria(loteriaRapida, 'results')}
                className="px-4 py-2.5 min-h-[44px] bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs rounded-xl transition-all tap-press border border-slate-700 inline-flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Conferir Bilhete</span>
              </button>
            </div>
          </div>
        </div>

        {/* Área Interativa dos Números Prontos */}
        <div className="p-4 sm:p-6 space-y-5">
          {/* Controles Simples: Qual loteria + Quantos jogos + Botão Gerar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div className="flex flex-wrap items-center gap-2">
              {/* Seleção rápida das mais jogadas */}
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                {LOTERIAS_POPULARES.map(lotKey => {
                  const cfg = LOTERIAS_CONFIG[lotKey];
                  const ativa = loteriaRapida === lotKey;
                  return (
                    <button
                      key={lotKey}
                      type="button"
                      onClick={() => handleTrocarLoteriaRapida(lotKey)}
                      className={`px-3 py-2 min-h-[38px] rounded-lg text-xs font-semibold transition-all tap-press whitespace-nowrap shrink-0 ${
                        ativa
                          ? 'bg-white text-slate-900 shadow-xs font-bold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {cfg.nome}
                    </button>
                  );
                })}
              </div>

              {/* Quantidade de jogos */}
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                {[1, 3, 5, 10].map(q => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => handleTrocarQtdRapida(q)}
                    className={`px-2.5 py-2 min-h-[38px] rounded-lg text-xs font-mono font-semibold transition-all tap-press whitespace-nowrap shrink-0 ${
                      qtdJogosRapidos === q
                        ? 'bg-white text-slate-900 shadow-xs font-bold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {q} {q === 1 ? 'jogo' : 'jogos'}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => gerarJogosRapidos()}
              className="px-5 py-2.5 min-h-[44px] rounded-xl text-white font-bold text-sm transition-all tap-press shadow-sm hover:brightness-110 inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
              style={{ backgroundColor: configRapida.corTema.primaryHex }}
            >
              <RefreshCw className="w-4 h-4 shrink-0" />
              <span>Gerar Novos Números</span>
            </button>
          </div>

          {/* Lista Limpa dos Jogos Prontos com Botão de Copiar Bem Visível */}
          <div className="space-y-2.5">
            {jogosRapidos.map((jogo, idx) => {
              const foiCopiado = copiadoId === jogo.id;
              return (
                <div
                  key={jogo.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50/80 border border-slate-200/80 hover:border-slate-300 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-xs font-mono font-bold text-slate-500 w-12 shrink-0">
                      Jogo {idx + 1}
                    </span>
                    <div className="flex flex-wrap gap-1.5 sm:gap-2">
                      {jogo.dezenas.map((num, nIdx) => (
                        <span
                          key={`quick-${jogo.id}-${nIdx}-${num}`}
                          className="w-9 h-9 sm:w-10 sm:h-10 rounded-full text-white font-mono font-bold text-sm flex items-center justify-center lottery-ball shrink-0"
                          style={{ backgroundColor: configRapida.corTema.primaryHex }}
                        >
                          {String(num).padStart(2, '0')}
                        </span>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleCopiarUmJogo(jogo)}
                    className={`px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-bold transition-all tap-press inline-flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap border ${
                      foiCopiado
                        ? 'bg-emerald-700 border-emerald-700 text-white'
                        : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    {foiCopiado ? (
                      <>
                        <Check className="w-3.5 h-3.5 shrink-0" />
                        <span>Copiado!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 shrink-0" />
                        <span>Copiar</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>

          {/* Barra de Ações Rápidas em Lote: Copiar Todos, WhatsApp, Salvar */}
          <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-slate-600 tabular-nums">
              <span>{jogosRapidos.length} {jogosRapidos.length === 1 ? 'jogo simples' : 'jogos simples'} na {configRapida.nome}</span>
              <span aria-hidden="true" className="mx-1.5 text-slate-400">·</span>
              <strong className="text-slate-900 font-mono">
                Valor na lotérica: R$ {custoTotalRapido.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </strong>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopiarTodos}
                className={`px-4 py-2.5 min-h-[44px] rounded-xl text-xs font-bold transition-all tap-press inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 border ${
                  copiadoTodos
                    ? 'bg-emerald-700 border-emerald-700 text-white'
                    : 'bg-slate-900 hover:bg-slate-800 border-slate-900 text-white'
                }`}
              >
                {copiadoTodos ? <Check className="w-4 h-4 shrink-0" /> : <Copy className="w-4 h-4 shrink-0" />}
                <span>{copiadoTodos ? 'Todos Copiados!' : 'Copiar Todos'}</span>
              </button>

              <a
                href={linkWhatsApp}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2.5 min-h-[44px] rounded-xl text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white transition-all tap-press inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Share2 className="w-4 h-4 shrink-0" />
                <span>Enviar no WhatsApp</span>
              </a>

              <button
                type="button"
                onClick={handleSalvarTodos}
                className={`px-3.5 py-2.5 min-h-[44px] rounded-xl text-xs font-semibold transition-all tap-press inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 border ${
                  salvosFeedback
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                    : 'bg-white hover:bg-slate-50 border-slate-300 text-slate-700'
                }`}
              >
                {salvosFeedback ? <Check className="w-4 h-4 shrink-0" /> : <BookmarkPlus className="w-4 h-4 shrink-0" />}
                <span>{salvosFeedback ? 'Salvos!' : 'Salvar'}</span>
              </button>

              <button
                type="button"
                onClick={() => onSelectLoteria(loteriaRapida, 'generator')}
                className="px-3.5 py-2.5 min-h-[44px] rounded-xl text-xs font-semibold text-slate-700 hover:text-slate-900 hover:bg-slate-100 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                <span>Mais opções e Bolão</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* BLOCO 2: ATALHOS CLAROS DO QUE A TURMA MAIS PRECISA */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onSelectLoteria(loteriaRapida, 'generator')}
          className="bg-white p-5 rounded-2xl border border-slate-200/90 hover:border-amber-400 transition-all tap-press text-left flex items-start gap-3.5 group"
        >
          <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-sm font-bold text-slate-900 block group-hover:text-amber-800 transition-colors">
              Bolão & Rateio da Turma
            </span>
            <span className="text-xs text-slate-500 mt-1 block leading-relaxed">
              Informe quantas pessoas vão jogar e o valor por pessoa (ex: R$ 20) para gerar os jogos certos.
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onSelectLoteria(loteriaRapida, 'results')}
          className="bg-white p-5 rounded-2xl border border-slate-200/90 hover:border-emerald-400 transition-all tap-press text-left flex items-start gap-3.5 group"
        >
          <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-sm font-bold text-slate-900 block group-hover:text-emerald-800 transition-colors">
              Conferir Resultado
            </span>
            <span className="text-xs text-slate-500 mt-1 block leading-relaxed">
              Cole os números do seu jogo ou marque no volante para saber na hora quantos acertos fez.
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onSelectLoteria(loteriaRapida, 'mybets')}
          className="bg-white p-5 rounded-2xl border border-slate-200/90 hover:border-blue-400 transition-all tap-press text-left flex items-start gap-3.5 group"
        >
          <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
            <Bookmark className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-sm font-bold text-slate-900 block group-hover:text-blue-800 transition-colors">
              Minhas Apostas Salvas
            </span>
            <span className="text-xs text-slate-500 mt-1 block leading-relaxed">
              {totalApostasSalvas === 0
                ? 'Guarde aqui os jogos do bolão para conferir tudo com 1 clique depois do sorteio.'
                : `${totalApostasSalvas} ${totalApostasSalvas === 1 ? 'jogo salvo' : 'jogos salvos'} pronto(s) para conferir.`}
            </span>
          </div>
        </button>
      </section>

      {/* BLOCO 3: TODAS AS 8 LOTERIAS (ÚLTIMOS RESULTADOS E ATALHOS) */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 tracking-tight flex items-center gap-2">
              <Layers className="w-4 h-4 text-emerald-700" />
              <span>Todas as 8 Loterias</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Veja os últimos números sorteados ou toque em qualquer loteria para gerar jogos dela.
            </p>
          </div>
          <span className="text-xs text-slate-400">
            Mega-Sena, Lotofácil, Quina e mais 5 modalidades
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {dadosLoterias.map(item => {
            const { config, ultimoConcurso } = item;
            const dezenasExibidas = ultimoConcurso?.dezenas
              ? ultimoConcurso.dezenas.slice(0, 10)
              : [];
            const dezenasRestantes = ultimoConcurso?.dezenas
              ? ultimoConcurso.dezenas.length - dezenasExibidas.length
              : 0;

            const premioFormatado = ultimoConcurso
              ? ultimoConcurso.acumulado
                ? ultimoConcurso.premioEstimado
                  ? `R$ ${(ultimoConcurso.premioEstimado / 1e6).toFixed(1)} Milhões`
                  : 'Acumulado'
                : ultimoConcurso.rateioSena > 0
                ? `R$ ${(ultimoConcurso.rateioSena / 1e6).toFixed(2)} Milhões`
                : 'Premiado'
              : 'Estimado';

            return (
              <div
                key={item.id}
                className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs hover:border-slate-300 transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-3 h-3 rounded-full inline-block shrink-0"
                        style={{ backgroundColor: config.corTema.primaryHex }}
                      />
                      <h3 className="font-bold text-sm text-slate-900">
                        {config.nome}
                      </h3>
                    </div>
                    <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                      R$ {config.precoBase.toFixed(2).replace('.', ',')}
                    </span>
                  </div>

                  {ultimoConcurso ? (
                    <div className="space-y-2.5 mt-2">
                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span className="font-mono font-semibold text-slate-700">
                          Concurso #{ultimoConcurso.numero}
                        </span>
                        <span>{ultimoConcurso.data}</span>
                      </div>

                      <div className="flex flex-wrap gap-1 items-center">
                        {dezenasExibidas.map((num, idx) => (
                          <span
                            key={`home-ball-${item.id}-${num}-${idx}`}
                            className="w-6 h-6 rounded-full text-white font-mono font-bold text-[10px] flex items-center justify-center lottery-ball shrink-0"
                            style={{ backgroundColor: config.corTema.primaryHex }}
                          >
                            {String(num).padStart(2, '0')}
                          </span>
                        ))}
                        {dezenasRestantes > 0 && (
                          <span className="text-[10px] text-slate-400 font-mono pl-0.5">
                            +{dezenasRestantes}
                          </span>
                        )}
                      </div>

                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                        <span className="text-[11px] text-slate-500">Prêmio:</span>
                        <span className="font-bold font-mono text-emerald-800">
                          {premioFormatado}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400 my-4">
                      Atualize os resultados para ver o último sorteio.
                    </p>
                  )}
                </div>

                <div className="mt-3.5 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectLoteria(item.id, 'generator')}
                    className="flex-1 py-2 px-3 min-h-[38px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors tap-press inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>Gerar Números</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectLoteria(item.id, 'results')}
                    className="py-2 px-3 min-h-[38px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors tap-press inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <span>Conferir</span>
                    <ArrowRight className="w-3 h-3 shrink-0" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* BLOCO 4: AVISO DISCRETO E APOIO */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1 text-xs text-slate-600 leading-relaxed">
          <p className="font-bold text-slate-900">
            Projeto Independente · Sem Vínculo com a Caixa Econômica Federal
          </p>
          <p>
            Ferramenta gratuita feita para ajudar você e seus amigos a escolherem números e conferirem apostas com praticidade.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px]">
            <button
              type="button"
              onClick={onOpenMethodology}
              className="font-semibold text-slate-700 hover:text-emerald-800 underline-offset-2 hover:underline"
            >
              Como os números são escolhidos
            </button>
            {onOpenLanding && (
              <>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <button
                  type="button"
                  onClick={onOpenLanding}
                  className="font-semibold text-slate-700 hover:text-emerald-800 underline-offset-2 hover:underline"
                >
                  Ver apresentação visual
                </button>
              </>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenDonation}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 px-4 py-2.5 min-h-[42px] text-xs font-bold text-rose-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Heart className="w-3.5 h-3.5 fill-rose-600 text-rose-600 shrink-0" />
          <span>Apoiar Projeto</span>
        </button>
      </section>
    </div>
  );
};
