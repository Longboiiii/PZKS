import { COLORS } from "../lab1/constants.js";
import { compareFormCandidates } from "./formOptimizer.js";

function stripAnsi(str) {
  return str.replace(/\x1b\[[0-9;]*m/g, "");
}

function padCell(str, width) {
  const len = stripAnsi(str).length;
  return str + " ".repeat(Math.max(0, width - len));
}

export function printLab6ComparisonTable({
  title,
  originalExpr,
  simplifiedExpr,
  config,
  evaluatedForms,
  bestForm,
  allOptimalForms,
  searchSummary = null,
}) {
  const p = config.peCount;

  console.log(
    `\n${COLORS.CYAN}${COLORS.BOLD}=========================================================================================${COLORS.RESET}`
  );
  if (title) {
    console.log(`${COLORS.CYAN}${COLORS.BOLD} ${title}${COLORS.RESET}`);
  }
  console.log(`${COLORS.BOLD}Вхідний вираз:      ${COLORS.RESET}${originalExpr}`);
  console.log(`${COLORS.BOLD}Спрощений вираз:    ${COLORS.YELLOW}${simplifiedExpr}${COLORS.RESET}`);
  console.log(
    `${COLORS.BOLD}Конфігурація ПКС:   ${COLORS.RESET}Матрична (ОКМД/SIMD), топологія = ${config.topology}, ПЕ (p) = ${p}, пересилка = ${config.transferTime} такт`
  );

  const optimalIds = new Set(allOptimalForms.map((f) => f.index));

  const cols = [
    { label: "№", width: 3 },
    { label: "Форма розпаралелювання", width: 34 },
    { label: "N", width: 3 },
    { label: "H", width: 3 },
    { label: "T1", width: 4 },
    { label: `T${p}`, width: 4 },
    { label: "Пер.(т/к)", width: 9 },
    { label: `K${p}`, width: 6 },
    { label: `E${p} (%)`, width: 8 },
    { label: "Статус", width: 8 },
  ];

  const border = "+" + cols.map((c) => "-".repeat(c.width + 2)).join("+") + "+";
  console.log(`\n${COLORS.BOLD}Порівняльна таблиця еквівалентних паралельних форм АВ:${COLORS.RESET}`);
  console.log(border);
  console.log(
    "| " + cols.map((c) => padCell(`${COLORS.BOLD}${c.label}${COLORS.RESET}`, c.width)).join(" | ") + " |"
  );
  console.log(border);

  for (const f of evaluatedForms) {
    const isOpt = optimalIds.has(f.index);
    const shortLabel = f.label.length > 34 ? f.label.slice(0, 31) + "..." : f.label;
    const tpStr = isOpt ? `${COLORS.GREEN}${COLORS.BOLD}${f.Tp}${COLORS.RESET}` : String(f.Tp);
    const epStr = isOpt
      ? `${COLORS.GREEN}${(f.Ep * 100).toFixed(1)}%${COLORS.RESET}`
      : `${(f.Ep * 100).toFixed(1)}%`;
    const statusStr = isOpt ? `${COLORS.GREEN}${COLORS.BOLD}[ОПТ]${COLORS.RESET}` : "";

    const row = [
      padCell(String(f.index), cols[0].width),
      padCell(shortLabel, cols[1].width),
      padCell(String(f.N), cols[2].width),
      padCell(String(f.H), cols[3].width),
      padCell(String(f.T1), cols[4].width),
      padCell(tpStr, cols[5].width),
      padCell(`${f.transferTicks}/${f.totalTransfers}`, cols[6].width),
      padCell(f.Kp.toFixed(3), cols[7].width),
      padCell(epStr, cols[8].width),
      padCell(statusStr, cols[9].width),
    ];
    console.log(`| ${row.join(" | ")} |`);
  }
  console.log(border);

  console.log(`\n${COLORS.BOLD}Аналітичний запис досліджених форм:${COLORS.RESET}`);
  for (const f of evaluatedForms) {
    const mark = optimalIds.has(f.index) ? `${COLORS.GREEN}[ОПТ]${COLORS.RESET}` : "     ";
    console.log(`  ${mark} ${f.index}. ${f.expr}`);
  }

  if (searchSummary && searchSummary.matchedForm) {
    const mf = searchSummary.matchedForm;
    const originText = searchSummary.isNewGuided
      ? `побудовано нову форму №${mf.index}`
      : `збігся з формою №${mf.index} (${mf.label})`;
    console.log(
      `\n${COLORS.CYAN}${COLORS.BOLD}Направлений пошук під архітектуру ПКС:${COLORS.RESET} ` +
        `${originText}, локальних покращень: ${searchSummary.localImprovementsCount}.`
    );
  }

  if (bestForm) {
    console.log(`\n${COLORS.GREEN}${COLORS.BOLD}✔ Оптимальна форма для заданої ПКС:${COLORS.RESET}`);
    console.log(`  Назва:              ${COLORS.BOLD}${bestForm.label}${COLORS.RESET}`);
    console.log(`  Вираз:              ${COLORS.GREEN}${bestForm.expr}${COLORS.RESET}`);
    console.log(
      `  Показники:          N = ${bestForm.N}, H = ${bestForm.H}, T1 = ${bestForm.T1}, ` +
        `T${p} = ${bestForm.Tp} (обчисл.: ${bestForm.computeTicks}, пересилки: ${bestForm.transferTicks} такт. / ${bestForm.totalTransfers} хоп.), ` +
        `K${p} = ${bestForm.Kp.toFixed(3)}, E${p} = ${(bestForm.Ep * 100).toFixed(1)}%`
    );

    if (allOptimalForms.length > 1) {
      const others = allOptimalForms
        .filter((f) => f.index !== bestForm.index)
        .map((f) => `№${f.index} (${f.label})`)
        .join(", ");
      console.log(
        `  ${COLORS.YELLOW}Рівноцінні оптимальні форми (однакові T${p}, T1, E${p} та пересилки):${COLORS.RESET} ${others}`
      );
    }

    const baseForm = evaluatedForms[0];
    if (baseForm && baseForm.index !== bestForm.index && compareFormCandidates(bestForm, baseForm) < 0) {
      const savedTicks = baseForm.Tp - bestForm.Tp;
      const savedTransfers = baseForm.totalTransfers - bestForm.totalTransfers;
      console.log(
        `  ${COLORS.CYAN}Виграш відносно базової форми ЛР №2:${COLORS.RESET} ` +
          `ΔT${p} = -${savedTicks} такт(ів), ΔПересилок = ${savedTransfers >= 0 ? "-" + savedTransfers : "+" + Math.abs(savedTransfers)}`
      );
    }
  }
}

export function printLab6OverallSummary(results, config) {
  const p = config.peCount;
  console.log(
    `\n${COLORS.BOLD}${COLORS.CYAN}=== ЗВЕДЕНА ТАБЛИЦЯ РЕЗУЛЬТАТІВ ЛР № 6 (Матрична ПКС, кільце, p = ${p}) ===${COLORS.RESET}`
  );

  const cols = [
    { label: "Тест", width: 26 },
    { label: "Форм", width: 4 },
    { label: "N", width: 3 },
    { label: "H", width: 3 },
    { label: "T1", width: 4 },
    { label: `T${p}(ЛР2->опт)`, width: 12 },
    { label: "Пер.", width: 4 },
    { label: `K${p}`, width: 6 },
    { label: `E${p} (%)`, width: 8 },
    { label: "Оптимальна форма", width: 26 },
  ];

  const border = "+" + cols.map((c) => "-".repeat(c.width + 2)).join("+") + "+";
  console.log(border);
  console.log(
    "| " + cols.map((c) => padCell(`${COLORS.BOLD}${c.label}${COLORS.RESET}`, c.width)).join(" | ") + " |"
  );
  console.log(border);

  for (const r of results) {
    const b = r.bestForm;
    const base = r.baseForm;
    const shortTitle = r.title.length > 26 ? r.title.slice(0, 23) + "..." : r.title;
    const shortOptLabel = b.label.length > 26 ? b.label.slice(0, 23) + "..." : b.label;
    const tpDiff = base.Tp === b.Tp ? `${b.Tp}` : `${base.Tp} -> ${COLORS.GREEN}${b.Tp}${COLORS.RESET}`;

    const row = [
      padCell(shortTitle, cols[0].width),
      padCell(String(r.formsCount), cols[1].width),
      padCell(String(b.N), cols[2].width),
      padCell(String(b.H), cols[3].width),
      padCell(String(b.T1), cols[4].width),
      padCell(tpDiff, cols[5].width),
      padCell(String(b.totalTransfers), cols[6].width),
      padCell(b.Kp.toFixed(3), cols[7].width),
      padCell(`${COLORS.GREEN}${(b.Ep * 100).toFixed(1)}%${COLORS.RESET}`, cols[8].width),
      padCell(shortOptLabel, cols[9].width),
    ];
    console.log(`| ${row.join(" | ")} |`);
  }
  console.log(border);
}