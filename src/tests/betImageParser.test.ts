import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extrairJogosDeTexto,
  extrairConcursoSugerido,
  extrairDataSorteioSugerida,
  extrairFaixaConcursos,
  extrairLoteriaSugerida,
  extrairConcursoEspecial,
  normalizarDataBr,
  normalizarDataParaISO,
  validarJogoEditado,
  consolidarResultadosLote,
  injetarDivisoresHorizontais,
  MARCADOR_DIVISOR_HORIZONTAL,
} from '../services/betImageParser';
import {
  calcularThresholdOtsu,
  aplicarPreprocessamentoPixels,
  detectarFundoColorido,
  removerAneisEBlocosBinario,
  detectarLinhasDivisoriasHorizontais,
} from '../services/imagePreprocessService';
import {
  UserBetsService,
  encontrarConcursoParaAposta,
} from '../services/userBetsService';
import { Concurso } from '../types/lottery';

test('extrai múltiplos jogos de comprovante da Caixa ignorando datas, horários, valores e cabeçalho', () => {
  const texto = `
    CAIXA ECONOMICA FEDERAL
    LOTERIAS - MEGA-SENA
    CONCURSO 2950
    DATA 28/12/2026 HORA 14:32:10
    Aposta 1: 04 12 23 35 48 59
    Aposta 2: 02 - 15 - 27 - 33 - 41 - 56
    Jogo 03) 09, 14, 22, 38, 44, 60
    VALOR TOTAL R$ 18,00
    CPF 123.456.789-00
    9988776655443322110099887
  `;

  const res = extrairJogosDeTexto(texto, { loteria: 'megasena' });
  assert.equal(res.concursoSugerido, 2950);
  assert.equal(res.jogos.length, 3);
  assert.deepEqual(res.jogos[0].dezenas, [4, 12, 23, 35, 48, 59]);
  assert.deepEqual(res.jogos[1].dezenas, [2, 15, 27, 33, 41, 56]);
  assert.deepEqual(res.jogos[2].dezenas, [9, 14, 22, 38, 44, 60]);
  assert.ok(res.jogos.every(j => j.valido && j.selecionado));
});

test('corrige confusões comuns de OCR em dígitos e separa sequências coladas de 2 dígitos', () => {
  const texto = `
    O4 l2 23 3S 4B 59
    051324364758
  `;
  const res = extrairJogosDeTexto(texto, { loteria: 'megasena' });
  assert.equal(res.jogos.length, 2);
  assert.deepEqual(res.jogos[0].dezenas, [4, 12, 23, 35, 48, 59]);
  assert.deepEqual(res.jogos[1].dezenas, [5, 13, 24, 36, 47, 58]);
});

test('modo auto agrupa corretamente quando um jogo quebra em duas linhas', () => {
  const texto = `
    01 05 12
    18 24 39
    02 09 14
    27 45 58
  `;
  const res = extrairJogosDeTexto(texto, {
    loteria: 'megasena',
    tamanhoJogo: 6,
    modoAgrupamento: 'auto',
  });
  assert.equal(res.modoEfetivo, 'sequencia_continua');
  assert.equal(res.jogos.length, 2);
  assert.deepEqual(res.jogos[0].dezenas, [1, 5, 12, 18, 24, 39]);
  assert.deepEqual(res.jogos[1].dezenas, [2, 9, 14, 27, 45, 58]);
});

test('suporta Lotofácil (15 dezenas) e faixa 00-99 na Lotomania', () => {
  const textoLoto = '01 02 04 06 07 09 10 12 13 15 17 19 21 23 25';
  const resLoto = extrairJogosDeTexto(textoLoto, { loteria: 'lotofacil' });
  assert.equal(resLoto.jogos.length, 1);
  assert.equal(resLoto.jogos[0].valido, true);
  assert.equal(resLoto.jogos[0].dezenas.length, 15);

  const editadoLM = validarJogoEditado([0, 5, 10, 99, 100, -1], 'lotomania');
  assert.deepEqual(editadoLM.dezenas, [0, 5, 10, 99]);
  assert.equal(editadoLM.valido, false);
});

