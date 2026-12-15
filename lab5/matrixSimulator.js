import { cleanFloat } from "../lab2/optimizer.js";
import { extractParallelLayers } from "../lab2/parallelTree.js";
import { MATRIX_CONFIG, getOperationDuration } from "./config.js";
import { findClosestHolder, executeRingTransfers } from "./ringTopology.js";

function buildOperationList(parallelAST, config) {
  extractParallelLayers(parallelAST);

  const opsMap = new Map();

  function traverse(node, parentId = null) {
    if (!node) return null;
    if (node.type === "NUMBER") {
      return { isOp: false, label: String(cleanFloat(node.value)) };
    }
    if (node.type === "VAR") {
      return { isOp: false, label: node.name };
    }

    let opKey = "";
    let opLabel = "";
    let exprText = "";
    const deps = [];

    if (node.type === "UNARY") {
      const child = traverse(node.operand, node.opId);
      opKey = `UNARY_${node.op}`;
      opLabel = `унарн. ${node.op}`;
      exprText = `${node.op}(${child.label})`;
      if (child.isOp) deps.push(child.label);
    } else if (node.type === "BINARY") {
      const left = traverse(node.left, node.opId);
      const right = traverse(node.right, node.opId);
      opKey = node.op;
      opLabel = node.op;
      exprText = `${left.label}${node.op}${right.label}`;
      if (left.isOp) deps.push(left.label);
      if (right.isOp) deps.push(right.label);
    } else if (node.type === "FUNC") {
      const children = node.args.map((arg) => traverse(arg, node.opId));
      opKey = `FUNC:${node.name}`;
      opLabel = `${node.name}()`;
      exprText = `${node.name}(${children.map((c) => c.label).join(",")})`;
      for (const c of children) {
        if (c.isOp) deps.push(c.label);
      }
    }

    const duration = getOperationDuration(opKey, config);
    const opObj = {
      id: node.opId,
      level: node.level,
      opKey,
      opLabel,
      exprText,
      deps,
      parentId,
      duration,
      criticalPath: duration,
    };

    opsMap.set(opObj.id, opObj);
    return { isOp: true, label: opObj.id };
  }

  traverse(parallelAST, null);

  const ops = Array.from(opsMap.values());
  const byLevelDesc = [...ops].sort((a, b) => b.level - a.level);
  for (const op of byLevelDesc) {
    if (op.parentId && opsMap.has(op.parentId)) {
      op.criticalPath = op.duration + opsMap.get(op.parentId).criticalPath;
    }
  }

  return { ops, opsMap };
}

function selectNextSimdWave(readyOps, peCount) {
  const groups = new Map();

  for (const op of readyOps) {
    if (!groups.has(op.opKey)) groups.set(op.opKey, []);
    groups.get(op.opKey).push(op);
  }

  let bestGroup = null;
  let bestScore = null;

  for (const group of groups.values()) {
    group.sort((a, b) => b.criticalPath - a.criticalPath || a.level - b.level);
    const batch = group.slice(0, peCount);

    const score = {
      maxCP: batch[0].criticalPath,
      width: batch.length,
      duration: batch[0].duration,
    };

    const isBetter =
      !bestScore ||
      score.maxCP > bestScore.maxCP ||
      (score.maxCP === bestScore.maxCP && score.width > bestScore.width) ||
      (score.maxCP === bestScore.maxCP && score.width === bestScore.width && score.duration > bestScore.duration);

    if (isBetter) {
      bestScore = score;
      bestGroup = batch;
    }
  }

  return bestGroup;
}

function evaluatePlacement(op, pe, peMemory, peCount, opsMap) {
  let transferDist = 0;
  for (const depId of op.deps) {
    if (!peMemory[pe].has(depId)) {
      const { distance } = findClosestHolder(depId, pe, peMemory, peCount);
      transferDist += distance;
    }
  }

  let siblingHits = 0;
  if (op.parentId && opsMap.has(op.parentId)) {
    const parent = opsMap.get(op.parentId);
    for (const sibId of parent.deps) {
      if (sibId !== op.id && peMemory[pe].has(sibId)) {
        siblingHits++;
      }
    }
  }

  return { transferDist, siblingHits };
}

