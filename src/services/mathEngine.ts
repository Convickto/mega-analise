import { Concurso, DezenaEstatistica, ParEstatistica, CombinacaoBuscaResultado } from '../types/lottery';
import { calcularParametrosTeoricosSoma, calcularProbabilidadeTeoricaDuplaSenaCombinada } from '../data/lotteryConstants';

/**
 * Motor Matemático e Combinatório Universal com Rigor Científico
 * Opera sobre qualquer modalidade de loteria da CAIXA a partir de seus parâmetros oficiais.
 */
export class MathEngine {
  /**
   * Cálculo exato de combinações C(n, k)
   */
  public static combinacao(n: number, k: number): number {
    if (k < 0 || k > n) return 0;
    if (k === 0 || k === n) return 1;
    if (k > n / 2) k = n - k;

    let res = 1;
    for (let i = 1; i <= k; i++) {
      res = (res * (n - i + 1)) / i;
    }
    return Math.round(res);
  }

  /**
   * Probabilidade hipergeométrica exata para k acertos apostando m dezenas
   * em uma modalidade com totalNumeros e dezenasSorteadas
   */
  public static probabilidadeHipergeometrica(
    mDezenasApostadas: number,
    kAcertos: number,
    totalNumeros = 60,
    dezenasSorteadas = 6
  ): number {
    if (kAcertos > mDezenasApostadas || kAcertos > dezenasSorteadas) return 0;
    const totalComb = this.combinacao(totalNumeros, dezenasSorteadas);
    if (totalComb === 0) return 0;

    const combinacoesAcertos = this.combinacao(mDezenasApostadas, kAcertos);
    const combinacoesErros = this.combinacao(totalNumeros - mDezenasApostadas, dezenasSorteadas - kAcertos);
    return (combinacoesAcertos * combinacoesErros) / totalComb;
  }

