import { COLORS } from "../lab1/constants.js";
import { astToString } from "../lab2/optimizer.js";
import { evaluateTree } from "../lab2/parallelTree.js";

const DIM = "\x1b[2m";

function stripAnsi(str) {
  return str.replace(/\x1b\[[0-9;]*m/g, "");
}

function padCell(str, width) {
  const len = stripAnsi(str).length;
  return str + " ".repeat(Math.max(0, width - len));
}

export function printSimulationReport({ title, originalExpr, parallelAST, simResult }) {
  const { config, timeline, metrics } = simResult;
  const p = config.peCount;
  const numericVal = evaluateTree(parallelAST);

  console.log(`\n${COLORS.CYAN}${COLORS.BOLD}========================================================================${COLORS.RESET}`);
  if (title) {
    console.log(`${COLORS.CYAN}${COLORS.BOLD} ${title}${COLORS.RESET}`);
  }
  console.log(`${COLORS.BOLD}Вхідний вираз:    ${COLORS.RESET}${originalExpr}`);
  console.log(`${COLORS.BOLD}Паралельна форма: ${COLORS.GREEN}${astToString(parallelAST)}${COLORS.RESET}`);
  if (numericVal !== null) {
    console.log(`${COLORS.BOLD}Значення виразу:  ${COLORS.GREEN}= ${numericVal}${COLORS.RESET}`);
  }

  if (metrics.opCount === 0) {
    console.log(`${COLORS.YELLOW}Вираз спростився до одного операнда — обчислювальні такти не потрібні.${COLORS.RESET}`);
    return;
  }

  const tickColW = 6;
  const cuColW = Math.max(14, ...timeline.map((r) => r.cuCommand.length + 2));
  const peColWidths = Array.from({ length: p }, (_, peIdx) => {
    const maxLen = Math.max(
      `ПЕ${peIdx}`.length,
      ...timeline.map((r) => r.peCells[peIdx].length)
    );
    return maxLen + 2;
  });

  const makeBorder = (char = "-") => {
    const parts = [
      char.repeat(tickColW + 2),
      char.repeat(cuColW + 2),
      ...peColWidths.map((w) => char.repeat(w + 2)),
    ];
    return "+" + parts.join("+") + "+";
  };

  console.log(`\n${COLORS.BOLD}Потактова діаграма виконання (Матрична ПКС, кільце, p = ${p}):${COLORS.RESET}`);
  const border = makeBorder("-");
  console.log(border);

  const headerCells = [
    padCell(`${COLORS.BOLD}Такт${COLORS.RESET}`, tickColW),
    padCell(`${COLORS.BOLD}Команда ПУ${COLORS.RESET}`, cuColW),
    ...peColWidths.map((w, idx) => padCell(`${COLORS.BOLD}ПЕ${idx}${COLORS.RESET}`, w)),
  ];
  console.log(`| ${headerCells.join(" | ")} |`);
  console.log(border);

  for (const row of timeline) {
    const tickStr = padCell(String(row.tick), tickColW);
    const cuColor = row.phase === "TRANSFER" ? COLORS.YELLOW : COLORS.CYAN;
    const cuStr = padCell(`${cuColor}${row.cuCommand}${COLORS.RESET}`, cuColW);

    const formattedPEs = row.peCells.map((cell, idx) => {
      if (cell === "простій") {
        return padCell(`${DIM}— (простій)${COLORS.RESET}`, peColWidths[idx]);
      }
      const color = row.phase === "TRANSFER" ? COLORS.YELLOW : COLORS.GREEN;
      return padCell(`${color}${cell}${COLORS.RESET}`, peColWidths[idx]);
    });

    console.log(`| ${tickStr} | ${cuStr} | ${formattedPEs.join(" | ")} |`);
  }
  console.log(border);

  console.log(`\n${COLORS.BOLD}Показники ефективності системи:${COLORS.RESET}`);
  console.log(`  Кількість операцій (N):        ${metrics.opCount}`);
  console.log(`  Послідовний час (T1):          ${COLORS.YELLOW}${metrics.T1} такт(ів)${COLORS.RESET}`);
  console.log(
    `  Паралельний час (T${p}):          ${COLORS.GREEN}${metrics.Tp} такт(ів)${COLORS.RESET}` +
    ` (обчислення: ${metrics.computeTicks}, пересилки по кільцю: ${metrics.transferTicks}, пересилок: ${metrics.totalTransfers})`
  );
  console.log(`  Коефіцієнт прискорення (K${p}):   ${COLORS.CYAN}${COLORS.BOLD}${metrics.speedup.toFixed(3)}${COLORS.RESET}`);
  console.log(
    `  Ефективність системи (E${p}):     ${COLORS.CYAN}${COLORS.BOLD}${metrics.efficiency.toFixed(3)} (${(metrics.efficiency * 100).toFixed(1)}%)${COLORS.RESET}`
  );
  console.log(`  Простій процесорів (включно з пересилками): ${metrics.idlePercent.toFixed(1)}%`);
}

export function printSummaryTable(results, config) {
  const p = config.peCount;
  console.log(`\n${COLORS.BOLD}${COLORS.CYAN}=== ЗВЕДЕНА ТАБЛИЦЯ РЕЗУЛЬТАТІВ (Матрична ПКС, кільце, p = ${p}) ===${COLORS.RESET}`);

  const cols = [
    { label: "Тест", width: 28 },
    { label: "N", width: 4 },
    { label: "T1", width: 5 },
    { label: `T${p}`, width: 5 },
    { label: "Пер.", width: 5 },
    { label: `K${p}`, width: 7 },
    { label: `E${p} (%)`, width: 10 },
  ];

  const border = "+" + cols.map((c) => "-".repeat(c.width + 2)).join("+") + "+";
  console.log(border);
  console.log("| " + cols.map((c) => padCell(`${COLORS.BOLD}${c.label}${COLORS.RESET}`, c.width)).join(" | ") + " |");
  console.log(border);

  for (const r of results) {
    const m = r.metrics;
    const shortTitle = r.title.length > 28 ? r.title.slice(0, 25) + "..." : r.title;
    const row = [
      padCell(shortTitle, cols[0].width),
      padCell(String(m.opCount), cols[1].width),
      padCell(String(m.T1), cols[2].width),
      padCell(String(m.Tp), cols[3].width),
      padCell(String(m.transferTicks), cols[4].width),
      padCell(m.speedup.toFixed(3), cols[5].width),
      padCell(`${(m.efficiency * 100).toFixed(1)}%`, cols[6].width),
    ];
    console.log(`| ${row.join(" | ")} |`);
  }
  console.log(border);
}