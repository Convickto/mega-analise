import React, { useEffect } from 'react';
import { BookOpen, Scale, CheckCircle2, AlertTriangle, X } from 'lucide-react';

interface MethodologyModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const MethodologyModal: React.FC<MethodologyModalProps> = ({ isOpen, onClose }) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (isOpen) window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 space-y-5 max-h-[90vh] overflow-y-auto animate-dialog">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center">
              <BookOpen className="w-4 h-4 text-emerald-700" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 tracking-tight">
                Como Funciona o Nosso Sistema
              </h3>
              <span className="text-[11px] text-slate-500">
                Matemática séria, transparência total e respeito ao seu bolso
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3.5 text-xs text-slate-700 leading-relaxed">
          {/* Postulado 1: O que é o sistema e o que ele faz */}
          <div className="p-4 bg-slate-50/80 rounded-xl border border-slate-200/80 space-y-2">
            <h4 className="font-bold text-slate-900 flex items-center gap-2">
              <Scale className="w-4 h-4 text-emerald-700" />
              1. A Matemática a Favor de Jogos Mais Inteligentes
            </h4>
            <p className="text-slate-600">
              Muitas pessoas jogam na lotérica sem perceber que estão escolhendo combinações que quase nunca saem — como marcar apenas números seguidos (01, 02, 03...) ou só números pares. Nosso sistema ajuda você a:
            </p>
            <ul className="list-disc pl-5 space-y-1 text-slate-600">
              <li>
                <strong className="text-slate-800">Equilibrar pares e ímpares:</strong> Dividir sua aposta como a grande maioria dos sorteios reais acontece.
              </li>
              <li>
                <strong className="text-slate-800">Evitar combinações que já saíram:</strong> Na história das principais loterias, nunca um prêmio principal se repetiu exatamente igual.
              </li>
              <li>
                <strong className="text-slate-800">Distribuir no volante:</strong> Espalhar os números entre dezenas baixas e altas, sem amontoar tudo em um canto só.
              </li>
            </ul>
          </div>

          {/* Postulado 2: Independência e Jogo Limpo */}
          <div className="p-4 bg-emerald-50/70 rounded-xl border border-emerald-200/90 space-y-1.5">
            <h4 className="font-bold text-emerald-950 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700" />
              2. Jogo Limpo: Existe Número "Obrigado" a Sair? (Não!)
            </h4>
            <p className="text-emerald-950">
              Se um número está há muitos sorteios sem sair (número "dorminhoco"), isso <strong>não significa</strong> que ele vai sair no próximo concurso. As bolinhas do globo não têm memória: em cada novo sorteio, toda bolinha entra no globo com a mesmíssima chance de ser sorteada. Quem promete "número certo" ou "adivinhação garantida" está mentindo. Aqui nós mostramos a realidade.
            </p>
          </div>

          {/* Postulado 3: Teste das Bolinhas */}
          <div className="p-4 bg-slate-50/80 rounded-xl border border-slate-200/80 space-y-1.5">
            <h4 className="font-bold text-slate-900">
              3. O Teste de Equilíbrio das Bolinhas (Qui-Quadrado)
            </h4>
            <p className="text-slate-600">
              Aplicamos testes matemáticos rigorosos para verificar se o sorteio oficial da CAIXA é honesto. Os testes comprovam: todas as bolinhas têm peso e medidas oficiais rigorosamente conferidos. Algumas saem mais e outras menos simplesmente pelo acaso natural da sorte.
            </p>
          </div>

          {/* Postulado 4: Cuidado com Mágicas e Fórmulas Milagrosas */}
          <div className="p-4 bg-amber-50/70 rounded-xl border border-amber-200/90 space-y-1.5">
            <h4 className="font-bold text-amber-950 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-700" />
              4. Cuidado com Promessas Fáceis de Internet
            </h4>
            <p className="text-amber-950">
              Quando se analisam milhares de resultados passados, é fácil achar coincidências engraçadas (como duas dezenas que saíram juntas algumas vezes). Nosso sistema mostra o que aconteceu na história, mas alerta com carinho: <em>jogue apenas o que cabe no seu orçamento, para se divertir com responsabilidade e manter seu sonho vivo com inteligência</em>.
            </p>
          </div>

          {/* Postulado 5: Desdobramentos e Regras Oficiais da Caixa */}
          <div className="p-4 bg-slate-50/80 rounded-xl border border-slate-200/80 space-y-1.5">
            <h4 className="font-bold text-slate-900">
              5. Simulação com Valores Oficiais da CAIXA
            </h4>
            <p className="text-slate-600">
              Ao gerar um jogo e conferir quanto ele ganharia no passado, o sistema calcula os prêmios oficiais da Caixa Econômica Federal. Se você apostar com mais dezenas (ex: 7 ou 8 números na Mega-Sena), o simulador calcula automaticamente as premiações multiplicadas de Quadras e Quinas conforme a tabela oficial da lotérica.
            </p>
          </div>
        </div>

        <div className="flex justify-end pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold tap-press transition-colors shadow-xs"
          >
            Entendi, Tudo Claro!
          </button>
        </div>
      </div>
    </div>
  );
};
