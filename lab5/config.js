export const MATRIX_CONFIG = Object.freeze({
  peCount: 3,           
  topology: "ring",     
  transferTime: 1,      
  preloadInputs: true, 

  opTimes: Object.freeze({
    "+": 1,
    "-": 1,
    "*": 2,
    "/": 4,
    FUNC: 6,
  }),
});


export function getOperationDuration(opKey, config = MATRIX_CONFIG) {
  if (opKey in config.opTimes) {
    return config.opTimes[opKey];
  }
  if (opKey.startsWith("FUNC:")) {
    const funcName = opKey.slice(5);
    return config.opTimes[funcName] ?? config.opTimes.FUNC;
  }
  return 1;
}