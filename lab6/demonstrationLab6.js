import readline from "readline";
import { COLORS } from "../lab1/constants.js";
import { MATRIX_CONFIG } from "../lab5/config.js";
import { printSimulationReport } from "../lab5/simVisualizer.js";
import { prepareExpressionForms } from "./expressionPreparer.js";
import {
  evaluateAllFormsOnMatrix,
  runDirectedArchitectureSearch,
  selectOptimalForms,
} from "./formOptimizer.js";
import {
  printLab6ComparisonTable,
  printLab6OverallSummary,
} from "./lab6Visualizer.js";

/**
 * Повний цикл дослідження одного виразу для ЛР №6:
 * підготовка -> генерація множини форм -> симуляція на матричній ПКС ->
 * направлений пошук -> таблиця результатів -> вибір оптимальної форми.
 */
export function processExpressionLab6(
  expr,
  title = "",
  config = MATRIX_CONFIG,
  options = { showOptimalTimeline: false, directedSearch: true }
) {
  const prepared = prepareExpressionForms(expr, title, 8);
  if (!prepared.ok) {
    return null;
  }

  // Проганяємо всі еквівалентні форми з ЛР №3 через simulateMatrixSystem
  const evaluatedForms = evaluateAllFormsOnMatrix(prepared.forms, config);

  // Дослідження за направленим пошуком графа під архітектуру заданої ПКС
  let searchSummary = null;
  if (options.directedSearch) {
    const searchRes = runDirectedArchitectureSearch(
      prepared.simplifiedAST,
      evaluatedForms,
      config
    );
    evaluatedForms.push(...searchRes.addedForms);
    searchSummary = searchRes.searchSummary;
  }

  // Вибір оптимальної форми за Tp, а при рівності T1 і Tp — за Ep та кількістю пересилок
  const { best, allOptimal } = selectOptimalForms(evaluatedForms);

  printLab6ComparisonTable({
    title,
    originalExpr: prepared.originalExpr,
    simplifiedExpr: prepared.simplifiedExpr,
    config,
    evaluatedForms,
    bestForm: best,
    allOptimalForms: allOptimal,
    searchSummary,
  });

  if (options.showOptimalTimeline && best) {
    printSimulationReport({
      title: `Потактова діаграма оптимальної форми (${best.label})`,
      originalExpr: best.expr,
      parallelAST: best.ast,
      simResult: best.simResult,
    });
  }

  return {
    title,
    expr,
    formsCount: evaluatedForms.length,
    baseForm: evaluatedForms[0],
    bestForm: best,
    allOptimalForms: allOptimal,
  };
}

function runLab6Tests() {
  console.log(
    `${COLORS.BOLD}ЛАБОРАТОРНА РОБОТА № 6: ВИБІР ОПТИМАЛЬНОЇ ПАРАЛЕЛЬНОЇ ФОРМИ АВ ДЛЯ ЗАДАНОЇ ПКС${COLORS.RESET}`
  );

  const tests = [
    {
      title: "Приклад із пам'ятки ЛР3",
      expr: "a + b*c + d",
    },
    {
      title: "K1: Базовий тест",
      expr: "a-b*c+k",
    },
    {
      title: "K2: Довгий лінійний вираз",
      expr: "A - B*c - L*k*2 + D*t/d*y - H + Q*3 - J*(w-1)/r + P",
    },
    {
      title: "K3: Глибоко вкладені дужки",
      expr: "A-B*c-J*(d*t*j-u*t+c*r-1+w-k/q+m*(n-k*s+z*(y+u*p-y/r-5)+x+t/2))/r+P",
    },
    {
      title: "K4: Складені добутки й дужки",
      expr: "a + b*c + d + e*f*g + h*i + j*(k + L + m*(n-p*q+r) - s*t)",
    },
    {
      title: "K5: Функції та вкладені вирази",
      expr: "exp(sin(a+b/2-pi)+a*cos(a*pi+b*pi/3-w+k*t)-5+log(2.72)/T-1)+2048+a+b*c+log(t-1)-2*log(Q)-8*d/dt*exp(t/2+H)-sin(a)/cos(a)",
    },
    {
      title: "M4: Пріоритетність із ЛР2",
      expr: "a*(b-4) - 2*b*c - c*d - a*c*d/e/f/g - g-h-i-j",
    },
    {
      title: "SIMD-тест (однорідні * і +)",
      expr: "a*b + c*d + e*f + g*h + i*j + k*l",
    },
  ];

  const summary = [];
  for (const t of tests) {
    const res = processExpressionLab6(t.expr, t.title, MATRIX_CONFIG, {
      showOptimalTimeline: false,
      directedSearch: true,
    });
    if (res) summary.push(res);
  }

  printLab6OverallSummary(summary, MATRIX_CONFIG);
}

function startInteractiveCLI() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  console.log(
    `\n${COLORS.CYAN}-----------------------------------------------------------------------------------------${COLORS.RESET}`
  );
  console.log(
    `${COLORS.BOLD}Інтерактивний режим ЛР №6: введіть вираз (або 'exit' для виходу)${COLORS.RESET}`
  );

  const promptUser = () => {
    rl.question(`\n${COLORS.GREEN}Введіть вираз > ${COLORS.RESET}`, (input) => {
      if (input.trim().toLowerCase() === "exit") {
        console.log("Роботу завершено.");
        rl.close();
        return;
      }
      processExpressionLab6(input, "Користувацький вираз", MATRIX_CONFIG, {
        showOptimalTimeline: true,
        directedSearch: true,
      });
      promptUser();
    });
  };

  promptUser();
}

runLab6Tests();
startInteractiveCLI();