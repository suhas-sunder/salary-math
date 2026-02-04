import { useMemo, useEffect, useState } from "react";
import type { Route } from "./+types/home";

export const meta: Route.MetaFunction = () => [
  {
    title:
      "Salary & Hourly Pay Converter | Unadjusted vs Holiday-Adjusted Results",
  },
  {
    name: "description",
    content:
      "Convert salary and wages across hourly, daily, weekly, biweekly, semi-monthly, monthly, quarterly, and annual periods. Compare unadjusted pay vs holiday/vacation-adjusted equivalents with clear assumptions and exact decimals.",
  },
  {
    name: "keywords",
    content:
      "salary to hourly, hourly to salary, salary to daily, salary to weekly, salary to biweekly, salary to semi-monthly, salary to monthly, salary to quarterly, wage converter, annualized pay, holiday adjusted salary",
  },
  { name: "robots", content: "index,follow" },
  { name: "author", content: "SalaryMath.com" },
  { name: "theme-color", content: "#f8fafc" },

  { property: "og:type", content: "website" },
  {
    property: "og:title",
    content:
      "Salary & Hourly Pay Converter | Unadjusted vs Holiday-Adjusted Results",
  },
  {
    property: "og:description",
    content:
      "Convert salary and wages across periods and compare unadjusted pay vs holiday/vacation-adjusted results with exact decimals and transparent assumptions.",
  },
  { property: "og:url", content: "https://www.salarymath.com" },
  { property: "og:site_name", content: "SalaryMath.com" },
  { property: "og:image", content: "https://www.salarymath.com/og-image.jpg" },

  { name: "twitter:card", content: "summary_large_image" },
  {
    name: "twitter:title",
    content: "Salary & Hourly Pay Converter | Unadjusted vs Adjusted Results",
  },
  {
    name: "twitter:description",
    content:
      "Convert salary and wages across periods and compare unadjusted vs holiday/vacation-adjusted pay with exact decimals.",
  },
  { name: "twitter:image", content: "https://www.salarymath.com/og-image.jpg" },

  { tagName: "link", rel: "canonical", href: "https://www.salarymath.com" },
];

type Period =
  | "hourly"
  | "daily"
  | "weekly"
  | "biweekly"
  | "semiMonthly"
  | "monthly"
  | "quarterly"
  | "annual";

const PERIOD_LABEL: Record<Period, string> = {
  hourly: "Hourly",
  daily: "Daily",
  weekly: "Weekly",
  biweekly: "Every 2 weeks",
  semiMonthly: "Semi-monthly",
  monthly: "Monthly",
  quarterly: "Quarterly",
  annual: "Annual",
};

const PERIOD_ORDER: Period[] = [
  "hourly",
  "daily",
  "weekly",
  "biweekly",
  "semiMonthly",
  "monthly",
  "quarterly",
  "annual",
];

const CURRENCY_OPTIONS: Array<{ code: string; label: string }> = [
  { code: "USD", label: "USD" },
  { code: "CAD", label: "CAD" },
  { code: "EUR", label: "EUR" },
  { code: "GBP", label: "GBP" },
  { code: "AUD", label: "AUD" },
  { code: "NZD", label: "NZD" },
  { code: "JPY", label: "JPY" },
  { code: "CNY", label: "CNY" },
  { code: "HKD", label: "HKD" },
  { code: "SGD", label: "SGD" },
  { code: "INR", label: "INR" },
  { code: "KRW", label: "KRW" },
  { code: "CHF", label: "CHF" },
  { code: "SEK", label: "SEK" },
  { code: "NOK", label: "NOK" },
  { code: "DKK", label: "DKK" },
  { code: "MXN", label: "MXN" },
  { code: "BRL", label: "BRL" },
];

