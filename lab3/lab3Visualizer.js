import { COLORS } from "../lab1/constants.js";
import { astToString, cleanFloat } from "../lab2/optimizer.js";
import {
  extractParallelLayers,
  evaluateTree,
  countOperations,
} from "../lab2/parallelTree.js";

function stripAnsi(str) {
  return str.replace(/\x1b\[[0-9;]*m/g, "");
}

function padCell(str, width) {
  const len = stripAnsi(str).length;
  return str + " ".repeat(Math.max(0, width - len));
}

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

export function printCommutativeReport({
  title,
  originalExpr,
  lab2AST,
  lab3AST,
  changesLog,
  equivalentForms,
  showAsciiTree = true,
}) {
  const lab2Layers = extractParallelLayers(lab2AST);
  const lab3Layers = extractParallelLayers(lab3AST);

  const lab2H = lab2Layers.length;
  const lab3H = lab3Layers.length;
  const deltaH = lab2H - lab3H;

  const lab2W = lab2Layers.reduce((m, l) => Math.max(m, l.length), 0);
  const lab3W = lab3Layers.reduce((m, l) => Math.max(m, l.length), 0);

  const lab2Stats = countOperations(lab2AST);
  const lab3Stats = countOperations(lab3AST);

  const valBefore = evaluateTree(lab2AST);
  const valAfter = evaluateTree(lab3AST);

  console.log(`\n${COLORS.CYAN}${COLORS.BOLD}========================================================================${COLORS.RESET}`);
  if (title) {
    console.log(`${COLORS.CYAN}${COLORS.BOLD} ${title}${COLORS.RESET}`);
  }
  console.log(`${COLORS.BOLD}Вхідний вираз:       ${COLORS.RESET}${originalExpr}`);
  console.log(`${COLORS.BOLD}Форма ЛР №2:         ${COLORS.YELLOW}${astToString(lab2AST)}${COLORS.RESET}`);
  console.log(`${COLORS.BOLD}Форма ЛР №3 (комут.):${COLORS.GREEN} ${astToString(lab3AST)}${COLORS.RESET}`);

  if (valBefore !== null && valAfter !== null) {
    const match = valBefore === valAfter ? `${COLORS.GREEN}✔ збігається${COLORS.RESET}` : `${COLORS.RED}✖ розбіжність${COLORS.RESET}`;
    console.log(`${COLORS.BOLD}Перевірка значення:  ${COLORS.RESET}${valBefore} == ${valAfter} (${match})`);
  }

  const deltaColor = deltaH > 0 ? COLORS.GREEN : COLORS.YELLOW;
  console.log(
    `${COLORS.BOLD}Порівняння метрик:   ${COLORS.RESET}` +
    `Висота (ярусів): ${COLORS.YELLOW}${lab2H}${COLORS.RESET} -> ${COLORS.GREEN}${COLORS.BOLD}${lab3H}${COLORS.RESET} ` +
    `(${deltaColor}ΔH = -${deltaH}${COLORS.RESET}) | ` +
    `Макс. ширина: ${lab2W} -> ${COLORS.GREEN}${lab3W}${COLORS.RESET} | ` +
    `'-': ${lab2Stats["-"]} -> ${lab3Stats["-"]}, '/': ${lab2Stats["/"]} -> ${lab3Stats["/"]}`
  );

  const improvedChains = changesLog.filter((c) => c.heightAfter < c.heightBefore);
  if (improvedChains.length > 0) {
    console.log(`\n${COLORS.BOLD}Застосовані комутативні перегрупування (зі зменшенням висоти):${COLORS.RESET}`);
    improvedChains.forEach((c, idx) => {
      console.log(
        `  ${idx + 1}. [${c.kind}] (H: ${c.heightBefore} -> ${COLORS.GREEN}${c.heightAfter}${COLORS.RESET}): ` +
        `${COLORS.YELLOW}${c.before}${COLORS.RESET}  ==>  ${COLORS.GREEN}${c.after}${COLORS.RESET}`
      );
    });
  }

  if (equivalentForms && equivalentForms.length > 0) {
    console.log(`\n${COLORS.BOLD}Множина еквівалентних комутативних форм (${equivalentForms.length} ун.):${COLORS.RESET}`);
    equivalentForms.forEach((f, idx) => {
      const fLayers = extractParallelLayers(f.ast);
      const fW = fLayers.reduce((m, l) => Math.max(m, l.length), 0);
      const mark = f.height === lab3H ? `${COLORS.GREEN}[ОПТ]${COLORS.RESET}` : "     ";
      console.log(`  ${mark} ${idx + 1}. ${f.label} | H=${f.height}, W=${fW}: ${f.expr}`);
    });
  }

  const finalLayers = extractParallelLayers(lab3AST);
  console.log(`\n${COLORS.BOLD}Ярусно-паралельна форма (ЯПФ) оптимального дерева:${COLORS.RESET}`);
  if (finalLayers.length === 0) {
    console.log(`  (Вираз є одиночним операндом: ${astToString(lab3AST)})`);
  } else {
    finalLayers.forEach((layer, index) => {
      const opsStr = layer.map((item) => `${item.id} = (${item.expr})`).join("  |  ");
      console.log(`  ${COLORS.YELLOW}Ярус ${index + 1}${COLORS.RESET} [ширина ${layer.length}]: ${opsStr}`);
    });
  }

  if (showAsciiTree && finalLayers.length > 0) {
    console.log(`\n${COLORS.BOLD}Паралельне дерево після комутативного закону:${COLORS.RESET}`);
    renderAsciiTree(lab3AST);
  }

  return {
    title,
    opCount: lab3Stats.total,
    lab2H,
    lab3H,
    deltaH,
    lab2W,
    lab3W,
    formsCount: equivalentForms ? equivalentForms.length : 1,
  };
}

export function printLab3SummaryTable(results) {
  console.log(`\n${COLORS.BOLD}${COLORS.CYAN}=== ЗВЕДЕНА ТАБЛИЦЯ РЕЗУЛЬТАТІВ ЛР № 3 (КОМУТАТИВНИЙ ЗАКОН) ===${COLORS.RESET}`);

  const cols = [
    { label: "Тест", width: 26 },
    { label: "Опер.", width: 5 },
    { label: "H (ЛР2)", width: 7 },
    { label: "H (ЛР3)", width: 7 },
    { label: "ΔH", width: 5 },
    { label: "W (ЛР2->3)", width: 10 },
    { label: "Форм", width: 5 },
  ];

  const border = "+" + cols.map((c) => "-".repeat(c.width + 2)).join("+") + "+";
  console.log(border);
  console.log("| " + cols.map((c) => padCell(`${COLORS.BOLD}${c.label}${COLORS.RESET}`, c.width)).join(" | ") + " |");
  console.log(border);

  for (const r of results) {
    const shortTitle = r.title.length > 26 ? r.title.slice(0, 23) + "..." : r.title;
    const deltaText = r.deltaH > 0 ? `${COLORS.GREEN}-${r.deltaH}${COLORS.RESET}` : "0";
    const row = [
      padCell(shortTitle, cols[0].width),
      padCell(String(r.opCount), cols[1].width),
      padCell(String(r.lab2H), cols[2].width),
      padCell(`${COLORS.GREEN}${r.lab3H}${COLORS.RESET}`, cols[3].width),
      padCell(deltaText, cols[4].width),
      padCell(`${r.lab2W} -> ${r.lab3W}`, cols[5].width),
      padCell(String(r.formsCount), cols[6].width),
    ];
    console.log(`| ${row.join(" | ")} |`);
  }
  console.log(border);
}
