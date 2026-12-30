import React, { useState, useMemo, useEffect } from 'react';
import { Concurso, TipoLoteria } from '../types/lottery';
import { DbService } from '../services/dbService';
import { LOTERIAS_CONFIG } from '../data/lotteryConstants';
import { Search, Plus, Upload, Download, ShieldCheck, RefreshCw, X, ChevronLeft, ChevronRight, Check, HardDrive } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

interface ContestsDatabaseViewProps {
  concursos: Concurso[];
  onAtualizarBase: () => void;
  onOpenAudit: () => void;
  loteriaAtual?: TipoLoteria;
  onOpenApiSync?: () => void;
}

export const ContestsDatabaseView: React.FC<ContestsDatabaseViewProps> = ({
  concursos,
  onAtualizarBase,
  onOpenAudit,
  loteriaAtual = 'megasena',
  onOpenApiSync
}) => {
  const config = LOTERIAS_CONFIG[loteriaAtual] || LOTERIAS_CONFIG.megasena;
  const [busca, setBusca] = useState('');
  const [pagina, setPagina] = useState(1);
  const itensPorPagina = 25;

  // Modais
  const [modalNovoConcurso, setModalNovoConcurso] = useState(false);
  const [modalImportar, setModalImportar] = useState(false);
  const [concursoDetalhe, setConcursoDetalhe] = useState<Concurso | null>(null);

  // Formulário de Novo Concurso
  const [numInput, setNumInput] = useState('');
  const [dataInput, setDataInput] = useState(new Date().toISOString().split('T')[0]);
  const [dezenasInput, setDezenasInput] = useState('');
  const [ganhadoresInput, setGanhadoresInput] = useState('0');
  const [rateioInput, setRateioInput] = useState('');
  const [premioEstimadoInput, setPremioEstimadoInput] = useState('');
  const [acumuladoInput, setAcumuladoInput] = useState(true);
  const [erroForm, setErroForm] = useState('');

  // Importador
  const [textoImportacao, setTextoImportacao] = useState('');
  const [formatoImportacao, setFormatoImportacao] = useState<'json' | 'csv'>('json');
  const [resultadoImportacao, setResultadoImportacao] = useState<{ importados: number; erros: string[] } | null>(null);

  // Fechar modais ao pressionar ESC
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setConcursoDetalhe(null);
        setModalNovoConcurso(false);
        setModalImportar(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const concursosFiltrados = useMemo(() => {
    if (!busca.trim()) return concursos;
    const termo = busca.trim().toLowerCase();
    return concursos.filter(c =>
      String(c.numero).includes(termo) ||
      c.data.includes(termo) ||
      c.dezenas.some(d => String(d).padStart(2, '0') === termo || String(d) === termo)
    );
  }, [concursos, busca]);

  const totalPaginas = Math.ceil(concursosFiltrados.length / itensPorPagina) || 1;
  const concursosPaginados = useMemo(() => {
    const inicio = (pagina - 1) * itensPorPagina;
    return concursosFiltrados.slice(inicio, inicio + itensPorPagina);
  }, [concursosFiltrados, pagina]);

  const handleSalvarNovo = (e: React.FormEvent) => {
    e.preventDefault();
    setErroForm('');

    const num = parseInt(numInput, 10);
    if (isNaN(num) || num <= 0) {
      setErroForm('Número do concurso inválido.');
      return;
    }

    const dezenas = dezenasInput
      .split(/[\s,;]+/)
      .map((s: string) => parseInt(s.trim(), 10))
      .filter((n: number) => !isNaN(n));

    if (dezenas.length !== config.dezenasSorteadas) {
      setErroForm(`Informe exatamente ${config.dezenasSorteadas} dezenas.`);
      return;
    }

    if (new Set(dezenas).size !== config.dezenasSorteadas) {
      setErroForm('Não é permitido repetir dezenas no mesmo concurso.');
      return;
    }

    if (dezenas.some((d: number) => d < 1 || d > config.totalNumeros)) {
      setErroForm(`Todas as dezenas devem estar entre 01 e ${config.totalNumeros}.`);
      return;
    }

    DbService.salvarConcurso({
      numero: num,
      data: dataInput,
      dezenas,
      ganhadoresSena: parseInt(ganhadoresInput, 10) || 0,
      rateioSena: parseFloat(rateioInput) || 0,
      premioEstimado: parseFloat(premioEstimadoInput) || undefined,
      acumulado: acumuladoInput,
      fonte: 'Entrada Manual Registrada pelo Usuário'
    }, loteriaAtual);

    onAtualizarBase();
    setModalNovoConcurso(false);
    setNumInput('');
    setDezenasInput('');
  };

  const handleImportar = () => {
    if (!textoImportacao.trim()) return;
    const res = DbService.importarArquivo(textoImportacao, formatoImportacao, loteriaAtual);
    setResultadoImportacao(res);
    if (res.importados > 0) {
      onAtualizarBase();
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formato = file.name.endsWith('.csv') ? 'csv' : 'json';
    setFormatoImportacao(formato);

    const reader = new FileReader();
    reader.onload = event => {
      const conteudo = event.target?.result as string;
      if (conteudo) {
        setTextoImportacao(conteudo);
      }
    };
    reader.readAsText(file);
  };

  const baixarArquivo = (conteudo: string, nomeArquivo: string, mime: string) => {
    const blob = new Blob([conteudo], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nomeArquivo;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Banner de Persistência Offline & PWA */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-850 to-slate-900 rounded-2xl border border-slate-800 p-4 sm:p-5 text-white shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0 mt-0.5">
            <HardDrive className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-white">Armazenamento Offline Persistente & PWA</h3>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-semibold border border-emerald-500/30">
                100% Autônomo
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-1 max-w-2xl leading-relaxed">
              Os últimos <strong>10% dos resultados ({Math.max(10, Math.ceil(concursos.length * 0.10))} concursos)</strong> e a base completa de {concursos.length.toLocaleString('pt-BR')} sorteios estão salvos de maneira persistente no seu navegador (IndexedDB e LocalStorage). Todas as análises funcionam normalmente sem conexão.
            </p>
          </div>
        </div>
        <div className="shrink-0 flex items-center gap-2">
          <PWAInstallButton variant="card" className="!py-2 !px-3.5 text-xs whitespace-nowrap" />
        </div>
      </div>

      {/* Cabeçalho & Ações de Dados */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-slate-900 tracking-tight">
              Todos os Resultados Oficiais · {config.nome}
            </h2>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-md font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
              CAIXA Oficial
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Consulte qualquer concurso da história, pesquise sorteios antigos ou salve os resultados para seu computador.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-mono text-[11px] px-2.5 py-1.5 bg-slate-100 rounded-xl text-slate-700 font-semibold border border-slate-200/80">
            {concursos.length.toLocaleString('pt-BR')} sorteios
          </span>

          {onOpenApiSync && (
            <>
              <button
                type="button"
                onClick={onOpenApiSync}
                className="flex items-center gap-1.5 px-3 py-1.5 font-bold text-white rounded-xl transition-all tap-press shadow-xs hover:brightness-110"
                style={{ backgroundColor: config.corTema.primaryHex }}
                title="Carregar todos os resultados da API ou sincronizar"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Baixar Todos</span>
              </button>

              <button
                type="button"
                onClick={onOpenApiSync}
                className="flex items-center gap-1.5 px-3 py-1.5 font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all tap-press border border-slate-200/80"
              >
                <RefreshCw className="w-3.5 h-3.5 text-slate-600" />
                <span>Buscar Recente</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setModalNovoConcurso(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all tap-press border border-slate-200/80"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Adicionar</span>
          </button>

          <button
            type="button"
            onClick={() => setModalImportar(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all tap-press border border-slate-200/80"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Importar</span>
          </button>

          <button
            type="button"
            onClick={() => baixarArquivo(DbService.exportarCSV(concursos), `${loteriaAtual}_concursos_${Date.now()}.csv`, 'text/csv;')}
            className="flex items-center gap-1.5 px-3 py-1.5 font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all tap-press border border-slate-200/80"
            title="Exportar base em formato Excel CSV"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Excel (CSV)</span>
          </button>

          <button
            type="button"
            onClick={() => baixarArquivo(DbService.exportarJSON(concursos), `${loteriaAtual}_concursos_${Date.now()}.json`, 'application/json;')}
            className="flex items-center gap-1.5 px-3 py-1.5 font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all tap-press border border-slate-200/80"
            title="Exportar backup em formato JSON"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Backup</span>
          </button>

          <button
            type="button"
            onClick={onOpenAudit}
            className="flex items-center gap-1.5 px-3 py-1.5 font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 rounded-xl transition-all tap-press border border-amber-200"
            title="Conferir se os resultados da CAIXA estão completos e sem falhas"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-amber-700" />
            <span>Conferir Dados</span>
          </button>
        </div>
      </div>

      {/* Barra de Pesquisa e Paginação */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Buscar por concurso, data (AAAA-MM-DD) ou número..."
            value={busca}
            onChange={e => {
              setBusca(e.target.value);
              setPagina(1);
            }}
            className="w-full text-xs pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 focus:bg-white focus:ring-2 focus:ring-emerald-500/30 transition-all"
          />
          {busca && (
            <button
              type="button"
              onClick={() => setBusca('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-3 text-xs font-mono">
          <span className="text-slate-500 tabular-nums">
            {concursosPaginados.length} de {concursosFiltrados.length.toLocaleString('pt-BR')} sorteios
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setPagina((p: number) => Math.max(1, p - 1))}
              disabled={pagina === 1}
              className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg disabled:opacity-30 transition-colors"
              aria-label="Página anterior"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2 font-semibold text-slate-800 tabular-nums">
              {pagina} / {totalPaginas}
            </span>
            <button
              type="button"
              onClick={() => setPagina((p: number) => Math.min(totalPaginas, p + 1))}
              disabled={pagina === totalPaginas}
              className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg disabled:opacity-30 transition-colors"
              aria-label="Próxima página"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Tabela de Concursos */}
      <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse font-mono">
            <thead className="bg-slate-50/80 border-b border-slate-200/80 text-slate-500 font-semibold uppercase text-[11px] font-sans">
              <tr>
                <th className="px-4 py-3">Concurso</th>
                <th className="px-4 py-3">Data</th>
                <th className="px-4 py-3">Dezenas Sorteadas</th>
                <th className="px-4 py-3 text-right">Soma</th>
                <th className="px-4 py-3 text-right">Par / Ímp</th>
                <th className="px-4 py-3 text-right">Ganhadores</th>
                <th className="px-4 py-3 text-right">Rateio Principal</th>
                <th className="px-4 py-3">Situação</th>
                <th className="px-4 py-3 text-right">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {concursosPaginados.map((c: Concurso, cIdx: number) => (
                <tr
                  key={`conc-${c.numero}-${cIdx}`}
                  onClick={() => setConcursoDetalhe(c)}
                  className="hover:bg-slate-50/80 transition-colors cursor-pointer group"
                >
                  <td className="px-4 py-3 font-bold text-slate-900 tabular-nums">
                    #{c.numero}
                    {c.especial && (
                      <span className="ml-1.5 text-[10px] bg-amber-100 text-amber-900 font-semibold px-1.5 py-0.5 rounded-md font-sans">
                        Especial
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {c.data}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-1 flex-wrap">
                        {c.segundoSorteio && c.segundoSorteio.length > 0 && (
                          <span className="text-[10px] font-bold text-slate-500 mr-0.5">1º:</span>
                        )}
                        {c.dezenas.map((d: number, dIdx: number) => (
                          <span
                            key={`ball-${c.numero}-${dIdx}-${d}`}
                            className="w-6 h-6 rounded-full text-white flex items-center justify-center font-bold text-[11px] lottery-ball"
                            style={{ backgroundColor: config.corTema.primaryHex }}
                          >
                            {String(d).padStart(2, '0')}
                          </span>
                        ))}
                      </div>
                      {c.segundoSorteio && c.segundoSorteio.length > 0 && (
                        <div className="flex items-center gap-1 flex-wrap">
                          <span className="text-[10px] font-bold text-red-600 mr-0.5">2º:</span>
                          {c.segundoSorteio.map((d: number, dIdx: number) => (
                            <span
                              key={`ball2-${c.numero}-${dIdx}-${d}`}
                              className="w-6 h-6 rounded-full text-white bg-slate-700 flex items-center justify-center font-bold text-[11px] lottery-ball"
                            >
                              {String(d).padStart(2, '0')}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-slate-800 font-semibold text-right tabular-nums">
                    {c.soma}
                  </td>
                  <td className="px-4 py-3 text-slate-600 text-right tabular-nums">
                    {c.segundoSorteio && c.segundoSorteio.length > 0 ? (
                      <div className="text-right leading-tight">
                        <div className="text-xs">{c.pares}P/{c.impares}I <span className="text-[9px] text-slate-400">(1º)</span></div>
                        <div className="text-[11px] text-slate-500">
                          {c.segundoSorteio.filter(n => n % 2 === 0).length}P/{c.segundoSorteio.filter(n => n % 2 !== 0).length}I <span className="text-[9px] text-slate-400">(2º)</span>
                        </div>
                      </div>
                    ) : (
                      `${c.pares}P / ${c.impares}I`
                    )}
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-800 text-right tabular-nums">
                    {c.ganhadoresSena}
                  </td>
                  <td className="px-4 py-3 text-emerald-800 font-semibold text-right tabular-nums">
                    {c.acumulado ? 'Acumulou' : `R$ ${c.rateioSena.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`}
                  </td>
                  <td className="px-4 py-3 font-sans">
                    {c.statusValidacao === 'inconsistente' ? (
                      <span className="text-[10px] bg-rose-100 text-rose-800 font-semibold px-1.5 py-0.5 rounded-md">
                        Inconsistente
                      </span>
                    ) : c.statusValidacao === 'incompleto' ? (
                      <span className="text-[10px] bg-slate-100 text-slate-600 font-semibold px-1.5 py-0.5 rounded-md">
                        Incompleto
                      </span>
                    ) : (
                      <span className="text-[10px] bg-emerald-100 text-emerald-900 font-semibold px-1.5 py-0.5 rounded-md">
                        Válido
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-sans">
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        setConcursoDetalhe(c);
                      }}
                      className="text-emerald-800 group-hover:underline font-semibold text-xs"
                    >
                      Inspecionar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal de Detalhes do Concurso (Dossiê Apple-style) */}
      {concursoDetalhe && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto animate-dialog">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <span className="font-mono text-xl font-bold text-slate-900 tracking-tight">
                  Concurso #{concursoDetalhe.numero}
                </span>
                {concursoDetalhe.especial && (
                  <span className="text-xs bg-amber-100 text-amber-900 font-semibold px-2 py-0.5 rounded-md">
                    {concursoDetalhe.nomeEspecial || 'Especial'}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setConcursoDetalhe(null)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Dezenas Sorteadas (com suporte completo a 1º e 2º Sorteio na Dupla Sena e Trevos) */}
            <div className="space-y-3 py-3 px-4 bg-slate-50/60 rounded-xl border border-slate-200/80">
              <div>
                {concursoDetalhe.segundoSorteio && concursoDetalhe.segundoSorteio.length > 0 && (
                  <span className="text-xs font-bold text-slate-700 block mb-1.5">1º Sorteio (6 dezenas):</span>
                )}
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {concursoDetalhe.dezenas.map((d: number, dIdx: number) => (
                    <span
                      key={`modal-dez-${concursoDetalhe.numero}-${dIdx}-${d}`}
                      className="w-10 h-10 rounded-full text-white font-mono font-bold text-base flex items-center justify-center lottery-ball"
                      style={{ backgroundColor: config.corTema.primaryHex }}
                    >
                      {String(d).padStart(2, '0')}
                    </span>
                  ))}
                </div>
              </div>

              {concursoDetalhe.segundoSorteio && concursoDetalhe.segundoSorteio.length > 0 && (
                <div className="pt-2 border-t border-slate-200/80">
                  <span className="text-xs font-bold text-red-700 block mb-1.5">2º Sorteio da Dupla Sena (6 dezenas):</span>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {concursoDetalhe.segundoSorteio.map((d: number, dIdx: number) => (
                      <span
                        key={`modal-dez2-${concursoDetalhe.numero}-${dIdx}-${d}`}
                        className="w-10 h-10 rounded-full text-white font-mono font-bold text-base flex items-center justify-center lottery-ball bg-slate-700"
                      >
                        {String(d).padStart(2, '0')}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {concursoDetalhe.trevos && concursoDetalhe.trevos.length > 0 && (
                <div className="pt-2 border-t border-slate-200/80">
                  <span className="text-xs font-bold text-teal-800 block mb-1.5">Trevos Sorteados:</span>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {concursoDetalhe.trevos.map((t: number, tIdx: number) => (
                      <span
                        key={`modal-trevo-${concursoDetalhe.numero}-${tIdx}-${t}`}
                        className="w-9 h-9 rounded-full bg-teal-600 text-white font-mono font-bold text-sm flex items-center justify-center shadow-xs"
                      >
                        ♣ {t}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {concursoDetalhe.timeCoracao && (
                <div className="pt-2 border-t border-slate-200/80 text-center">
                  <span className="text-xs text-slate-500">Time do Coração: </span>
                  <strong className="text-xs text-amber-800 font-semibold">{concursoDetalhe.timeCoracao}</strong>
                </div>
              )}

              {concursoDetalhe.mesSorte && (
                <div className="pt-2 border-t border-slate-200/80 text-center">
                  <span className="text-xs text-slate-500">Mês de Sorte: </span>
                  <strong className="text-xs text-orange-800 font-semibold">{concursoDetalhe.mesSorte}</strong>
                </div>
              )}
            </div>

            {/* Dados Financeiros */}
            <div className="space-y-2 text-xs">
              <span className="font-semibold text-slate-800 block">Faixas de Premiação Oficiais:</span>
              <div className="grid grid-cols-3 gap-2 font-mono text-center">
                <div className="bg-slate-50/80 p-3 rounded-xl border border-slate-200/80">
                  <span className="text-[10px] text-slate-400 block font-sans">PRINCIPAL</span>
                  <span className="font-bold text-slate-900 block mt-0.5">{concursoDetalhe.ganhadoresSena} ganhador(es)</span>
                  <span className="text-[10px] text-emerald-800 font-semibold block mt-0.5">
                    {concursoDetalhe.acumulado ? 'Acumulou' : `R$ ${concursoDetalhe.rateioSena.toLocaleString('pt-BR')}`}
                  </span>
                </div>
                <div className="bg-slate-50/80 p-3 rounded-xl border border-slate-200/80">
                  <span className="text-[10px] text-slate-400 block font-sans">FAIXA 2</span>
                  <span className="font-bold text-slate-900 block mt-0.5">{concursoDetalhe.ganhadoresQuina} ganhador(es)</span>
                  <span className="text-[10px] text-slate-600 block mt-0.5">
                    R$ {concursoDetalhe.rateioQuina.toLocaleString('pt-BR')}
                  </span>
                </div>
                <div className="bg-slate-50/80 p-3 rounded-xl border border-slate-200/80">
                  <span className="text-[10px] text-slate-400 block font-sans">FAIXA 3</span>
                  <span className="font-bold text-slate-900 block mt-0.5">{concursoDetalhe.ganhadoresQuadra} ganhador(es)</span>
                  <span className="text-[10px] text-slate-600 block mt-0.5">
                    R$ {concursoDetalhe.rateioQuadra.toLocaleString('pt-BR')}
                  </span>
                </div>
              </div>
            </div>

            {/* Indicadores Computados */}
            <div className="grid grid-cols-2 gap-2 text-xs font-mono">
              <div className="bg-slate-50/80 p-2.5 rounded-xl border border-slate-200/80">
                <span className="text-slate-400 text-[10px] block font-sans">DATA DO SORTEIO</span>
                <span className="font-semibold text-slate-800">{concursoDetalhe.data}</span>
              </div>
              <div className="bg-slate-50/80 p-2.5 rounded-xl border border-slate-200/80">
                <span className="text-slate-400 text-[10px] block font-sans">SOMA DAS DEZENAS</span>
                <span className="font-semibold text-slate-800">{concursoDetalhe.soma}</span>
              </div>
              <div className="bg-slate-50/80 p-2.5 rounded-xl border border-slate-200/80">
                <span className="text-slate-400 text-[10px] block font-sans">PARIDADE</span>
                <span className="font-semibold text-slate-800">
                  {concursoDetalhe.segundoSorteio && concursoDetalhe.segundoSorteio.length > 0 ? (
                    <span>
                      1º: {concursoDetalhe.pares}P/{concursoDetalhe.impares}I · 2º: {concursoDetalhe.segundoSorteio.filter(n => n % 2 === 0).length}P/{concursoDetalhe.segundoSorteio.filter(n => n % 2 !== 0).length}I
                    </span>
                  ) : (
                    `${concursoDetalhe.pares}P / ${concursoDetalhe.impares}I`
                  )}
                </span>
              </div>
              <div className="bg-slate-50/80 p-2.5 rounded-xl border border-slate-200/80">
                <span className="text-slate-400 text-[10px] block font-sans">AMPLITUDE</span>
                <span className="font-semibold text-slate-800">{concursoDetalhe.amplitude}</span>
              </div>
              <div className="bg-slate-50/80 p-2.5 rounded-xl border border-slate-200/80">
                <span className="text-slate-400 text-[10px] block font-sans">NÚMEROS PRIMOS</span>
                <span className="font-semibold text-slate-800">{concursoDetalhe.primos}</span>
              </div>
              <div className="bg-slate-50/80 p-2.5 rounded-xl border border-slate-200/80">
                <span className="text-slate-400 text-[10px] block font-sans">FONTE</span>
                <span className="font-semibold text-slate-800 truncate block">{concursoDetalhe.fonte}</span>
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setConcursoDetalhe(null)}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold tap-press transition-colors"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Adicionar Concurso Manualmente */}
      {modalNovoConcurso && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleSalvarNovo} className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4 animate-dialog">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900 tracking-tight">Adicionar Concurso</h3>
              <button
                type="button"
                onClick={() => setModalNovoConcurso(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {erroForm && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-900 rounded-xl text-xs">
                {erroForm}
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-700 font-medium block mb-1">Número do Concurso:</label>
                  <input
                    type="number"
                    required
                    value={numInput}
                    onChange={e => setNumInput(e.target.value)}
                    placeholder="Ex: 2811"
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-800 font-mono focus:ring-2 focus:ring-emerald-500/30"
                  />
                </div>
                <div>
                  <label className="text-slate-700 font-medium block mb-1">Data:</label>
                  <input
                    type="date"
                    required
                    value={dataInput}
                    onChange={e => setDataInput(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-800 font-mono focus:ring-2 focus:ring-emerald-500/30"
                  />
                </div>
              </div>

              <div>
                <label className="text-slate-700 font-medium block mb-1">
                  {config.dezenasSorteadas} Dezenas Sorteadas (01 a {config.totalNumeros}):
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: 05, 12, 23, 34, 45, 56"
                  value={dezenasInput}
                  onChange={e => setDezenasInput(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-800 font-mono focus:ring-2 focus:ring-emerald-500/30"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-700 font-medium block mb-1">Ganhadores {config.faixaPrincipal}:</label>
                  <input
                    type="number"
                    min="0"
                    value={ganhadoresInput}
                    onChange={e => {
                      setGanhadoresInput(e.target.value);
                      setAcumuladoInput(Number(e.target.value) === 0);
                    }}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-800 font-mono focus:ring-2 focus:ring-emerald-500/30"
                  />
                </div>
                <div>
                  <label className="text-slate-700 font-medium block mb-1">Rateio Principal (R$):</label>
                  <input
                    type="number"
                    value={rateioInput}
                    onChange={e => setRateioInput(e.target.value)}
                    placeholder="Ex: 12500000"
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-800 font-mono focus:ring-2 focus:ring-emerald-500/30"
                  />
                </div>
              </div>

              <div>
                <label className="flex items-center gap-2 cursor-pointer pt-1 text-slate-700 select-none">
                  <input
                    type="checkbox"
                    checked={acumuladoInput}
                    onChange={e => setAcumuladoInput(e.target.checked)}
                    className="rounded text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>Concurso Acumulado</span>
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setModalNovoConcurso(false)}
                className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold tap-press transition-colors"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-emerald-800 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold tap-press transition-colors shadow-xs"
              >
                Salvar Concurso
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Importar Arquivo */}
      {modalImportar && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 animate-dialog">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900 tracking-tight">Importação de Concursos (CSV ou JSON)</h3>
              <button
                type="button"
                onClick={() => setModalImportar(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="text-slate-700 font-medium block mb-1">Upload de Arquivo Local (.csv ou .json):</label>
                <input
                  type="file"
                  accept=".csv,.json"
                  onChange={handleFileUpload}
                  className="w-full text-xs text-slate-500 file:mr-4 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-slate-100 file:text-slate-800 hover:file:bg-slate-200 cursor-pointer"
                />
              </div>

              <div>
                <label className="text-slate-700 font-medium block mb-1">Ou Cole os Dados Diretamente:</label>
                <textarea
                  rows={6}
                  value={textoImportacao}
                  onChange={e => setTextoImportacao(e.target.value)}
                  placeholder="Cole JSON com array de concursos ou CSV com cabeçalho (Concurso;Data;Bola1;Bola2;Bola3;Bola4;Bola5;Bola6)..."
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-slate-800 font-mono text-[11px] focus:ring-2 focus:ring-emerald-500/30"
                />
              </div>

              <div className="flex items-center gap-4">
                <span className="text-slate-600">Formato:</span>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="formatoImp"
                    checked={formatoImportacao === 'json'}
                    onChange={() => setFormatoImportacao('json')}
                  />
                  <span>JSON</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="formatoImp"
                    checked={formatoImportacao === 'csv'}
                    onChange={() => setFormatoImportacao('csv')}
                  />
                  <span>CSV</span>
                </label>
              </div>

              {resultadoImportacao && (
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="font-semibold text-emerald-800 block">
                    {resultadoImportacao.importados} concurso(s) importado(s) com sucesso!
                  </span>
                  {resultadoImportacao.erros.length > 0 && (
                    <ul className="mt-1 text-rose-700 text-[11px] list-disc pl-4 space-y-0.5">
                      {resultadoImportacao.erros.slice(0, 5).map((err: string, i: number) => (
                        <li key={i}>{err}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setModalImportar(false)}
                className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold tap-press transition-colors"
              >
                Fechar
              </button>
              <button
                type="button"
                onClick={handleImportar}
                className="px-4 py-2 bg-emerald-800 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold tap-press transition-colors shadow-xs"
              >
                Processar Importação
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