function safeJsonParseBoolean(value: string | null, fallback: boolean) {
  if (value === null) return fallback;
  try {
    const parsed = JSON.parse(value);
    return typeof parsed === "boolean" ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function safePeriod(value: string | null, fallback: Period): Period {
  if (!value) return fallback;
  const v = value as Period;
  return PERIOD_ORDER.includes(v) ? v : fallback;
}

function safeCurrency(value: string | null, fallback: string): string {
  if (!value) return fallback;
  const v = value.toUpperCase();
  return CURRENCY_OPTIONS.some((c) => c.code === v) ? v : fallback;
}

function safeDisplayDecimals(value: string | null, fallback: 0 | 2 | 4 | 6) {
  if (value === null) return fallback;
  const n = Number(value);
  if (n === 0 || n === 2 || n === 4 || n === 6) return n as 0 | 2 | 4 | 6;
  return fallback;
}

/**
 * Decimal-safe math (no float drift in computation).
 * We parse user input to a scaled integer (micro-units) and keep all conversions as rational BigInt.
 */
const SCALE = 1_000_000n; // 6 decimal places preserved end-to-end

function gcdBigInt(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x === 0n ? 1n : x;
}

type Rational = { n: bigint; d: bigint }; // n/d

function normRational(r: Rational): Rational {
  if (r.d === 0n) return { n: 0n, d: 1n };
  let n = r.n;
  let d = r.d;
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  const g = gcdBigInt(n, d);
  return { n: n / g, d: d / g };
}

function mulR(a: Rational, b: Rational): Rational {
  return normRational({ n: a.n * b.n, d: a.d * b.d });
}

function addR(a: Rational, b: Rational): Rational {
  return normRational({ n: a.n * b.d + b.n * a.d, d: a.d * b.d });
}

function subR(a: Rational, b: Rational): Rational {
  return normRational({ n: a.n * b.d - b.n * a.d, d: a.d * b.d });
}

function divR(a: Rational, b: Rational): Rational {
  if (b.n === 0n) return { n: 0n, d: 1n };
  return normRational({ n: a.n * b.d, d: a.d * b.n });
}

function fromScaledUnits(scaled: bigint): Rational {
  return { n: scaled, d: SCALE };
}

function toScaledUnits(r: Rational): bigint {
  const rr = normRational(r);
  return (rr.n * SCALE) / rr.d;
}

function absBigInt(x: bigint) {
  return x < 0n ? -x : x;
}

function roundScaledToDigits(scaled: bigint, digits: number): bigint {
  const d = Math.max(0, Math.min(6, digits));
  const drop = 6 - d;
  const factor = 10n ** BigInt(drop);
  const half = factor / 2n;

  const neg = scaled < 0n;
  const x = absBigInt(scaled);
  const rounded = (x + half) / factor;
  const back = rounded * factor;
  return neg ? -back : back;
}

function scaledToDecimalString(
  scaled: bigint,
  digits: number,
  opts?: { fixed?: boolean; trimTrailingZeros?: boolean },
): string {
  const d = Math.max(0, Math.min(6, digits));
  const neg = scaled < 0n;
  const x = absBigInt(scaled);

  const intPart = x / SCALE;
  const fracPart = x % SCALE;

  const fracStr6 = fracPart.toString().padStart(6, "0");
  const fracStr = d === 0 ? "" : fracStr6.slice(0, d);

  let out = d === 0 ? intPart.toString() : `${intPart.toString()}.${fracStr}`;

  if (opts?.trimTrailingZeros && d > 0) {
    out = out.replace(/(\.\d*?[1-9])0+$/u, "$1").replace(/\.0+$/u, "");
  }

  if (opts?.fixed && d > 0) {
    const m = out.match(/^(-?\d+)(?:\.(\d+))?$/u);
    if (m) {
      const a = m[1];
      const b = (m[2] ?? "").padEnd(d, "0").slice(0, d);
      out = `${a}.${b}`;
    }
  }

  return neg ? `-${out}` : out;
}

/**
 * Robust money/decimal parsing.
 * Rules:
 * - Keep the raw string until validated
 * - Accept: "$1,234.56", "1 234.56", "1250.50", ".5", "12."
 * - Accept comma-decimal ONLY when it is clearly a decimal (exactly 2 digits after comma), like "1250,50"
 * - Reject ambiguous comma usage like "1,2" or "1,234,56"
 * - Reject negatives
 */
function parseMoneyToScaled(input: string): {
  ok: boolean;
  scaled?: bigint;
  normalized?: string;
  error?: string;
} {
  const raw = input.trim();
  if (!raw) return { ok: false, error: "Enter an amount." };

  const sanitized = raw.replace(/[^\d.,+\-()\s$€£¥₹₩₽₫₴₱₦₲₵₡₺₸]/g, "");

  const isParenNeg =
    sanitized.includes("(") &&
    sanitized.includes(")") &&
    !sanitized.includes("-");
  const noParens = sanitized.replace(/[()]/g, "");

  const s0 = noParens.replace(/[$€£¥₹₩₽₫₴₱₦₲₵₡₺₸]/g, "").replace(/\s+/g, "");

  if (!s0) return { ok: false, error: "Enter an amount." };

  const signCount = (s0.match(/[+\-]/g) ?? []).length;
  if (signCount > 1) {
    return {
      ok: false,
      error: "That number format looks unclear. Remove extra + or - signs.",
    };
  }

  let s = s0;
  const hasMinus = s.includes("-");
  s = s.replace(/[+\-]/g, "");
  const isNegative = isParenNeg || hasMinus;

  if (isNegative) {
    return { ok: false, error: "Amount cannot be negative." };
  }

  if (!s) {
    return {
      ok: false,
      error: "That number format looks unclear. Try 1250.50 or 1,250.50.",
    };
  }

  const lastDot = s.lastIndexOf(".");
  const lastComma = s.lastIndexOf(",");
  if (lastDot !== -1 && lastComma !== -1) {
    const decimalSep = lastDot > lastComma ? "." : ",";
    const thousandsSep = decimalSep === "." ? "," : ".";
    s = s.split(thousandsSep).join("");
    if (decimalSep === ",") s = s.replace(",", ".");
    if ((s.match(/\./g) ?? []).length > 1) {
      return {
        ok: false,
        error:
          "That number format is ambiguous. Use only one decimal separator (like 1250.50).",
      };
    }
  } else if (lastComma !== -1 && lastDot === -1) {
    const commaCount = (s.match(/,/g) ?? []).length;
    if (commaCount !== 1) {
      return {
        ok: false,
        error:
          "That comma format is ambiguous. Use a dot for decimals (example: 1250.50).",
      };
    }
    const parts = s.split(",");
    const right = parts[1] ?? "";
    if (right.length !== 2) {
      return {
        ok: false,
        error:
          "That comma-decimal format is ambiguous. Use 2 digits after the comma (example: 1250,50) or use a dot (1250.50).",
      };
    }
    s = `${parts[0]}.${right}`;
  } else {
    if ((s.match(/\./g) ?? []).length > 1) {
      return {
        ok: false,
        error: "That number format looks unclear. Try 1250.50 or 1,250.50.",
      };
    }
    s = s.replace(/,/g, "");
  }

  if (s.startsWith(".")) s = `0${s}`;
  if (s.endsWith(".")) s = `${s}0`;

  if (!/^\d+(\.\d+)?$/u.test(s)) {
    return {
      ok: false,
      error:
        "That number format looks unclear. Try 1250.50 or 1,250.50 (and avoid mixed separators).",
    };
  }

  const [intStr, fracStrRaw = ""] = s.split(".");
  const fracStr = fracStrRaw.slice(0, 6);
  const fracPadded = fracStr.padEnd(6, "0");

  const intPart = BigInt(intStr || "0");
  const fracPart = BigInt(fracPadded || "0");

  const scaled = intPart * SCALE + fracPart;

  const maxScaled = 1_000_000_000n * SCALE;
  if (scaled > maxScaled) {
    return {
      ok: false,
      error:
        "That value is extremely large. Please enter a smaller amount (under 1,000,000,000).",
    };
  }

  return { ok: true, scaled, normalized: s };
}

function formatMoneyFromDecimalString(
  decimalStr: string,
  currency: string,
  opts: { minimumFractionDigits: number; maximumFractionDigits: number },
) {
  const n = Number(decimalStr);
  if (!Number.isFinite(n)) return "—";
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency,
    minimumFractionDigits: opts.minimumFractionDigits,
    maximumFractionDigits: opts.maximumFractionDigits,
  }).format(n);
}

function formatGroupedNumberFromDecimalString(
  decimalStr: string,
  opts: { minimumFractionDigits: number; maximumFractionDigits: number },
) {
  const n = Number(decimalStr);
  if (!Number.isFinite(n)) return "";
  return new Intl.NumberFormat(undefined, {
    useGrouping: true,
    minimumFractionDigits: opts.minimumFractionDigits,
    maximumFractionDigits: opts.maximumFractionDigits,
  }).format(n);
}

function safeEnvIsDev(): boolean {
  try {
    const v = (import.meta as any)?.env?.DEV;
    return Boolean(v);
  } catch {
    return false;
  }
}

function parsePositiveAssumptionToScaled(
  input: string,
  label: string,
  opts?: { allowZero?: boolean; max?: number },
): { ok: boolean; scaled?: bigint; error?: string } {
  const p = parseMoneyToScaled(input);
  if (!p.ok || p.scaled === undefined) {
    return { ok: false, error: p.error ?? `Enter a valid ${label}.` };
  }

  const scaled = p.scaled;
  if (!opts?.allowZero && scaled === 0n) {
    return { ok: false, error: `${label} must be greater than 0.` };
  }
  if (opts?.max !== undefined) {
    const maxScaled = BigInt(Math.floor(opts.max * 1_000_000)) * 1n;
    if (scaled > maxScaled) {
      return { ok: false, error: `${label} is unusually large.` };
    }
  }
  return { ok: true, scaled };
}

function convertUsingAnnual(
  amount: Rational,
  from: Period,
  to: Period,
  hoursPerWeek: Rational,
  weeksPerYear: Rational,
  workdaysPerWeek: Rational,
): Rational {
  const hoursPerYear = mulR(hoursPerWeek, weeksPerYear);
  const workdaysPerYear = mulR(workdaysPerWeek, weeksPerYear);

  const toAnnual = (a: Rational, p: Period): Rational => {
    if (p === "annual") return a;
    if (p === "monthly") return mulR(a, { n: 12n, d: 1n });
    if (p === "semiMonthly") return mulR(a, { n: 24n, d: 1n });
    if (p === "quarterly") return mulR(a, { n: 4n, d: 1n });
    if (p === "weekly") return mulR(a, weeksPerYear);
    if (p === "biweekly") return mulR(a, divR(weeksPerYear, { n: 2n, d: 1n }));
    if (p === "daily") return mulR(a, workdaysPerYear);
    return mulR(a, hoursPerYear); // hourly
  };

  const fromAnnual = (a: Rational, p: Period): Rational => {
    if (p === "annual") return a;
    if (p === "monthly") return divR(a, { n: 12n, d: 1n });
    if (p === "semiMonthly") return divR(a, { n: 24n, d: 1n });
    if (p === "quarterly") return divR(a, { n: 4n, d: 1n });
    if (p === "weekly") return divR(a, weeksPerYear);
    if (p === "biweekly") return divR(a, divR(weeksPerYear, { n: 2n, d: 1n }));
    if (p === "daily") return divR(a, workdaysPerYear);
    return divR(a, hoursPerYear); // hourly
  };

  if (from === to) return amount;
  const annual = toAnnual(amount, from);
  return fromAnnual(annual, to);
}