function assignOpsToPEs(batch, peMemory, peLoad, peCount, opsMap) {
  const k = batch.length;
  let bestAssignment = null;
  let bestCost = null;

  if (peCount <= 6) {
    const usedPEs = new Array(peCount).fill(false);
    const current = [];

    function backtrack(idx, totalDist, totalSiblings, totalLoad) {
      if (idx === k) {
        const isBetter =
          !bestCost ||
          totalDist < bestCost.totalDist ||
          (totalDist === bestCost.totalDist && totalSiblings > bestCost.totalSiblings) ||
          (totalDist === bestCost.totalDist &&
            totalSiblings === bestCost.totalSiblings &&
            totalLoad < bestCost.totalLoad);

        if (isBetter) {
          bestCost = { totalDist, totalSiblings, totalLoad };
          bestAssignment = [...current];
        }
        return;
      }

      const op = batch[idx];
      for (let pe = 0; pe < peCount; pe++) {
        if (usedPEs[pe]) continue;

        const { transferDist, siblingHits } = evaluatePlacement(op, pe, peMemory, peCount, opsMap);
        usedPEs[pe] = true;
        current.push({ op, pe });

        backtrack(idx + 1, totalDist + transferDist, totalSiblings + siblingHits, totalLoad + peLoad[pe]);

        current.pop();
        usedPEs[pe] = false;
      }
    }

    backtrack(0, 0, 0, 0);
    return bestAssignment;
  }

  const taken = new Set();
  const result = [];
  for (const op of batch) {
    let chosenPE = -1;
    let bestLocal = null;

    for (let pe = 0; pe < peCount; pe++) {
      if (taken.has(pe)) continue;
      const metrics = evaluatePlacement(op, pe, peMemory, peCount, opsMap);
      const isBetter =
        !bestLocal ||
        metrics.transferDist < bestLocal.transferDist ||
        (metrics.transferDist === bestLocal.transferDist && metrics.siblingHits > bestLocal.siblingHits) ||
        (metrics.transferDist === bestLocal.transferDist &&
          metrics.siblingHits === bestLocal.siblingHits &&
          peLoad[pe] < peLoad[chosenPE]);

      if (isBetter) {
        bestLocal = metrics;
        chosenPE = pe;
      }
    }

    taken.add(chosenPE);
    result.push({ op, pe: chosenPE });
  }
  return result;
}

export function simulateMatrixSystem(parallelAST, config = MATRIX_CONFIG) {
  const { peCount, transferTime } = config;
  const { ops, opsMap } = buildOperationList(parallelAST, config);

  const T1 = ops.reduce((sum, op) => sum + op.duration, 0);

  if (ops.length === 0) {
    return {
      config,
      timeline: [],
      metrics: {
        opCount: 0,
        T1: 0,
        Tp: 0,
        computeTicks: 0,
        transferTicks: 0,
        totalTransfers: 0,
        speedup: 1,
        efficiency: 1,
        idlePercent: 0,
      },
    };
  }

  const completed = new Set();
  const peMemory = Array.from({ length: peCount }, () => new Set());
  const peLoad = new Array(peCount).fill(0);

  const timeline = [];
  let currentTick = 0;
  let computeTicks = 0;
  let transferTicks = 0;
  let totalTransfers = 0;
  let busyPeTicks = 0;

  while (completed.size < ops.length) {
    const readyOps = ops.filter(
      (op) => !completed.has(op.id) && op.deps.every((depId) => completed.has(depId))
    );

    const waveBatch = selectNextSimdWave(readyOps, peCount);

    const assignments = assignOpsToPEs(waveBatch, peMemory, peLoad, peCount, opsMap);

    const transferRounds = executeRingTransfers(assignments, peMemory, peCount, transferTime);

    for (const round of transferRounds) {
      totalTransfers += round.transferCount;
      for (let t = 0; t < round.duration; t++) {
        currentTick++;
        transferTicks++;
        const peCells = round.peLabels.map((lbl) => lbl || "простій");
        timeline.push({
          tick: currentTick,
          phase: "TRANSFER",
          cuCommand: round.commandLabel,
          peCells,
        });
      }
    }

    const opDuration = waveBatch[0].duration;
    const opLabel = waveBatch[0].opLabel;

    for (let step = 1; step <= opDuration; step++) {
      currentTick++;
      computeTicks++;

      const peCells = new Array(peCount).fill("простій");
      for (const { op, pe } of assignments) {
        const suffix = opDuration > 1 ? ` [${step}/${opDuration}]` : "";
        peCells[pe] = `${op.id} (${op.exprText})${suffix}`;
        busyPeTicks++;
      }

      timeline.push({
        tick: currentTick,
        phase: "COMPUTE",
        cuCommand: opLabel,
        peCells,
      });
    }

    for (const { op, pe } of assignments) {
      completed.add(op.id);
      peMemory[pe].add(op.id);
      peLoad[pe] += op.duration;
    }
  }

  const Tp = currentTick;
  const speedup = Tp > 0 ? T1 / Tp : 1;
  const efficiency = speedup / peCount;
  const totalPeTicks = Tp * peCount;
  const idlePercent = totalPeTicks > 0 ? ((totalPeTicks - busyPeTicks) / totalPeTicks) * 100 : 0;

  return {
    config,
    timeline,
    metrics: {
      opCount: ops.length,
      T1,
      Tp,
      computeTicks,
      transferTicks,
      totalTransfers,
      speedup,
      efficiency,
      idlePercent,
    },
  };
}