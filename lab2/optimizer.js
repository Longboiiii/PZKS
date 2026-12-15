
export function cleanFloat(val) {
  if (!Number.isFinite(val)) return val;
  const rounded = Number(val.toPrecision(12));
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function hasVariablesOrFuncs(node) {
  if (!node) return false;
  if (node.type === "VAR" || node.type === "FUNC") return true;
  if (node.type === "UNARY") return hasVariablesOrFuncs(node.operand);
  if (node.type === "BINARY") {
    return hasVariablesOrFuncs(node.left) || hasVariablesOrFuncs(node.right);
  }
  return false;
}

export function astToString(node, parentPrec = 0, isRightChild = false, parentOp = "") {
  if (!node) return "";
  if (node.type === "NUMBER") return String(cleanFloat(node.value));
  if (node.type === "VAR") return node.name;
  if (node.type === "FUNC") {
    return `${node.name}(${node.args.map((a) => astToString(a)).join(", ")})`;
  }
  if (node.type === "UNARY") {
    const inner = astToString(node.operand, 3);
    const str = `${node.op}${inner}`;
    return parentPrec > 3 ? `(${str})` : str;
  }

  const precMap = { "+": 1, "-": 1, "*": 2, "/": 2, "^": 4 };
  const prec = precMap[node.op] || 1;
  const leftStr = astToString(node.left, prec, false, node.op);
  const rightStr = astToString(node.right, prec, true, node.op);
  const expr = `${leftStr} ${node.op} ${rightStr}`;

  const needsParens =
    prec < parentPrec ||
    (prec === parentPrec && isRightChild && (parentOp === "-" || parentOp === "/")) ||
    (node.op === "^" && parentOp === "^" && !isRightChild);

  return needsParens ? `(${expr})` : expr;
}

function canonicalKey(node) {
  if (node.type === "NUMBER") return `#${cleanFloat(node.value)}`;
  if (node.type === "VAR") return `V:${node.name}`;
  if (node.type === "UNARY") return `U(${node.op},${canonicalKey(node.operand)})`;
  if (node.type === "FUNC") return `F:${node.name}(${node.args.map(canonicalKey).join(",")})`;
  if (node.type === "BINARY") {
    const l = canonicalKey(node.left);
    const r = canonicalKey(node.right);
    if (node.op === "+" || node.op === "*") {
      return `B(${node.op},${[l, r].sort().join(",")})`;
    }
    return `B(${node.op},${l},${r})`;
  }
  return "";
}

export function collectAdditiveTerms(node, sign = "+", list = []) {
  if (node.type === "BINARY" && node.op === "+") {
    collectAdditiveTerms(node.left, sign, list);
    collectAdditiveTerms(node.right, sign, list);
  } else if (node.type === "BINARY" && node.op === "-") {
    collectAdditiveTerms(node.left, sign, list);
    collectAdditiveTerms(node.right, sign === "+" ? "-" : "+", list);
  } else if (node.type === "UNARY" && node.op === "+") {
    collectAdditiveTerms(node.operand, sign, list);
  } else if (node.type === "UNARY" && node.op === "-") {
    collectAdditiveTerms(node.operand, sign === "+" ? "-" : "+", list);
  } else if (node.type === "NUMBER" && node.value < 0) {
    list.push({
      sign: sign === "+" ? "-" : "+",
      node: { type: "NUMBER", value: Math.abs(node.value) },
    });
  } else {
    list.push({ sign, node });
  }
  return list;
}

export function collectMultiplicativeFactors(node, op = "*", list = []) {
  if (node.type === "BINARY" && node.op === "*") {
    collectMultiplicativeFactors(node.left, op, list);
    collectMultiplicativeFactors(node.right, op, list);
  } else if (node.type === "BINARY" && node.op === "/") {
    collectMultiplicativeFactors(node.left, op, list);
    collectMultiplicativeFactors(node.right, op === "*" ? "/" : "*", list);
  } else {
    list.push({ op, node });
  }
  return list;
}

function rebuildAdditive(terms) {
  if (terms.length === 0) return { type: "NUMBER", value: 0 };
  let acc = terms[0].sign === "-" ? { type: "UNARY", op: "-", operand: terms[0].node } : terms[0].node;
  for (let i = 1; i < terms.length; i++) {
    acc = { type: "BINARY", op: terms[i].sign, left: acc, right: terms[i].node };
  }
  return acc;
}

function rebuildMultiplicative(factors, overallSign = "+") {
  if (factors.length === 0) {
    return { type: "NUMBER", value: overallSign === "-" ? -1 : 1 };
  }
  let acc = factors[0].op === "/"
    ? { type: "BINARY", op: "/", left: { type: "NUMBER", value: 1 }, right: factors[0].node }
    : factors[0].node;

  for (let i = 1; i < factors.length; i++) {
    acc = { type: "BINARY", op: factors[i].op, left: acc, right: factors[i].node };
  }
  return overallSign === "-" ? { type: "UNARY", op: "-", operand: acc } : acc;
}

export function detectDivisionByZero(node, errors = []) {
  if (!node) return errors;

  if (node.type === "UNARY") {
    detectDivisionByZero(node.operand, errors);
  } else if (node.type === "FUNC") {
    node.args.forEach((arg) => detectDivisionByZero(arg, errors));
  } else if (node.type === "BINARY") {
    detectDivisionByZero(node.left, errors);
    detectDivisionByZero(node.right, errors);

    if (node.op === "/") {
      const simplifiedDenom = simplifyAST(node.right, { foldConstants: true });
      if (simplifiedDenom.type === "NUMBER" && cleanFloat(simplifiedDenom.value) === 0) {
        errors.push({
          term: astToString(node),
          denominator: astToString(node.right),
          message: `Ділення на нуль у термі '${astToString(node)}' (знаменник '${astToString(node.right)}' дорівнює 0)`,
        });
      }
    }
  }

  return errors;
}

export function simplifyAST(node, options = { foldConstants: true }) {
  if (!node) return node;

  if (node.type === "NUMBER" || node.type === "VAR") {
    return node;
  }

  if (node.type === "FUNC") {
    return {
      type: "FUNC",
      name: node.name,
      args: node.args.map((arg) => simplifyAST(arg, options)),
    };
  }

  if (node.type === "BINARY" && node.op === "^") {
    const left = simplifyAST(node.left, options);
    const right = simplifyAST(node.right, options);

    if (right.type === "NUMBER" && right.value === 0) return { type: "NUMBER", value: 1 };
    if (right.type === "NUMBER" && right.value === 1) return left;
    if (left.type === "NUMBER" && left.value === 0) return { type: "NUMBER", value: 0 };
    if (options.foldConstants && left.type === "NUMBER" && right.type === "NUMBER") {
      return { type: "NUMBER", value: cleanFloat(Math.pow(left.value, right.value)) };
    }
    return { type: "BINARY", op: "^", left, right };
  }

  if (
    node.type === "UNARY" ||
    (node.type === "BINARY" && (node.op === "+" || node.op === "-"))
  ) {
    const rawTerms = collectAdditiveTerms(node);
    const simplifiedTerms = [];

    for (const item of rawTerms) {
      const simp = simplifyAST(item.node, options);
      const subTerms = collectAdditiveTerms(simp, item.sign);
      simplifiedTerms.push(...subTerms);
    }

    let constSum = 0;
    let firstConstIndex = -1;
    const filtered = [];

    for (const t of simplifiedTerms) {
      if (t.node.type === "NUMBER" && cleanFloat(t.node.value) === 0) {
        continue;
      }

      if (options.foldConstants && t.node.type === "NUMBER") {
        if (firstConstIndex === -1) firstConstIndex = filtered.length;
        constSum += t.sign === "+" ? t.node.value : -t.node.value;
        continue;
      }

      const key = canonicalKey(t.node);
      const oppositeIdx = filtered.findIndex(
        (existing) => existing.sign !== t.sign && canonicalKey(existing.node) === key
      );

      if (oppositeIdx !== -1) {
        filtered.splice(oppositeIdx, 1);
      } else {
        filtered.push(t);
      }
    }

    constSum = cleanFloat(constSum);
    if (options.foldConstants && constSum !== 0) {
      const constTerm = {
        sign: constSum > 0 ? "+" : "-",
        node: { type: "NUMBER", value: Math.abs(constSum) },
      };
      const insertAt = firstConstIndex === -1 ? filtered.length : Math.min(firstConstIndex, filtered.length);
      filtered.splice(insertAt, 0, constTerm);
    }

    return rebuildAdditive(filtered);
  }

  if (node.type === "BINARY" && (node.op === "*" || node.op === "/")) {
    const rawFactors = collectMultiplicativeFactors(node);
    let overallSign = "+";
    let constNum = 1;
    let constDen = 1;
    let hasConst = false;
    let firstConstIdx = -1;
    const nonConstFactors = [];

    for (const f of rawFactors) {
      let simp = simplifyAST(f.node, options);

      if (simp.type === "UNARY" && simp.op === "-") {
        overallSign = overallSign === "+" ? "-" : "+";
        simp = simp.operand;
      } else if (simp.type === "NUMBER" && simp.value < 0) {
        overallSign = overallSign === "+" ? "-" : "+";
        simp = { type: "NUMBER", value: Math.abs(simp.value) };
      }

      if (simp.type === "NUMBER") {
        const val = cleanFloat(simp.value);
        if (val === 0 && f.op === "*") {
          return { type: "NUMBER", value: 0 };
        }

        if (val === 1 && options.foldConstants) {
          continue;
        }
        if (options.foldConstants) {
          hasConst = true;
          if (firstConstIdx === -1) firstConstIdx = nonConstFactors.length;
          if (f.op === "*") constNum *= val;
          else constDen *= val;
          continue;
        }
      }

      nonConstFactors.push({ op: f.op, node: simp });
    }

    if (options.foldConstants && hasConst) {
      const folded = cleanFloat(constNum / constDen);
      if (folded === 0) return { type: "NUMBER", value: 0 };
      if (nonConstFactors.length === 0) {
        return { type: "NUMBER", value: overallSign === "-" ? -folded : folded };
      }
      if (constNum === 1 && constDen !== 1) {
        nonConstFactors.push({ op: "/", node: { type: "NUMBER", value: cleanFloat(constDen) } });
      } else if (folded !== 1) {
        const insertAt = Math.min(firstConstIdx, nonConstFactors.length);
        nonConstFactors.splice(insertAt, 0, { op: "*", node: { type: "NUMBER", value: folded } });
      }
    }

    return rebuildMultiplicative(nonConstFactors, overallSign);
  }

  return node;
}