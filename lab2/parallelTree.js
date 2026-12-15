import { collectAdditiveTerms, collectMultiplicativeFactors, cleanFloat } from "./optimizer.js";


export function getTreeHeight(node) {
  if (!node || node.type === "NUMBER" || node.type === "VAR") return 0;
  if (node.type === "UNARY") return 1 + getTreeHeight(node.operand);
  if (node.type === "FUNC") {
    const maxArgH = node.args.reduce((max, arg) => Math.max(max, getTreeHeight(arg)), 0);
    return 1 + maxArgH;
  }
  return 1 + Math.max(getTreeHeight(node.left), getTreeHeight(node.right));
}


function combineAdditiveNodes(left, right) {
  if (left.sign === "+" && right.sign === "+") {
    return { sign: "+", node: { type: "BINARY", op: "+", left: left.node, right: right.node }, cost: 0 };
  }
  if (left.sign === "+" && right.sign === "-") {
    return { sign: "+", node: { type: "BINARY", op: "-", left: left.node, right: right.node }, cost: 1 };
  }
  if (left.sign === "-" && right.sign === "-") {
    return { sign: "-", node: { type: "BINARY", op: "+", left: left.node, right: right.node }, cost: 0 };
  }
  // left.sign === "-" && right.sign === "+"
  return { sign: "+", node: { type: "BINARY", op: "-", left: right.node, right: left.node }, cost: 1 };
}

function combineMultiplicativeNodes(left, right) {
  if (left.op === "*" && right.op === "*") {
    return { op: "*", node: { type: "BINARY", op: "*", left: left.node, right: right.node }, cost: 0 };
  }
  if (left.op === "*" && right.op === "/") {
    return { op: "*", node: { type: "BINARY", op: "/", left: left.node, right: right.node }, cost: 1 };
  }
  if (left.op === "/" && right.op === "/") {
    return { op: "/", node: { type: "BINARY", op: "*", left: left.node, right: right.node }, cost: 0 };
  }

  return { op: "*", node: { type: "BINARY", op: "/", left: right.node, right: left.node }, cost: 1 };
}

function buildOptimalBalancedChain(items, combineFn) {
  const n = items.length;
  if (n === 1) return items[0];

  const dp = Array.from({ length: n }, () => Array(n).fill(null));

  for (let i = 0; i < n; i++) {
    const h = getTreeHeight(items[i].node);
    dp[i][i] = {
      item: items[i],
      height: h,
      level1Ops: 0,
      expensiveOps: 0,
    };
  }

  for (let len = 2; len <= n; len++) {
    for (let l = 0; l <= n - len; l++) {
      const r = l + len - 1;
      let best = null;

      for (let m = l; m < r; m++) {
        const leftState = dp[l][m];
        const rightState = dp[m + 1][r];

        const combined = combineFn(leftState.item, rightState.item);
        const newHeight = 1 + Math.max(leftState.height, rightState.height);
        const newLevel1Ops = leftState.level1Ops + rightState.level1Ops + (newHeight === 1 ? 1 : 0);
        const newExpensiveOps = leftState.expensiveOps + rightState.expensiveOps + combined.cost;

        const isBetter =
          !best ||
          newHeight < best.height ||
          (newHeight === best.height && newLevel1Ops > best.level1Ops) ||
          (newHeight === best.height && newLevel1Ops === best.level1Ops && newExpensiveOps < best.expensiveOps);

        if (isBetter) {
          best = {
            item: combined,
            height: newHeight,
            level1Ops: newLevel1Ops,
            expensiveOps: newExpensiveOps,
          };
        }
      }

      dp[l][r] = best;
    }
  }

  return dp[0][n - 1].item;
}