function periodKeyLabel(p: Period) {
  return PERIOD_LABEL[p].toLowerCase();
}

export default function Home() {
  const [amount, setAmount] = useState<string>(() => {
    if (typeof window === "undefined") return "60000";
    return localStorage.getItem("rc_amount") ?? "60000";
  });

  const [amountFocused, setAmountFocused] = useState<boolean>(false);

  const [from, setFrom] = useState<Period>(() => {
    if (typeof window === "undefined") return "annual";
    return safePeriod(localStorage.getItem("rc_from"), "annual");
  });

  const [to, setTo] = useState<Period>(() => {
    if (typeof window === "undefined") return "hourly";
    return safePeriod(localStorage.getItem("rc_to"), "hourly");
  });

  const [currency, setCurrency] = useState<string>(() => {
    if (typeof window === "undefined") return "USD";
    return safeCurrency(localStorage.getItem("rc_currency"), "USD");
  });

  const [roundForDisplay, setRoundForDisplay] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    return safeJsonParseBoolean(localStorage.getItem("rc_rounding"), true);
  });

  const [displayDecimals, setDisplayDecimals] = useState<0 | 2 | 4 | 6>(() => {
    if (typeof window === "undefined") return 2;
    return safeDisplayDecimals(localStorage.getItem("rc_display_decimals"), 2);
  });

  const [hoursPerWeek, setHoursPerWeek] = useState<string>(() => {
    if (typeof window === "undefined") return "40";
    return localStorage.getItem("sm_hours_per_week") ?? "40";
  });

  const [weeksPerYear, setWeeksPerYear] = useState<string>(() => {
    if (typeof window === "undefined") return "52";
    return localStorage.getItem("sm_weeks_per_year") ?? "52";
  });

  const [workdaysPerWeek, setWorkdaysPerWeek] = useState<string>(() => {
    if (typeof window === "undefined") return "5";
    return localStorage.getItem("sm_workdays_per_week") ?? "5";
  });

  const [holidaysPerYear, setHolidaysPerYear] = useState<string>(() => {
    if (typeof window === "undefined") return "10";
    return localStorage.getItem("sm_holidays_per_year") ?? "10";
  });

  const [vacationDaysPerYear, setVacationDaysPerYear] = useState<string>(() => {
    if (typeof window === "undefined") return "10";
    return localStorage.getItem("sm_vacation_days_per_year") ?? "10";
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    localStorage.setItem("rc_amount", amount);
    localStorage.setItem("rc_from", from);
    localStorage.setItem("rc_to", to);
    localStorage.setItem("rc_currency", currency);
    localStorage.setItem("rc_rounding", JSON.stringify(roundForDisplay));
    localStorage.setItem("rc_display_decimals", String(displayDecimals));
    localStorage.setItem("sm_hours_per_week", hoursPerWeek);
    localStorage.setItem("sm_weeks_per_year", weeksPerYear);
    localStorage.setItem("sm_workdays_per_week", workdaysPerWeek);
    localStorage.setItem("sm_holidays_per_year", holidaysPerYear);
    localStorage.setItem("sm_vacation_days_per_year", vacationDaysPerYear);
  }, [
    amount,
    from,
    to,
    currency,
    roundForDisplay,
    displayDecimals,
    hoursPerWeek,
    weeksPerYear,
    workdaysPerWeek,
    holidaysPerYear,
    vacationDaysPerYear,
  ]);

  const hasInput = useMemo(() => amount.trim().length > 0, [amount]);

  const parsed = useMemo(() => {
    const p = parseMoneyToScaled(amount);
    return p;
  }, [amount]);

  const hoursParsed = useMemo(
    () =>
      parsePositiveAssumptionToScaled(hoursPerWeek, "Hours per week", {
        allowZero: false,
        max: 168,
      }),
    [hoursPerWeek],
  );

  const weeksParsed = useMemo(
    () =>
      parsePositiveAssumptionToScaled(weeksPerYear, "Weeks per year", {
        allowZero: false,
        max: 60,
      }),
    [weeksPerYear],
  );

  const workdaysParsed = useMemo(
    () =>
      parsePositiveAssumptionToScaled(workdaysPerWeek, "Workdays per week", {
        allowZero: false,
        max: 7,
      }),
    [workdaysPerWeek],
  );

  const holidaysParsed = useMemo(
    () =>
      parsePositiveAssumptionToScaled(holidaysPerYear, "Holidays per year", {
        allowZero: true,
        max: 366,
      }),
    [holidaysPerYear],
  );

  const vacationParsed = useMemo(
    () =>
      parsePositiveAssumptionToScaled(
        vacationDaysPerYear,
        "Vacation days per year",
        {
          allowZero: true,
          max: 366,
        },
      ),
    [vacationDaysPerYear],
  );

  const assumptionsOk = useMemo(() => {
    return (
      hoursParsed.ok &&
      weeksParsed.ok &&
      workdaysParsed.ok &&
      holidaysParsed.ok &&
      vacationParsed.ok
    );
  }, [
    hoursParsed.ok,
    weeksParsed.ok,
    workdaysParsed.ok,
    holidaysParsed.ok,
    vacationParsed.ok,
  ]);

  const assumptionsMessage = useMemo(() => {
    if (
      hoursParsed.ok &&
      weeksParsed.ok &&
      workdaysParsed.ok &&
      holidaysParsed.ok &&
      vacationParsed.ok
    )
      return "";
    if (!hoursParsed.ok)
      return hoursParsed.error ?? "Enter valid hours per week.";
    if (!weeksParsed.ok)
      return weeksParsed.error ?? "Enter valid weeks per year.";
    if (!workdaysParsed.ok)
      return workdaysParsed.error ?? "Enter valid workdays per week.";
    if (!holidaysParsed.ok)
      return holidaysParsed.error ?? "Enter valid holidays per year.";
    return vacationParsed.error ?? "Enter valid vacation days per year.";
  }, [
    hoursParsed.ok,
    hoursParsed.error,
    weeksParsed.ok,
    weeksParsed.error,
    workdaysParsed.ok,
    workdaysParsed.error,
    holidaysParsed.ok,
    holidaysParsed.error,
    vacationParsed.ok,
    vacationParsed.error,
  ]);

  const daysOffOk = useMemo(() => {
    if (!assumptionsOk) return true;
    if (
      weeksParsed.scaled === undefined ||
      workdaysParsed.scaled === undefined ||
      holidaysParsed.scaled === undefined ||
      vacationParsed.scaled === undefined
    )
      return true;

    // workdays per year = days per week × weeks per year
    const workdaysPerYearScaled =
      (workdaysParsed.scaled * weeksParsed.scaled) / SCALE;
    const daysOffScaled = holidaysParsed.scaled + vacationParsed.scaled;

    return daysOffScaled < workdaysPerYearScaled;
  }, [
    assumptionsOk,
    weeksParsed.scaled,
    workdaysParsed.scaled,
    holidaysParsed.scaled,
    vacationParsed.scaled,
  ]);

  const validation = useMemo(() => {
    if (!hasInput) return { ok: false, message: "Enter an amount." as string };
    if (!parsed.ok)
      return { ok: false, message: parsed.error ?? "Enter a valid amount." };
    if (!assumptionsOk)
      return {
        ok: false,
        message: assumptionsMessage || "Fix the assumptions to see results.",
      };
    if (!daysOffOk) {
      return {
        ok: false,
        message:
          "Holidays plus vacation days cannot be greater than or equal to your workdays per year.",
      };
    }
    if (parsed.scaled === 0n) {
      return {
        ok: true,
        message:
          "A value of 0 converts to 0. If that is not what you intend, enter your pay above.",
      };
    }
    return { ok: true, message: "" };
  }, [
    hasInput,
    parsed.ok,
    parsed.error,
    parsed.scaled,
    assumptionsOk,
    assumptionsMessage,
    daysOffOk,
  ]);

  const amountR: Rational | null = useMemo(() => {
    if (!validation.ok || !parsed.ok || parsed.scaled === undefined)
      return null;
    return fromScaledUnits(parsed.scaled);
  }, [validation.ok, parsed.ok, parsed.scaled]);

  const hoursPerWeekR: Rational | null = useMemo(() => {
    if (!assumptionsOk || !hoursParsed.ok || hoursParsed.scaled === undefined)
      return null;
    return fromScaledUnits(hoursParsed.scaled);
  }, [assumptionsOk, hoursParsed.ok, hoursParsed.scaled]);

  const weeksPerYearR: Rational | null = useMemo(() => {
    if (!assumptionsOk || !weeksParsed.ok || weeksParsed.scaled === undefined)
      return null;
    return fromScaledUnits(weeksParsed.scaled);
  }, [assumptionsOk, weeksParsed.ok, weeksParsed.scaled]);

  const workdaysPerWeekR: Rational | null = useMemo(() => {
    if (
      !assumptionsOk ||
      !workdaysParsed.ok ||
      workdaysParsed.scaled === undefined
    )
      return null;
    return fromScaledUnits(workdaysParsed.scaled);
  }, [assumptionsOk, workdaysParsed.ok, workdaysParsed.scaled]);

  const holidaysPerYearR: Rational | null = useMemo(() => {
    if (
      !assumptionsOk ||
      !holidaysParsed.ok ||
      holidaysParsed.scaled === undefined
    )
      return null;
    return fromScaledUnits(holidaysParsed.scaled);
  }, [assumptionsOk, holidaysParsed.ok, holidaysParsed.scaled]);

  const vacationDaysPerYearR: Rational | null = useMemo(() => {
    if (
      !assumptionsOk ||
      !vacationParsed.ok ||
      vacationParsed.scaled === undefined
    )
      return null;
    return fromScaledUnits(vacationParsed.scaled);
  }, [assumptionsOk, vacationParsed.ok, vacationParsed.scaled]);

  const paidDaysFactorR: Rational | null = useMemo(() => {
    if (
      !weeksPerYearR ||
      !workdaysPerWeekR ||
      !holidaysPerYearR ||
      !vacationDaysPerYearR
    )
      return null;

    // workdays per year = workdays per week × weeks per year
    const workdaysPerYear = mulR(workdaysPerWeekR, weeksPerYearR);
    if (workdaysPerYear.n <= 0n) return null;

    // paid days off = holidays + vacation
    const paidDaysOff = addR(holidaysPerYearR, vacationDaysPerYearR);
    const paidWorkdays = subR(workdaysPerYear, paidDaysOff);

    if (paidWorkdays.n <= 0n) return null;
    return divR(paidWorkdays, workdaysPerYear);
  }, [weeksPerYearR, workdaysPerWeekR, holidaysPerYearR, vacationDaysPerYearR]);

  const annualPair = useMemo(() => {
    if (
      !amountR ||
      !hoursPerWeekR ||
      !weeksPerYearR ||
      !workdaysPerWeekR ||
      !paidDaysFactorR
    ) {
      return {
        unadjusted: null as Rational | null,
        adjusted: null as Rational | null,
      };
    }

    // This matches common salary calculator intent:
    // - Hourly/Daily inputs are interpreted as unadjusted values.
    // - All other input frequencies are interpreted as holidays/vacation adjusted.
    const annualFromInput = convertUsingAnnual(
      amountR,
      from,
      "annual",
      hoursPerWeekR,
      weeksPerYearR,
      workdaysPerWeekR,
    );

    if (from === "hourly" || from === "daily") {
      const unadjusted = annualFromInput;
      const adjusted = mulR(unadjusted, paidDaysFactorR);
      return { unadjusted, adjusted };
    }

    const adjusted = annualFromInput;
    if (paidDaysFactorR.n === 0n) {
      return { unadjusted: null, adjusted };
    }
    const unadjusted = divR(adjusted, paidDaysFactorR);
    return { unadjusted, adjusted };
  }, [
    amountR,
    from,
    hoursPerWeekR,
    weeksPerYearR,
    workdaysPerWeekR,
    paidDaysFactorR,
  ]);

  const toPair = useMemo(() => {
    if (
      !annualPair.adjusted ||
      !hoursPerWeekR ||
      !weeksPerYearR ||
      !workdaysPerWeekR
    ) {
      return {
        unadjusted: null as Rational | null,
        adjusted: null as Rational | null,
      };
    }

    const adjusted = convertUsingAnnual(
      annualPair.adjusted,
      "annual",
      to,
      hoursPerWeekR,
      weeksPerYearR,
      workdaysPerWeekR,
    );

    const unadjusted = annualPair.unadjusted
      ? convertUsingAnnual(
          annualPair.unadjusted,
          "annual",
          to,
          hoursPerWeekR,
          weeksPerYearR,
          workdaysPerWeekR,
        )
      : null;

    return { unadjusted, adjusted };
  }, [
    annualPair.adjusted,
    annualPair.unadjusted,
    to,
    hoursPerWeekR,
    weeksPerYearR,
    workdaysPerWeekR,
  ]);

  const inputGroupedDisplay = useMemo(() => {
    if (amountFocused) return amount;
    if (!hasInput) return amount;
    if (!parsed.ok || parsed.scaled === undefined) return amount;

    const dec = scaledToDecimalString(parsed.scaled, 6, {
      trimTrailingZeros: true,
    });

    return formatGroupedNumberFromDecimalString(dec, {
      minimumFractionDigits: 0,
      maximumFractionDigits: 6,
    });
  }, [amountFocused, amount, hasInput, parsed.ok, parsed.scaled]);

  const interpretationLine = useMemo(() => {
    if (!validation.ok || !parsed.ok || parsed.scaled === undefined)
      return null;

    const raw = amount.trim();
    if (!raw) return null;

    const hasCurrencySymbol = /[$€£¥₹₩₽₫₴₱₦₲₵₡₺₸]/u.test(raw);
    const hasWhitespace = /\s/u.test(raw);
    const startsWithDot = raw.startsWith(".");
    const endsWithDot = raw.endsWith(".");
    const hasComma = raw.includes(",");
    const hasDot = raw.includes(".");
    const isSimple = /^\d+(\.\d+)?$/u.test(raw);

    const shouldShow =
      !isSimple &&
      (startsWithDot ||
        endsWithDot ||
        hasCurrencySymbol ||
        hasWhitespace ||
        (hasComma && !hasDot) ||
        (hasComma && hasDot));

    if (!shouldShow) return null;

    const dec = scaledToDecimalString(parsed.scaled, 6, {
      trimTrailingZeros: true,
    });

    const nice = formatMoneyFromDecimalString(dec, currency, {
      minimumFractionDigits: 0,
      maximumFractionDigits: 6,
    });

    return `Interpreting that as ${nice}.`;
  }, [validation.ok, parsed.ok, parsed.scaled, amount, currency]);

  const breakdown = useMemo(() => {
    if (
      !annualPair.adjusted ||
      !hoursPerWeekR ||
      !weeksPerYearR ||
      !workdaysPerWeekR
    ) {
      return {
        hourly: {
          unadjusted: null as Rational | null,
          adjusted: null as Rational | null,
        },
        daily: {
          unadjusted: null as Rational | null,
          adjusted: null as Rational | null,
        },
        weekly: {
          unadjusted: null as Rational | null,
          adjusted: null as Rational | null,
        },
        biweekly: {
          unadjusted: null as Rational | null,
          adjusted: null as Rational | null,
        },
        semiMonthly: {
          unadjusted: null as Rational | null,
          adjusted: null as Rational | null,
        },
        monthly: {
          unadjusted: null as Rational | null,
          adjusted: null as Rational | null,
        },
        quarterly: {
          unadjusted: null as Rational | null,
          adjusted: null as Rational | null,
        },
        annual: {
          unadjusted: null as Rational | null,
          adjusted: null as Rational | null,
        },
      };
    }

    const toPeriod = (annual: Rational, p: Period) =>
      convertUsingAnnual(
        annual,
        "annual",
        p,
        hoursPerWeekR,
        weeksPerYearR,
        workdaysPerWeekR,
      );

    const adjustedAnnual = annualPair.adjusted;
    const unadjustedAnnual = annualPair.unadjusted;

    const pack = (p: Period) => ({
      adjusted: toPeriod(adjustedAnnual, p),
      unadjusted: unadjustedAnnual ? toPeriod(unadjustedAnnual, p) : null,
    });

    return {
      hourly: pack("hourly"),
      daily: pack("daily"),
      weekly: pack("weekly"),
      biweekly: pack("biweekly"),
      semiMonthly: pack("semiMonthly"),
      monthly: pack("monthly"),
      quarterly: pack("quarterly"),
      annual: pack("annual"),
    };
  }, [
    annualPair.adjusted,
    annualPair.unadjusted,
    hoursPerWeekR,
    weeksPerYearR,
    workdaysPerWeekR,
  ]);

  function formatRationalMoney(r: Rational | null) {
    if (!r) return "—";
    const scaled = toScaledUnits(r);

    const roundedScaled = roundForDisplay
      ? roundScaledToDigits(scaled, displayDecimals)
      : scaled;

    const dec = scaledToDecimalString(roundedScaled, 6, {
      fixed: roundForDisplay ? displayDecimals > 0 : false,
      trimTrailingZeros: !roundForDisplay,
    });

    return formatMoneyFromDecimalString(dec, currency, {
      minimumFractionDigits: roundForDisplay ? displayDecimals : 0,
      maximumFractionDigits: roundForDisplay ? displayDecimals : 12,
    });
  }

  useEffect(() => {
    if (!safeEnvIsDev()) return;

    const cases = [
      ".5",
      "12.",
      "1,234.56",
      "$1,234.56",
      "1250,50",
      "0.1",
      "12.345",
      "999999999.999999",
    ];

    for (const c of cases) {
      const p = parseMoneyToScaled(c);
      if (!p.ok || p.scaled === undefined) {
        // eslint-disable-next-line no-console
        console.warn("[DEV] Parse failed unexpectedly:", c, p.error);
      }
    }

    const a = parseMoneyToScaled("0.1");
    const b = parseMoneyToScaled("0.2");
    if (a.ok && b.ok && a.scaled !== undefined && b.scaled !== undefined) {
      const sum = a.scaled + b.scaled;
      const expected = parseMoneyToScaled("0.3");
      if (
        expected.ok &&
        expected.scaled !== undefined &&
        sum !== expected.scaled
      ) {
        // eslint-disable-next-line no-console
        console.error("[DEV] Decimal drift detected in scaled math.");
      }
    }
  }, []);

  const faqData = [
    {
      q: "What does this page calculate?",
      a: "It converts a pay amount between hourly, daily, weekly, biweekly, semi-monthly, monthly, quarterly, and annual views, and shows both unadjusted and holidays & vacation adjusted results based on your assumptions.",
    },
    {
      q: "Why are there two columns?",
      a: "Unadjusted ignores paid days off. Adjusted subtracts your holidays and vacation days from workdays per year (workdays per year = days per week × weeks per year).",
    },
    {
      q: "How is my input interpreted?",
      a: "Hourly and daily inputs are treated as unadjusted values. All other pay frequency inputs are treated as holidays & vacation adjusted values.",
    },
    {
      q: "Is rounding applied to the math?",
      a: "No. The calculator parses and computes using decimal-safe math (not floating point). Optional rounding is display-only and clearly labeled.",
    },
    {
      q: "What does “daily” mean here?",
      a: "Daily is treated as a workday rate based on your days per week and weeks per year (workdays per year = days per week × weeks per year). It is not a calendar-day rate unless you set days per week to 7.",
    },
    {
      q: "Does this include taxes or deductions?",
      a: "No. This page is salary math only. Any deductions or take-home views belong on dedicated pages like salary-after-deductions.",
    },
    {
      q: "Can I save the results?",
      a: "Yes. Use Print / Save PDF to save a copy from your browser.",
    },
  ];

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqData.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };

  const websiteSchema = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "SalaryMath.com",
    url: "https://www.salarymath.com",
  };

  const webPageSchema = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: "Salary Math Hub: Annual, Hourly, Daily, Weekly, Biweekly, Semi-monthly, Monthly, Quarterly Conversions",
    description:
      "Convert salary and wages between annual, hourly, daily, weekly, biweekly, semi-monthly, monthly, and quarterly using clear assumptions. Shows unadjusted and holidays & vacation adjusted results with a clear breakdown.",
    url: "https://www.salarymath.com",
  };

  const amountHelpId = "pay-amount-help";
  const amountStatusId = "pay-amount-status";
  const resultRegionId = "converted-pay-region";
  const decimalsHelpId = "display-decimals-help";
  const assumptionsHelpId = "assumptions-help";

  return (
    <main className="bg-white text-slate-700 scroll-smooth antialiased">
      <style
        dangerouslySetInnerHTML={{
          __html: `
            @media print {
              a[href]:after { content: ""; }
              #top-links, #bottom-nav, #export-controls, #export-controls-mobile { display: none !important; }
              #converter { padding-bottom: 0 !important; }
              .shadow-sm { box-shadow: none !important; }
              body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            }
          `,
        }}
      />

      <section
        id="converter"
        className="mx-auto max-w-6xl px-6 pb-8 mt-2 sm:mt-6 sm:pb-12"
      >
        <div className="rounded-2xl bg-white sm:shadow-sm sm:border border-slate-200 sm:px-8 pt-2">
          <div className=" flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <h1 className="text-center sm:text-left text-2xl sm:text-4xl capitalize font-bold text-sky-800 tracking-tight">
              Salary Calculator
            </h1>

            <div
              id="export-controls"
              className="mt-6 hidden md:flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between"
            >
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (typeof window === "undefined") return;
                    window.print();
                  }}
                  className="cursor-pointer rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-sky-50 hover:border-sky-200 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f7fbff]"
                >
                  Print / Save PDF
                </button>
              </div>
            </div>
          </div>

          <p id={decimalsHelpId} className="sr-only">
            Controls how many decimals to show when rounding is enabled.
          </p>

          <p id={amountHelpId} className="sr-only">
            Enter a pay amount. You can include commas, currency symbols, and
            decimals.
          </p>

          <p id={assumptionsHelpId} className="sr-only">
            Assumptions are used to annualize and normalize pay amounts and to
            adjust for holidays and vacation days.
          </p>

          <div className="grid gap-5 md:grid-cols-12">
            <div className="md:col-span-5">
              <label className="block text-sm font-semibold text-slate-800 mb-2">
                Pay amount
              </label>
              <div className="flex gap-2">
                <input
                  inputMode="decimal"
                  value={inputGroupedDisplay}
                  onFocus={() => setAmountFocused(true)}
                  onBlur={() => setAmountFocused(false)}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="e.g. 60000 or 32.50"
                  className="w-full min-w-0 rounded-xl border border-slate-300 px-4 py-3 text-base text-slate-900 placeholder:text-slate-400 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100 focus-visible:ring-sky-400"
                  aria-invalid={!validation.ok}
                  aria-describedby={`${amountHelpId} ${amountStatusId}`}
                />
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="cursor-pointer rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm font-semibold text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100 focus-visible:ring-sky-400"
                  aria-label="Currency"
                >
                  {CURRENCY_OPTIONS.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              {!validation.ok ? (
                <p
                  id={amountStatusId}
                  className="mt-2 text-sm text-rose-700"
                  role="alert"
                  aria-live="polite"
                >
                  {validation.message}
                </p>
              ) : validation.message ? (
                <p
                  id={amountStatusId}
                  className="mt-2 text-sm text-slate-600"
                  aria-live="polite"
                >
                  {validation.message}
                </p>
              ) : (
                <></>
              )}

              {interpretationLine ? (
                <p className="mt-2 text-sm text-slate-600" aria-live="polite">
                  <span className="font-semibold tabular-nums">
                    {interpretationLine}
                  </span>
                </p>
              ) : null}
            </div>

            <div className="md:col-span-3">
              <label className="block text-sm font-semibold text-slate-800 mb-2">
                From
              </label>
              <select
                value={from}
                onChange={(e) => setFrom(e.target.value as Period)}
                className="cursor-pointer w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base font-medium text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100 focus-visible:ring-sky-400"
                aria-label="From period"
              >
                {PERIOD_ORDER.map((p) => (
                  <option key={p} value={p}>
                    {PERIOD_LABEL[p]}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <label className="block text-sm font-semibold text-slate-800 mb-2">
                To
              </label>
              <select
                value={to}
                onChange={(e) => setTo(e.target.value as Period)}
                className="cursor-pointer w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base font-medium text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100 focus-visible:ring-sky-400"
                aria-label="To period"
              >
                {PERIOD_ORDER.map((p) => (
                  <option key={p} value={p}>
                    {PERIOD_LABEL[p]}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-1 flex md:items-end">
              <button
                type="button"
                onClick={() => {
                  setFrom(to);
                  setTo(from);
                }}
                className="cursor-pointer w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm font-semibold text-slate-900 hover:bg-sky-50 hover:border-sky-200 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
                aria-label="Swap from and to"
              >
                ⇄
              </button>
            </div>
          </div>

          <div className="mt-3 rounded-2xl  bg-white  ">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-2">
                  Hours per week
                </label>
                <input
                  inputMode="decimal"
                  value={hoursPerWeek}
                  onChange={(e) => setHoursPerWeek(e.target.value)}
                  placeholder="e.g. 40"
                  className="w-full rounded-xl border border-slate-300 px-4 py-3 text-base text-slate-900 placeholder:text-slate-400 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100 focus-visible:ring-sky-400"
                  aria-describedby={assumptionsHelpId}
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-2">
                  Weeks per year
                </label>
                <input
                  inputMode="decimal"
                  value={weeksPerYear}
                  onChange={(e) => setWeeksPerYear(e.target.value)}
                  placeholder="e.g. 52"
                  className="w-full rounded-xl border border-slate-300 px-4 py-3 text-base text-slate-900 placeholder:text-slate-400 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100 focus-visible:ring-sky-400"
                  aria-describedby={assumptionsHelpId}
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-2">
                  Days per week
                </label>
                <input
                  inputMode="decimal"
                  value={workdaysPerWeek}
                  onChange={(e) => setWorkdaysPerWeek(e.target.value)}
                  placeholder="e.g. 5"
                  className="w-full rounded-xl border border-slate-300 px-4 py-3 text-base text-slate-900 placeholder:text-slate-400 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100 focus-visible:ring-sky-400"
                  aria-describedby={assumptionsHelpId}
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-2">
                  Holidays per year
                </label>
                <input
                  inputMode="decimal"
                  value={holidaysPerYear}
                  onChange={(e) => setHolidaysPerYear(e.target.value)}
                  placeholder="e.g. 10"
                  className="w-full rounded-xl border border-slate-300 px-4 py-3 text-base text-slate-900 placeholder:text-slate-400 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100 focus-visible:ring-sky-400"
                  aria-describedby={assumptionsHelpId}
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-2">
                  Vacation days per year
                </label>
                <input
                  inputMode="decimal"
                  value={vacationDaysPerYear}
                  onChange={(e) => setVacationDaysPerYear(e.target.value)}
                  placeholder="e.g. 10"
                  className="w-full rounded-xl border border-slate-300 px-4 py-3 text-base text-slate-900 placeholder:text-slate-400 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100 focus-visible:ring-sky-400"
                  aria-describedby={assumptionsHelpId}
                />
              </div>
            </div>

            {!assumptionsOk ? (
              <p className="mt-3 text-sm text-rose-700" role="alert">
                {assumptionsMessage}
              </p>
            ) : (
              <></>
            )}
          </div>

          <div
            id={resultRegionId}
            className="mt-4 rounded-2xl border border-slate-200 bg-[#f7fbff] p-5 sm:p-6 shadow-sm relative"
            role="region"
            aria-label="Converted pay"
            aria-live="polite"
          >
            <div className="absolute inset-x-0 top-0 h-0.5 bg-sky-200 rounded-t-2xl" />
            <div className="flex items-center gap-2">
              <div
                className="h-2 w-2 rounded-full bg-sky-600"
                aria-hidden="true"
              />
              <div className="text-sm font-semibold text-slate-800">
                {PERIOD_LABEL[to]} pay
              </div>
            </div>

            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <div>
                <div className="text-xs font-semibold text-slate-600">
                  Unadjusted
                </div>
                <div className="mt-1 text-2xl sm:text-4xl font-extrabold text-sky-800 tabular-nums leading-none min-h-[2.75rem] sm:min-h-[3.5rem]">
                  {validation.ok ? formatRationalMoney(toPair.unadjusted) : "—"}
                </div>
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-600">
                  Holidays &amp; vacation adjusted
                </div>
                <div className="mt-1 text-2xl sm:text-4xl font-extrabold text-emerald-700 tabular-nums leading-none min-h-[2.75rem] sm:min-h-[3.5rem]">
                  {validation.ok ? formatRationalMoney(toPair.adjusted) : "—"}
                </div>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {(
                [
                  ["Hourly", breakdown.hourly, "hourly"],
                  ["Daily", breakdown.daily, "daily"],
                  ["Weekly", breakdown.weekly, "weekly"],
                  ["Every 2 weeks", breakdown.biweekly, "biweekly"],
                  ["Semi-monthly", breakdown.semiMonthly, "semiMonthly"],
                  ["Monthly", breakdown.monthly, "monthly"],
                  ["Quarterly", breakdown.quarterly, "quarterly"],
                  ["Annual", breakdown.annual, "annual"],
                ] as const
              ).map(([label, val, key]) => (
                <div
                  key={key}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm"
                >
                  <div className="text-xs font-medium text-slate-600">
                    {label}
                  </div>
                  <div className="mt-2 grid gap-1">
                    <div className="flex items-baseline justify-between gap-3">
                      <div className="text-xs font-semibold text-slate-500">
                        Unadjusted
                      </div>
                      <div className="text-base font-bold text-sky-950 tabular-nums whitespace-nowrap overflow-hidden text-ellipsis">
                        {validation.ok
                          ? formatRationalMoney(val.unadjusted)
                          : "—"}
                      </div>
                    </div>
                    <div className="flex items-baseline justify-between gap-3">
                      <div className="text-xs font-semibold text-slate-500">
                        Adjusted
                      </div>
                      <div className="text-base font-bold text-emerald-900 tabular-nums whitespace-nowrap overflow-hidden text-ellipsis">
                        {validation.ok
                          ? formatRationalMoney(val.adjusted)
                          : "—"}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3 mt-6 sm:mt-6">
              <div
                id="export-controls-mobile"
                className="mb-3 md:hidden flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between"
              >
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (typeof window === "undefined") return;
                      window.print();
                    }}
                    className="cursor-pointer rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-sky-50 hover:border-sky-200 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f7fbff]"
                  >
                    Print / Save PDF
                  </button>
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 select-none">
                <input
                  type="checkbox"
                  checked={roundForDisplay}
                  onChange={(e) => setRoundForDisplay(e.target.checked)}
                  className="cursor-pointer h-4 w-4 rounded border-slate-300 text-sky-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
                />
                Round results for display
              </label>

              <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 select-none">
                <span className="sr-only">Display decimals</span>
                <select
                  value={displayDecimals}
                  onChange={(e) =>
                    setDisplayDecimals(safeDisplayDecimals(e.target.value, 2))
                  }
                  className="cursor-pointer rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100 focus-visible:ring-sky-400"
                  aria-describedby={decimalsHelpId}
                  aria-label="Display decimals"
                >
                  <option value={0}>0 decimals</option>
                  <option value={2}>2 decimals</option>
                  <option value={4}>4 decimals</option>
                  <option value={6}>6 decimals</option>
                </select>
              </label>
            </div>
          </div>

          <div className="mt-3 mb-4 rounded-xl  bg-emerald-50 p-4">
            <div className="text-sm text-slate-600 leading-relaxed">
              <span className="font-medium text-slate-700">
                Assumptions used here:
              </span>{" "}
              hourly and daily inputs are treated as{" "}
              <span className="font-semibold">unadjusted</span>. All other pay
              frequencies are treated as{" "}
              <span className="font-semibold">
                holidays &amp; vacation adjusted
              </span>
              . Adjusted results subtract your holidays and vacation days from
              workdays per year (workdays per year = days per week × weeks per
              year). No paycheck timing is modeled on this page.
            </div>

            <div className="mt-3 text-sm text-slate-600 leading-relaxed">
              <span className="font-medium text-slate-700">
                What is included:
              </span>{" "}
              annualized and normalized pay math only. Taxes, deductions,
              benefits, and bonuses are handled on their dedicated pages.
            </div>

            <p className="mt-3 text-sm text-slate-600 leading-relaxed">
              <span className="font-medium text-slate-700">Disclaimer:</span>{" "}
              this tool is for planning and comparison. Always confirm details
              for your specific job and contract.
            </p>
          </div>
        </div>
      </section>

      <section
        id="how-it-works"
        className="relative overflow-hidden rounded-3xl bg-white ring-1 ring-slate-200/70 shadow-sm"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
        >
          <div className="absolute -top-24 -right-24 h-72 w-72 rounded-full bg-sky-100/60 blur-3xl" />
          <div className="absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-slate-100/70 blur-3xl" />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-300/60 to-transparent" />
        </div>

        <div className="relative p-6 sm:p-10">
          <div className="mx-auto max-w-4xl">
            <div className="flex flex-col gap-4 sm:gap-5">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <h2 className="text-center sm:text-left text-3xl sm:text-4xl font-extrabold text-sky-800 tracking-tight leading-tight">
                    How the salary conversion calculator works
                  </h2>
                  <p className="text-center sm:text-left mt-2 text-slate-600 leading-7 max-w-2xl">
                    This tool converts pay amounts between hourly, daily,
                    weekly, biweekly, monthly, and annual views using a single,
                    consistent annualization model. It is designed for direct
                    comparison. You enter the number as written, select the
                    period it applies to, and get normalized equivalents plus a
                    full breakdown.
                  </p>
                </div>

                <div className="hidden sm:flex flex-col items-end gap-2 shrink-0">
                  <span className="inline-flex items-center gap-2 rounded-full bg-sky-50 text-sky-700 ring-1 ring-sky-200/70 px-3 py-1 text-xs font-semibold">
                    <span className="h-2 w-2 rounded-full bg-sky-500" />
                    Annualized model
                  </span>
                  <span className="inline-flex items-center gap-2 rounded-full bg-slate-50 text-slate-700 ring-1 ring-slate-200 px-3 py-1 text-xs font-semibold">
                    <span className="h-2 w-2 rounded-full bg-slate-500" />
                    Decimals preserved
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-2xl bg-white ring-1 ring-slate-200/80 p-4 hover:ring-sky-200/80 transition">
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    INPUT
                  </div>
                  <div className="mt-2 text-sm font-semibold text-slate-900">
                    Amount + period
                  </div>
                </div>
                <div className="rounded-2xl bg-white ring-1 ring-slate-200/80 p-4 hover:ring-sky-200/80 transition">
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    MODEL
                  </div>
                  <div className="mt-2 text-sm font-semibold text-slate-900">
                    Period → annual
                  </div>
                </div>
                <div className="rounded-2xl bg-white ring-1 ring-slate-200/80 p-4 hover:ring-sky-200/80 transition">
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    OUTPUT
                  </div>
                  <div className="mt-2 text-sm font-semibold text-slate-900">
                    Converted values
                  </div>
                </div>
                <div className="rounded-2xl bg-white ring-1 ring-slate-200/80 p-4 hover:ring-sky-200/80 transition">
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    DETAILS
                  </div>
                  <div className="mt-2 text-sm font-semibold text-slate-900">
                    Full breakdown
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-10 space-y-6 text-base text-slate-700 leading-7">
              {/* SectionCard: What it does */}
              <div className="group relative rounded-3xl bg-white ring-1 ring-slate-200/80 shadow-sm">
                <div
                  aria-hidden="true"
                  className="absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-sky-500/80 via-sky-400/50 to-transparent"
                />
                <div className="p-5 sm:p-6">
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-50 ring-1 ring-sky-200/60">
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        className="h-5 w-5 text-sky-600"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M4 7h16M4 12h12M4 17h14"
                        />
                      </svg>
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-xl font-extrabold text-sky-800 tracking-tight">
                        What this salary conversion tool gives you
                      </h3>
                    </div>
                  </div>

                  <div className="mt-4 space-y-3">
                    <p>
                      This calculator converts a single pay figure into
                      normalized equivalents across common time periods. The
                      intent is not to predict payroll schedules or simulate
                      employer pay practices, but to express the same
                      compensation in multiple comparable units so different
                      offers, roles, or rate formats can be evaluated on equal
                      footing.
                    </p>

                    <p>
                      If one job posting lists compensation hourly and another
                      lists compensation annually, the numbers cannot be
                      compared directly without first normalizing them to the
                      same basis. This tool performs that normalization using a
                      single annual reference model. All conversions flow
                      through the annual figure and then back out to the
                      selected period. This prevents drift between chained
                      conversions and ensures that “hourly → monthly” and
                      “hourly → annual → monthly” produce the same result.
                    </p>

                    <ul className="list-disc pl-5 space-y-2">
                      <li>
                        A single conversion model used consistently across every
                        period pairing on the page
                      </li>
                      <li>
                        End-to-end decimal preservation so fractional cents are
                        not lost during chained conversions
                      </li>
                      <li>
                        A side-by-side breakdown that shows how the same amount
                        looks when expressed hourly, daily, weekly, biweekly,
                        monthly, and annually
                      </li>
                      <li>
                        Optional display rounding for readability, without
                        modifying the underlying calculation
                      </li>
                    </ul>

                    <p>
                      The breakdown is intentionally redundant. Even if you only
                      care about one conversion direction, seeing the full set
                      of normalized values makes it easier to sanity-check
                      assumptions and spot mismatches between listings that use
                      different reporting periods.
                    </p>
                  </div>
                </div>
              </div>

              {/* SectionCard: Inputs */}
              <div className="group relative rounded-3xl bg-white ring-1 ring-slate-200/80 shadow-sm">
                <div
                  aria-hidden="true"
                  className="absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-sky-500/80 via-sky-400/50 to-transparent"
                />
                <div className="p-5 sm:p-6">
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-50 ring-1 ring-sky-200/60">
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        className="h-5 w-5 text-sky-600"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M4 6h16M9 6v12m6-12v12"
                        />
                      </svg>
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-xl font-extrabold text-sky-800 tracking-tight">
                        Inputs and accepted formats
                      </h3>
                    </div>
                  </div>

                  <div className="mt-4 space-y-3">
                    <p>
                      Enter the pay amount exactly as it appears in the source
                      you are referencing. The input accepts decimals, grouping
                      separators, and currency symbols. These are normalized
                      before any math is performed. The calculator does not
                      assume a currency conversion; currency selection controls
                      formatting only.
                    </p>

                    <div className="mt-4 rounded-2xl bg-slate-50 ring-1 ring-slate-200 p-5">
                      <div className="text-sm font-bold text-slate-900">
                        Examples of valid input
                      </div>
                      <ul className="mt-2 list-disc pl-5 space-y-2">
                        <li>60000</li>
                        <li>32.50</li>
                        <li>1,250.75</li>
                        <li>$1,250.75</li>
                        <li>.5 (interpreted as 0.5)</li>
                      </ul>
                    </div>

                    <p>
                      After entering the number, select the period that number
                      applies to. The calculator treats this selection as the
                      source of truth. All other outputs are derived from this
                      base value through the annualized model. Selecting the
                      wrong source period will produce internally consistent
                      results that represent the wrong scenario, so it is
                      important to match the input period to how the number is
                      quoted in the source you are referencing.
                    </p>
                  </div>
                </div>
              </div>

              {/* SectionCard: Assumptions */}
              <div className="group relative rounded-3xl bg-white ring-1 ring-slate-200/80 shadow-sm">
                <div
                  aria-hidden="true"
                  className="absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-sky-500/80 via-sky-400/50 to-transparent"
                />
                <div className="p-5 sm:p-6">
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-50 ring-1 ring-sky-200/60">
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        className="h-5 w-5 text-sky-600"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M5 12h14M12 5v14"
                        />
                      </svg>
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-xl font-extrabold text-sky-800 tracking-tight">
                        Assumptions used in conversions
                      </h3>
                    </div>
                  </div>

                  <div className="mt-4 space-y-3">
                    <p>
                      Conversions are computed by normalizing everything to an
                      annual amount using the assumptions you provide. Hourly
                      and daily rates are derived from hours per week, weeks per
                      year, and workdays per week. Weekly and biweekly values
                      are derived from weeks per year. Monthly values are
                      derived by dividing the annual figure by twelve.
                    </p>

                    <p>
                      This model is intentionally explicit. Instead of embedding
                      hidden constants or calendar-specific heuristics, the
                      calculator exposes the core assumptions that materially
                      affect results. If your work schedule differs from the
                      defaults, changing the assumptions changes every
                      downstream conversion in a predictable way. This is useful
                      when comparing offers with nonstandard schedules,
                      part-time arrangements, or atypical workweeks.
                    </p>

                    <div className="mt-4 rounded-2xl bg-slate-50 ring-1 ring-slate-200 p-5">
                      <div className="text-sm font-bold text-slate-900">
                        Annualization model
                      </div>
                      <ul className="mt-2 list-disc pl-5 space-y-2">
                        <li>
                          <span className="font-semibold text-slate-900">
                            Hours per year:
                          </span>{" "}
                          hours per week × weeks per year
                        </li>
                        <li>
                          <span className="font-semibold text-slate-900">
                            Workdays per year:
                          </span>{" "}
                          workdays per week × weeks per year
                        </li>
                        <li>
                          <span className="font-semibold text-slate-900">
                            Weekly:
                          </span>{" "}
                          annual ÷ weeks per year
                        </li>
                        <li>
                          <span className="font-semibold text-slate-900">
                            Biweekly:
                          </span>{" "}
                          annual ÷ (weeks per year ÷ 2)
                        </li>
                        <li>
                          <span className="font-semibold text-slate-900">
                            Monthly:
                          </span>{" "}
                          annual ÷ 12
                        </li>
                      </ul>
                    </div>

                    <p>
                      This page does not attempt to model employer-specific
                      payroll calendars, pay dates, or deductions. It expresses
                      coverage over time using fixed, transparent assumptions.
                      Tools that model net pay, paycheck timing, or employer
                      execution live on separate pages with different
                      constraints.
                    </p>
                  </div>
                </div>
              </div>

              {/* SectionCard: Output + rounding */}
              <div className="group relative rounded-3xl bg-white ring-1 ring-slate-200/80 shadow-sm">
                <div
                  aria-hidden="true"
                  className="absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-sky-500/80 via-sky-400/50 to-transparent"
                />
                <div className="p-5 sm:p-6">
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-50 ring-1 ring-sky-200/60">
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        className="h-5 w-5 text-sky-600"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M7 7h10v10H7z"
                        />
                      </svg>
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-xl font-extrabold text-sky-800 tracking-tight">
                        Output you get and how rounding is handled
                      </h3>
                    </div>
                  </div>

                  <div className="mt-4 space-y-3">
                    <p>
                      The calculator displays a primary converted value for the
                      target period you selected, followed by a breakdown across
                      other periods. This breakdown is intended for quick
                      comparison when different sources report compensation in
                      different units.
                    </p>

                    <p>
                      Rounding is display-only. Internally, the calculator
                      preserves decimal precision through every conversion step.
                      Rounding, when enabled, is applied only to the final
                      presentation layer. This prevents small fractional
                      differences from compounding when chaining conversions or
                      comparing multiple scenarios.
                    </p>

                    <div className="mt-4 rounded-2xl bg-sky-50 ring-1 ring-sky-200/70 p-5">
                      <div className="text-sm font-bold text-slate-900">
                        Practical comparison note
                      </div>
                      <p className="mt-2">
                        Two offers can appear equal when rounded to whole
                        dollars but differ meaningfully over a year. Preserving
                        decimals ensures that small differences remain visible
                        when comparing totals across longer time spans.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Dark callout */}
              <div className="relative overflow-hidden rounded-3xl bg-slate-900 text-white p-6 sm:p-7">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                >
                  <div className="absolute -top-20 -right-20 h-64 w-64 rounded-full bg-sky-500 blur-3xl opacity-20" />
                  <div className="absolute -bottom-20 -left-20 h-64 w-64 rounded-full bg-slate-500 blur-3xl opacity-30" />
                </div>

                <div className="relative">
                  <div className="text-sm font-semibold text-sky-300">
                    Utility note
                  </div>
                  <h3 className="mt-2 text-xl sm:text-2xl font-extrabold tracking-tight text-white">
                    Conversions are equivalents, not payroll promises
                  </h3>
                  <p className="mt-3 text-slate-200 leading-7">
                    This tool expresses the same compensation in multiple
                    time-based units using a fixed annualized model. It does not
                    predict payroll schedules, pay dates, deductions, taxes, or
                    employer-specific execution. Use it to normalize and compare
                    values, not to forecast exact paychecks.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="faq" className="max-w-5xl mx-auto pb-16 px-6 mt-8">
        <h2 className="text-3xl font-bold text-center mb-10 text-sky-800 tracking-tight">
          Frequently Asked Questions
        </h2>

        <div className="divide-y divide-slate-200">
          {faqData.map((f, i) => (
            <details key={i} className="group py-4">
              <summary className="cursor-pointer list-none font-semibold text-lg text-sky-800 flex items-center justify-between hover:text-sky-900">
                <span>{f.q}</span>
                <span className="ml-4 text-slate-400 transition-transform group-open:rotate-180">
                  ▾
                </span>
              </summary>

              <div className="mt-2 text-slate-700 leading-relaxed max-w-prose">
                {f.a}
              </div>
            </details>
          ))}
        </div>
      </section>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(webPageSchema) }}
      />
    </main>
  );
}
