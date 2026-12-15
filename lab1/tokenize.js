import { TOKEN_TYPES, BINARY_OPERATORS } from "./constants.js";
import { createError, isAlpha, isDigit, isAlphaNumeric } from "./utils.js";
export { tokenize };

function tokenize(expr) {
  const tokens = [];
  const lexicalErrors = [];
  let i = 0;
  const n = expr.length;

  while (i < n) {
    const ch = expr[i];

    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    if (ch === "(") {
      tokens.push({ type: TOKEN_TYPES.LPAREN, value: "(", pos: i });
      i++;
      continue;
    }
    if (ch === ")") {
      tokens.push({ type: TOKEN_TYPES.RPAREN, value: ")", pos: i });
      i++;
      continue;
    }
    if (ch === ",") {
      tokens.push({ type: TOKEN_TYPES.COMMA, value: ",", pos: i });
      i++;
      continue;
    }

    if (BINARY_OPERATORS.has(ch)) {
      tokens.push({ type: TOKEN_TYPES.OPERATOR, value: ch, pos: i });
      i++;
      continue;
    }

    if (isDigit(ch) || ch === ".") {
      const startPos = i;
      let rawValue = "";

      if (ch === ".") {
        lexicalErrors.push(
          createError(
            startPos,
            `Неповний формат дробового числа (відсутня ціла частина перед ".") на позиції ${startPos}`,
            "ЛЕКСИЧНА",
          ),
        );
      }

      if (
        ch === "0" &&
        i + 1 < n &&
        (expr[i + 1] === "x" ||
          expr[i + 1] === "X" ||
          expr[i + 1] === "b" ||
          expr[i + 1] === "B")
      ) {
        const prefix = expr.slice(i, i + 2);
        rawValue += prefix;
        i += 2;
        const isHex = prefix.toLowerCase() === "0x";
        const validRegex = isHex ? /^[0-9a-fA-F]$/ : /^[01]$/;

        if (i >= n || !isAlphaNumeric(expr[i])) {
          lexicalErrors.push(
            createError(
              startPos,
              `Неповна ${isHex ? "шістнадцяткова" : "двійкова"} константа '${rawValue}' на позиції ${startPos}`,
              "ЛЕКСИЧНА",
            ),
          );
        } else {
          let hasInvalidDigit = false;
          while (i < n && isAlphaNumeric(expr[i])) {
            if (!validRegex.test(expr[i]) && !hasInvalidDigit) {
              lexicalErrors.push(
                createError(
                  startPos,
                  `Некоректний символ '${expr[i]}' у константі '${rawValue + expr[i]}' на позиції ${startPos}`,
                  "ЛЕКСИЧНА",
                ),
              );
              hasInvalidDigit = true;
            }
            rawValue += expr[i];
            i++;
          }
        }
        tokens.push({
          type: TOKEN_TYPES.NUMBER,
          value: rawValue,
          pos: startPos,
        });
        continue;
      }

      let dotCount = 0;
      let hasLetters = false;

      while (i < n && (isAlphaNumeric(expr[i]) || expr[i] === ".")) {
        if (expr[i] === ".") {
          dotCount++;
          if (dotCount > 1) {
            lexicalErrors.push(
              createError(
                i,
                `Зайва десяткова крапка в дробовому числі на позиції ${i}`,
                "ЛЕКСИЧНА",
              ),
            );
          }
        } else if (isAlpha(expr[i])) {
          hasLetters = true;
        }
        rawValue += expr[i];
        i++;
      }

      if (rawValue.endsWith(".") && rawValue.length > 1) {
        lexicalErrors.push(
          createError(
            i - 1,
            `Неповний формат дробового числа '${rawValue}' (відсутня дробова частина після '.') на позиції ${i - 1}`,
            "ЛЕКСИЧНА",
          ),
        );
      }

      if (hasLetters) {
        lexicalErrors.push(
          createError(
            startPos,
            `Некоректний ідентифікатор '${rawValue}' на позиції ${startPos}`,
            "ЛЕКСИЧНА",
          ),
        );
        tokens.push({
          type: TOKEN_TYPES.IDENTIFIER,
          value: rawValue,
          pos: startPos,
        });
      } else {
        tokens.push({
          type: TOKEN_TYPES.NUMBER,
          value: rawValue,
          pos: startPos,
        });
      }
      continue;
    }

    if (isAlpha(ch)) {
      const startPos = i;
      let ident = "";
      while (i < n && isAlphaNumeric(expr[i])) {
        ident += expr[i];
        i++;
      }
      tokens.push({
        type: TOKEN_TYPES.IDENTIFIER,
        value: ident,
        pos: startPos,
      });
      continue;
    }

    lexicalErrors.push(
      createError(
        i,
        `Невідомий або недопустимий символ '${ch}' на позиції ${i}`,
        "ЛЕКСИЧНА",
      ),
    );
    tokens.push({ type: TOKEN_TYPES.UNKNOWN, value: ch, pos: i });
    i++;
  }

  return { tokens, lexicalErrors };
}