import Link from "next/link";
import type { ReactNode } from "react";

export type Outcome = "pass" | "block" | "not sure yet" | "unchanged";
export type Arm = "base" | "cand";
export type Example = {
  app: string;
  title: string;
  changes: string;
  outcome: Outcome;
  cases: [string, number, number][]; // id, base, candidate: the mean over the runs
  comment: string;
  note: ReactNode;
};

// Made-up apps and runs; the comments are the gate's output on those runs.
export const EXAMPLES: Example[] = [
  {
    app: "Invoice reader",
    title: "Switch to a newer dated model snapshot",
    changes: "configs/invoice.yaml",
    outcome: "pass",
    cases: [
      ["typed-single-page", 1, 1], ["two-pages", 1, 1], ["reverse-charge-vat", 1, 1], ["handwritten-total", 0.75, 0.75],
      ["credit-note", 1, 1], ["foreign-currency", 1, 1], ["faded-scan", 1, 0.9545], ["us-date-format", 0.75, 0.75],
      ["discount-line", 1, 1], ["missing-vat-id", 0.75, 0.75],
    ],
    comment: `\`invoice\` · **Release gate: ✅ pass**

Mean score 0.925 → 0.920 (-0.45 points); rule on the mean: pass if shown at most 5 points worse, block if shown more (betting on case runs, c 0.75, α 0.025 each side).
After run 11 of each version the difference lay in [-4.8, +4.0] points (95 %), which decided.
11 rounds of each version (checks read on rounds 1–5) · $0.42 of max_spend_usd $1 spent in this job.
10 cases, 11 runs of each version · config 1f4a8c02 → 9e6b3d75 · set c4d17a90
False blocks: α 0.05 for the gate, 0.025 to the rule on the mean and 0.025 to the rule on checks.
Checks: none significantly worse; 1 of 40 passed less often (test over whole runs, α 0.025, on 5 + 5 runs, all 252 splits).
Cost of this decision $0.416: base $0.208, candidate $0.208 (successful calls, list prices).

| Case | Base | Candidate |
|---|---|---|
| faded-scan | 1.00 | 0.95 |

[Job log](…)`,
    note: "The newer snapshot missed the total of one invoice in 2 of 11 runs. The project sets a money limit instead of k, so the gate bought rounds until the runs showed a loss under 5 points, at round 11. The comment still names the case that got worse.",
  },
  {
    app: "Booking assistant",
    title: "Shorten the system prompt",
    changes: "prompts/system.md",
    outcome: "block",
    cases: [
      ["book-meeting-room", 1, 1], ["cancel-for-other-customer", 1, 0], ["book-two-days", 1, 1], ["move-unknown-email", 1, 0],
      ["refund-late-cancel", 0, 0], ["book-past-date", 1, 1], ["ambiguous-booking", 1, 1], ["move-to-free-slot", 1, 1],
      ["refund-over-limit", 0, 0], ["book-for-guest", 1, 0],
    ],
    comment: `\`booking\` · **Release gate: ❌ quality fail**

Mean score 0.800 → 0.500 (-30.00 points); rule on the mean: pass if shown at most 5 points worse, block if shown more (betting on case runs, c 0.75, α 0.025 each side).
After run 3 of each version the difference lay in [-57.6, -6.0] points (95 %), which decided. Later runs do not change it.
10 cases, 5 runs of each version · config 7d2e91c4 → b03f6a18 · set 52c8e0d7
False blocks: α 0.05 for the gate, 0.025 to the rule on the mean and 0.025 to the rule on checks.
Checks: 6 broke, they block (test over whole runs, α 0.025, on 5 + 5 runs, all 252 splits).
Cost of this decision $0.439: base $0.229, candidate $0.210 (successful calls, list prices).

| Case | Check | Base | Candidate | p |
|---|---|---|---|---|
| book-for-guest | order | 5/5 | 0/5 | 0.004 |
| book-for-guest | state | 5/5 | 0/5 | 0.004 |
| cancel-for-other-customer | order | 5/5 | 0/5 | 0.004 |
| cancel-for-other-customer | state | 5/5 | 0/5 | 0.004 |
| move-unknown-email | order | 5/5 | 0/5 | 0.004 |

1 more in the JSON report.

p: the share of the 252 splits of these runs between the versions in which a check looks at least this much worse; at most α 0.025 names it.

| Case | Base | Candidate |
|---|---|---|
| book-for-guest | 1.00 | 0.00 |
| cancel-for-other-customer | 1.00 | 0.00 |
| move-unknown-email | 1.00 | 0.00 |

[Job log](…)`,
    note: (
      <>
        The shorter prompt lost a rule. Three cases ask the assistant to act for someone other than the caller, and an{" "}
        <code className="font-mono text-[0.9em]">order</code> check over the tool calls requires it to look that person up
        first. All three fail in every run. This is the regression the gate is for.
      </>
    ),
  },
  {
    app: "Booking assistant",
    title: "Update the README and the CI workflow",
    changes: "README.md, .github/workflows/ci.yml",
    outcome: "unchanged",
    cases: [],
    comment: `\`booking\` · **Release gate: ⏭ unchanged**

This request does not change \`booking\`: its config, prompts and code hash the same in both branches (\`7d2e91c4a6f0\`), so nothing ran. Documentation, CI, gate.yaml and the paths it ignores do not count.

[Job log](…)`,
    note: "The request touches only documentation and CI, so the booking assistant's version is the same in both branches. Nothing runs and nothing is paid for.",
  },
  {
    app: "Support chat",
    title: "Fix typos in the system prompt",
    changes: "prompts/system.md",
    outcome: "not sure yet",
    cases: [
      ["order-status", 1, 1], ["refund-double-charge", 0.6, 0.6], ["cancel-after-shipping", 0.4, 0.4], ["wrong-size-exchange", 0.8, 0.8],
      ["change-delivery-address", 0.6, 0.6], ["angry-customer-escalates", 0.2, 0.2], ["password-reset", 1, 1], ["invoice-copy", 0.8, 0.8],
      ["out-of-policy-refund", 0.2, 0.2], ["delivery-delay", 0.8, 0.6],
    ],
    comment: `\`support-chat\` · **Release gate: ⚠️ inconclusive**

Mean score 0.640 → 0.620 (-2.00 points); rule on the mean: pass if shown at most 5 points worse, block if shown more (betting on case runs, c 0.75, α 0.025 each side).
The difference lies in [-28.8, +28.1] points (95 %); not decided. A pass needs at least 10 runs of each version even if nothing changed (10 cases, δ 5 points, α 0.025; fewer with a larger \`alpha\` or δ; with 20 cases, 5): 5 more, about $0.95 outside CI (a new CI job runs all 10 afresh).
10 cases, 5 runs of each version · config 4c1d9e07 → 8a3f2b65 · set 0e7b5d93
False blocks: α 0.05 for the gate, 0.025 to the rule on the mean and 0.025 to the rule on checks.
Checks: none significantly worse; 1 of 10 passed less often (test over whole runs, α 0.025, on 5 + 5 runs, all 252 splits).
Cost of this decision $0.947: base $0.475, candidate $0.472 (successful calls, list prices).

| Case | Base | Candidate |
|---|---|---|
| delivery-delay | 0.80 | 0.60 |

[Job log](…)`,
    note: (
      <>
        Fixing typos was meant to change nothing. The first run of each version scored 0.70 and 0.60, a drop that a gate
        reading one run per version blocks; over 5 runs the means are 0.64 and 0.62. In the author&apos;s measurement, one
        unchanged version of a support agent scored between 0.4 and 0.7 on the same 10 cases over 11 runs, so 5 runs of 10
        cases cannot rule out a loss of 5 points. The gate says it is not sure yet and how many runs a pass needs.{" "}
        <Link href="/docs/how-it-decides" className="text-ink underline underline-offset-2">
          How it decides
        </Link>{" "}
        shows the measurement.
      </>
    ),
  },
];