test('extrai número do concurso e sinaliza jogo incompleto para revisão manual', () => {
  assert.equal(extrairConcursoSugerido('Bolão #3863 Lotofácil'), 3863);
  assert.equal(extrairConcursoSugerido('Conc. 7195 - Quina'), 7195);

  const res = extrairJogosDeTexto('04 12 23 35 48', { loteria: 'megasena' });
  assert.equal(res.jogos.length, 1);
  assert.equal(res.jogos[0].valido, false);
  assert.equal(res.jogos[0].selecionado, false);
  assert.match(res.jogos[0].aviso || '', /Falta 1 dezena/);
});

test('pré-processamento Otsu separa corretamente fundo claro e bolinhas escuras invertidas', () => {
  // 10 pixels escuros (30) e 10 pixels claros (220)
  const gray = new Uint8ClampedArray([
    30, 30, 30, 30, 30, 30, 30, 30, 30, 30,
    220, 220, 220, 220, 220, 220, 220, 220, 220, 220,
  ]);
  const thr = calcularThresholdOtsu(gray);
  assert.ok(thr >= 30 && thr < 220, `Threshold Otsu fora da faixa esperada: ${thr}`);

  // Simula 2 pixels RGBA: fundo escuro (20) e texto branco (240)
  const rgba = new Uint8ClampedArray([
    20, 20, 20, 255,
    20, 20, 20, 255,
    240, 240, 240, 255,
    240, 240, 240, 255,
  ]);
  const inv = aplicarPreprocessamentoPixels(rgba, 'invertido_escuro');
  // Após inversão: fundo escuro vira branco (255) e texto branco vira preto (0)
  assert.equal(inv[0], 255);
  assert.equal(inv[8], 0);
});

test('identifica Mega da Virada separando data de emissão da data do sorteio', () => {
  const recibo = `
    CAIXA ECONOMICA FEDERAL
    MEGA DA VIRADA
    CONCURSO 2950
    EMISSAO: 15/11/2026 HORA 10:12:45
    DATA DO SORTEIO: 31/12/2026
    Aposta 1: 05 14 27 38 44 59
    VALOR PAGO R$ 5,00
  `;

  const res = extrairJogosDeTexto(recibo, { loteria: 'quina' });
  assert.equal(res.loteriaSugerida, 'megasena');
  assert.equal(res.especialSugerido, 'Mega da Virada');
  assert.equal(res.concursoSugerido, 2950);
  assert.equal(res.concursoFinalSugerido, undefined);
  assert.equal(res.dataSorteioSugerida, '31/12/2026');
  assert.equal(res.dataEmissaoDetectada, '15/11/2026');
  assert.equal(res.jogos.length, 1);
  assert.deepEqual(res.jogos[0].dezenas, [5, 14, 27, 38, 44, 59]);
});

test('detecta faixas de Teimosinha e concursos especiais de outras modalidades', () => {
  const f1 = extrairFaixaConcursos('CONCURSOS 2950 A 2954');
  assert.equal(f1.inicio, 2950);
  assert.equal(f1.fim, 2954);
  assert.equal(f1.qtdTeimosinha, 5);

  const f2 = extrairFaixaConcursos('CONCURSO 3800 - TEIMOSINHA 4 CONCURSOS');
  assert.equal(f2.inicio, 3800);
  assert.equal(f2.fim, 3803);
  assert.equal(f2.qtdTeimosinha, 4);

  const recSemVirarBola = `
    LOTOFACIL DA INDEPENDENCIA
    CONCURSO 3800 A 3803
    01 02 04 06 07 09 10 12 13 15 17 19 21 23 25
  `;
  const parsed = extrairJogosDeTexto(recSemVirarBola, { loteria: 'lotofacil' });
  assert.equal(parsed.loteriaSugerida, 'lotofacil');
  assert.equal(parsed.especialSugerido, 'Lotofácil da Independência');
  assert.equal(parsed.concursoSugerido, 3800);
  assert.equal(parsed.concursoFinalSugerido, 3803);
  assert.equal(parsed.jogos.length, 1);
  assert.equal(parsed.jogos[0].valido, true);

  assert.equal(extrairLoteriaSugerida('QUINA DE SAO JOAO'), 'quina');
  assert.equal(extrairConcursoEspecial('QUINA DE SAO JOAO'), 'Quina de São João');
  assert.equal(extrairConcursoEspecial('DUPLA DE PASCOA'), 'Dupla de Páscoa');
});

