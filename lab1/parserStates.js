import { TOKEN_TYPES, FSM_STATES, UNARY_OPERATORS } from "./constants.js";
export { StartState, AfterUnaryState, AfterOperandState, AfterOperatorState, AfterLparenState, AfterFuncLparenState, AfterCommaState };
import { createError } from "./utils.js";

function handleCommaTransition(token, parenStack, syntaxErrors, suppressMisplacedError = false) {
  if (parenStack.length === 0) {
    if (!suppressMisplacedError) {
      syntaxErrors.push(createError(token.pos, `Неочікуваний роздільник ',' поза викликом функції на позиції ${token.pos}`));
    }
    return;
  }

  const hasEnclosingFunc = parenStack.some((item) => item.isFunc);
  if (hasEnclosingFunc) {
    while (parenStack.length > 0 && !parenStack[parenStack.length - 1].isFunc) {
      const unclosed = parenStack.pop();
      syntaxErrors.push(createError(unclosed.pos, `Відкриваюча дужка не має парної закриваючої на позиції ${unclosed.pos}`));
    }
  } else if (!suppressMisplacedError) {
    syntaxErrors.push(createError(token.pos, `Неочікуваний роздільник ',' всередині звичайних дужок (не є функцією) на позиції ${token.pos}`));
  }
}

class BaseState {
  process(token, context) {
    throw new Error("Метод process() має бути реалізований");
  }

  checkEOF(context) {}
}

class StartState extends BaseState {
  process(token, context) {
    if (token.type === TOKEN_TYPES.OPERATOR) {
      if (UNARY_OPERATORS.has(token.value)) {
        return FSM_STATES.AFTER_UNARY;
      } else {
        context.addError(token.pos, `Некоректний початок виразу з бінарного оператора '${token.value}' на позиції ${token.pos}`);
        return FSM_STATES.AFTER_OPERATOR;
      }
    } else if (token.type === TOKEN_TYPES.IDENTIFIER || token.type === TOKEN_TYPES.NUMBER) {
      return FSM_STATES.AFTER_OPERAND;
    } else if (token.type === TOKEN_TYPES.LPAREN) {
      context.parenStack.push({ pos: token.pos, isFunc: false, funcName: null });
      return FSM_STATES.AFTER_LPAREN;
    } else if (token.type === TOKEN_TYPES.RPAREN) {
      context.addError(token.pos, `Неочікувана закриваюча дужка ')' на початку виразу на позиції ${token.pos}`);
      return FSM_STATES.START;
    } else if (token.type === TOKEN_TYPES.COMMA) {
      context.addError(token.pos, `Неочікуваний токен ',' на початку виразу на позиції ${token.pos}`);
      return FSM_STATES.START;
    }
  }
}

class AfterUnaryState extends BaseState {
  process(token, context) {
    if (token.type === TOKEN_TYPES.IDENTIFIER || token.type === TOKEN_TYPES.NUMBER) {
      return FSM_STATES.AFTER_OPERAND;
    } else if (token.type === TOKEN_TYPES.LPAREN) {
      context.parenStack.push({ pos: token.pos, isFunc: false, funcName: null });
      return FSM_STATES.AFTER_LPAREN;
    } else if (token.type === TOKEN_TYPES.OPERATOR) {
      context.addError(token.pos, `Неочікуваний оператор '${token.value}' після унарного оператора '${context.prevToken.value}' на позиції ${token.pos}`);
      return FSM_STATES.AFTER_UNARY;
    } else if (token.type === TOKEN_TYPES.RPAREN) {
      context.addError(token.pos, `Неочікуваний токен ')' після оператора '${context.prevToken.value}' на позиції ${token.pos}`);
      if (context.parenStack.length > 0) context.parenStack.pop();
      return FSM_STATES.AFTER_OPERAND;
    } else if (token.type === TOKEN_TYPES.COMMA) {
      context.addError(token.pos, `Неочікуваний токен ',' після оператора '${context.prevToken.value}' на позиції ${token.pos}`);
      return FSM_STATES.AFTER_COMMA;
    }
  }