export function buildParallelTree(node) {
  if (!node || node.type === "NUMBER" || node.type === "VAR") {
    return node;
  }

  if (node.type === "FUNC") {
    return {
      type: "FUNC",
      name: node.name,
      args: node.args.map((arg) => buildParallelTree(arg)),
    };
  }

  if (node.type === "BINARY" && node.op === "^") {
    return {
      type: "BINARY",
      op: "^",
      left: buildParallelTree(node.left),
      right: buildParallelTree(node.right),
    };
  }

  if (
    node.type === "UNARY" ||
    (node.type === "BINARY" && (node.op === "+" || node.op === "-"))
  ) {
    const rawTerms = collectAdditiveTerms(node);
    const parallelTerms = rawTerms.map((t) => ({
      sign: t.sign,
      node: buildParallelTree(t.node),
    }));

    const result = buildOptimalBalancedChain(parallelTerms, combineAdditiveNodes);
    return result.sign === "-"
      ? { type: "UNARY", op: "-", operand: result.node }
      : result.node;
  }

  if (node.type === "BINARY" && (node.op === "*" || node.op === "/")) {
    const rawFactors = collectMultiplicativeFactors(node);
    const parallelFactors = rawFactors.map((f) => ({
      op: f.op,
      node: buildParallelTree(f.node),
    }));

    const result = buildOptimalBalancedChain(parallelFactors, combineMultiplicativeNodes);
    return result.op === "/"
      ? { type: "BINARY", op: "/", left: { type: "NUMBER", value: 1 }, right: result.node }
      : result.node;
  }

  return node;
}

export function extractParallelLayers(root) {
  const layers = [];
  let opCounter = 1;

  function assignLevel(node) {
    if (node.type === "NUMBER") {
      return { level: 0, label: String(cleanFloat(node.value)) };
    }
    if (node.type === "VAR") {
      return { level: 0, label: node.name };
    }

    let level = 1;
    let desc = "";

    if (node.type === "UNARY") {
      const child = assignLevel(node.operand);
      level = 1 + child.level;
      desc = `${node.op}(${child.label})`;
    } else if (node.type === "BINARY") {
      const left = assignLevel(node.left);
      const right = assignLevel(node.right);
      level = 1 + Math.max(left.level, right.level);
      desc = `${left.label} ${node.op} ${right.label}`;
    } else if (node.type === "FUNC") {
      const argInfos = node.args.map(assignLevel);
      const maxChild = argInfos.reduce((m, a) => Math.max(m, a.level), 0);
      level = 1 + maxChild;
      desc = `${node.name}(${argInfos.map((a) => a.label).join(", ")})`;
    }

    const opId = `T${opCounter++}`;
    node.level = level;
    node.opId = opId;

    if (!layers[level - 1]) layers[level - 1] = [];
    layers[level - 1].push({ id: opId, expr: desc, op: node.op || node.name });

    return { level, label: opId };
  }

  assignLevel(root);
  return layers;
}

export function evaluateTree(node) {
  if (!node) return null;
  if (node.type === "NUMBER") return node.value;
  if (node.type === "VAR" || node.type === "FUNC") return null;

  if (node.type === "UNARY") {
    const val = evaluateTree(node.operand);
    if (val === null) return null;
    return node.op === "-" ? -val : val;
  }

  if (node.type === "BINARY") {
    const l = evaluateTree(node.left);
    const r = evaluateTree(node.right);
    if (l === null || r === null) return null;

    switch (node.op) {
      case "+": return cleanFloat(l + r);
      case "-": return cleanFloat(l - r);
      case "*": return cleanFloat(l * r);
      case "/": return r === 0 ? null : cleanFloat(l / r);
      case "^": return cleanFloat(Math.pow(l, r));
    }
  }
  return null;
}

export function countOperations(node, stats = { total: 0, "+": 0, "-": 0, "*": 0, "/": 0, "^": 0, other: 0 }) {
  if (!node || node.type === "NUMBER" || node.type === "VAR") return stats;
  stats.total++;
  if (node.type === "BINARY" && node.op in stats) {
    stats[node.op]++;
  } else {
    stats.other++;
  }

  if (node.type === "UNARY") countOperations(node.operand, stats);
  else if (node.type === "BINARY") {
    countOperations(node.left, stats);
    countOperations(node.right, stats);
  } else if (node.type === "FUNC") {
    node.args.forEach((arg) => countOperations(arg, stats));
  }
  return stats;
}