import readline from "readline";
import { COLORS } from "../lab1/constants.js";
import { tokenize } from "../lab1/tokenize.js";
import { analyzeSyntaxFSM } from "../lab1/parser.js";
import { printAnalysisReport } from "../lab1/reporter.js";
import { buildInitialAST } from "../lab2/astBuilder.js";
import { detectDivisionByZero, simplifyAST, hasVariablesOrFuncs } from "../lab2/optimizer.js";
import { buildParallelTree } from "../lab2/parallelTree.js";
import { MATRIX_CONFIG } from "./config.js";
import { simulateMatrixSystem } from "./matrixSimulator.js";
import { printSimulationReport, printSummaryTable } from "./simVisualizer.js";


export function runExpressionSimulation(expr, title = "", config = MATRIX_CONFIG) {
  const { tokens, lexicalErrors } = tokenize(expr);
  const syntaxErrors = analyzeSyntaxFSM(tokens, expr.length);

  if (lexicalErrors.length > 0 || syntaxErrors.length > 0) {
    console.log(`\n${COLORS.RED}${COLORS.BOLD}Вираз містить помилки ЛР №1 — моделювання скасовано:${COLORS.RESET}`);
    printAnalysisReport(expr, title);
    return null;
  }


  const initialAST = buildInitialAST(tokens);
  const divZeroErrors = detectDivisionByZero(initialAST);

  if (divZeroErrors.length > 0) {
    console.log(`\n${COLORS.RED}${COLORS.BOLD}Вираз містить ділення на нуль (${title}):${COLORS.RESET}`);
    divZeroErrors.forEach((err, i) => console.log(`  ${COLORS.RED}${i + 1}. ${err.message}${COLORS.RESET}`));
    return null;
  }

  const foldConstants = hasVariablesOrFuncs(initialAST);
  const simplifiedAST = simplifyAST(initialAST, { foldConstants });
  const parallelAST = buildParallelTree(simplifiedAST);

  const simResult = simulateMatrixSystem(parallelAST, config);

  printSimulationReport({
    title,
    originalExpr: expr,
    parallelAST,
    simResult,
  });

  return { title, expr, metrics: simResult.metrics };
}

function printSystemConfig(config) {
  const opStr = Object.entries(config.opTimes)
    .map(([op, t]) => `${op}: ${t}`)
    .join(", ");

  console.log(`${COLORS.BOLD}ЛАБОРАТОРНА РОБОТА № 5: МОДЕЛЮВАННЯ МАТРИЧНОЇ ПКС${COLORS.RESET}`);
  console.log(
    `${COLORS.YELLOW}Параметри системи:${COLORS.RESET} тип = Матрична (ОКМД/SIMD), ` +
    `топологія = кільце, кількість ПЕ = ${config.peCount}, пересилка = ${config.transferTime} такт`
  );
  console.log(`${COLORS.YELLOW}Тривалість операцій (такти):${COLORS.RESET} ${opStr}`);
}

function runLab5Tests() {
  printSystemConfig(MATRIX_CONFIG);

  const tests = [
    { title: "Приклад із методички ЛР2", expr: "a+b*c + k - x - d - e - f/g/h/q" },
    { title: "M1: Паралельне додавання", expr: "a+b+c+d+e+f+g+h" },
    { title: "M2: Розпаралелювання '-'", expr: "a-b-c-d-e-f-g-h" },
    { title: "M3: Розпаралелювання '/'", expr: "a/b/c/d/e/f/g/h" },
    { title: "M4: Пріоритетність", expr: "a*(b-4) - 2*b*c - c*d - a*c*d/e/f/g - g-h-i-j" },
    { title: "P2: Розкриття дужок '-'", expr: "a-((b-c-d)-(e-f)-g)-h" },
    { title: "SIMD-тест (однорідні * і +)", expr: "a*b + c*d + e*f + g*h + i*j + k*l" },
  ];

  const summary = [];
  for (const t of tests) {
    const res = runExpressionSimulation(t.expr, t.title, MATRIX_CONFIG);
    if (res) summary.push(res);
  }

  printSummaryTable(summary, MATRIX_CONFIG);
}

function startInteractiveCLI() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  console.log(`\n${COLORS.CYAN}------------------------------------------------------------------------${COLORS.RESET}`);
  console.log(`${COLORS.BOLD}Інтерактивний режим ЛР №5: введіть вираз (або 'exit' для виходу)${COLORS.RESET}`);

  const promptUser = () => {
    rl.question(`\n${COLORS.GREEN}Введіть вираз > ${COLORS.RESET}`, (input) => {
      if (input.trim().toLowerCase() === "exit") {
        console.log("Роботу завершено.");
        rl.close();
        return;
      }
      runExpressionSimulation(input, "Користувацький вираз", MATRIX_CONFIG);
      promptUser();
    });
  };

  promptUser();
}

runLab5Tests();
startInteractiveCLI();