  /**
   * Calcula a estatística completa de frequência das dezenas para a loteria especificada
   */
  public static calcularEstatisticasDezenas(
    concursos: Concurso[],
    totalDezenas = 60,
    dezenasSorteadas = 6
  ): DezenaEstatistica[] {
    const N = concursos.length;
    if (N === 0) return [];

    const esperadaTeorica = N * (dezenasSorteadas / totalDezenas);
    const cronologicos = [...concursos].sort((a, b) => a.numero - b.numero);

    const freqAbsArr = new Int32Array(totalDezenas + 1);
    const freqAcumArr = new Int32Array(totalDezenas + 1);
    const freqPremArr = new Int32Array(totalDezenas + 1);
    const freqEspArr = new Int32Array(totalDezenas + 1);

    const f10Arr = new Int32Array(totalDezenas + 1);
    const f25Arr = new Int32Array(totalDezenas + 1);
    const f50Arr = new Int32Array(totalDezenas + 1);
    const f100Arr = new Int32Array(totalDezenas + 1);
    const f250Arr = new Int32Array(totalDezenas + 1);
    const f500Arr = new Int32Array(totalDezenas + 1);

    const ultimoIdxArr = new Int32Array(totalDezenas + 1).fill(-1);
    const maiorAtrasoArr = new Int32Array(totalDezenas + 1);
    const somaIntervalosArr = new Float64Array(totalDezenas + 1);
    const somaSqIntervalosArr = new Float64Array(totalDezenas + 1);

    // Passo único O(N * k) sobre concursos cronológicos (do mais antigo ao mais recente)
    for (let i = 0; i < N; i++) {
      const c = cronologicos[i];
      const distDoFim = N - 1 - i; // 0 = mais recente
      const ehAcum = c.acumulado;
      const ehPrem = c.ganhadoresSena > 0;
      const ehEsp = c.especial;
      const dez = c.dezenas;

      for (let j = 0; j < dez.length; j++) {
        const d = dez[j];
        if (d < 1 || d > totalDezenas) continue;

        freqAbsArr[d]++;
        if (ehAcum) freqAcumArr[d]++;
        if (ehPrem) freqPremArr[d]++;
        if (ehEsp) freqEspArr[d]++;

        if (distDoFim < 10) f10Arr[d]++;
        if (distDoFim < 25) f25Arr[d]++;
        if (distDoFim < 50) f50Arr[d]++;
        if (distDoFim < 100) f100Arr[d]++;
        if (distDoFim < 250) f250Arr[d]++;
        if (distDoFim < 500) f500Arr[d]++;

        const prevIdx = ultimoIdxArr[d];
        const intervalo = prevIdx === -1 ? i : i - prevIdx - 1;
        if (intervalo > maiorAtrasoArr[d]) maiorAtrasoArr[d] = intervalo;
        somaIntervalosArr[d] += intervalo;
        somaSqIntervalosArr[d] += intervalo * intervalo;
        ultimoIdxArr[d] = i;
      }
    }

    const resultados: DezenaEstatistica[] = [];
    const z = 1.96;
    const zSq = z * z;
    const denominador = 1 + zSq / N;

    for (let dezena = 1; dezena <= totalDezenas; dezena++) {
      const freqAbs = freqAbsArr[dezena];
      let atrasoAtual = N;
      let maiorAtraso = N;
      let intervaloMedio = N;
      let desvioPadraoIntervalo = 0;

      if (freqAbs > 0) {
        atrasoAtual = N - 1 - ultimoIdxArr[dezena];
        maiorAtraso = Math.max(atrasoAtual, maiorAtrasoArr[dezena]);
        intervaloMedio = somaIntervalosArr[dezena] / freqAbs;
        if (freqAbs > 1) {
          const variancia =
            (somaSqIntervalosArr[dezena] - freqAbs * intervaloMedio * intervaloMedio) / (freqAbs - 1);
          desvioPadraoIntervalo = Math.sqrt(Math.max(0, variancia));
        }
      }

      const freqPct = (freqAbs / N) * 100;
      const desvioPct = esperadaTeorica > 0 ? ((freqAbs - esperadaTeorica) / esperadaTeorica) * 100 : 0;

      const pObs = freqAbs / N;
      const centro = (pObs + zSq / (2 * N)) / denominador;
      const margem = (z * Math.sqrt((pObs * (1 - pObs)) / N + zSq / (4 * N * N))) / denominador;
      const icMin = Math.max(0, centro - margem);
      const icMax = Math.min(1, centro + margem);

      resultados.push({
        numero: dezena,
        frequenciaAbsoluta: freqAbs,
        frequenciaPercentual: freqPct,
        frequenciaEsperadaTeorica: esperadaTeorica,
        desvioTeoricoPercentual: desvioPct,
        atrasoAtual,
        maiorAtrasoHistorico: maiorAtraso,
        intervaloMedio: parseFloat(intervaloMedio.toFixed(2)),
        desvioPadraoIntervalo: parseFloat(desvioPadraoIntervalo.toFixed(2)),
        frequenciaRecente10: f10Arr[dezena],
        frequenciaRecente25: f25Arr[dezena],
        frequenciaRecente50: f50Arr[dezena],
        frequenciaRecente100: f100Arr[dezena],
        frequenciaRecente250: f250Arr[dezena],
        frequenciaRecente500: f500Arr[dezena],
        frequenciaAcumulados: freqAcumArr[dezena],
        frequenciaPremiados: freqPremArr[dezena],
        frequenciaEspeciais: freqEspArr[dezena],
        intervaloConfianca95: [icMin, icMax]
      });
    }

    return resultados;
  }