  checkEOF(context) {
    context.addError(context.exprLength, `Неочікуваний кінець виразу після оператора '${context.prevToken.value}' на позиції ${context.exprLength}`);
  }
}

class AfterOperandState extends BaseState {
  process(token, context) {
    if (token.type === TOKEN_TYPES.OPERATOR) {
      return FSM_STATES.AFTER_OPERATOR;
    } else if (token.type === TOKEN_TYPES.LPAREN) {
      if (context.prevToken && context.prevToken.type === TOKEN_TYPES.IDENTIFIER) {
        context.parenStack.push({ pos: token.pos, isFunc: true, funcName: context.prevToken.value });
        return FSM_STATES.AFTER_FUNC_LPAREN;
      } else if (context.prevToken && context.prevToken.type === TOKEN_TYPES.NUMBER) {
        context.addError(context.prevToken.pos, `Некоректний ідентифікатор функції '${context.prevToken.value}' на позиції ${context.prevToken.pos}`);
        context.parenStack.push({ pos: token.pos, isFunc: true, funcName: context.prevToken.value });
        return FSM_STATES.AFTER_FUNC_LPAREN;
      } else {
        context.addError(token.pos, `Пропущено оператор перед відкриваючою дужкою '(' на позиції ${token.pos}`);
        context.parenStack.push({ pos: token.pos, isFunc: false, funcName: null });
        return FSM_STATES.AFTER_LPAREN;
      }
    } else if (token.type === TOKEN_TYPES.RPAREN) {
      if (context.parenStack.length === 0) {
        context.addError(token.pos, `Закриваюча дужка ')' не має парної відкриваючої на позиції ${token.pos}`);
      } else {
        context.parenStack.pop();
      }
      return FSM_STATES.AFTER_OPERAND;
    } else if (token.type === TOKEN_TYPES.COMMA) {
      handleCommaTransition(token, context.parenStack, context.errors);
      return FSM_STATES.AFTER_COMMA;
    } else if (token.type === TOKEN_TYPES.IDENTIFIER || token.type === TOKEN_TYPES.NUMBER) {
      context.addError(token.pos, `Пропущено оператор перед '${token.value}' на позиції ${token.pos}`);
      return FSM_STATES.AFTER_OPERAND;
    }
  }
}

class AfterOperatorState extends BaseState {
  process(token, context) {
    if (token.type === TOKEN_TYPES.IDENTIFIER || token.type === TOKEN_TYPES.NUMBER) {
      return FSM_STATES.AFTER_OPERAND;
    } else if (token.type === TOKEN_TYPES.LPAREN) {
      context.parenStack.push({ pos: token.pos, isFunc: false, funcName: null });
      return FSM_STATES.AFTER_LPAREN;
    } else if (token.type === TOKEN_TYPES.OPERATOR) {
      context.addError(token.pos, `Неочікуваний оператор '${token.value}' після оператора '${context.prevToken.value}' на позиції ${token.pos}`);
      return FSM_STATES.AFTER_OPERATOR;
    } else if (token.type === TOKEN_TYPES.RPAREN) {
      context.addError(token.pos, `Неочікуваний токен ')' після оператора '${context.prevToken.value}' на позиції ${token.pos}`);
      if (context.parenStack.length > 0) context.parenStack.pop();
      return FSM_STATES.AFTER_OPERAND;
    } else if (token.type === TOKEN_TYPES.COMMA) {
      context.addError(token.pos, `Неочікуваний токен ',' після оператора '${context.prevToken.value}' на позиції ${token.pos}`);
      handleCommaTransition(token, context.parenStack, context.errors, true);
      return FSM_STATES.AFTER_COMMA;
    }
  }

  checkEOF(context) {
    context.addError(context.exprLength, `Неочікуваний кінець виразу після оператора '${context.prevToken.value}' на позиції ${context.exprLength}`);
  }
}

