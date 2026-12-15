
export function ringDistance(fromPE, toPE, peCount) {
  if (fromPE === toPE) return 0;
  const cw = (toPE - fromPE + peCount) % peCount;
  const ccw = (fromPE - toPE + peCount) % peCount;
  return Math.min(cw, ccw);
}

export function getShortestRingDirection(fromPE, toPE, peCount) {
  const cw = (toPE - fromPE + peCount) % peCount;
  const ccw = (fromPE - toPE + peCount) % peCount;
  return cw <= ccw ? 1 : -1;
}

export function findClosestHolder(dataId, targetPE, peMemory, peCount) {
  let bestPE = -1;
  let bestDist = Infinity;

  for (let pe = 0; pe < peCount; pe++) {
    if (peMemory[pe].has(dataId)) {
      const dist = ringDistance(pe, targetPE, peCount);
      if (dist < bestDist) {
        bestDist = dist;
        bestPE = pe;
      }
    }
  }

  return { sourcePE: bestPE, distance: bestDist };
}

export function executeRingTransfers(assignments, peMemory, peCount, transferTime) {
  const pending = [];
  const seenKeys = new Set();

  for (const { op, pe } of assignments) {
    for (const depId of op.deps) {
      if (peMemory[pe].has(depId)) continue;

      const key = `${depId}->${pe}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);

      const { sourcePE } = findClosestHolder(depId, pe, peMemory, peCount);
      if (sourcePE !== -1 && sourcePE !== pe) {
        pending.push({ dataId: depId, currPE: sourcePE, targetPE: pe });
      }
    }
  }

  const rounds = [];

  while (pending.length > 0) {
    for (let i = pending.length - 1; i >= 0; i--) {
      if (peMemory[pending[i].targetPE].has(pending[i].dataId)) {
        pending.splice(i, 1);
      }
    }
    if (pending.length === 0) break;

    let cwCount = 0;
    let ccwCount = 0;
    for (const item of pending) {
      const dir = getShortestRingDirection(item.currPE, item.targetPE, peCount);
      if (dir === 1) cwCount++;
      else ccwCount++;
    }
    const chosenDir = cwCount >= ccwCount ? 1 : -1;

    const usedSenders = new Set();
    const usedReceivers = new Set();
    const activeHops = [];

    for (const item of pending) {
      const dir = getShortestRingDirection(item.currPE, item.targetPE, peCount);
      if (dir !== chosenDir) continue;

      const nextPE = (item.currPE + chosenDir + peCount) % peCount;
      if (usedSenders.has(item.currPE) || usedReceivers.has(nextPE)) continue;

      usedSenders.add(item.currPE);
      usedReceivers.add(nextPE);
      activeHops.push({ item, fromPE: item.currPE, toPE: nextPE });
    }

    const peEvents = Array.from({ length: peCount }, () => []);
    for (const hop of activeHops) {
      peMemory[hop.toPE].add(hop.item.dataId);
      hop.item.currPE = hop.toPE;

      peEvents[hop.fromPE].push(`->ПЕ${hop.toPE}(${hop.item.dataId})`);
      peEvents[hop.toPE].push(`<-ПЕ${hop.fromPE}(${hop.item.dataId})`);
    }

    rounds.push({
      direction: chosenDir === 1 ? "CW" : "CCW",
      commandLabel: chosenDir === 1 ? "Зсув -> (+1)" : "Зсув <- (-1)",
      duration: transferTime,
      transferCount: activeHops.length,
      peLabels: peEvents.map((ev) => (ev.length > 0 ? ev.join(", ") : null)),
    });

    for (let i = pending.length - 1; i >= 0; i--) {
      if (pending[i].currPE === pending[i].targetPE) {
        pending.splice(i, 1);
      }
    }
  }

  return rounds;
}