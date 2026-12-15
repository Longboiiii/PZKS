export { createError, isAlpha, isDigit, isAlphaNumeric };

function createError(pos, message, type = "СИНТАКСИЧНА") {
  return { pos, message, type };
}

function isAlpha(ch) {
  return /^[a-zA-Z_]$/.test(ch);
}

function isDigit(ch) {
  return /^[0-9]$/.test(ch);
}

function isAlphaNumeric(ch) {
  return /^[a-zA-Z0-9_]$/.test(ch);
}
