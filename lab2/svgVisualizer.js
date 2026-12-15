import fs from "fs";
import path from "path";
import { instance } from "@viz-js/viz";
import { cleanFloat, astToString } from "./optimizer.js";

let vizInstance = null;

async function getViz() {
  if (!vizInstance) {
    vizInstance = await instance();
  }
  return vizInstance;
}

function astToDot(root, exprLabel = "") {
  const lines = [
    "digraph ParallelTree {",
    '  graph [rankdir=TB, splines=line, nodesep=0.45, ranksep=0.6, fontname="Arial"];',
    '  node  [fontname="Arial", fontsize=12, style="filled"];',
    '  edge  [color="#555555", arrowhead=none];',
  ];

  if (exprLabel) {
    const safeTitle = exprLabel.replace(/"/g, '\\"');
    lines.push(`  labelloc="t";`);
    lines.push(`  label="${safeTitle}";`);
  }

  let nodeCounter = 0;
  const ranks = new Map();

  function registerRank(level, id) {
    if (!ranks.has(level)) ranks.set(level, []);
    ranks.get(level).push(id);
  }

  function traverse(node) {
    const id = `n${nodeCounter++}`;

    if (node.type === "NUMBER" || node.type === "VAR") {
      const text = node.type === "NUMBER" ? String(cleanFloat(node.value)) : node.name;
      lines.push(
        `  ${id} [label="${text}", shape=box, style="filled,rounded", fillcolor="#d9f2d9", color="#2e7d32"];`
      );
      registerRank(0, id);
      return id;
    }

    const level = node.level ?? 1;
    let label = "";

    if (node.type === "BINARY") {
      label = `${node.op}\\n(${node.opId})`;
    } else if (node.type === "UNARY") {
      label = `унарн. ${node.op}\\n(${node.opId})`;
    } else if (node.type === "FUNC") {
      label = `${node.name}()\\n(${node.opId})`;
    }

    lines.push(
      `  ${id} [label="${label}", shape=circle, fixedsize=true, width=0.75, fillcolor="#cce5ff", color="#1565c0"];`
    );
    registerRank(level, id);

    if (node.type === "UNARY") {
      const childId = traverse(node.operand);
      lines.push(`  ${id} -> ${childId};`);
    } else if (node.type === "BINARY") {
      const leftId = traverse(node.left);
      const rightId = traverse(node.right);
      lines.push(`  ${id} -> ${leftId};`);
      lines.push(`  ${id} -> ${rightId};`);
    } else if (node.type === "FUNC") {
      for (const arg of node.args) {
        const argId = traverse(arg);
        lines.push(`  ${id} -> ${argId};`);
      }
    }

    return id;
  }

  traverse(root);

  for (const [level, ids] of ranks.entries()) {
    if (level === 0) {
      lines.push(`  { rank = sink; ${ids.join("; ")}; }`);
    } else {
      lines.push(`  { rank = same; ${ids.join("; ")}; }`);
    }
  }

  lines.push("}");
  return lines.join("\n");
}

export async function exportTreeToSvg(parallelAST, fileName, originalExpr = "") {
  const viz = await getViz();
  const outDir = path.resolve("trees");
  fs.mkdirSync(outDir, { recursive: true });

  const safeName = fileName.replace(/[^a-zA-Z0-9а-яА-ЯіІїЇєЄ_-]/g, "_");
  const outPath = path.join(outDir, `${safeName}.svg`);

  const title = originalExpr
    ? `${originalExpr}  =>  ${astToString(parallelAST)}`
    : astToString(parallelAST);

  const dot = astToDot(parallelAST, title);
  const svg = viz.renderString(dot, { format: "svg", engine: "dot" });

  fs.writeFileSync(outPath, svg, "utf8");
  return outPath;
}