  /**
   * Teste de Aderência Qui-Quadrado (χ²) para Uniformidade das dezenas da loteria ativa
   * H0: As dezenas possuem distribuição uniforme
   * Graus de liberdade df = totalDezenas - 1
   */
  public static testeQuiQuadradoUniformidade(
    concursos: Concurso[],
    totalDezenas = 60,
    dezenasSorteadas = 6
  ): {
    chi2: number;
    grausDeLiberdade: number;
    pValue: number;
    conclusao: string;
    uniforme: boolean;
  } {
    const N = concursos.length;
    const df = Math.max(1, totalDezenas - 1);
    if (N < 20) {
      return {
        chi2: 0,
        grausDeLiberdade: df,
        pValue: 1.0,
        conclusao: 'Amostra insuficiente para teste Qui-Quadrado confiável (mínimo de 20 concursos recomendado).',
        uniforme: true
      };
    }

    const contagens = new Array(totalDezenas + 1).fill(0);
    for (const c of concursos) {
      for (const d of c.dezenas) {
        if (d <= totalDezenas) contagens[d]++;
      }
    }

    const E = N * (dezenasSorteadas / totalDezenas);
    let chi2 = 0;
    for (let d = 1; d <= totalDezenas; d++) {
      const O = contagens[d];
      chi2 += Math.pow(O - E, 2) / E;
    }

    // Aproximação de Wilson-Hilferty para distribuição acumulada do Qui-Quadrado
    const s = Math.sqrt(2 / (9 * df));
    const z = (Math.pow(chi2 / df, 1 / 3) - (1 - 2 / (9 * df))) / s;
    const pValue = Math.max(0.00001, Math.min(1.0, 1 - this.normalCDF(z)));

    const uniforme = pValue > 0.05;
    const conclusao = uniforme
      ? `Com p-valor de ${pValue.toFixed(4)} (> 0.05), NÃO há evidência estatística de desvio de uniformidade. As variações observadas entre dezenas são explicadas pela aleatoriedade do sorteio.`
      : `Com p-valor de ${pValue.toFixed(4)} (≤ 0.05), observa-se um desvio pontual em relação à média esperada neste recorte amostral, embora não implique previsibilidade futura.`;

    return {
      chi2: parseFloat(chi2.toFixed(3)),
      grausDeLiberdade: df,
      pValue: parseFloat(pValue.toFixed(4)),
      conclusao,
      uniforme
    };
  }

  /**
   * Função de Distribuição Acumulada da Normal Padrão
   */
  public static normalCDF(x: number): number {
    const t = 1 / (1 + 0.2316419 * Math.abs(x));
    const d = 0.3989422804014327 * Math.exp((-x * x) / 2);
    const p = d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
    return x >= 0 ? 1 - p : p;
  }

  /**
   * Calcula Matriz de Coocorrência das dezenas e métricas de Lift para a loteria ativa
   */
  public static calcularMatrizCoocorrencia(
    concursos: Concurso[],
    totalDezenas = 60,
    dezenasSorteadas = 6
  ): {
    matriz: number[][];
    topDuplas: ParEstatistica[];
    maioresLifts: ParEstatistica[];
    menoresLifts: ParEstatistica[];
  } {
    const N = concursos.length;
    const matriz: number[][] = Array.from({ length: totalDezenas + 1 }, () => new Array(totalDezenas + 1).fill(0));
    const freqIndiv = new Array(totalDezenas + 1).fill(0);

    for (const c of concursos) {
      const dez = c.dezenas;
      for (let i = 0; i < dez.length; i++) {
        if (dez[i] <= totalDezenas) {
          freqIndiv[dez[i]]++;
          for (let j = i + 1; j < dez.length; j++) {
            if (dez[j] <= totalDezenas) {
              matriz[dez[i]][dez[j]]++;
              matriz[dez[j]][dez[i]]++;
            }
          }
        }
      }
    }

    // Probabilidade teórica de uma dupla específica sair em 1 concurso:
    // C(totalDezenas - 2, dezenasSorteadas - 2) / C(totalDezenas, dezenasSorteadas) = (k*(k-1))/(N*(N-1))
    const probTeoricaDupla = (totalDezenas > 1 && dezenasSorteadas > 1)
      ? (dezenasSorteadas * (dezenasSorteadas - 1)) / (totalDezenas * (totalDezenas - 1))
      : 0;
    const esperadaTeorica = N * probTeoricaDupla;

    const listaPares: ParEstatistica[] = [];

    for (let i = 1; i <= totalDezenas; i++) {
      for (let j = i + 1; j <= totalDezenas; j++) {
        const freq = matriz[i][j];
        const pConjunta = N > 0 ? freq / N : 0;
        const pA = N > 0 ? freqIndiv[i] / N : 0;
        const pB = N > 0 ? freqIndiv[j] / N : 0;
        const lift = (pA > 0 && pB > 0) ? pConjunta / (pA * pB) : 1;

        listaPares.push({
          par: [i, j],
          frequencia: freq,
          percentual: parseFloat(((freq / (N || 1)) * 100).toFixed(2)),
          esperadaTeorica: parseFloat(esperadaTeorica.toFixed(2)),
          lift: parseFloat(lift.toFixed(3)),
          atrasoAtual: 0,
          intervaloMedio: 0,
          maiorAtraso: 0
        });
      }
    }

    const topDuplas = [...listaPares].sort((a, b) => b.frequencia - a.frequencia).slice(0, 50);
    const maioresLifts = [...listaPares].filter(p => p.frequencia >= 2).sort((a, b) => b.lift - a.lift).slice(0, 20);
    const menoresLifts = [...listaPares].filter(p => p.frequencia > 0).sort((a, b) => a.lift - b.lift).slice(0, 20);

    return {
      matriz,
      topDuplas,
      maioresLifts,
      menoresLifts
    };
  }

