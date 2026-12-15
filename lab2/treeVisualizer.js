import { COLORS } from "../lab1/constants.js";
import { astToString, cleanFloat } from "./optimizer.js";
import { extractParallelLayers, evaluateTree, countOperations, getTreeHeight } from "./parallelTree.js";

function renderAsciiTree(node, prefix = "", isLast = true, isRoot = true) {
  const connector = isRoot ? "" : isLast ? "└── " : "├── ";
  let label = "";

  if (node.type === "NUMBER") {
    label = `${COLORS.GREEN}${cleanFloat(node.value)}${COLORS.RESET}`;
  } else if (node.type === "VAR") {
    label = `${COLORS.CYAN}${node.name}${COLORS.RESET}`;
  } else if (node.type === "UNARY") {
    label = `${COLORS.YELLOW}[${node.opId} | ярус ${node.level}] унарний '${node.op}'${COLORS.RESET}`;
  } else if (node.type === "BINARY") {
    label = `${COLORS.YELLOW}${COLORS.BOLD}[${node.opId} | ярус ${node.level}] '${node.op}'${COLORS.RESET}`;
  } else if (node.type === "FUNC") {
    label = `${COLORS.YELLOW}[${node.opId} | ярус ${node.level}] ${node.name}()${COLORS.RESET}`;
  }

  console.log(`${prefix}${connector}${label}`);

  const nextPrefix = isRoot ? "" : prefix + (isLast ? "    " : "│   ");

  if (node.type === "UNARY") {
    renderAsciiTree(node.operand, nextPrefix, true, false);
  } else if (node.type === "BINARY") {
    renderAsciiTree(node.left, nextPrefix, false, false);
    renderAsciiTree(node.right, nextPrefix, true, false);
  } else if (node.type === "FUNC") {
    node.args.forEach((arg, idx) => {
      renderAsciiTree(arg, nextPrefix, idx === node.args.length - 1, false);
    });
  }
}

export function printParallelTreeReport({ title, originalExpr, initialAST, parallelAST, divZeroErrors }) {
  console.log(`\n${COLORS.CYAN}${COLORS.BOLD}============================================================${COLORS.RESET}`);
  if (title) {
    console.log(`${COLORS.CYAN}${COLORS.BOLD} ${title}${COLORS.RESET}`);
  }
  console.log(`${COLORS.BOLD}Вхідний вираз:       ${COLORS.RESET}${originalExpr}`);

  if (divZeroErrors.length > 0) {
    console.log(`${COLORS.RED}${COLORS.BOLD}✖ Виявлено недопустимі операції (ділення на 0):${COLORS.RESET}`);
    divZeroErrors.forEach((err, idx) => {
      console.log(`  ${COLORS.RED}${idx + 1}. ${err.message}${COLORS.RESET}`);
    });
    return;
  }

  const layers = extractParallelLayers(parallelAST);
  const initialHeight = getTreeHeight(initialAST);
  const parallelHeight = layers.length;
  const maxWidth = layers.reduce((max, layer) => Math.max(max, layer.length), 0);
  const initialStats = countOperations(initialAST);
  const parallelStats = countOperations(parallelAST);
  const numericResult = evaluateTree(parallelAST);

  console.log(`${COLORS.BOLD}Паралельна форма:    ${COLORS.GREEN}${astToString(parallelAST)}${COLORS.RESET}`);
  if (numericResult !== null) {
    console.log(`${COLORS.BOLD}Обчислене значення:  ${COLORS.GREEN}= ${numericResult}${COLORS.RESET}`);
  }

  console.log(
    `${COLORS.BOLD}Метрики дерева:      ${COLORS.RESET}` +
    `Висота: ${COLORS.YELLOW}${initialHeight} -> ${COLORS.GREEN}${parallelHeight}${COLORS.RESET} | ` +
    `Макс. ширина: ${COLORS.GREEN}${maxWidth}${COLORS.RESET} | ` +
    `Операцій '-': ${initialStats["-"]} -> ${parallelStats["-"]}, '/': ${initialStats["/"]} -> ${parallelStats["/"]}`
  );

  console.log(`\n${COLORS.BOLD}Ярусно-паралельна форма (ЯПФ):${COLORS.RESET}`);
  if (layers.length === 0) {
    console.log(`  (Вираз спростився до одного операнда: ${astToString(parallelAST)})`);
  } else {
    layers.forEach((layer, index) => {
      const opsStr = layer.map((item) => `${item.id} = (${item.expr})`).join("  |  ");
      console.log(`  ${COLORS.YELLOW}Ярус ${index + 1}${COLORS.RESET} [ширина ${layer.length}]: ${opsStr}`);
    });
  }

  console.log(`\n${COLORS.BOLD}Паралельне дерево розбору:${COLORS.RESET}`);
  renderAsciiTree(parallelAST);
}