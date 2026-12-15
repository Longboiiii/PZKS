import {
  astToString,
  collectAdditiveTerms,
  collectMultiplicativeFactors,
} from "../lab2/optimizer.js";
import { getTreeHeight, buildParallelTree } from "../lab2/parallelTree.js";
import { MATRIX_CONFIG, getOperationDuration } from "../lab5/config.js";
import { simulateMatrixSystem } from "../lab5/matrixSimulator.js";

export function evaluateSingleForm(form, index, config = MATRIX_CONFIG) {
  const simResult = simulateMatrixSystem(form.ast, config);
  const m = simResult.metrics;
  const height = form.height ?? getTreeHeight(form.ast);

  return {
    index,
    label: form.label,
    expr: form.expr ?? astToString(form.ast),
    ast: form.ast,
    N: m.opCount,                     
    H: height,                        
    T1: m.T1,                        
    Tp: m.Tp,                       
    computeTicks: m.computeTicks,    
    transferTicks: m.transferTicks,  
    totalTransfers: m.totalTransfers, 
    Kp: m.speedup,                   
    Ep: m.efficiency,                 
    idlePercent: m.idlePercent,      
    simResult,
  };
}

export function evaluateAllFormsOnMatrix(forms, config = MATRIX_CONFIG) {
  return forms.map((form, idx) => evaluateSingleForm(form, idx + 1, config));
}

export function compareFormCandidates(a, b) {
  if (a.Tp !== b.Tp) {
    return a.Tp - b.Tp;
  }

  if (Math.abs(b.Ep - a.Ep) > 1e-9) {
    return b.Ep - a.Ep;
  }

  if (a.totalTransfers !== b.totalTransfers) {
    return a.totalTransfers - b.totalTransfers;
  }

  if (a.transferTicks !== b.transferTicks) {
    return a.transferTicks - b.transferTicks;
  }

  if (a.T1 !== b.T1) {
    return a.T1 - b.T1;
  }

  if (a.H !== b.H) {
    return a.H - b.H;
  }

  return a.index - b.index;
}

export function selectOptimalForms(evaluatedForms) {
  if (!evaluatedForms || evaluatedForms.length === 0) {
    return { best: null, allOptimal: [] };
  }

  const sorted = [...evaluatedForms].sort(compareFormCandidates);
  const best = sorted[0];

  const allOptimal = sorted.filter(
    (item) =>
      item.Tp === best.Tp &&
      item.T1 === best.T1 &&
      Math.abs(item.Ep - best.Ep) <= 1e-9 &&
      item.totalTransfers === best.totalTransfers &&
      item.transferTicks === best.transferTicks
  );

  return { best, allOptimal };
}

function getWeightedHeight(node, config) {
  if (!node || node.type === "NUMBER" || node.type === "VAR") return 0;
  if (node.type === "UNARY") {
    return getOperationDuration(`UNARY_${node.op}`, config) + getWeightedHeight(node.operand, config);
  }
  if (node.type === "FUNC") {
    const maxArg = node.args.reduce((m, a) => Math.max(m, getWeightedHeight(a, config)), 0);
    return getOperationDuration(`FUNC:${node.name}`, config) + maxArg;
  }
  const dur = getOperationDuration(node.op, config);
  return dur + Math.max(getWeightedHeight(node.left, config), getWeightedHeight(node.right, config));
}

function rebuildFromOrderedItems(items, isAdditive) {
  if (items.length === 1) {
    const only = items[0];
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
      items[0].sign === "-"
        ? { type: "UNARY", op: "-", operand: items[0].node }
        : items[0].node;
    for (let i = 1; i < items.length; i++) {
      acc = { type: "BINARY", op: items[i].sign, left: acc, right: items[i].node };
    }
  } else {
    acc =
      items[0].op === "/"
        ? { type: "BINARY", op: "/", left: { type: "NUMBER", value: 1 }, right: items[0].node }
        : items[0].node;
    for (let i = 1; i < items.length; i++) {
      acc = { type: "BINARY", op: items[i].op, left: acc, right: items[i].node };
    }
  }

  return buildParallelTree(acc);
}