class AfterLparenState extends BaseState {
  process(token, context) {
    if (token.type === TOKEN_TYPES.OPERATOR) {
      if (UNARY_OPERATORS.has(token.value)) {
        return FSM_STATES.AFTER_UNARY;
      } else {
        context.addError(token.pos, `Неочікуваний оператор '${token.value}' після відкриваючої дужки '(' на позиції ${token.pos}`);
        return FSM_STATES.AFTER_OPERATOR;
      }
    } else if (token.type === TOKEN_TYPES.IDENTIFIER || token.type === TOKEN_TYPES.NUMBER) {
      return FSM_STATES.AFTER_OPERAND;
    } else if (token.type === TOKEN_TYPES.LPAREN) {
      context.parenStack.push({ pos: token.pos, isFunc: false, funcName: null });
      return FSM_STATES.AFTER_LPAREN;
    } else if (token.type === TOKEN_TYPES.RPAREN) {
      context.addError(token.pos, `Порожні дужки '()' без виклику функції на позиції ${token.pos}`);
      if (context.parenStack.length > 0) context.parenStack.pop();
      return FSM_STATES.AFTER_OPERAND;
    } else if (token.type === TOKEN_TYPES.COMMA) {
      context.addError(token.pos, `Неочікуваний токен ',' одразу після '(' на позиції ${token.pos}`);
      return FSM_STATES.AFTER_COMMA;
    }
  }
}

class AfterFuncLparenState extends BaseState {
  process(token, context) {
    if (token.type === TOKEN_TYPES.RPAREN) {
      context.parenStack.pop();
      return FSM_STATES.AFTER_OPERAND;
    } else if (token.type === TOKEN_TYPES.OPERATOR) {
      if (UNARY_OPERATORS.has(token.value)) {
        return FSM_STATES.AFTER_UNARY;
      } else {
        context.addError(token.pos, `Неочікуваний оператор '${token.value}' на початку аргументу функції на позиції ${token.pos}`);
        return FSM_STATES.AFTER_OPERATOR;
      }
    } else if (token.type === TOKEN_TYPES.IDENTIFIER || token.type === TOKEN_TYPES.NUMBER) {
      return FSM_STATES.AFTER_OPERAND;
    } else if (token.type === TOKEN_TYPES.LPAREN) {
      context.parenStack.push({ pos: token.pos, isFunc: false, funcName: null });
      return FSM_STATES.AFTER_LPAREN;
    } else if (token.type === TOKEN_TYPES.COMMA) {
      context.addError(token.pos, `Пропущено перший аргумент функції перед ',' на позиції ${token.pos}`);
      return FSM_STATES.AFTER_COMMA;
    }
  }
}

class AfterCommaState extends BaseState {
  process(token, context) {
    if (token.type === TOKEN_TYPES.OPERATOR) {
      if (UNARY_OPERATORS.has(token.value)) {
        return FSM_STATES.AFTER_UNARY;
      } else {
        context.addError(token.pos, `Неочікуваний оператор '${token.value}' після ',' на позиції ${token.pos}`);
        return FSM_STATES.AFTER_OPERATOR;
      }
    } else if (token.type === TOKEN_TYPES.IDENTIFIER || token.type === TOKEN_TYPES.NUMBER) {
      return FSM_STATES.AFTER_OPERAND;
    } else if (token.type === TOKEN_TYPES.LPAREN) {
      context.parenStack.push({ pos: token.pos, isFunc: false, funcName: null });
      return FSM_STATES.AFTER_LPAREN;
    } else if (token.type === TOKEN_TYPES.RPAREN) {
      context.addError(token.pos, `Пропущено аргумент функції, знайдено ')' на позиції ${token.pos}`);
      if (context.parenStack.length > 0) context.parenStack.pop();
      return FSM_STATES.AFTER_OPERAND;
    } else if (token.type === TOKEN_TYPES.COMMA) {
      context.addError(token.pos, `Пропущено аргумент функції між комами ',' на позиції ${token.pos}`);
      return FSM_STATES.AFTER_COMMA;
    }
  }

  checkEOF(context) {
    context.addError(context.exprLength, `Неочікуваний кінець виразу після ',' на позиції ${context.exprLength}`);
  }
}
