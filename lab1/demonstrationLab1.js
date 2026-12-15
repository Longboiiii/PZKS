import { COLORS } from "./constants.js";
import { printAnalysisReport } from "./reporter.js";
import readline from "readline";

function runAllTests() {
  console.log(
    `${COLORS.BOLD}ДЕМОНСТРАЦІЯ РОБОТИ АНАЛІЗАТОРА ЛАБОРАТОРНА РОБОТА №1${COLORS.RESET}`,
  );

  const manualExample = "-a ++ b - 2v*func((t+2 -, sin(x/*2.01.2), )/8(-)**";
  printAnalysisReport(manualExample, "Контрольний приклад з методички");

  const validExample =
    "-a + b - 2 * func((t + 2), sin(x / 2.01), g()) / 8 * (-x + 0xAB - 0b101)";
  printAnalysisReport(validExample, "Приклад коректного виразу");

  const singleTests = [
    { id: "Одиночний тест #1", expr: "*a + nb -" },
    { id: "Одиночний тест #2", expr: "a ++ nb /* k -+/ g" },
    { id: "Одиночний тест #3", expr: "a^b$c - d#h + q%t + !b&(z|t)" },
    {
      id: "Одиночний тест #4",
      expr: "x + var1 + var_2 + _var_3 + var#4 + var!5 + 6var_ + $7 + ?8",
    },
    { id: "Одиночний тест #5", expr: "125 + 2nb - 0xAB * 0x0R + 0b010 * 0b20" },
    {
      id: "Одиночний тест #6",
      expr: "0.71/0.72.3 + .3 + 127.0.0.1*8. + 6.07ab - 9f.89hgt",
    },
    {
      id: "Одиночний тест #7",
      expr: ")a+b( -(g+h)(g-k))*()) + (-b(t-2*x*(5) + A[7][2-x]",
    },
    {
      id: "Одиночний тест #8",
      expr: "2(t) - f2(t) + g()/h(2, )*func(-t/q, f(4-t), -(x+2)*(y-2))",
    },
  ];

  singleTests.forEach((test) => printAnalysisReport(test.expr, test.id));
}

function startInteractiveCLI() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  console.log(
    `\n${COLORS.CYAN}------------------------------------------------------------${COLORS.RESET}`,
  );
  console.log(
    `${COLORS.BOLD}Інтерактивний режим: введіть арифметичний вираз (або 'exit' для виходу)${COLORS.RESET}`,
  );

  const promptUser = () => {
    rl.question(`\n${COLORS.GREEN}Введіть вираз > ${COLORS.RESET}`, (input) => {
      if (input.trim().toLowerCase() === "exit") {
        console.log("Роботу завершено.");
        rl.close();
        return;
      }
      printAnalysisReport(input, "Користувацький вираз");
      promptUser();
    });
  };

  promptUser();
}

runAllTests();
startInteractiveCLI();