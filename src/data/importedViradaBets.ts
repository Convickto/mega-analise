import { UserBetsService, ApostaUsuario } from '../services/userBetsService';

export const CHAVE_IMPORTACAO_VIRADA_FAMILIA_2027 =
  'megasena_analise_lote_virada_familia_2027_v1';

export const CATEGORIA_VIRADA_FAMILIA_2027 =
  'Bolão da Família - Mega da Virada _ Sorteio 01/01/2027';

/**
 * 30 jogos conferidos manualmente dígito por dígito a partir das 11 capturas de tela
 * do app Loterias Caixa (Concurso 3100 — Mega da Virada — Sorteio 01/01/2027).
 */
export const JOGOS_VIRADA_FAMILIA_2027: ReadonlyArray<readonly number[]> = [
  // Captura 1 (06-19-07)
  [3, 9, 13, 32, 37, 44],
  [3, 9, 23, 32, 36, 58],
  [3, 9, 18, 32, 35, 56],
  // Captura 2 (06-18-47)
  [3, 9, 32, 39, 47, 54],
  [12, 22, 33, 37, 44, 51],
  [3, 9, 19, 32, 42, 59],
  // Captura 3 (06-19-26)
  [3, 9, 11, 16, 32, 53],
  [1, 4, 5, 14, 22, 25],
  [2, 3, 9, 17, 29, 32],
  // Captura 4 (06-19-15)
  [5, 8, 11, 14, 18, 30],
  [1, 7, 20, 33, 40, 47],
  [12, 13, 14, 19, 25, 36],
  // Captura 5 (21-36-28 — comprovante Pix R$ 18,00 / 3 jogos)
  [5, 10, 20, 23, 26, 33],
  [9, 16, 22, 23, 27, 28],
  [8, 16, 29, 38, 45, 60],
  // Captura 6 (06-19-35-edit)
  [3, 7, 9, 26, 31, 32],
  [6, 10, 22, 23, 24, 27],
  // Captura 7 (06-18-39)
  [4, 10, 11, 13, 25, 37],
  [3, 5, 9, 32, 33, 52],
  [3, 9, 22, 32, 43, 55],
  // Captura 8 (06-18-59)
  [3, 14, 22, 30, 46, 58],
  [3, 9, 13, 18, 25, 32],
  [3, 9, 14, 23, 32, 57],
  // Captura 9 (22-32-07 — Em Processamento)
  [1, 6, 12, 14, 23, 35],
  [4, 6, 10, 11, 23, 24],
  [10, 11, 20, 37, 53, 56],
  // Captura 10 (22-31-54 — Em Processamento)
  [1, 6, 7, 8, 33, 35],
  [12, 17, 23, 25, 33, 58],
  [5, 16, 19, 30, 31, 58],
  // Captura 11 (22-32-15-edit — Em Processamento)
  [4, 5, 7, 8, 17, 37],
];

function chaveUnicaAposta(aposta: Pick<ApostaUsuario, 'loteria' | 'concursoAlvo' | 'dezenas'>): string {
  const ordenadas = [...aposta.dezenas].sort((a, b) => a - b).join('-');
  return `${aposta.loteria}|${aposta.concursoAlvo ?? ''}|${ordenadas}`;
}

/**
 * Adiciona os 30 jogos do Bolão da Família uma única vez, sem apagar nem alterar
 * nenhuma aposta já salva e sem duplicar jogos que já existam para o Concurso 3100.
 */
export function garantirImportacaoLoteViradaFamilia2027(): {
  adicionadas: number;
  jaImportado: boolean;
} {
  try {
    if (typeof localStorage === 'undefined') {
      return { adicionadas: 0, jaImportado: false };
    }
    if (localStorage.getItem(CHAVE_IMPORTACAO_VIRADA_FAMILIA_2027) === '1') {
      return { adicionadas: 0, jaImportado: true };
    }

    const existentes = UserBetsService.listarApostas();
    const chavesExistentes = new Set(existentes.map(chaveUnicaAposta));
    const idsExistentes = new Set(existentes.map(a => a.id));

    const novas: ApostaUsuario[] = [];
    const agora = '2026-12-29T22:32:15.000Z';

    JOGOS_VIRADA_FAMILIA_2027.forEach((dezenas, idx) => {
      const ordenadas = [...dezenas].sort((a, b) => a - b);
      const id = `virada2027_familia_${String(idx + 1).padStart(2, '0')}`;
      const chave = `megasena|3100|${ordenadas.join('-')}`;
      if (idsExistentes.has(id) || chavesExistentes.has(chave)) return;

      novas.push({
        id,
        loteria: 'megasena',
        dezenas: ordenadas,
        dataCriacao: agora,
        concursoAlvo: 3100,
        dataSorteioAlvo: '01/01/2027',
        rotuloEspecial: 'Mega da Virada',
        efetivamenteJogada: true,
        valorPago: 6,
        nomeRotulo: CATEGORIA_VIRADA_FAMILIA_2027,
      });
    });

    if (novas.length > 0) {
      UserBetsService.importarJSON(JSON.stringify(novas));
    }

    localStorage.setItem(CHAVE_IMPORTACAO_VIRADA_FAMILIA_2027, '1');
    return { adicionadas: novas.length, jaImportado: false };
  } catch {
    return { adicionadas: 0, jaImportado: false };
  }
}
