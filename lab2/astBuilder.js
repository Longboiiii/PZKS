import { TOKEN_TYPES } from "../lab1/constants.js";

function parseNumericValue(raw) {
  const lower = raw.toLowerCase();
  if (lower.startsWith("0x")) return parseInt(lower, 16);
  if (lower.startsWith("0b")) return parseInt(lower.slice(2), 2);
  return parseFloat(raw);
}

export function buildInitialAST(tokens) {
  let pos = 0;

  const peek = () => tokens[pos] || null;
  const consume = () => tokens[pos++];

  function parseExpression() {
    let left = parseTerm();

    while (peek() && peek().type === TOKEN_TYPES.OPERATOR && (peek().value === "+" || peek().value === "-")) {
      const op = consume().value;
      const right = parseTerm();
      left = { type: "BINARY", op, left, right };
    }

    return left;
  }

  function parseTerm() {
    let left = parseUnary();

    while (peek() && peek().type === TOKEN_TYPES.OPERATOR && (peek().value === "*" || peek().value === "/")) {
      const op = consume().value;
      const right = parseUnary();
      left = { type: "BINARY", op, left, right };
    }

    return left;
  }

  function parseUnary() {
    if (peek() && peek().type === TOKEN_TYPES.OPERATOR && (peek().value === "+" || peek().value === "-")) {
      const op = consume().value;
      const operand = parseUnary();
      return { type: "UNARY", op, operand };
    }
    return parsePower();
  }

  function parsePower() {
    let base = parsePrimary();

    if (peek() && peek().type === TOKEN_TYPES.OPERATOR && peek().value === "^") {
      consume();
      const exponent = parseUnary();
      return { type: "BINARY", op: "^", left: base, right: exponent };
    }

    return base;
  }

  function parsePrimary() {
    const token = peek();

    if (token.type === TOKEN_TYPES.NUMBER) {
      consume();
      return { type: "NUMBER", value: parseNumericValue(token.value), raw: token.value };
    }

    if (token.type === TOKEN_TYPES.IDENTIFIER) {
      consume();
      // Якщо після ідентифікатора йде '(' — це виклик функції
      if (peek() && peek().type === TOKEN_TYPES.LPAREN) {
        consume(); // '('
        const args = [];
        if (peek() && peek().type !== TOKEN_TYPES.RPAREN) {
          args.push(parseExpression());
          while (peek() && peek().type === TOKEN_TYPES.COMMA) {
            consume(); 
            args.push(parseExpression());
          }
        }
        consume();
        return { type: "FUNC", name: token.value, args };
      }
      return { type: "VAR", name: token.value };
    }

    if (token.type === TOKEN_TYPES.LPAREN) {
      consume();
      const expr = parseExpression();
      consume();
      return expr;
    }

    throw new Error(`Неочікуваний токен '${token?.value}' на позиції ${token?.pos}`);
  }

  return parseExpression();
}