test('normaliza datas DD/MM/AA, DD/MM/AAAA e AAAA-MM-DD e separa múltiplas datas sem rótulo', () => {
  assert.equal(normalizarDataBr('31/12/26'), '31/12/2026');
  assert.equal(normalizarDataBr('2026-12-31'), '31/12/2026');
  assert.equal(normalizarDataParaISO('31/12/2026'), '2026-12-31');
  assert.equal(normalizarDataParaISO('2026-12-31'), '2026-12-31');
  assert.equal(normalizarDataParaISO('32/13/2026'), undefined);

  const datas = extrairDataSorteioSugerida('15/11/2026\n31/12/2026');
  assert.equal(datas.dataSorteio, '31/12/2026');
  assert.equal(datas.dataEmissao, '15/11/2026');
});

test('encontrarConcursoParaAposta e UserBetsService respeitam concurso exato, data e Teimosinha sem fallback', () => {
  const mkConcurso = (numero: number, data: string, dezenas: number[]): Concurso => ({
    numero,
    data,
    dezenas,
    acumulado: false,
    ganhadoresSena: 0,
    rateioSena: 0,
    ganhadoresQuina: 0,
    rateioQuina: 0,
    ganhadoresQuadra: 0,
    rateioQuadra: 0,
    especial: false,
    fonte: 'teste',
    statusValidacao: 'valido',
    soma: dezenas.reduce((a, b) => a + b, 0),
    pares: dezenas.filter(d => d % 2 === 0).length,
    impares: dezenas.filter(d => d % 2 !== 0).length,
    baixas: dezenas.filter(d => d <= 30).length,
    altas: dezenas.filter(d => d > 30).length,
    faixas: [0, 0, 0, 0, 0, 0],
    primos: 0,
    multiplos3: 0,
    multiplos5: 0,
    fibonacci: 0,
    quadradosPerfeitos: 0,
    consecutivasMax: 0,
    finaisDistintos: 0,
    amplitude: dezenas[dezenas.length - 1] - dezenas[0],
  });

  // Ordem decrescente (mais recente primeiro), simulando histórico misto ISO e DD/MM/AAAA
  const concursos: Concurso[] = [
    mkConcurso(2942, '2026-11-28', [1, 2, 3, 4, 5, 6]),
    mkConcurso(2941, '26/11/2026', [7, 8, 9, 10, 11, 12]),
    mkConcurso(2940, '2026-11-23', [13, 14, 15, 16, 17, 18]),
  ];

  // Mega da Virada futura (#2950 / 31/12/2026) NÃO pode cair no #2942
  assert.equal(
    encontrarConcursoParaAposta({ concursoAlvo: 2950, dataSorteioAlvo: '31/12/2026' }, concursos),
    undefined
  );
  // Data futura sem concursoAlvo também não cai no #2942
  assert.equal(
    encontrarConcursoParaAposta({ dataSorteioAlvo: '31/12/2026' }, concursos),
    undefined
  );
  // Data em DD/MM/AAAA casa com concurso salvo em YYYY-MM-DD
  assert.equal(
    encontrarConcursoParaAposta({ dataSorteioAlvo: '28/11/2026' }, concursos)?.numero,
    2942
  );
  // Data em YYYY-MM-DD casa com concurso salvo em DD/MM/AAAA
  assert.equal(
    encontrarConcursoParaAposta({ dataSorteioAlvo: '2026-11-26' }, concursos)?.numero,
    2941
  );
  // Teimosinha #2940..#2945 usa o sorteio mais recente dentro da faixa (#2942)
  assert.equal(
    encontrarConcursoParaAposta({ concursoAlvo: 2940, concursoFinal: 2945 }, concursos)?.numero,
    2942
  );
  // Sem alvo fixo usa o mais recente
  assert.equal(encontrarConcursoParaAposta({}, concursos)?.numero, 2942);

  // Teste integrado no UserBetsService em memória
  UserBetsService.limparApostas();
  const [futura] = UserBetsService.salvarLoteApostas(
    [{ dezenas: [1, 2, 3, 4, 5, 6], nomeRotulo: 'Virada' }],
    'megasena',
    true,
    2950,
    { dataSorteioAlvo: '31/12/2026', rotuloEspecial: 'Mega da Virada' }
  );
  const [comum] = UserBetsService.salvarLoteApostas(
    [{ dezenas: [1, 2, 3, 4, 5, 6], nomeRotulo: 'Comum' }],
    'megasena',
    true
  );

  const qtd = UserBetsService.conferirApostasPorIds([futura.id, comum.id], concursos);
  assert.equal(qtd, 1);

  const lista = UserBetsService.listarApostas('megasena');
  const futuraPos = lista.find(a => a.id === futura.id)!;
  const comumPos = lista.find(a => a.id === comum.id)!;

  assert.equal(futuraPos.statusConferencia, undefined);
  assert.equal(futuraPos.rotuloEspecial, 'Mega da Virada');
  assert.equal(futuraPos.dataSorteioAlvo, '31/12/2026');
  assert.equal(comumPos.statusConferencia?.conferido, true);
  assert.equal(comumPos.statusConferencia?.concursoNumero, 2942);
  UserBetsService.limparApostas();
});

