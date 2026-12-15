import { TOKEN_TYPES, FSM_STATES } from "./constants.js";
import { createError } from "./utils.js";
import { StartState, AfterUnaryState, AfterOperandState, AfterOperatorState, AfterLparenState, AfterFuncLparenState, AfterCommaState } from "./parserStates.js";


class SyntaxContext {
  constructor(exprLength) {
    this.exprLength = exprLength;
    this.errors = [];
    this.parenStack = [];
    this.prevToken = null;
    this.state = stateInstances[FSM_STATES.START];
  }

  changeState(stateEnum) {
    if (stateEnum && stateInstances[stateEnum]) {
      this.state = stateInstances[stateEnum];
    }
  }

  addError(pos, msg) {
    this.errors.push(createError(pos, msg, "СИНТАКСИЧНА"));
  }
}


const stateInstances = {
  [FSM_STATES.START]: new StartState(),
  [FSM_STATES.AFTER_UNARY]: new AfterUnaryState(),
  [FSM_STATES.AFTER_OPERAND]: new AfterOperandState(),
  [FSM_STATES.AFTER_OPERATOR]: new AfterOperatorState(),
  [FSM_STATES.AFTER_LPAREN]: new AfterLparenState(),
  [FSM_STATES.AFTER_FUNC_LPAREN]: new AfterFuncLparenState(),
  [FSM_STATES.AFTER_COMMA]: new AfterCommaState(),
};

export function analyzeSyntaxFSM(tokens, exprLength) {
  const context = new SyntaxContext(exprLength);

  for (const token of tokens) {
    if (token.type === TOKEN_TYPES.UNKNOWN) {
      context.prevToken = token;
      continue;
    }

    const nextStateEnum = context.state.process(token, context);
    context.changeState(nextStateEnum);

    context.prevToken = token;
  }

  if (tokens.length === 0) {
    context.addError(0, "Вираз порожній");
  } else {
    context.state.checkEOF(context);
  }

  while (context.parenStack.length > 0) {
    const unclosed = context.parenStack.pop();
    context.addError(unclosed.pos, `Відкриваюча дужка не має парної закриваючої на позиції ${unclosed.pos}`);
  }

  return context.errors;
}