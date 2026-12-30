import { useEffect } from 'react';
import { TipoLoteria } from '../types/lottery';
import { LOTERIAS_CONFIG } from '../data/lotteryConstants';
import { MainScreenId } from '../components/BottomNavBar';

const PRODUCTION_ORIGIN = 'https://megasena-analise.netlify.app';
const BASE_TITLE = 'Mega Sena Analytics – Estatísticas, Gerador e Resultados';
const BASE_DESCRIPTION =
  'Análise estatística, gerador de jogos inéditos, simulador de custo x benefício e conferência oficial de resultados da Mega-Sena e Loterias.';

function setMetaTag(selector: string, content: string) {
  if (typeof document === 'undefined') return;
  const el = document.querySelector<HTMLMetaElement>(selector);
  if (el) {
    el.setAttribute('content', content);
  }
}

export function useSeoMetadata(
  currentScreen: MainScreenId | 'landing',
  loteriaAtual: TipoLoteria,
  totalConcursos: number
) {
  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;

    const config = LOTERIAS_CONFIG[loteriaAtual] || LOTERIAS_CONFIG.megasena;
    const nomeLoteria = config.nome;

    let title = BASE_TITLE;
    let description = BASE_DESCRIPTION;

    switch (currentScreen) {
      case 'landing':
        title = BASE_TITLE;
        description = BASE_DESCRIPTION;
        break;
      case 'home':
        title = `Início · Mega Sena Analytics (${nomeLoteria})`;
        description = `Painel geral da ${nomeLoteria} e mais 7 loterias: resumo de ${totalConcursos.toLocaleString('pt-BR')} concursos, frequências, atrasos e atalhos rápidos.`;
        break;
      case 'modality':
        title = `${nomeLoteria}: Estatísticas e Concursos · Mega Sena Analytics`;
        description = `Explore ${totalConcursos.toLocaleString('pt-BR')} concursos da ${nomeLoteria}: números mais sorteados, atrasos, soma e paridade hipergeométrica.`;
        break;
      case 'results':
        title = `Resultados e Conferidor ${nomeLoteria} · Mega Sena Analytics`;
        description = `Confira resultados oficiais da ${nomeLoteria}, rateios por faixa de premiação e valide suas dezenas no volante conferidor.`;
        break;
      case 'mybets':
        title = `Minhas Apostas ${nomeLoteria} · Mega Sena Analytics`;
        description = `Gerencie apostas salvas e simuladas da ${nomeLoteria}, acompanhe conferências automáticas e exporte seu histórico.`;
        break;
      case 'generator':
        title = `Gerador e Backtest ${nomeLoteria} · Mega Sena Analytics`;
        description = `Gere jogos inéditos da ${nomeLoteria} com padrões matemáticos e simule o Custo × Benefício real em concursos históricos.`;
        break;
      case 'analytics':
        title = `Laboratório Pro ${nomeLoteria} · Mega Sena Analytics`;
        description = `Análise avançada da ${nomeLoteria}: teste Qui-Quadrado, matriz de coocorrência, duplas, triplas e desvios estatísticos.`;
        break;
    }

    document.title = title;
    setMetaTag('meta[name="description"]', description);
    setMetaTag('meta[property="og:title"]', title);
    setMetaTag('meta[property="og:description"]', description);
    setMetaTag('meta[name="twitter:title"]', title);
    setMetaTag('meta[name="twitter:description"]', description);

    const isRootLanding = currentScreen === 'landing' && loteriaAtual === 'megasena';
    const basePath =
      window.location.hostname === 'megasena-analise.netlify.app' ||
      window.location.origin === 'http://localhost:3000'
        ? '/'
        : window.location.pathname.replace(/[^/]*$/, '') || '/';
    const querySuffix = isRootLanding ? '' : `?loteria=${loteriaAtual}&tela=${currentScreen}`;
    const canonicalOrigin =
      window.location.hostname === 'megasena-analise.netlify.app'
        ? PRODUCTION_ORIGIN
        : window.location.origin === 'http://localhost:3000'
          ? PRODUCTION_ORIGIN
          : window.location.origin;

    const canonicalUrl = `${canonicalOrigin}${basePath}${querySuffix}`;
    const canonicalLink = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (canonicalLink) {
      canonicalLink.setAttribute('href', canonicalUrl);
    }
    setMetaTag('meta[property="og:url"]', canonicalUrl);
    setMetaTag('meta[name="twitter:url"]', canonicalUrl);
  }, [currentScreen, loteriaAtual, totalConcursos]);
}
