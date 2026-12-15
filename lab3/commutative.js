import {
  collectAdditiveTerms,
  collectMultiplicativeFactors,
  astToString,
} from "../lab2/optimizer.js";
import { getTreeHeight, buildParallelTree } from "../lab2/parallelTree.js";


function combineAdditiveNodes(left, right) {
  if (left.sign === "+" && right.sign === "+") {
    return {
      sign: "+",
      node: { type: "BINARY", op: "+", left: left.node, right: right.node },
      cost: 0,
    };
  }
  if (left.sign === "-" && right.sign === "-") {
    return {
      sign: "-",
      node: { type: "BINARY", op: "+", left: left.node, right: right.node },
      cost: 0,
    };
  }
  if (left.sign === "+" && right.sign === "-") {
    return {
      sign: "+",
      node: { type: "BINARY", op: "-", left: left.node, right: right.node },
      cost: 1,
    };
  }
  return {
    sign: "+",
    node: { type: "BINARY", op: "-", left: right.node, right: left.node },
    cost: 1,
  };
}

function combineMultiplicativeNodes(left, right) {
  if (left.op === "*" && right.op === "*") {
    return {
      op: "*",
      node: { type: "BINARY", op: "*", left: left.node, right: right.node },
      cost: 0,
    };
  }
  if (left.op === "/" && right.op === "/") {
    return {
      op: "/",
      node: { type: "BINARY", op: "*", left: left.node, right: right.node },
      cost: 0,
    };
  }
  if (left.op === "*" && right.op === "/") {
    return {
      op: "*",
      node: { type: "BINARY", op: "/", left: left.node, right: right.node },
      cost: 1,
    };
  }
  return {
    op: "*",
    node: { type: "BINARY", op: "/", left: right.node, right: left.node },
    cost: 1,
  };
}


function buildOptimalCommutativeChain(items, combineFn) {
  if (items.length === 1) return items[0];

  const pool = items.map((item, idx) => ({
    item,
    height: getTreeHeight(item.node),
    origIdx: idx,
  }));

  while (pool.length > 1) {
    pool.sort((a, b) => a.height - b.height || a.origIdx - b.origIdx);

    const minH1 = pool[0].height;
    const minH2 = pool[1].height;

    let bestI = 0;
    let bestJ = 1;
    let bestCost = Infinity;

    if (minH1 === minH2) {
      const candidates = [];
      for (let i = 0; i < pool.length && pool[i].height === minH1; i++) {
        candidates.push(i);
      }

      for (let a = 0; a < candidates.length; a++) {
        for (let b = a + 1; b < candidates.length; b++) {
          const i = candidates[a];
          const j = candidates[b];
          const preview = combineFn(pool[i].item, pool[j].item);

          const isNegPair =
            (pool[i].item.sign === "-" && pool[j].item.sign === "-") ||
            (pool[i].item.op === "/" && pool[j].item.op === "/");
          const score = preview.cost * 10 + (isNegPair ? 0 : 1);

          if (score < bestCost) {
            bestCost = score;
            bestI = i;
            bestJ = j;
          }
        }
      }
    } else {
      bestI = 0;
      for (let j = 1; j < pool.length && pool[j].height === minH2; j++) {
        const preview = combineFn(pool[0].item, pool[j].item);
        if (preview.cost < bestCost) {
          bestCost = preview.cost;
          bestJ = j;
        }
      }
    }

    const first = pool[bestI];
    const second = pool[bestJ];
    const combined = combineFn(first.item, second.item);
    const newHeight = 1 + Math.max(first.height, second.height);

    pool.splice(bestJ, 1);
    pool.splice(bestI, 1);

    pool.push({
      item: combined,
      height: newHeight,
      origIdx: Math.min(first.origIdx, second.origIdx),
    });
  }

  return pool[0].item;
}

function rebuildChainFromOrdered(orderedItems, isAdditive) {
  if (orderedItems.length === 1) {
    const only = orderedItems[0];
    if (isAdditive) {
      return only.sign === "-" ? { type: "UNARY", op: "-", operand: only.node } : only.node;
    }
    return only.op === "/"
      ? { type: "BINARY", op: "/", left: { type: "NUMBER", value: 1 }, right: only.node }
      : only.node;
  }

  let acc;
  if (isAdditive) {
    acc =
      orderedItems[0].sign === "-"
        ? { type: "UNARY", op: "-", operand: orderedItems[0].node }
        : orderedItems[0].node;
    for (let i = 1; i < orderedItems.length; i++) {
      acc = { type: "BINARY", op: orderedItems[i].sign, left: acc, right: orderedItems[i].node };
    }
  } else {
    acc =
      orderedItems[0].op === "/"
        ? { type: "BINARY", op: "/", left: { type: "NUMBER", value: 1 }, right: orderedItems[0].node }
        : orderedItems[0].node;
    for (let i = 1; i < orderedItems.length; i++) {
      acc = { type: "BINARY", op: orderedItems[i].op, left: acc, right: orderedItems[i].node };
    }
  }

  return buildParallelTree(acc);
}

