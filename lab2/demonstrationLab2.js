import readline from "readline";
import { COLORS } from "../lab1/constants.js";
import { tokenize } from "../lab1/tokenize.js";
import { analyzeSyntaxFSM } from "../lab1/parser.js";
import { printAnalysisReport } from "../lab1/reporter.js";
import { buildInitialAST } from "./astBuilder.js";
import { detectDivisionByZero, simplifyAST, hasVariablesOrFuncs } from "./optimizer.js";
import { buildParallelTree } from "./parallelTree.js";
import { printParallelTreeReport } from "./treeVisualizer.js";
import { exportTreeToSvg } from "./svgVisualizer.js";


export async function processExpressionLab2(expr, title = "") {
  const { tokens, lexicalErrors } = tokenize(expr);
  const syntaxErrors = analyzeSyntaxFSM(tokens, expr.length);

  if (lexicalErrors.length > 0 || syntaxErrors.length > 0) {
    console.log(`\n${COLORS.RED}${COLORS.BOLD}Вираз містить помилки ЛР №1 — побудову дерева скасовано:${COLORS.RESET}`);
    printAnalysisReport(expr, title);
    return;
  }

  const initialAST = buildInitialAST(tokens);

  const divZeroErrors = detectDivisionByZero(initialAST);
  if (divZeroErrors.length > 0) {
    printParallelTreeReport({
      title,
      originalExpr: expr,
      initialAST,
      parallelAST: null,
      divZeroErrors,
    });

    return;
  }

  const foldConstants = hasVariablesOrFuncs(initialAST);
  const simplifiedAST = simplifyAST(initialAST, { foldConstants });

  const parallelAST = buildParallelTree(simplifiedAST);

  printParallelTreeReport({
    title,
    originalExpr: expr,
    initialAST,
    parallelAST,
    divZeroErrors: [],
  });

  const svgPath = await exportTreeToSvg(parallelAST, title || "custom_expr", expr);
  console.log(`Графічне дерево збережено: ${svgPath}`);
}

function runLab2Tests() {
  console.log(`${COLORS.BOLD}ЛАБОРАТОРНА РОБОТА № 2: ПАРАЛЕЛЬНЕ ДЕРЕВО РОЗБОРУ${COLORS.RESET}`);

  const tests = [
    { title: "Приклад із методички", expr: "a+b*c + k - x - d - e - f/g/h/q" },

    { title: "M1: Паралельність додавання", expr: "a+b+c+d+e+f+g+h" },
    { title: "M2: Розпаралелювання віднімання", expr: "a-b-c-d-e-f-g-h" },
    { title: "M3: Розпаралелювання ділення", expr: "a/b/c/d/e/f/g/h" },
    { title: "M4: Пріоритетність операцій", expr: "a*(b-4) - 2*b*c - c*d - a*c*d/e/f/g - g-h-i-j" },

    { title: "P1: Розкриття дужок з плюсом", expr: "a+(b+c+d+(e+f)+g)+h" },
    { title: "P2: Розкриття дужок з мінусом", expr: "a-((b-c-d)-(e-f)-g)-h" },

    { title: "E1: Перевірка ділення (= 0.125)", expr: "5040/8/7/6/5/4/3/2" },
    { title: "E2: Перевірка віднімання (= -35)", expr: "10-9-8-7-6-5-4-3-2-1" },
    { title: "E3: Перевірка дужок (= 39)", expr: "64-(32-16)-8-(4-2-1)" },

    { title: "S1: Спрощення виразу", expr: "-(-i)/1.0 + 0 - 0*k*h + 2 - 4.8/2 + 1*e/2" },
    { title: "S2: Виявлення ділення на 0", expr: "a*2/0 + b/(b+b*0-1*b) - 1/(c*2*4.76*(1-2+1))" },
  ];

  tests.forEach((t) => processExpressionLab2(t.expr, t.title));
}


function startInteractiveCLI() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  console.log(`\n${COLORS.CYAN}------------------------------------------------------------${COLORS.RESET}`);
  console.log(`${COLORS.BOLD}Введіть вираз (або 'exit' для виходу)${COLORS.RESET}`);

  const promptUser = () => {
    rl.question(`\n${COLORS.GREEN}Введіть вираз > ${COLORS.RESET}`, (input) => {
      if (input.trim().toLowerCase() === "exit") {
        console.log("Роботу завершено.");
        rl.close();
        return;
      }
      processExpressionLab2(input, "Користувацький вираз");
      promptUser();
    });
  };

  promptUser();
}

runLab2Tests();
startInteractiveCLI();