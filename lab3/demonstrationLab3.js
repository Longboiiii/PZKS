import readline from "readline";
import { COLORS } from "../lab1/constants.js";
import { tokenize } from "../lab1/tokenize.js";
import { analyzeSyntaxFSM } from "../lab1/parser.js";
import { printAnalysisReport } from "../lab1/reporter.js";
import { buildInitialAST } from "../lab2/astBuilder.js";
import { detectDivisionByZero, simplifyAST, hasVariablesOrFuncs } from "../lab2/optimizer.js";
import { buildParallelTree, extractParallelLayers } from "../lab2/parallelTree.js";
import { exportTreeToSvg } from "../lab2/svgVisualizer.js";
import { buildCommutativeTree, generateCommutativeForms } from "./commutative.js";
import { printCommutativeReport, printLab3SummaryTable } from "./lab3Visualizer.js";

export async function processExpressionLab3(expr, title = "", options = { exportSvg: false, showAsciiTree: true }) {
  const { tokens, lexicalErrors } = tokenize(expr);
  const syntaxErrors = analyzeSyntaxFSM(tokens, expr.length);

  if (lexicalErrors.length > 0 || syntaxErrors.length > 0) {
    console.log(`\n${COLORS.RED}${COLORS.BOLD}Вираз містить помилки ЛР №1 — перетворення скасовано:${COLORS.RESET}`);
    printAnalysisReport(expr, title);
    return null;
  }

  const initialAST = buildInitialAST(tokens);
  const divZeroErrors = detectDivisionByZero(initialAST);

  if (divZeroErrors.length > 0) {
    console.log(`\n${COLORS.RED}${COLORS.BOLD}Вираз містить ділення на нуль (${title}):${COLORS.RESET}`);
    divZeroErrors.forEach((err, idx) => console.log(`  ${COLORS.RED}${idx + 1}. ${err.message}${COLORS.RESET}`));
    return null;
  }

  const foldConstants = hasVariablesOrFuncs(initialAST);
  const simplifiedAST = simplifyAST(initialAST, { foldConstants });

  const lab2AST = buildParallelTree(simplifiedAST);

  const changesLog = [];
  const lab3AST = buildCommutativeTree(simplifiedAST, changesLog);
  const equivalentForms = generateCommutativeForms(simplifiedAST, 6);

  const summaryRow = printCommutativeReport({
    title,
    originalExpr: expr,
    lab2AST,
    lab3AST,
    changesLog,
    equivalentForms,
    showAsciiTree: options.showAsciiTree,
  });

  if (options.exportSvg) {
    extractParallelLayers(lab2AST);
    extractParallelLayers(lab3AST);
    const svgBefore = await exportTreeToSvg(lab2AST, `lab3_${title}_before`, expr);
    const svgAfter = await exportTreeToSvg(lab3AST, `lab3_${title}_after`, expr);
    console.log(`SVG (до):    ${svgBefore}`);
    console.log(`SVG (після): ${svgAfter}`);
  }

  return summaryRow;
}

async function runLab3Tests() {
  console.log(`${COLORS.BOLD}ЛАБОРАТОРНА РОБОТА № 3: КОМУТАТИВНИЙ ЗАКОН (ПЕРЕГРУПУВАННЯ ТЕРМІВ)${COLORS.RESET}`);

  const tests = [
    {
      title: "Приклад із пам'ятки",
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
  ];

  const summary = [];
  for (const t of tests) {
    const row = await processExpressionLab3(t.expr, t.title, {
      exportSvg: false,
      showAsciiTree: true,
    });
    if (row) summary.push(row);
  }

  printLab3SummaryTable(summary);
}

function startInteractiveCLI() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  console.log(`\n${COLORS.CYAN}------------------------------------------------------------------------${COLORS.RESET}`);
  console.log(`${COLORS.BOLD}Інтерактивний режим ЛР №3: введіть вираз (або 'exit' для виходу)${COLORS.RESET}`);

  const promptUser = () => {
    rl.question(`\n${COLORS.GREEN}Введіть вираз > ${COLORS.RESET}`, async (input) => {
      if (input.trim().toLowerCase() === "exit") {
        console.log("Роботу завершено.");
        rl.close();
        return;
      }
      await processExpressionLab3(input, "Користувацький вираз", {
        exportSvg: false,
        showAsciiTree: true,
      });
      promptUser();
    });
  };

  promptUser();
}

await runLab3Tests();
startInteractiveCLI();