  /**
   * Busca e analisa qualquer combinação específica de dezenas para a modalidade ativa
   */
  public static pesquisarCombinacao(
    dezenasBusca: number[],
    concursos: Concurso[],
    totalDezenas = 60,
    dezenasSorteadas = 6
  ): CombinacaoBuscaResultado {
    const ordenadas = [...dezenasBusca].sort((a, b) => a - b);
    const k = ordenadas.length;
    const N = concursos.length;

    let tipo: CombinacaoBuscaResultado['tipo'] = 'sena';
    if (k === 2) tipo = 'dupla';
    else if (k === 3) tipo = 'tripla';
    else if (k === 4) tipo = 'quadra';
    else if (k === 5) tipo = 'quina';
    else if (k >= 6) tipo = 'sena';

    const totalComb = MathEngine.combinacao(totalDezenas, dezenasSorteadas);
    const favComb = (dezenasSorteadas >= k && totalDezenas >= k)
      ? MathEngine.combinacao(totalDezenas - k, dezenasSorteadas - k)
      : 0;
    const probTeorica = favComb > 0 && totalComb > 0 ? favComb / totalComb : 0;
    const probFormatada = probTeorica > 0 ? `1 em ${Math.round(1 / probTeorica).toLocaleString('pt-BR')}` : 'N/A';

    const ocorrencias: CombinacaoBuscaResultado['concursos'] = [];

    for (const c of concursos) {
      let contemTodas = true;
      for (const d of ordenadas) {
        if (!c.dezenas.includes(d)) {
          contemTodas = false;
          break;
        }
      }
      if (contemTodas) {
        ocorrencias.push({
          numero: c.numero,
          data: c.data,
          dezenas: c.dezenas,
          rateioSena: c.rateioSena,
          ganhadoresSena: c.ganhadoresSena
        });
      }
    }

    const freqTotal = ocorrencias.length;
    const pct = N > 0 ? (freqTotal / N) * 100 : 0;

    let atrasoAtual = N;
    let maiorAtraso = N;
    let intervaloMedio = 0;

    if (ocorrencias.length > 0) {
      const maisRecente = ocorrencias[0].numero;
      atrasoAtual = concursos[0].numero - maisRecente;
      const nums = ocorrencias.map(o => o.numero).sort((a, b) => a - b);
      const intervalos: number[] = [];
      for (let i = 1; i < nums.length; i++) {
        intervalos.push(nums[i] - nums[i - 1]);
      }
      if (intervalos.length > 0) {
        intervaloMedio = intervalos.reduce((a, b) => a + b, 0) / intervalos.length;
        maiorAtraso = Math.max(...intervalos, atrasoAtual);
      } else {
        maiorAtraso = atrasoAtual;
      }
    }

    return {
      dezenas: ordenadas,
      tipo,
      frequenciaTotal: freqTotal,
      probabilidadeTeorica: probTeorica,
      probabilidadeFormatada: probFormatada,
      percentualObservado: parseFloat(pct.toFixed(3)),
      concursos: ocorrencias,
      atrasoAtual,
      maiorAtrasoHistorico: maiorAtraso,
      intervaloMedio: parseFloat(intervaloMedio.toFixed(1))
    };
  }

