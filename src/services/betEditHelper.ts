import { TipoLoteria } from '../types/lottery';
import {
  formatarDezenaBilhete,
  obterFaixaDezenasLoteria,
  validarJogoEditado,
} from './betImageParser';

export interface ResultadoEdicaoDezenas {
  dezenas: number[];
  valido: boolean;
  aviso?: string;
  ignorados: number[];
  duplicados: number[];
}

/**
 * Interpreta texto livre digitado ou colado pelo usuário (aceita espaço, vírgula,
 * traço, ponto, barra ou quebra de linha) e valida contra as regras da modalidade.
 */
export function parseDezenasTextoLivre(
  texto: string,
  loteria: TipoLoteria
): ResultadoEdicaoDezenas {
  const faixa = obterFaixaDezenasLoteria(loteria);
  const tokens = (texto || '').match(/\d+/g) || [];
  const ignorados: number[] = [];
  const duplicados: number[] = [];
  const vistos = new Set<number>();
  const validos: number[] = [];

  for (const tok of tokens) {
    const n = parseInt(tok, 10);
    if (!Number.isInteger(n) || n < faixa.min || n > faixa.max) {
      ignorados.push(n);
      continue;
    }
    if (vistos.has(n)) {
      duplicados.push(n);
      continue;
    }
    vistos.add(n);
    validos.push(n);
  }

  const v = validarJogoEditado(validos, loteria);
  return {
    dezenas: v.dezenas,
    valido: v.valido,
    aviso: v.aviso,
    ignorados,
    duplicados,
  };
}

/**
 * Formata uma lista de dezenas para edição em texto livre ("03 09 13 32 37 44").
 */
export function formatarDezenasParaTexto(dezenas: number[]): string {
  return [...dezenas]
    .sort((a, b) => a - b)
    .map(formatarDezenaBilhete)
    .join(' ');
}

/**
 * Troca uma dezena específica por outra, validando faixa e duplicidade.
 */
export function trocarDezenaNoJogo(
  dezenas: number[],
  antiga: number,
  nova: number,
  loteria: TipoLoteria
): {
  ok: boolean;
  erro?: string;
  dezenas: number[];
  valido: boolean;
  aviso?: string;
} {
  const faixa = obterFaixaDezenasLoteria(loteria);
  if (!Number.isInteger(nova) || nova < faixa.min || nova > faixa.max) {
    return {
      ok: false,
      erro: `Informe um número entre ${formatarDezenaBilhete(faixa.min)} e ${formatarDezenaBilhete(faixa.max)}.`,
      ...validarJogoEditado(dezenas, loteria),
    };
  }
  if (!dezenas.includes(antiga)) {
    return {
      ok: false,
      erro: `A dezena ${formatarDezenaBilhete(antiga)} não está neste jogo.`,
      ...validarJogoEditado(dezenas, loteria),
    };
  }
  if (nova !== antiga && dezenas.includes(nova)) {
    return {
      ok: false,
      erro: `O número ${formatarDezenaBilhete(nova)} já faz parte deste jogo.`,
      ...validarJogoEditado(dezenas, loteria),
    };
  }

  const substituida = dezenas.map(d => (d === antiga ? nova : d));
  const v = validarJogoEditado(substituida, loteria);
  return {
    ok: true,
    dezenas: v.dezenas,
    valido: v.valido,
    aviso: v.aviso,
  };
}

/**
 * Adiciona uma dezena faltante ao jogo, retornando erro claro se duplicada ou fora da faixa.
 */
export function adicionarDezenaAoJogo(
  dezenas: number[],
  nova: number,
  loteria: TipoLoteria
): {
  ok: boolean;
  erro?: string;
  dezenas: number[];
  valido: boolean;
  aviso?: string;
} {
  const faixa = obterFaixaDezenasLoteria(loteria);
  if (!Number.isInteger(nova) || nova < faixa.min || nova > faixa.max) {
    return {
      ok: false,
      erro: `Informe um número entre ${formatarDezenaBilhete(faixa.min)} e ${formatarDezenaBilhete(faixa.max)}.`,
      ...validarJogoEditado(dezenas, loteria),
    };
  }
  if (dezenas.includes(nova)) {
    return {
      ok: false,
      erro: `O número ${formatarDezenaBilhete(nova)} já está no jogo.`,
      ...validarJogoEditado(dezenas, loteria),
    };
  }
  if (dezenas.length >= faixa.maxAposta) {
    return {
      ok: false,
      erro: `Limite máximo de ${faixa.maxAposta} dezenas atingido.`,
      ...validarJogoEditado(dezenas, loteria),
    };
  }

  const v = validarJogoEditado([...dezenas, nova], loteria);
  return {
    ok: true,
    dezenas: v.dezenas,
    valido: v.valido,
    aviso: v.aviso,
  };
}

/**
 * Valida trevos da +Milionária (2 a 6 trevos distintos de 1 a 6).
 */
export function validarTrevos(trevos: number[]): {
  trevos: number[];
  valido: boolean;
  aviso?: string;
} {
  const limpos = Array.from(
    new Set(trevos.filter(t => Number.isInteger(t) && t >= 1 && t <= 6))
  ).sort((a, b) => a - b);

  if (limpos.length < 2) {
    return {
      trevos: limpos,
      valido: false,
      aviso: 'Selecione pelo menos 2 trevos (de 1 a 6).',
    };
  }
  if (limpos.length > 6) {
    return {
      trevos: limpos.slice(0, 6),
      valido: false,
      aviso: 'Máximo de 6 trevos.',
    };
  }
  return { trevos: limpos, valido: true };
}
