import {
  day,
  InputError,
  paise,
  range,
  table,
  type CheckResult,
  type Period,
  type Upload,
} from "./input";

function span(a: number, b: number) {
  const date = (n: number) => new Date(n * 86400000);
  const show = (n: number) =>
    date(n).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  if (a === b) return show(a);
  const sameMonth =
    show(a).split(" ").slice(1).join() === show(b).split(" ").slice(1).join();
  return (sameMonth ? date(a).getUTCDate() : show(a)) + " to " + show(b);
}

export function bank(file: Upload, period: Period): CheckResult[] {
  const target = range(period);
  const declared = file.statementPeriod && range(file.statementPeriod);
  const { rows, column } = table(file.csv);
  const date = column("date"),
    balance = column("balance");
  const debit = column("debit", true),
    credit = column("credit", true);
  const split = debit >= 0 || credit >= 0;
  if (split && (debit < 0 || credit < 0))
    throw new InputError(
      "Include both debit and credit columns or a single signed amount column.",
    );
  const amount = column("amount", split);
  const entries = rows.map((row, i) => {
    const line = i + 2;
    const when = day(row[date].trim());
    if (declared && (when < declared.start || when > declared.end))
      throw new InputError(
        "Row " +
          line +
          " falls outside the statement dates. Check the statement period.",
      );
    if (split && !row[debit] && !row[credit])
      throw new InputError("Add the debit or credit for row " + line + ".");
    let delta: number;
    if (split) {
      const incoming = paise(row[credit] || "0", line);
      const outgoing = paise(row[debit] || "0", line);
      if (incoming && outgoing)
        throw new InputError(
          "Row " + line + " has both a debit and a credit. Please separate the transactions.",
        );
      delta = incoming - outgoing;
      if (amount >= 0 && row[amount] && paise(row[amount], line, true) !== delta)
        throw new InputError(
          "Check row " + line + ". The signed amount disagrees with the debit or credit.",
        );
    } else {
      delta = paise(row[amount], line, true);
    }
    return { when, delta, line, balance: paise(row[balance], line, true) };
  });
  if (entries[0].when > entries[entries.length - 1].when) entries.reverse();
  const first = entries[0].when,
    last = entries[entries.length - 1].when;
  const start = declared?.start ?? first,
    end = declared?.end ?? last;
  const results: CheckResult[] = [];
  const check = "bank_coverage";
  if (start <= target.start && end >= target.end) {
    results.push({
      check,
      status: "pass",
      message: declared
        ? "The statement dates cover the requested period."
        : "The transaction dates span the requested period.",
      details: { basis: declared ? "statement" : "transactions" },
    });
  } else {
    const missing: string[] = [];
    if (start > target.start)
      missing.push(span(target.start, Math.min(start - 1, target.end)));
    if (end < target.end)
      missing.push(span(Math.max(end + 1, target.start), target.end));
    for (const gap of missing) {
      results.push({
        check,
        status: declared ? "fail" : "warn",
        message: declared
          ? "Your statement covers " +
            span(start, end) +
            ". Please add " +
            gap +
            "."
          : "We can't confirm " +
            gap +
            " from transactions alone. Please provide the statement showing these dates.",
        details: { gap, basis: declared ? "statement" : "transactions" },
      });
    }
  }
  const breaks: number[] = [];
  for (let i = 1; i < entries.length; i++) {
    const prev = entries[i - 1],
      curr = entries[i];
    if (curr.when < prev.when)
      throw new InputError("Sort the statement by date and upload it again.");
    if (prev.balance + curr.delta !== curr.balance) breaks.push(curr.line);
  }
  results.push({
    check: "bank_balance",
    status: breaks.length ? "fail" : entries.length === 1 ? "warn" : "pass",
    message: breaks.length
      ? "The balance changes unexpectedly at row " +
        breaks[0] +
        ". Please check for missing transactions."
      : entries.length === 1
        ? "Only one transaction is visible. Please confirm the opening balance with your accountant."
        : "The running balances agree between rows.",
    details: { rows: breaks },
  });
  return results;
}