  /**
   * Análise da distribuição de somas calibrada dinamicamente para os parâmetros da loteria ativa
   */
  public static calcularEstatisticasSoma(
    concursos: Concurso[],
    totalNumeros = 60,
    dezenasSorteadas = 6
  ): {
    media: number;
    mediana: number;
    desvioPadrao: number;
    minima: number;
    maxima: number;
    amplitudeMedia: number;
    teoricaMedia: number;
    teoricaDesvioPadrao: number;
    histograma: {
      faixa: string;
      min: number;
      max: number;
      contagem: number;
      percentual: number;
      teoricoNormalPct: number;
    }[];
  } {
    const paramsTeoricos = calcularParametrosTeoricosSoma(totalNumeros, dezenasSorteadas);
    const { media: mediaTeorica, desvioPadrao: sigmaTeorico, somaMinima, somaMaxima } = paramsTeoricos;

    if (concursos.length === 0) {
      return {
        media: 0,
        mediana: 0,
        desvioPadrao: 0,
        minima: 0,
        maxima: 0,
        amplitudeMedia: 0,
        teoricaMedia: mediaTeorica,
        teoricaDesvioPadrao: sigmaTeorico,
        histograma: []
      };
    }

    const somas = concursos.map(c => c.soma).sort((a, b) => a - b);
    const amplitudes = concursos.map(c => c.amplitude);
    const N = somas.length;

    const somaTotal = somas.reduce((a, b) => a + b, 0);
    const media = somaTotal / N;
    const mediana = N % 2 === 0 ? (somas[N / 2 - 1] + somas[N / 2]) / 2 : somas[Math.floor(N / 2)];
    const minima = somas[0];
    const maxima = somas[N - 1];
    const amplitudeMedia = amplitudes.reduce((a, b) => a + b, 0) / N;

    const variancia = somas.reduce((acc, s) => acc + Math.pow(s - media, 2), 0) / N;
    const desvioPadrao = Math.sqrt(variancia);

    // Bins dinâmicos centrados na distribuição Gaussiana da modalidade
    const sigma = Math.max(5, Math.round(sigmaTeorico));
    const centro = Math.round(mediaTeorica);

    const c1 = Math.round(centro - 1.5 * sigma);
    const c2 = Math.round(centro - 0.5 * sigma);
    const c3 = Math.round(centro + 0.5 * sigma);
    const c4 = Math.round(centro + 1.5 * sigma);

    const faixasConfig = [
      { faixa: `< ${c1}`, min: somaMinima, max: c1 - 1 },
      { faixa: `${c1} - ${c2 - 1}`, min: c1, max: c2 - 1 },
      { faixa: `${c2} - ${centro}`, min: c2, max: centro },
      { faixa: `${centro + 1} - ${c3}`, min: centro + 1, max: c3 },
      { faixa: `${c3 + 1} - ${c4}`, min: c3 + 1, max: c4 },
      { faixa: `> ${c4}`, min: c4 + 1, max: somaMaxima }
    ];

    const histograma = faixasConfig.map(fc => {
      const contagem = somas.filter(s => s >= fc.min && s <= fc.max).length;
      const pct = (contagem / N) * 100;

      const zMin = (fc.min - mediaTeorica) / sigmaTeorico;
      const zMax = (fc.max - mediaTeorica) / sigmaTeorico;
      const teoricoNormalPct = Math.max(0, (MathEngine.normalCDF(zMax) - MathEngine.normalCDF(zMin)) * 100);

      return {
        faixa: fc.faixa,
        min: fc.min,
        max: fc.max,
        contagem,
        percentual: parseFloat(pct.toFixed(2)),
        teoricoNormalPct: parseFloat(teoricoNormalPct.toFixed(2))
      };
    });

    return {
      media: parseFloat(media.toFixed(1)),
      mediana,
      desvioPadrao: parseFloat(desvioPadrao.toFixed(1)),
      minima,
      maxima,
      amplitudeMedia: parseFloat(amplitudeMedia.toFixed(1)),
      teoricaMedia: mediaTeorica,
      teoricaDesvioPadrao: sigmaTeorico,
      histograma
    };
  }

