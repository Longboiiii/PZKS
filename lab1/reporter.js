import { analyzeSyntaxFSM } from "./parser.js";
import { tokenize } from "./tokenize.js";
import { COLORS } from "./constants.js";    

export { printAnalysisReport };

function analyzeExpression(expr) {
  const { tokens, lexicalErrors } = tokenize(expr);
  const syntaxErrors = analyzeSyntaxFSM(tokens, expr.length);
  const allErrors = [...lexicalErrors, ...syntaxErrors].sort(
    (a, b) => a.pos - b.pos,
  );

  return {
    tokens,
    errors: allErrors,
  };
}

function printAnalysisReport(expr, title = "") {
  const { errors } = analyzeExpression(expr);
  const maxLen = expr.length + 1;

  const errorPositions = new Set(errors.map((err) => err.pos));

  let pointLine = "";
  let coloredExpr = "";

  for (let i = 0; i < maxLen; i++) {
    const ch = i < expr.length ? expr[i] : " ";
    if (errorPositions.has(i)) {
      pointLine += `${COLORS.RED}${COLORS.BOLD}^${COLORS.RESET}`;
      coloredExpr += `${COLORS.RED}${COLORS.BOLD}${ch}${COLORS.RESET}`;
    } else {
      pointLine += " ";
      coloredExpr += ch;
    }
  }

  if (title) {
    console.log(
      `\n${COLORS.CYAN}${COLORS.BOLD}=== ${title} ===${COLORS.RESET}`,
    );
  }
  console.log(`${COLORS.YELLOW}expression - ${COLORS.RESET} ${coloredExpr}`);
  console.log(`${COLORS.YELLOW}  pointers - ${COLORS.RESET} ${pointLine}`);

  if (errors.length === 0) {
    console.log(
      `${COLORS.GREEN}Вираз повністю коректний! Помилок не виявлено.${COLORS.RESET}`,
    );
  } else {
    console.log(
      `${COLORS.RED}Знайдено помилок: ${errors.length}${COLORS.RESET}`,
    );
    errors.forEach((err, index) => {
      console.log(`  ${index + 1}. [${err.type}] ${err.message}`);
    });
  }
}