test('lê os 5 prints reais do app Loterias Caixa (cabeçalhos verticais, múltiplas linhas e dezena solta final)', () => {
  // 1) IMG-20261228-WA0006 (Mega da Virada, Concurso 3100, Data aposta, 7 dezenas)
  const wa0006 = `
    ocasBO BO         O- 0 mega da virada      2
    Concurso
    3100
    Data aposta:      c
    26/12/2026         oncurso
    12:54:15          ndo apurado
    Meus nimeros
    02 06 10 14 50 52
    60
  `;
  const r6 = extrairJogosDeTexto(wa0006, { loteria: 'megasena' });
  assert.equal(r6.concursoSugerido, 3100);
  assert.equal(r6.especialSugerido, 'Mega da Virada');
  assert.equal(r6.dataSorteioSugerida, undefined);
  assert.equal(r6.dataEmissaoDetectada, '26/12/2026');
  assert.equal(r6.jogos.length, 1);
  assert.deepEqual(r6.jogos[0].dezenas, [2, 6, 10, 14, 50, 52, 60]);
  assert.equal(r6.jogos[0].valido, true);

  // 2) IMG-20261228-WA0007 (Bolão com 2 apostas de 13 dezenas quebradas em 3 linhas cada)
  const wa0007 = `
    655M OB 0         CR WE EB mega da virada    7 Boldo
    Aposta 1                           A
    Meus nimeros
    02 16 27 30 38 40
    42 43 47 48 53 55
    58
    Aposta 2                 A
    Meus nimeros
    04 06 21 36 38 39
    44 50 53 54 57 58
    60
    w
  `;
  const r7 = extrairJogosDeTexto(wa0007, { loteria: 'megasena' });
  assert.equal(r7.especialSugerido, 'Mega da Virada');
  assert.equal(r7.jogos.length, 2);
  assert.equal(r7.jogos[0].rotuloSugerido, 'Aposta 1');
  assert.deepEqual(r7.jogos[0].dezenas, [2, 16, 27, 30, 38, 40, 42, 43, 47, 48, 53, 55, 58]);
  assert.equal(r7.jogos[1].rotuloSugerido, 'Aposta 2');
  assert.deepEqual(r7.jogos[1].dezenas, [4, 6, 21, 36, 38, 39, 44, 50, 53, 54, 57, 58, 60]);
  assert.ok(r7.jogos.every(j => j.valido));

  // 3) IMG-20261228-WA0004 (Mega da Virada, Concurso 3100, 6 dezenas)
  const wa0004 = `
    06:5B60 0         O-. 0 mega da virada      2
    Concurso
    3100
    Data aposta:      c
    26/12/2026         oncurso
    12:54:15          ndo apurado
    Meus nimeros
    06 09 13 36 51 60
  `;
  const r4 = extrairJogosDeTexto(wa0004, { loteria: 'megasena' });
  assert.equal(r4.concursoSugerido, 3100);
  assert.equal(r4.dataSorteioSugerida, undefined);
  assert.equal(r4.dataEmissaoDetectada, '26/12/2026');
  assert.equal(r4.jogos.length, 1);
  assert.deepEqual(r4.jogos[0].dezenas, [6, 9, 13, 36, 51, 60]);

  // 4) IMG-20261228-WA0008 (Aposta 1 | Surpresinha, 15 dezenas em 3 linhas)
  const wa0008 = `
    Aposta 1 | Surpresinha g#            A
    Meus nimeros
    01 05 08 10 11 13
    16 22 26 29 40 45
    50 51 59
  `;
  const r8 = extrairJogosDeTexto(wa0008, { loteria: 'megasena' });
  assert.equal(r8.jogos.length, 1);
  assert.equal(r8.jogos[0].rotuloSugerido, 'Aposta 1');
  assert.deepEqual(r8.jogos[0].dezenas, [1, 5, 8, 10, 11, 13, 16, 22, 26, 29, 40, 45, 50, 51, 59]);
  assert.equal(r8.jogos[0].valido, true);

  // 5) Screenshot_2026-12-28 (Dados da Transação em fundo branco, Concurso 3100 + Data do Concurso 01/01/2027)
  const screenshot = `
    Dados da Transacao
    Nomero do Concurso                        Data do Concurso
    3100                               01/01/2027
    Apostas
    Aposta A: 7 -23-28-34-50-53
  `;
  const rs = extrairJogosDeTexto(screenshot, { loteria: 'megasena' });
  assert.equal(rs.concursoSugerido, 3100);
  assert.equal(rs.dataSorteioSugerida, '01/01/2027');
  assert.equal(rs.dataEmissaoDetectada, undefined);
  assert.equal(rs.jogos.length, 1);
  assert.equal(rs.jogos[0].rotuloSugerido, 'Aposta A');
  assert.deepEqual(rs.jogos[0].dezenas, [7, 23, 28, 34, 50, 53]);
  assert.equal(rs.jogos[0].valido, true);
});