  /**
   * Estatísticas de paridade observada vs teórica hipergeométrica para qualquer loteria
   * Suporta modalidades com qualquer quantidade de dezenas (Lotofácil 15, Lotomania 20, Quina 5, Dia de Sorte/Timemania 7)
   * e seleção de sorteios para a Dupla Sena (1º Sorteio, 2º Sorteio, Ambos Combinados com 12 dezenas ou Sorteios Unificados).
   */
  public static calcularEstatisticasParidade(
    concursos: Concurso[],
    totalNumeros = 60,
    dezenasSorteadas = 6,
    modoDuplaSena?: '1_sorteio' | '2_sorteio' | 'ambos_combinados' | 'unificados'
  ): {
    pares: number;
    rotulo: string;
    contagem: number;
    percentualObservado: number;
    percentualTeorico: number;
    desvio: number;
  }[] {
    const N = concursos.length;

    // Caso Dupla Sena: Ambos os Sorteios Combinados (12 dezenas sorteadas no concurso completo)
    if (modoDuplaSena === 'ambos_combinados') {
      const dezenasEfetivas = 12;
      const contagens = new Array(dezenasEfetivas + 1).fill(0);
      const probCombinada = calcularProbabilidadeTeoricaDuplaSenaCombinada();

      for (const c of concursos) {
        const d1 = c.dezenas || [];
        const d2 = c.segundoSorteio && c.segundoSorteio.length > 0 ? c.segundoSorteio : c.dezenas || [];
        const p1 = d1.filter(n => n % 2 === 0).length;
        const p2 = d2.filter(n => n % 2 === 0).length;
        const totalPares = p1 + p2;
        if (totalPares >= 0 && totalPares <= dezenasEfetivas) {
          contagens[totalPares]++;
        }
      }

      const resultado: {
        pares: number;
        rotulo: string;
        contagem: number;
        percentualObservado: number;
        percentualTeorico: number;
        desvio: number;
      }[] = [];

      for (let p = 0; p <= dezenasEfetivas; p++) {
        const impares = dezenasEfetivas - p;
        const teoInfo = probCombinada[p];
        const pctTeorico = teoInfo ? teoInfo.percentual : 0;
        const contagem = contagens[p] || 0;
        const pctObs = N > 0 ? (contagem / N) * 100 : 0;
        const desvio = pctObs - pctTeorico;

        resultado.push({
          pares: p,
          rotulo: `${p}P / ${impares}I`,
          contagem,
          percentualObservado: parseFloat(pctObs.toFixed(2)),
          percentualTeorico: parseFloat(pctTeorico.toFixed(2)),
          desvio: parseFloat(desvio.toFixed(2))
        });
      }

      return resultado;
    }

    // Caso Dupla Sena: Sorteios Unificados (Amostra dobrada 2N de sorteios independentes de 6 dezenas)
    if (modoDuplaSena === 'unificados') {
      const contagens = new Array(dezenasSorteadas + 1).fill(0);
      let totalSorteiosAvaliados = 0;

      for (const c of concursos) {
        // Sorteio 1
        const d1 = c.dezenas || [];
        const p1 = d1.filter(n => n % 2 === 0).length;
        if (p1 >= 0 && p1 <= dezenasSorteadas) {
          contagens[p1]++;
          totalSorteiosAvaliados++;
        }

        // Sorteio 2
        if (c.segundoSorteio && c.segundoSorteio.length > 0) {
          const p2 = c.segundoSorteio.filter(n => n % 2 === 0).length;
          if (p2 >= 0 && p2 <= dezenasSorteadas) {
            contagens[p2]++;
            totalSorteiosAvaliados++;
          }
        }
      }

      const paresTotal = Math.floor(totalNumeros / 2);
      const imparesTotal = Math.ceil(totalNumeros / 2);
      const totalComb = MathEngine.combinacao(totalNumeros, dezenasSorteadas) || 1;

      const resultado: {
        pares: number;
        rotulo: string;
        contagem: number;
        percentualObservado: number;
        percentualTeorico: number;
        desvio: number;
      }[] = [];

      for (let p = 0; p <= dezenasSorteadas; p++) {
        const impares = dezenasSorteadas - p;
        const fav = MathEngine.combinacao(paresTotal, p) * MathEngine.combinacao(imparesTotal, impares);
        const probTeorica = fav / totalComb;
        const pctTeorico = probTeorica * 100;
        const contagem = contagens[p] || 0;
        const pctObs = totalSorteiosAvaliados > 0 ? (contagem / totalSorteiosAvaliados) * 100 : 0;
        const desvio = pctObs - pctTeorico;

        resultado.push({
          pares: p,
          rotulo: `${p}P / ${impares}I`,
          contagem,
          percentualObservado: parseFloat(pctObs.toFixed(2)),
          percentualTeorico: parseFloat(pctTeorico.toFixed(2)),
          desvio: parseFloat(desvio.toFixed(2))
        });
      }

      return resultado;
    }

    // Modalidade Padrão ou Sorteio Específico (1º Sorteio ou 2º Sorteio)
    const contagens = new Array(dezenasSorteadas + 1).fill(0);

    for (const c of concursos) {
      let dezenasAlvo = c.dezenas;
      if (modoDuplaSena === '2_sorteio' && c.segundoSorteio && c.segundoSorteio.length > 0) {
        dezenasAlvo = c.segundoSorteio;
      }
      const qtdPares = dezenasAlvo ? dezenasAlvo.filter(n => n % 2 === 0).length : 0;
      if (qtdPares >= 0 && qtdPares <= dezenasSorteadas) {
        contagens[qtdPares]++;
      }
    }

    const paresTotal = Math.floor(totalNumeros / 2);
    const imparesTotal = Math.ceil(totalNumeros / 2);
    const totalComb = MathEngine.combinacao(totalNumeros, dezenasSorteadas) || 1;

    const resultado: {
      pares: number;
      rotulo: string;
      contagem: number;
      percentualObservado: number;
      percentualTeorico: number;
      desvio: number;
    }[] = [];

    for (let p = 0; p <= dezenasSorteadas; p++) {
      const impares = dezenasSorteadas - p;
      const fav = MathEngine.combinacao(paresTotal, p) * MathEngine.combinacao(imparesTotal, impares);
      const probTeorica = fav / totalComb;
      const pctTeorico = probTeorica * 100;
      const contagem = contagens[p] || 0;
      const pctObs = N > 0 ? (contagem / N) * 100 : 0;
      const desvio = pctObs - pctTeorico;

      resultado.push({
        pares: p,
        rotulo: `${p}P / ${impares}I`,
        contagem,
        percentualObservado: parseFloat(pctObs.toFixed(2)),
        percentualTeorico: parseFloat(pctTeorico.toFixed(2)),
        desvio: parseFloat(desvio.toFixed(2))
      });
    }

    return resultado;
  }

