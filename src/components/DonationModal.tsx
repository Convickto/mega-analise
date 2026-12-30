import React, { useState, useEffect } from 'react';
import {
  Heart,
  Copy,
  Check,
  X,
  QrCode,
  Sparkles,
  Award,
  Users,
  MessageSquare,
  ArrowRight,
  Send,
  PartyPopper,
  CheckCircle2,
  Calendar
} from 'lucide-react';
import { MuralDoacoesService, DepoimentoApoiador } from '../services/muralDoacoesService';
import { LOTERIAS_CONFIG } from '../data/lotteryConstants';
import { TipoLoteria } from '../types/lottery';

interface DonationModalProps {
  isOpen: boolean;
  onClose: () => void;
  abaInicial?: 'pix' | 'mural' | 'formulario';
}

export const DonationModal: React.FC<DonationModalProps> = ({
  isOpen,
  onClose,
  abaInicial = 'pix',
}) => {
  const [copiado, setCopiado] = useState(false);
  const [abaAtiva, setAbaAtiva] = useState<'pix' | 'formulario' | 'sucesso' | 'mural'>(abaInicial);
  const [depoimentos, setDepoimentos] = useState<DepoimentoApoiador[]>(() => MuralDoacoesService.listarDepoimentos());
  const chavePix = '167df8bf-becc-49fd-9304-1bd6154e50fe';

  // Campos do Formulário de Agradecimento
  const [nome, setNome] = useState('');
  const [cidadeEstado, setCidadeEstado] = useState('');
  const [jogoApostado, setJogoApostado] = useState<string>('Mega-Sena');
  const [loteriaId, setLoteriaId] = useState<TipoLoteria>('megasena');
  const [foiContemplado, setFoiContemplado] = useState<boolean>(true);
  const [premioRelatado, setPremioRelatado] = useState('');
  const [valorDoado, setValorDoado] = useState<string>('7,00');
  const [mensagem, setMensagem] = useState('');
  const [ultimoDepoimentoEnviado, setUltimoDepoimentoEnviado] = useState<DepoimentoApoiador | null>(null);

  // Recarregar depoimentos reativamente
  useEffect(() => {
    const unsubscribe = MuralDoacoesService.addChangeListener(() => {
      setDepoimentos(MuralDoacoesService.listarDepoimentos());
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (isOpen) {
      setAbaAtiva(abaInicial);
    }
  }, [isOpen, abaInicial]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (isOpen) window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCopiar = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(chavePix);
      } else {
        const input = document.createElement('textarea');
        input.value = chavePix;
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        document.body.removeChild(input);
      }
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    }
  };

  const handleSubmitAgradecimento = (e: React.FormEvent) => {
    e.preventDefault();
    const valorNum = parseFloat(valorDoado.replace(',', '.'));

    const novo = MuralDoacoesService.registrarDepoimento({
      nome: nome.trim() || 'Apoiador Anônimo',
      cidadeEstado: cidadeEstado.trim() || undefined,
      jogoApostado,
      loteriaId,
      foiContemplado,
      premioRelatado: foiContemplado ? (premioRelatado.trim() || 'Fui premiado(a)') : undefined,
      valorDoado: !isNaN(valorNum) && valorNum > 0 ? valorNum : undefined,
      mensagem: mensagem.trim() || undefined,
    });

    setUltimoDepoimentoEnviado(novo);
    setAbaAtiva('sucesso');
  };

  const estatisticas = MuralDoacoesService.obterEstatisticas();
  const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(chavePix)}&margin=10`;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-3xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-slate-200 space-y-4 animate-dialog max-h-[92vh] overflow-y-auto">
        
        {/* Cabeçalho */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0 shadow-2xs">
              <Heart className="w-5 h-5 fill-rose-500 text-rose-500 animate-pulse" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight flex items-center gap-1.5">
                Mural da Sorte & Gratidão
                <Sparkles className="w-4 h-4 text-amber-500" />
              </h3>
              <p className="text-xs text-slate-500">
                Apoie o desenvolvedor e compartilhe sua vitória!
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-xl hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Barra de Abas Superiores */}
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-2xl">
          <button
            type="button"
            onClick={() => setAbaAtiva('pix')}
            className={`flex-1 py-1.5 px-2 text-xs font-semibold rounded-xl transition-all tap-press ${
              abaAtiva === 'pix'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            Fazer Doação Pix
          </button>
          <button
            type="button"
            onClick={() => setAbaAtiva('formulario')}
            className={`flex-1 py-1.5 px-2 text-xs font-semibold rounded-xl transition-all tap-press ${
              abaAtiva === 'formulario' || abaAtiva === 'sucesso'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            Agradecer no Mural ✍️
          </button>
          <button
            type="button"
            onClick={() => setAbaAtiva('mural')}
            className={`flex-1 py-1.5 px-2 text-xs font-semibold rounded-xl transition-all tap-press relative ${
              abaAtiva === 'mural'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            Mural da Sorte
            <span className="ml-1 bg-emerald-100 text-emerald-800 text-[10px] font-bold px-1.5 py-0.2 rounded-full">
              {estatisticas.totalDepoimentos}
            </span>
          </button>
        </div>

        {/* ABA 1: FAZER DOAÇÃO PIX */}
        {abaAtiva === 'pix' && (
          <div className="space-y-4">
            {/* Mensagem Acolhedora & Prova Social Viva */}
            <div className="text-xs text-slate-600 leading-relaxed bg-emerald-50/70 p-3.5 rounded-2xl border border-emerald-200/90 space-y-1.5">
              <p className="font-bold text-emerald-950 flex items-center gap-1.5">
                <span>🍀 Você foi contemplado(a) na lotérica ou amou o sistema?</span>
              </p>
              <p>
                Qualquer contribuição voluntária é recebida com enorme gratidão para manter os servidores, a conexão com a CAIXA e as atualizações no ar.
              </p>
              {estatisticas.ultimoApoiador && (
                <div className="pt-1.5 mt-1 border-t border-emerald-200/60 flex items-center gap-1.5 text-[11px] text-emerald-800 font-medium">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                  <span>
                    Apoiador recente: <strong>{estatisticas.ultimoApoiador.nome}</strong> ({estatisticas.ultimoApoiador.cidadeEstado || 'Brasil'})
                    {estatisticas.ultimoApoiador.valorDoado && ` doou R$ ${estatisticas.ultimoApoiador.valorDoado.toFixed(2)}`}!
                  </span>
                </div>
              )}
            </div>

            {/* QR Code */}
            <div className="flex flex-col items-center justify-center p-4 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-2.5">
              <div className="bg-white p-2.5 rounded-2xl border border-slate-200 shadow-xs">
                <img
                  src={qrCodeUrl}
                  alt="QR Code Pix para Doação"
                  className="w-40 h-40 object-contain rounded-xl"
                />
              </div>
              <span className="text-[11px] text-slate-500 flex items-center gap-1.5 font-medium">
                <QrCode className="w-3.5 h-3.5 text-slate-400" />
                Aponte a câmera do aplicativo do seu banco
              </span>
            </div>

            {/* Campo Copia e Cola */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                Chave Pix Copia e Cola:
              </label>
              <div className="flex items-center gap-2">
                <div className="flex-1 bg-slate-100 border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono text-slate-800 truncate select-all">
                  {chavePix}
                </div>
                <button
                  type="button"
                  onClick={handleCopiar}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all tap-press flex items-center gap-1.5 shrink-0 shadow-xs ${
                    copiado
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-900 hover:bg-slate-800 text-white'
                  }`}
                >
                  {copiado ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Copiado!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      <span>Copiar Chave</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Valores Rápidos Sugeridos */}
            <div className="flex items-center justify-between gap-1.5 pt-1">
              <span className="text-[11px] text-slate-400 font-medium">Sugestões:</span>
              <div className="flex items-center gap-1.5">
                {['5,00', '7,00', '15,00', '30,00', '50,00'].map(val => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => {
                      setValorDoado(val);
                      setAbaAtiva('formulario');
                    }}
                    className={`px-2 py-1 text-[11px] font-bold rounded-lg border transition-all tap-press ${
                      val === '7,00'
                        ? 'bg-rose-50 border-rose-300 text-rose-800'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                    title={val === '7,00' ? 'Valor especial doado pela Erivânia de SP!' : undefined}
                  >
                    R$ {val}
                  </button>
                ))}
              </div>
            </div>

            {/* Botão de Ação Direta para Agradecimento */}
            <button
              type="button"
              onClick={() => setAbaAtiva('formulario')}
              className="w-full py-3 px-4 bg-emerald-800 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold rounded-2xl transition-all tap-press shadow-sm flex items-center justify-center gap-2"
            >
              <Heart className="w-4 h-4 fill-white" />
              <span>Já fiz meu Pix! Quero deixar meu nome no Mural</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* ABA 2: FORMULÁRIO DE AGRADECIMENTO & MURAL */}
        {abaAtiva === 'formulario' && (
          <form onSubmit={handleSubmitAgradecimento} className="space-y-3.5">
            <div className="bg-amber-50/80 p-3 rounded-2xl border border-amber-200/80 text-xs text-amber-950 leading-relaxed">
              <p className="font-bold flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-amber-600" />
                Conte sua história para inspirar outros apostadores!
              </p>
              <p className="text-[11px] text-amber-900 mt-0.5">
                Você não precisa colocar seu nome completo se não quiser. Seu relato aparecerá com carinho no nosso Mural da Sorte.
              </p>
            </div>

            {/* Nome como quer ser chamado */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block">
                Como gostaria de ser chamado(a)? *
              </label>
              <input
                type="text"
                required
                maxLength={100}
                value={nome}
                onChange={e => setNome(e.target.value)}
                placeholder="Ex: Erivânia, Seu Zé, Anônimo de SP, Beto da Sorte..."
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            {/* Cidade e Estado */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block">
                Cidade / Estado (opcional)
              </label>
              <input
                type="text"
                maxLength={100}
                value={cidadeEstado}
                onChange={e => setCidadeEstado(e.target.value)}
                placeholder="Ex: São Paulo - SP, Curitiba - PR, Salvador - BA..."
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            {/* Em qual jogo apostou */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block">
                Em qual jogo você apostou ou se inspirou?
              </label>
              <select
                value={loteriaId}
                onChange={e => {
                  const id = e.target.value as TipoLoteria;
                  setLoteriaId(id);
                  setJogoApostado(LOTERIAS_CONFIG[id]?.nome || 'Apoio Geral');
                }}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
              >
                {(Object.keys(LOTERIAS_CONFIG) as TipoLoteria[]).map(id => (
                  <option key={id} value={id}>
                    {LOTERIAS_CONFIG[id].nome}
                  </option>
                ))}
              </select>
            </div>

            {/* Foi contemplado? */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block">
                Você foi contemplado(a)?
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setFoiContemplado(true)}
                  className={`py-2 px-3 text-xs font-bold rounded-xl border transition-all tap-press flex items-center justify-center gap-1.5 ${
                    foiContemplado
                      ? 'bg-emerald-50 border-emerald-500 text-emerald-900 shadow-2xs'
                      : 'bg-white border-slate-200 text-slate-600'
                  }`}
                >
                  <Award className="w-4 h-4 text-emerald-600" />
                  <span>Sim, fui premiado(a)! 🍀</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFoiContemplado(false)}
                  className={`py-2 px-3 text-xs font-bold rounded-xl border transition-all tap-press flex items-center justify-center gap-1.5 ${
                    !foiContemplado
                      ? 'bg-rose-50 border-rose-500 text-rose-900 shadow-2xs'
                      : 'bg-white border-slate-200 text-slate-600'
                  }`}
                >
                  <Heart className="w-4 h-4 text-rose-500" />
                  <span>Só apoiando o projeto ❤️</span>
                </button>
              </div>
            </div>

            {/* Se contemplado: Quanto ganhou / Qual faixa */}
            {foiContemplado && (
              <div className="space-y-1 animate-fadeIn">
                <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block">
                  Deseja contar quanto ganhou ou qual faixa acertou? (opcional)
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={premioRelatado}
                  onChange={e => setPremioRelatado(e.target.value)}
                  placeholder="Ex: Acertei 11 pontos na Lotofácil, Quadra da Mega (R$ 1.150), etc."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            )}

            {/* Valor doado */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block">
                Valor doado via Pix (R$):
              </label>
              <input
                type="text"
                value={valorDoado}
                onChange={e => setValorDoado(e.target.value)}
                placeholder="Ex: 7,00"
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-slate-900 font-mono focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            {/* Mensagem / Recado */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block">
                Seu recado para o desenvolvedor (opcional):
              </label>
              <textarea
                rows={2}
                maxLength={1000}
                value={mensagem}
                onChange={e => setMensagem(e.target.value)}
                placeholder="Ex: Muito obrigado pelo gerador! Fez toda a diferença no meu bolão."
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-emerald-500 resize-none"
              />
            </div>

            {/* Botões do Formulário */}
            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAbaAtiva('pix')}
                className="px-3 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors tap-press"
              >
                Voltar
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 px-4 bg-emerald-800 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-all tap-press shadow-xs flex items-center justify-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Confirmar e Publicar no Mural da Sorte</span>
              </button>
            </div>
          </form>
        )}

        {/* ABA 3: TELA DE AGRADECIMENTO & SUCESSO */}
        {abaAtiva === 'sucesso' && (
          <div className="space-y-4 py-2 text-center animate-fadeIn">
            <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-800 mx-auto flex items-center justify-center shadow-xs">
              <PartyPopper className="w-8 h-8 text-emerald-700" />
            </div>

            <div className="space-y-1">
              <h4 className="text-lg font-bold text-slate-900 tracking-tight">
                Gratidão Imensa, {ultimoDepoimentoEnviado?.nome || 'Apoiador'}! 💚
              </h4>
              <p className="text-xs text-slate-600 max-w-sm mx-auto leading-relaxed">
                Sua generosidade e sua energia positiva mantêm este projeto vivo, gratuito e acessível para milhares de sonhadores em todo o Brasil.
              </p>
            </div>

            {/* Cartão de Confirmação */}
            {ultimoDepoimentoEnviado && (
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-left space-y-2 text-xs shadow-2xs">
                <div className="flex items-center justify-between border-b border-slate-200/80 pb-2">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900">{ultimoDepoimentoEnviado.nome}</span>
                    {ultimoDepoimentoEnviado.cidadeEstado && (
                      <span className="text-[11px] text-slate-400">· {ultimoDepoimentoEnviado.cidadeEstado}</span>
                    )}
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                    Apoiador Verificado
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 flex items-center justify-between">
                  <span>Jogo: <strong>{ultimoDepoimentoEnviado.jogoApostado}</strong></span>
                  {ultimoDepoimentoEnviado.valorDoado && (
                    <span className="font-mono text-emerald-800 font-bold">
                      Doação: R$ {ultimoDepoimentoEnviado.valorDoado.toFixed(2)}
                    </span>
                  )}
                </div>
                {ultimoDepoimentoEnviado.premioRelatado && (
                  <p className="text-emerald-900 font-semibold bg-emerald-50 px-2.5 py-1.5 rounded-xl border border-emerald-200 text-[11px]">
                    🎉 {ultimoDepoimentoEnviado.premioRelatado}
                  </p>
                )}
                <p className="text-slate-600 italic text-[11px]">
                  "{ultimoDepoimentoEnviado.mensagem}"
                </p>
              </div>
            )}

            <div className="pt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAbaAtiva('mural')}
                className="flex-1 py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl transition-all tap-press flex items-center justify-center gap-1.5"
              >
                <Users className="w-3.5 h-3.5" />
                <span>Ver no Mural de Apoiadores</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors tap-press"
              >
                Concluir
              </button>
            </div>
          </div>
        )}

        {/* ABA 4: MURAL DE GRATIDÃO & PROVA SOCIAL */}
        {abaAtiva === 'mural' && (
          <div className="space-y-3.5">
            {/* Banner de Estatísticas do Mural */}
            <div className="grid grid-cols-2 gap-2 bg-slate-50 p-3 rounded-2xl border border-slate-200 text-center">
              <div>
                <span className="text-xs text-slate-500 block">Apoiadores no Mural</span>
                <span className="text-base font-extrabold text-slate-900 font-mono">
                  {estatisticas.totalDepoimentos} pessoas
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-500 block">Vitórias Relatadas</span>
                <span className="text-base font-extrabold text-emerald-800 font-mono">
                  {estatisticas.contemplados} premiados 🍀
                </span>
              </div>
            </div>

            {/* Lista de Depoimentos */}
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1 custom-scrollbar">
              {depoimentos.map((item, idx) => (
                <div
                  key={item.id || idx}
                  className="bg-white p-3.5 rounded-2xl border border-slate-200/90 shadow-2xs space-y-1.5 text-xs hover:border-slate-300 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-slate-900">{item.nome}</span>
                      {item.cidadeEstado && (
                        <span className="text-[10px] text-slate-400">· {item.cidadeEstado}</span>
                      )}
                    </div>
                    {item.valorDoado && (
                      <span className="text-[11px] font-mono font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-full">
                        Doou R$ {item.valorDoado.toFixed(2)}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 text-[10px] text-slate-500">
                    <span className="bg-slate-100 text-slate-700 font-semibold px-2 py-0.5 rounded-md">
                      {item.jogoApostado}
                    </span>
                    {item.foiContemplado && (
                      <span className="text-emerald-800 font-bold flex items-center gap-1">
                        <Award className="w-3 h-3 text-emerald-600" />
                        Premiado(a)
                      </span>
                    )}
                  </div>

                  {item.premioRelatado && (
                    <div className="text-[11px] font-semibold text-emerald-950 bg-emerald-50/80 px-2.5 py-1 rounded-xl border border-emerald-200/60">
                      🍀 {item.premioRelatado}
                    </div>
                  )}

                  <p className="text-slate-600 leading-relaxed text-[11px]">
                    "{item.mensagem}"
                  </p>
                </div>
              ))}
            </div>

            {/* Botão para também deixar doação */}
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setAbaAtiva('pix')}
                className="text-xs font-bold text-emerald-800 hover:text-emerald-950 flex items-center gap-1"
              >
                <span>Fazer um Pix e apoiar</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setAbaAtiva('formulario')}
                className="px-3.5 py-2 bg-emerald-800 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-all tap-press shadow-xs"
              >
                Agradecer no Mural ✍️
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