function buildArchitectureGuidedTree(node, config) {
  if (!node || node.type === "NUMBER" || node.type === "VAR") return node;

  if (node.type === "FUNC") {
    return {
      type: "FUNC",
      name: node.name,
      args: node.args.map((a) => buildArchitectureGuidedTree(a, config)),
    };
  }

  if (node.type === "BINARY" && node.op === "^") {
    return {
      type: "BINARY",
      op: "^",
      left: buildArchitectureGuidedTree(node.left, config),
      right: buildArchitectureGuidedTree(node.right, config),
    };
  }

  if (node.type === "UNARY" || (node.type === "BINARY" && (node.op === "+" || node.op === "-"))) {
    const terms = collectAdditiveTerms(node).map((t, idx) => {
      const built = buildArchitectureGuidedTree(t.node, config);
      return {
        sign: t.sign,
        node: built,
        wHeight: getWeightedHeight(built, config),
        rootOp: built.type === "BINARY" ? built.op : built.type,
        idx,
      };
    });

    terms.sort(
      (a, b) =>
        a.wHeight - b.wHeight ||
        a.rootOp.localeCompare(b.rootOp) ||
        a.idx - b.idx
    );
    return rebuildFromOrderedItems(terms, true);
  }

  if (node.type === "BINARY" && (node.op === "*" || node.op === "/")) {
    const factors = collectMultiplicativeFactors(node).map((f, idx) => {
      const built = buildArchitectureGuidedTree(f.node, config);
      return {
        op: f.op,
        node: built,
        wHeight: getWeightedHeight(built, config),
        isMul: f.op === "*" ? 0 : 1,
        idx,
      };
    });

    factors.sort((a, b) => a.isMul - b.isMul || a.wHeight - b.wHeight || a.idx - b.idx);
    return rebuildFromOrderedItems(factors, false);
  }

  return node;
}
export function runDirectedArchitectureSearch(simplifiedAST, existingEvaluated, config = MATRIX_CONFIG) {
  const exprToForm = new Map(existingEvaluated.map((f) => [f.expr, f]));
  const addedForms = [];
  let nextIdx = existingEvaluated.length + 1;

  const guidedAST = buildArchitectureGuidedTree(simplifiedAST, config);
  const guidedExpr = astToString(guidedAST);
  let isNewGuided = false;
  let guidedTargetForm = exprToForm.get(guidedExpr) || null;

  if (!guidedTargetForm) {
    guidedTargetForm = evaluateSingleForm(
      {
        label: "Направлений пошук (SIMD + ваги opTimes)",
        expr: guidedExpr,
        ast: guidedAST,
        height: getTreeHeight(guidedAST),
      },
      nextIdx++,
      config
    );
    exprToForm.set(guidedExpr, guidedTargetForm);
    addedForms.push(guidedTargetForm);
    isNewGuided = true;
  }

  const isAdditiveRoot =
    simplifiedAST.type === "UNARY" ||
    (simplifiedAST.type === "BINARY" && (simplifiedAST.op === "+" || simplifiedAST.op === "-"));
  const isMultiplicativeRoot =
    simplifiedAST.type === "BINARY" && (simplifiedAST.op === "*" || simplifiedAST.op === "/");

  if (isAdditiveRoot || isMultiplicativeRoot) {
    let currentItems = isAdditiveRoot
      ? collectAdditiveTerms(simplifiedAST).map((t) => ({
          sign: t.sign,
          node: buildArchitectureGuidedTree(t.node, config),
        }))
      : collectMultiplicativeFactors(simplifiedAST).map((f) => ({
          op: f.op,
          node: buildArchitectureGuidedTree(f.node, config),
        }));

    let currentBest = [...existingEvaluated, ...addedForms].sort(compareFormCandidates)[0];
    let improved = true;

    while (improved && currentItems.length >= 3) {
      improved = false;
      for (let i = 0; i < currentItems.length - 1; i++) {
        const swapped = [...currentItems];
        [swapped[i], swapped[i + 1]] = [swapped[i + 1], swapped[i]];

        const candAST = rebuildFromOrderedItems(swapped, isAdditiveRoot);
        const candExpr = astToString(candAST);
        if (exprToForm.has(candExpr)) continue;

        const evaluated = evaluateSingleForm(
          {
            label: `Направлений локальний пошук (крок ${addedForms.length + 1})`,
            expr: candExpr,
            ast: candAST,
            height: getTreeHeight(candAST),
          },
          nextIdx++,
          config
        );
        exprToForm.set(candExpr, evaluated);

        if (compareFormCandidates(evaluated, currentBest) < 0) {
          addedForms.push(evaluated);
          currentBest = evaluated;
          currentItems = swapped;
          improved = true;
          break;
        }
      }
    }
  }

  return {
    addedForms,
    searchSummary: {
      guidedExpr,
      isNewGuided,
      matchedForm: guidedTargetForm,
      localImprovementsCount: isNewGuided ? addedForms.length - 1 : addedForms.length,
    },
  };
}