test('detecta fundo colorido do app Caixa e remove apenas anel circular oco preservando dígito interno', () => {
  // Buffer verde Caixa [8, 152, 72]
  const verde = new Uint8ClampedArray(4 * 100);
  for (let i = 0; i < verde.length; i += 4) {
    verde[i] = 8;
    verde[i + 1] = 152;
    verde[i + 2] = 72;
    verde[i + 3] = 255;
  }
  assert.equal(detectarFundoColorido(verde).isColoridoOuEscuro, true);

  // Buffer branco [248, 248, 248]
  const branco = new Uint8ClampedArray(4 * 100);
  for (let i = 0; i < branco.length; i += 4) {
    branco[i] = 248;
    branco[i + 1] = 248;
    branco[i + 2] = 248;
    branco[i + 3] = 255;
  }
  assert.equal(detectarFundoColorido(branco).isColoridoOuEscuro, false);

  // Imagem 120x120 com anel circular oco de raio 24 envolvendo um bloco interno 8x8 (dígito simulado)
  const W = 120;
  const H = 120;
  const bin = new Uint8Array(W * H);
  const cx = 60;
  const cy = 60;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dist = Math.hypot(x - cx, y - cy);
      if (dist >= 22 && dist <= 24) bin[y * W + x] = 1; // anel
      if (x >= 56 && x <= 63 && y >= 56 && y <= 63) bin[y * W + x] = 1; // miolo (dígito)
    }
  }
  const { limpo, aneisRemovidos } = removerAneisEBlocosBinario(bin, W, H);
  assert.equal(aneisRemovidos, 1);
  // Ponto no anel foi apagado
  assert.equal(limpo[cy * W + (cx + 23)], 0);
  // Ponto no miolo foi preservado
  assert.equal(limpo[cy * W + cx], 1);
});