  /**
   * Repetição de dezenas entre concursos consecutivos calibrada para qualquer loteria
   */
  public static calcularRepeticaoEntreConcursos(
    concursos: Concurso[],
    totalNumeros = 60,
    dezenasSorteadas = 6
  ): {
    repeticoes: number;
    ocorrencias: number;
    percentualObservado: number;
    percentualTeorico: number;
  }[] {
    const cronologicos = [...concursos].sort((a, b) => a.numero - b.numero);
    if (cronologicos.length < 2) return [];

    const contagens: Record<number, number> = {};
    let totalPares = 0;

    for (let i = 1; i < cronologicos.length; i++) {
      const ant = cronologicos[i - 1].dezenas;
      const atual = cronologicos[i].dezenas;
      let comuns = 0;
      for (const d of atual) {
        if (ant.includes(d)) comuns++;
      }
      contagens[comuns] = (contagens[comuns] || 0) + 1;
      totalPares++;
    }

    const totalComb = MathEngine.combinacao(totalNumeros, dezenasSorteadas) || 1;
    const minK = Math.max(0, 2 * dezenasSorteadas - totalNumeros);
    const maxK = dezenasSorteadas;

    const itens: {
      repeticoes: number;
      ocorrencias: number;
      percentualObservado: number;
      percentualTeorico: number;
    }[] = [];

    for (let k = minK; k <= maxK; k++) {
      const fav = MathEngine.combinacao(dezenasSorteadas, k) * MathEngine.combinacao(totalNumeros - dezenasSorteadas, dezenasSorteadas - k);
      const prob = (fav / totalComb) * 100;
      const oc = contagens[k] || 0;
      const pctObs = totalPares > 0 ? (oc / totalPares) * 100 : 0;

      // Inclui se houver probabilidade mínima teórica (> 0.005%) ou ocorrência real
      if (prob >= 0.005 || oc > 0) {
        itens.push({
          repeticoes: k,
          ocorrencias: oc,
          percentualObservado: parseFloat(pctObs.toFixed(2)),
          percentualTeorico: parseFloat(prob.toFixed(2))
        });
      }
    }

    return itens;
  }