export function buildCommutativeTree(node, changesLog = null) {
  if (!node || node.type === "NUMBER" || node.type === "VAR") {
    return node;
  }

  if (node.type === "FUNC") {
    return {
      type: "FUNC",
      name: node.name,
      args: node.args.map((arg) => buildCommutativeTree(arg, changesLog)),
    };
  }

  if (
    node.type === "UNARY" ||
    (node.type === "BINARY" && (node.op === "+" || node.op === "-"))
  ) {
    const rawTerms = collectAdditiveTerms(node);
    const optimizedTerms = rawTerms.map((t) => ({
      sign: t.sign,
      node: buildCommutativeTree(t.node, changesLog),
    }));

    const result = buildOptimalCommutativeChain(optimizedTerms, combineAdditiveNodes);
    const finalNode =
      result.sign === "-"
        ? { type: "UNARY", op: "-", operand: result.node }
        : result.node;

    if (changesLog && optimizedTerms.length >= 3) {
      const linearTree = rebuildChainFromOrdered(optimizedTerms, true);
      const linearH = getTreeHeight(linearTree);
      const commH = getTreeHeight(finalNode);
      const beforeStr = astToString(linearTree);
      const afterStr = astToString(finalNode);

      if (commH < linearH || beforeStr !== afterStr) {
        changesLog.push({
          kind: "+/-",
          before: beforeStr,
          after: afterStr,
          heightBefore: linearH,
          heightAfter: commH,
        });
      }
    }

    return finalNode;
  }

  if (node.type === "BINARY" && (node.op === "*" || node.op === "/")) {
    const rawFactors = collectMultiplicativeFactors(node);
    const optimizedFactors = rawFactors.map((f) => ({
      op: f.op,
      node: buildCommutativeTree(f.node, changesLog),
    }));

    const result = buildOptimalCommutativeChain(optimizedFactors, combineMultiplicativeNodes);
    const finalNode =
      result.op === "/"
        ? { type: "BINARY", op: "/", left: { type: "NUMBER", value: 1 }, right: result.node }
        : result.node;

    if (changesLog && optimizedFactors.length >= 3) {
      const linearTree = rebuildChainFromOrdered(optimizedFactors, false);
      const linearH = getTreeHeight(linearTree);
      const commH = getTreeHeight(finalNode);
      const beforeStr = astToString(linearTree);
      const afterStr = astToString(finalNode);

      if (commH < linearH || beforeStr !== afterStr) {
        changesLog.push({
          kind: "* /",
          before: beforeStr,
          after: afterStr,
          heightBefore: linearH,
          heightAfter: commH,
        });
      }
    }

    return finalNode;
  }

  return node;
}

function buildStrategyTree(node, comparator) {
  if (!node || node.type === "NUMBER" || node.type === "VAR") return node;

  if (node.type === "FUNC") {
    return {
      type: "FUNC",
      name: node.name,
      args: node.args.map((arg) => buildStrategyTree(arg, comparator)),
    };
  }


  if (
    node.type === "UNARY" ||
    (node.type === "BINARY" && (node.op === "+" || node.op === "-"))
  ) {
    const terms = collectAdditiveTerms(node).map((t, idx) => {
      const built = buildStrategyTree(t.node, comparator);
      return {
        sign: t.sign,
        node: built,
        height: getTreeHeight(built),
        isPreferred: t.sign === "+",
        idx,
      };
    });
    terms.sort(comparator);
    return rebuildChainFromOrdered(terms, true);
  }

  if (node.type === "BINARY" && (node.op === "*" || node.op === "/")) {
    const factors = collectMultiplicativeFactors(node).map((f, idx) => {
      const built = buildStrategyTree(f.node, comparator);
      return {
        op: f.op,
        node: built,
        height: getTreeHeight(built),
        isPreferred: f.op === "*",
        idx,
      };
    });
    factors.sort(comparator);
    return rebuildChainFromOrdered(factors, false);
  }

  return node;
}

export function generateCommutativeForms(simplifiedAST, maxForms = 8) {
  const forms = [];
  const seen = new Set();

  function addForm(label, ast) {
    if (!ast || forms.length >= maxForms) return;
    const expr = astToString(ast);
    if (seen.has(expr)) return;
    seen.add(expr);
    forms.push({
      label,
      expr,
      ast,
      height: getTreeHeight(ast),
    });
  }

  addForm("Базова (ЛР №2)", buildParallelTree(simplifiedAST));

  addForm("Оптимальна комутативна (мін. висота)", buildCommutativeTree(simplifiedAST));

  addForm(
    "Сортування за висотою (зростання)",
    buildStrategyTree(simplifiedAST, (a, b) => a.height - b.height || a.idx - b.idx)
  );

  addForm(
    "Сортування за висотою (спадання)",
    buildStrategyTree(simplifiedAST, (a, b) => b.height - a.height || a.idx - b.idx)
  );

  addForm(
    "Групування за знаком (+ перед -, * перед /)",
    buildStrategyTree(
      simplifiedAST,
      (a, b) => Number(b.isPreferred) - Number(a.isPreferred) || a.height - b.height || a.idx - b.idx
    )
  );

  addForm(
    "Реверс порядку термів",
    buildStrategyTree(simplifiedAST, (a, b) => b.idx - a.idx)
  );

  if (
    simplifiedAST.type === "BINARY" &&
    (simplifiedAST.op === "+" || simplifiedAST.op === "-")
  ) {
    const topTerms = collectAdditiveTerms(simplifiedAST).map((t) => ({
      sign: t.sign,
      node: buildCommutativeTree(t.node),
    }));

    for (let i = 0; i < topTerms.length - 1 && forms.length < maxForms; i++) {
      const swapped = [...topTerms];
      [swapped[i], swapped[i + 1]] = [swapped[i + 1], swapped[i]];
      addForm(
        `Перестановка термів (${i + 1} <-> ${i + 2})`,
        rebuildChainFromOrdered(swapped, true)
      );
    }
  }

  return forms;
}