test('consolidarResultadosLote une todos os 5 prints reais sem colidir IDs ou perder metadados', () => {
  const textos = [
    {
      id: 'p1',
      nome: 'WA0006.jpg',
      conf: 68,
      texto: 'mega da virada\nConcurso\n3100\nData aposta:\n26/12/2026\nMeus nimeros\n02 06 10 14 50 52\n60',
    },
    {
      id: 'p2',
      nome: 'WA0007.jpg',
      conf: 76,
      texto: 'mega da virada\nAposta 1\nMeus nimeros\n02 16 27 30 38 40\n42 43 47 48 53 55\n58\nAposta 2\nMeus nimeros\n04 06 21 36 38 39\n44 50 53 54 57 58\n60',
    },
    {
      id: 'p3',
      nome: 'WA0004.jpg',
      conf: 68,
      texto: 'mega da virada\nConcurso\n3100\nData aposta:\n26/12/2026\nMeus nimeros\n06 09 13 36 51 60',
    },
    {
      id: 'p4',
      nome: 'WA0008.jpg',
      conf: 86,
      texto: 'Aposta 1 | Surpresinha\nMeus nimeros\n01 05 08 10 11 13\n16 22 26 29 40 45\n50 51 59',
    },
    {
      id: 'p5',
      nome: 'Screenshot.jpg',
      conf: 82,
      texto: 'Dados da Transacao\nNomero do Concurso Data do Concurso\n3100 01/01/2027\nApostas\nAposta A: 7 -23-28-34-50-53',
    },
  ];

  const consolidado = consolidarResultadosLote(
    textos.map(t => ({
      id: t.id,
      nome: t.nome,
      textoBruto: t.texto,
      confiancaMedia: t.conf,
      parse: extrairJogosDeTexto(t.texto, { loteria: 'megasena' }),
    }))
  );

  assert.equal(consolidado.jogos.length, 6);
  assert.equal(new Set(consolidado.jogos.map(j => j.id)).size, 6);
  assert.equal(consolidado.concursoSugerido, 3100);
  assert.equal(consolidado.dataSorteioSugerida, '01/01/2027');
  assert.equal(consolidado.especialSugerido, 'Mega da Virada');
  assert.equal(consolidado.loteriaSugerida, 'megasena');
  assert.deepEqual(consolidado.datasEmissaoDetectadas, ['26/12/2026']);
  assert.equal(consolidado.temConflitoConcursos, false);
  assert.equal(consolidado.confiancaMedia, 76);
  assert.equal(consolidado.jogos[1].rotuloSugerido, 'Print 2 · Aposta 1');
  assert.equal(consolidado.jogos[2].rotuloSugerido, 'Print 2 · Aposta 2');
  assert.equal(consolidado.jogos[4].rotuloSugerido, 'Print 4 · Aposta 1');
  assert.equal(consolidado.jogos[5].rotuloSugerido, 'Print 5 · Aposta A');
  assert.ok(consolidado.jogos.every(j => j.valido && j.selecionado));

  // Testa detecção de conflito quando os prints são de concursos diferentes
  const conflito = consolidarResultadosLote([
    {
      id: 'a',
      nome: 'A.jpg',
      textoBruto: 'CONCURSO 3099\n01 02 03 04 05 06',
      confiancaMedia: 90,
      parse: extrairJogosDeTexto('CONCURSO 3099\n01 02 03 04 05 06', { loteria: 'megasena' }),
    },
    {
      id: 'b',
      nome: 'B.jpg',
      textoBruto: 'CONCURSO 3100\n07 08 09 10 11 12',
      confiancaMedia: 90,
      parse: extrairJogosDeTexto('CONCURSO 3100\n07 08 09 10 11 12', { loteria: 'megasena' }),
    },
  ]);
  assert.equal(conflito.temConflitoConcursos, true);
  assert.deepEqual(conflito.concursosDistintos, [3099, 3100]);
  assert.equal(conflito.jogos[0].concursoSugerido, 3099);
  assert.equal(conflito.jogos[1].concursoSugerido, 3100);
});

