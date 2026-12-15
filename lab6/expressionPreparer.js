import { COLORS } from "../lab1/constants.js";
import { tokenize } from "../lab1/tokenize.js";
import { analyzeSyntaxFSM } from "../lab1/parser.js";
import { printAnalysisReport } from "../lab1/reporter.js";
import { buildInitialAST } from "../lab2/astBuilder.js";
import {
  detectDivisionByZero,
  simplifyAST,
  hasVariablesOrFuncs,
  astToString,
} from "../lab2/optimizer.js";
import { generateCommutativeForms } from "../lab3/commutative.js";

export function prepareExpressionForms(expr, title = "", maxForms = 8) {
  const { tokens, lexicalErrors } = tokenize(expr);
  const syntaxErrors = analyzeSyntaxFSM(tokens, expr.length);

  if (lexicalErrors.length > 0 || syntaxErrors.length > 0) {
    console.log(
      `\n${COLORS.RED}${COLORS.BOLD}Вираз містить помилки ЛР №1 — моделювання скасовано:${COLORS.RESET}`
    );
    printAnalysisReport(expr, title);
    return { ok: false, reason: "SYNTAX_OR_LEXICAL_ERROR" };
  }

  const initialAST = buildInitialAST(tokens);

  const divZeroErrors = detectDivisionByZero(initialAST);
  if (divZeroErrors.length > 0) {
    console.log(
      `\n${COLORS.RED}${COLORS.BOLD}Вираз містить ділення на нуль (${title}):${COLORS.RESET}`
    );
    divZeroErrors.forEach((err, i) =>
      console.log(`  ${COLORS.RED}${i + 1}. ${err.message}${COLORS.RESET}`)
    );
    return { ok: false, reason: "DIVISION_BY_ZERO" };
  }

  const foldConstants = hasVariablesOrFuncs(initialAST);
  const simplifiedAST = simplifyAST(initialAST, { foldConstants });

  const forms = generateCommutativeForms(simplifiedAST, maxForms);

  return {
    ok: true,
    originalExpr: expr,
    simplifiedExpr: astToString(simplifiedAST),
    initialAST,
    simplifiedAST,
    forms,
  };
}