  /**
   * Teste t de Welch para comparação condicional de 2 subgrupos (ex: Acumulados vs Premiados)
   */
  public static testeComparacaoCondicional(
    grupoA: Concurso[],
    grupoB: Concurso[],
    metrica: 'soma' | 'pares' | 'primos' | 'amplitude'
  ): {
    mediaA: number;
    mediaB: number;
    tScore: number;
    pValue: number;
    diferencaSignificativa: boolean;
    interpretacao: string;
  } {
    const valA = grupoA.map(c => c[metrica]);
    const valB = grupoB.map(c => c[metrica]);
    const nA = valA.length;
    const nB = valB.length;

    if (nA < 5 || nB < 5) {
      return {
        mediaA: 0,
        mediaB: 0,
        tScore: 0,
        pValue: 1.0,
        diferencaSignificativa: false,
        interpretacao: 'Amostras muito pequenas para teste de hipótese bicaudal.'
      };
    }

    const mediaA = valA.reduce((a, b) => a + b, 0) / nA;
    const mediaB = valB.reduce((a, b) => a + b, 0) / nB;

    const varA = valA.reduce((acc, v) => acc + Math.pow(v - mediaA, 2), 0) / (nA - 1);
    const varB = valB.reduce((acc, v) => acc + Math.pow(v - mediaB, 2), 0) / (nB - 1);

    const se = Math.sqrt(varA / nA + varB / nB);
    const tScore = se > 0 ? (mediaA - mediaB) / se : 0;

    const pValue = 2 * (1 - MathEngine.normalCDF(Math.abs(tScore)));
    const diferencaSignificativa = pValue < 0.05;

    const interpretacao = diferencaSignificativa
      ? `A diferença entre as médias (${mediaA.toFixed(1)} vs ${mediaB.toFixed(1)}) atingiu significância estatística neste recorte (p = ${pValue.toFixed(4)} < 0.05).`
      : `Não há diferença estatisticamente significativa entre os subgrupos (p = ${pValue.toFixed(4)} ≥ 0.05). O comportamento é consistente com flutuação amostral aleatória.`;

    return {
      mediaA: parseFloat(mediaA.toFixed(2)),
      mediaB: parseFloat(mediaB.toFixed(2)),
      tScore: parseFloat(tScore.toFixed(3)),
      pValue: parseFloat(pValue.toFixed(4)),
      diferencaSignificativa,
      interpretacao
    };
  }
}