test('detecta jogos múltiplos (7, 13, 15 dezenas) mesmo SEM cabeçalho "Aposta 1" / "Meus números"', () => {
  // 1) Print recortado só nos números: 7 dezenas (6 + 1)
  const seven = extrairJogosDeTexto('02 06 10 14 50 52\n60', { loteria: 'megasena' });
  assert.equal(seven.jogos.length, 1);
  assert.deepEqual(seven.jogos[0].dezenas, [2, 6, 10, 14, 50, 52, 60]);
  assert.equal(seven.jogos[0].valido, true);

  // 2) Print recortado só nos números: 15 dezenas (6 + 6 + 3)
  const fifteen = extrairJogosDeTexto('01 05 08 10 11 13\n16 22 26 29 40 45\n50 51 59', {
    loteria: 'megasena',
  });
  assert.equal(fifteen.jogos.length, 1);
  assert.deepEqual(fifteen.jogos[0].dezenas, [1, 5, 8, 10, 11, 13, 16, 22, 26, 29, 40, 45, 50, 51, 59]);
  assert.equal(fifteen.jogos[0].valido, true);

  // 3) Bolão recortado só nos números: 2 apostas de 13 dezenas (6+6+1 e 6+6+1)
  const two13 = extrairJogosDeTexto(
    '02 16 27 30 38 40\n42 43 47 48 53 55\n58\n04 06 21 36 38 39\n44 50 53 54 57 58\n60',
    { loteria: 'megasena' }
  );
  assert.equal(two13.jogos.length, 2);
  assert.deepEqual(two13.jogos[0].dezenas, [2, 16, 27, 30, 38, 40, 42, 43, 47, 48, 53, 55, 58]);
  assert.deepEqual(two13.jogos[1].dezenas, [4, 6, 21, 36, 38, 39, 44, 50, 53, 54, 57, 58, 60]);
  assert.ok(two13.jogos.every(j => j.valido));

  // 4) Ruído numérico isolado no topo não se cola ao jogo abaixo
  const comRuido = extrairJogosDeTexto('2\n02 06 10 14 50 52\n60', { loteria: 'megasena' });
  assert.equal(comRuido.jogos.length, 1);
  assert.deepEqual(comRuido.jogos[0].dezenas, [2, 6, 10, 14, 50, 52, 60]);

  // 5) Cabeçalho "Meus nurneros" com erro típico de OCR (m -> rn)
  const garbled = extrairJogosDeTexto(
    'Meus nurneros\n02 05 09 11 14 19\n23 28 31 44 50 58',
    { loteria: 'megasena' }
  );
  assert.equal(garbled.jogos.length, 1);
  assert.equal(garbled.jogos[0].dezenas.length, 12);
  assert.equal(garbled.jogos[0].valido, true);

  // 6) Lotofácil 15 dezenas em grade 5 + 5 + 5 sem cabeçalho
  const loto = extrairJogosDeTexto('01 03 05 07 09\n11 13 15 17 19\n20 22 23 24 25', {
    loteria: 'lotofacil',
  });
  assert.equal(loto.jogos.length, 1);
  assert.equal(loto.jogos[0].dezenas.length, 15);
  assert.equal(loto.jogos[0].valido, true);

  // 7) Modo explícito bloco_unico força 12 dezenas mesmo em duas linhas de 6 sem cabeçalho
  const doze = extrairJogosDeTexto('01 02 03 04 05 06\n07 08 09 10 11 12', {
    loteria: 'megasena',
    modoAgrupamento: 'bloco_unico',
  });
  assert.equal(doze.modoEfetivo, 'bloco_unico');
  assert.equal(doze.jogos.length, 1);
  assert.equal(doze.jogos[0].dezenas.length, 12);
  assert.equal(doze.jogos[0].valido, true);
});

test('detecta linhas divisórias horizontais e nunca mistura jogos separados ou datas/concursos', () => {
  // 1) Imagem binária 100x100: 1 linha fina em y=45 e 1 barra sólida grossa em y=80..95
  const W = 100;
  const H = 100;
  const bin = new Uint8Array(W * H);
  for (let x = 10; x < 90; x++) {
    bin[45 * W + x] = 1; // linha fina (deve detectar)
    for (let y = 80; y < 95; y++) bin[y * W + x] = 1; // barra sólida (deve ignorar)
  }
  const divs = detectarLinhasDivisoriasHorizontais(bin, W, H);
  assert.equal(divs.length, 1);
  assert.equal(divs[0], 0.45);

  // 2) Dois jogos de 6 dez. crescentes SEPARADOS por divisória -> permanecem 2 jogos de 6 dez.
  const textoSep = injetarDivisoresHorizontais(
    [
      { text: '01 02 03 04 05 06', y: 0.2 },
      { text: '07 08 09 10 11 12', y: 0.7 },
    ],
    [0.45]
  );
  assert.ok(textoSep.includes(MARCADOR_DIVISOR_HORIZONTAL));
  const resSep = extrairJogosDeTexto(textoSep, { loteria: 'megasena' });
  assert.equal(resSep.jogos.length, 2);
  assert.deepEqual(resSep.jogos[0].dezenas, [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(resSep.jogos[1].dezenas, [7, 8, 9, 10, 11, 12]);

  // 3) Duas linhas crescentes de 6 dez. SEM divisória entre elas, com divisória abaixo -> 1 jogo de 12 dez.
  const textoJunto = injetarDivisoresHorizontais(
    [
      { text: '02 05 09 11 14 19', y: 0.3 },
      { text: '23 28 31 44 50 58', y: 0.5 },
    ],
    [0.8]
  );
  const resJunto = extrairJogosDeTexto(textoJunto, { loteria: 'megasena' });
  assert.equal(resJunto.jogos.length, 1);
  assert.equal(resJunto.jogos[0].dezenas.length, 12);
  assert.equal(resJunto.jogos[0].valido, true);

  // 4) Nunca mistura datas/horas danificadas pelo OCR, concurso quebrado ou barra de status com dezenas
  const comLixoOcr = `
    06:51 Vo LTE 6,23 K/S 99
    mega da virada
    Concurso
    31 00
    Data aposta:
    25 12/2026
    10;58;05
    Concurso nao apurado
    Surpresinha
    Meus nimeros
    05 07 23 28 37 40
    43 46
    ${MARCADOR_DIVISOR_HORIZONTAL}
  `;
  const r8dez = extrairJogosDeTexto(comLixoOcr, { loteria: 'megasena' });
  assert.equal(r8dez.jogos.length, 1);
  assert.deepEqual(r8dez.jogos[0].dezenas, [5, 7, 23, 28, 37, 40, 43, 46]);
  assert.equal(r8dez.jogos[0].valido, true);

  // 5) Novos prints reais: 8 dez., 7 dez., 13 dez. (Aposta 3) e 6 dez. com cabeçalho Surpresinha
  const novos = [
    {
      esp: [13, 25, 26, 49, 52, 56],
      txt: `mega da virada\nConcurso\n3100\nData aposta:\n18/12/2026\n12:55:09\nConcurso nao apurado\nSurpresinha\nMeus numeros\n13 25 26 49 52 56\n${MARCADOR_DIVISOR_HORIZONTAL}`,
    },
    {
      esp: [10, 17, 22, 24, 30, 35, 40, 43, 45, 46, 52, 56, 60],
      txt: `Aposta 3\nMeus numeros\n10 17 22 24 30 35\n40 43 45 46 52 56\n60\n${MARCADOR_DIVISOR_HORIZONTAL}`,
    },
    {
      esp: [2, 11, 13, 16, 41, 45, 47],
      txt: `mega da virada\nConcurso\n3100\nData aposta:\n25/12/2026\n11:00:24\nConcurso nao apurado\nSurpresinha\nMeus numeros\n02 11 13 16 41 45\n47\n${MARCADOR_DIVISOR_HORIZONTAL}`,
    },
    {
      esp: [5, 9, 11, 35, 55, 57],
      txt: `mega da virada\nConcurso\n3100\nData aposta:\n26/12/2026\n12:54:15\nConcurso nao apurado\nMeus numeros\n05 09 11 35 55 57\n${MARCADOR_DIVISOR_HORIZONTAL}`,
    },
    {
      esp: [1, 11, 35, 40, 45, 51],
      txt: `mega da virada\nConcurso\n3100\nData aposta:\n26/12/2026\n12:54:15\nConcurso nao apurado\nMeus numeros\n01 11 35 40 45 51\n${MARCADOR_DIVISOR_HORIZONTAL}`,
    },
    {
      esp: [4, 8, 12, 21, 25, 31],
      txt: `mega da virada\nConcurso\n3100\nData aposta:\n26/12/2026\n12:54:15\nConcurso nao apurado\nMeus numeros\n04 08 12 21 25 31\n${MARCADOR_DIVISOR_HORIZONTAL}`,
    },
  ];
  for (const n of novos) {
    const r = extrairJogosDeTexto(n.txt, { loteria: 'megasena' });
    assert.equal(r.jogos.length, 1);
    assert.deepEqual(r.jogos[0].dezenas, n.esp);
    assert.equal(r.jogos[0].valido, true);
    assert.equal(r.dataSorteioSugerida, undefined);
  }
});


