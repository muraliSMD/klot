"use client";
import { useCallback, useEffect, useState } from "react";

const LABELS = {
  adaptive_meta_ensemble: "Adaptive Context Meta-Ensemble (10-Expert)",
  kernel_transition_echo: "Kernel Transition + Lag-7 Echo",
  kernel_transition_gap: "Kernel Transition + Gap Recurrence",
  hybrid_context_knn: "Hybrid Context k-NN + Cooldown",
  hybrid_context_balanced: "Hybrid Context Balanced (k-NN + EWMA)",
  contextual_bayes: "Contextual Naïve Bayes (Multi-Lag + Weekday)",
  cooldown_ewma_35: "Cooldown-Adjusted EWMA (hl=35)",
  lag_echo_cooldown: "Lag-2/3/7 Echo + Repeat Cooldown",
  regime_transition: "Parity & High/Low Regime Transition",
  sequence_knn: "Multi-Lag Sequence Similarity (k-NN)",
  markov_smoothed: "Smoothed Order-1/2 Markov Transition",
  last3_modular_flow: "Last-3 Digits Modular Sum & 5th-Digit Flow",
  penultimate_digit_flow: "Penultimate (5th) Digit Transition Flow",
  gap_hazard_ewma: "Recurrence Gap Hazard + EWMA",
  same_lottery_context: "Same-Lottery & Weekday Context Flow",
  hot_last_all: "Most frequent digit (all history)",
  hot_last_50: "Most frequent (last 50)",
  hot_last_20: "Most frequent (last 20)",
  hot_last_100: "Most frequent (last 100)",
  hot_same_month_day: "Most frequent on same day-of-month",
  hot_same_weekday: "Most frequent on same weekday",
  hot_same_lottery: "Most frequent for same lottery",
  overdue: "Overdue digit",
  markov_1: "Follows previous digit (Markov-1)",
  markov_2: "Follows previous 2 digits (Markov-2)",
  prev_digit_sum: "Sum of previous ticket digits",
  prev_ticket_mod_11: "Previous ticket modulo 11",
  prev_last_plus_5: "Previous last digit + 5 (mirror step)",
  prev_series_letters: "Previous series letters value",
  trend_weighted_hl10: "Trend-weighted frequency (fast)",
  trend_weighted_hl30: "Trend-weighted frequency (medium)",
  trend_weighted_hl100: "Trend-weighted frequency (slow)",
  same_lottery_blended: "Same lottery (smoothed)",
  same_lottery_last_10: "Same lottery (last 10 draws)",
  same_day_parity: "Same odd/even date",
  week_ago_last: "Same weekday last week (Lag-7)",
  combined_frequency_vote: "Combined frequency vote",
  prev_5_draws_all_prizes_hot: "Hot in last 5 draws' lower prizes",
  prev_draw_all_prizes_hot: "Hot in previous draw's lower prizes",
  prev_draw_all_prizes_cold: "Cold in previous draw's lower prizes",
  catch_up_vs_lower_tiers: "Catch-up vs lower prizes",
};

const FAMILY_LABELS = {
  ensemble: "Meta-Ensemble",
  context_hybrid: "Context Hybrid",
  cooldown_trend: "Cooldown & Regime",
  sequence_transition: "Markov / Sequence",
  ticket_structure: "Ticket Structure",
  gap_hazard: "Gap Hazard",
  calendar_lottery: "Lottery & Calendar",
  lower_tiers: "Prize Tiers",
  frequency: "Base Frequency",
};

const label = (p) => LABELS[p] || p.replace(/_/g, " ");
const familyLabel = (f) => FAMILY_LABELS[f] || f || "Pattern";

const STALE_MS = 6 * 60 * 60 * 1000; // auto re-scan if the report is older than 6h

export default function LastDigitPatterns() {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const [flash, setFlash] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const scan = useCallback(async ({ auto = false } = {}) => {
    setBusy(true);
    setError("");
    setNotice(auto ? "Report was out of date — running a fresh scan automatically…" : "");
    setElapsed(0);
    const t0 = Date.now();
    const timer = setInterval(() => setElapsed(Math.round((Date.now() - t0) / 1000)), 1000);
    try {
      const r = await fetch(`/api/klr/last-digit-patterns?t=${t0}`, { method: "POST", cache: "no-store" });
      const text = await r.text();
      let j;
      try {
        j = JSON.parse(text);
      } catch {
        throw new Error(`Server returned an unexpected response (HTTP ${r.status}). Check the dev server terminal.`);
      }
      if (!r.ok || !j.available) throw new Error(j.error || "Scan failed");
      setData((prev) => {
        const before = prev?.prediction?.top_digit;
        const after = j.prediction?.top_digit;
        const synced = j.scan?.synced?.upserted;
        setNotice(
          `✓ Scan complete in ${Math.round((j.scan?.ms || Date.now() - t0) / 1000)}s · ${j.draws} draws analysed` +
            (synced != null ? ` · ${synced} results synced` : "") +
            (before != null && before !== after ? ` · prediction updated ${before} → ${after}` : " · prediction confirmed")
        );
        return j;
      });
      setFlash(true);
      setTimeout(() => setFlash(false), 1600);
    } catch (e) {
      setNotice("");
      setError(e.message);
    } finally {
      clearInterval(timer);
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/klr/last-digit-patterns?t=${Date.now()}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return;
        setData(d);
        const age = d.scanned_at ? Date.now() - new Date(d.scanned_at).getTime() : Infinity;
        if (!d.available || age > STALE_MS) scan({ auto: true });
      })
      .catch(() => !cancelled && scan({ auto: true }));
    return () => {
      cancelled = true;
    };
  }, [scan]);

  const pred = data?.prediction;
  const partPred = pred?.part_prediction;
  const strategy = data?.strategy;
  const structure = data?.structure;
  const rows = data?.patterns || [];
  const shown = showAll ? rows : rows.slice(0, 10);
  const recentBacktest = data?.recent_backtest || [];
  const probs = pred?.probabilities || [];
  const maxProb = Math.max(1, ...probs);
  const tier = pred?.confidence_tier || "MODERATE";
  const tierStyle =
    tier === "HIGH"
      ? "border-emerald-400/50 bg-emerald-500/20 text-emerald-200"
      : tier === "LOW_SKIP"
      ? "border-rose-400/50 bg-rose-500/15 text-rose-200"
      : "border-amber-400/50 bg-amber-500/15 text-amber-200";
  const tierLabel =
    tier === "HIGH" ? "HIGH SIGNAL · PLAY" : tier === "LOW_SKIP" ? "LOW CONSENSUS · SKIP DAY" : "MODERATE · SMALL SHORTLIST";

  return (
    <section className="glass-card rounded-[2rem] p-6 sm:p-8" aria-labelledby="ldp-title">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="ldp-title" className="font-outfit text-xl font-bold text-white">Adaptive Context Pattern Engine</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {data?.available
              ? `${data.patterns_tested} patterns across ${data.families_tested || 9} signal families tested walk-forward on ${data.draws} draws (${data.date_range?.[0]} → ${data.date_range?.[1]})`
              : "Combines multi-lag Markov transitions, 5th-digit & last-3 modular structure, recurrence gap hazard, and repeat cooldown"}
          </p>
          {data?.scanned_at && (
            <p className="mt-0.5 text-[11px] font-bold text-white/50">Last scanned: {new Date(data.scanned_at).toLocaleString()}</p>
          )}
        </div>
        <button id="scan-patterns" type="button" onClick={() => scan()} disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-primary-foreground shadow-lg shadow-primary/20 transition-all hover:scale-102 disabled:opacity-60">
          {busy && <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white" />}
          {busy ? `Scanning… ${elapsed}s` : "Scan patterns"}
        </button>
      </div>

      {notice && (
        <p role="status" className={`mb-4 rounded-xl border p-3 text-xs font-bold ${busy ? "border-purple-500/30 bg-purple-500/10 text-purple-200" : "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"}`}>{notice}</p>
      )}
      {error && <p role="alert" className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">{error}</p>}

      {!data ? (
        <div className="h-48 animate-pulse rounded-2xl bg-white/5" />
      ) : !data.available ? (
        <p className="text-sm text-muted-foreground">{busy ? "Running the first scan…" : data.message}</p>
      ) : (
        <div className={`space-y-6 transition-opacity ${busy ? "opacity-50" : ""}`}>
          <div className="grid gap-6 lg:grid-cols-[20rem_1fr]">
            {/* Prediction card */}
            <div className={`flex flex-col justify-between rounded-3xl border bg-gradient-to-br from-emerald-500/15 via-transparent to-purple-500/15 p-6 text-center transition-all duration-500 ${flash ? "scale-102 border-emerald-400/70 shadow-[0_0_40px_rgba(16,185,129,0.35)]" : "border-white/10"}`}>
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Next draw · {pred.for_date}{pred.lottery ? ` · ${pred.lottery}` : ""}</p>
                {pred.confidence_tier && (
                  <div className="mt-2 flex items-center justify-center gap-2">
                    <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-black tracking-wider ${tierStyle}`}>
                      {tierLabel}
                    </span>
                    {pred.expert_agreement != null && (
                      <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 font-mono text-[10px] font-bold text-white/75">
                        {pred.expert_agreement}/{pred.expert_total || 10} agree
                      </span>
                    )}
                  </div>
                )}
                <div className="my-3 font-outfit text-7xl font-black text-emerald-300 drop-shadow-[0_0_25px_rgba(16,185,129,0.35)]">{pred.top_digit}</div>
                <div className="mb-2 flex justify-center gap-2">
                  {pred.top3.map((d, i) => (
                    <span key={d} className={`flex h-10 w-10 flex-col items-center justify-center rounded-xl border font-mono text-sm font-black ${i === 0 ? "border-emerald-400/60 bg-emerald-500/20 text-emerald-200" : "border-white/15 bg-white/5 text-white/85"}`}>
                      <span>{d}</span>
                      {probs[d] != null && <span className="text-[9px] font-normal text-white/60">{probs[d]}%</span>}
                    </span>
                  ))}
                </div>
                <p className="text-[11px] font-semibold text-muted-foreground">
                  Top 3 shortlist{pred.top5 ? ` · Backup: ${pred.top5.slice(3).join(", ")}` : ""}
                </p>

                {pred.recommended_action && (
                  <div className={`mt-3 rounded-2xl border p-3 text-left text-[11px] font-semibold leading-snug ${tierStyle}`}>
                    {pred.recommended_action}
                  </div>
                )}

                {/* Active context signals */}
                {pred.context_factors?.length > 0 && (
                  <div className="mt-4 space-y-1.5 rounded-2xl border border-white/10 bg-black/30 p-3 text-left">
                    <p className="text-[10px] font-black uppercase tracking-wider text-purple-300">Active draw context</p>
                    {pred.context_factors.map((cf, idx) => (
                      <p key={idx} className="text-[11px] leading-snug text-white/75">• {cf}</p>
                    ))}
                  </div>
                )}

                {/* Per-digit confidence bars */}
                {probs.length === 10 && (
                  <div className="mt-4 rounded-2xl border border-white/10 bg-black/25 p-3">
                    <p className="mb-2 text-left text-[10px] font-black uppercase tracking-wider text-muted-foreground">Digit confidence weights (0–9)</p>
                    <div className="flex h-16 items-end gap-1">
                      {probs.map((p, d) => {
                        const isTop1 = d === pred.top_digit;
                        const isTop3 = pred.top3.includes(d);
                        return (
                          <div key={d} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`Digit ${d}: ${p}% ensemble weight`}>
                            <div
                              className={`w-full rounded-t ${isTop1 ? "bg-emerald-400" : isTop3 ? "bg-purple-400" : "bg-white/20"}`}
                              style={{ height: `${Math.max(6, (p / maxProb) * 100)}%` }}
                            />
                            <span className={`font-mono text-[10px] font-black ${isTop1 ? "text-emerald-300" : isTop3 ? "text-purple-200" : "text-white/50"}`}>{d}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div className={`mt-4 rounded-xl border p-3 text-[11px] font-medium leading-relaxed ${pred.has_proven_edge ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200" : "border-amber-500/30 bg-amber-500/10 text-amber-200"}`}>
                {pred.has_proven_edge
                  ? `Context-adaptive ensemble backed by ${data.validated_patterns.length} validated patterns. Out-of-sample hit rate: ~${pred.expected_top1_pct}% (Top 1), ~${pred.expected_top3_pct}% (Top 3).`
                  : "No pattern passed validation yet — this is the best-ranked context estimate (~10% Top 1 / ~30% Top 3 baseline)."}
              </div>
            </div>

            {/* Patterns table */}
            <div className="min-w-0">
              <div className="mb-3 grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
                <div className="rounded-2xl bg-white/5 p-3">
                  <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Validated</p>
                  <p className="font-outfit text-2xl font-black text-emerald-300">{data.validated_patterns.length}</p>
                  <p className="text-[10px] text-muted-foreground">across {data.families_tested || 9} families</p>
                </div>
                <div className="rounded-2xl bg-white/5 p-3">
                  <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Last 12 Draws</p>
                  <p className="font-outfit text-2xl font-black text-white">
                    {pred.recent12_top1_hits ?? 0}/{pred.recent12_total ?? 12}
                  </p>
                  <p className="text-[10px] text-emerald-300">Exact · {pred.recent12_top3_hits ?? 0}/{pred.recent12_total ?? 12} Top-3</p>
                </div>
                <div className="rounded-2xl bg-white/5 p-3">
                  <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Repeat rate</p>
                  <p className="font-outfit text-2xl font-black text-white">{data.randomness.repeat_rate_pct}%</p>
                  <p className="text-[10px] text-muted-foreground">cooldown active (&lt;10%)</p>
                </div>
                <div className="rounded-2xl bg-white/5 p-3">
                  <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Digit skew χ²</p>
                  <p className={`font-outfit text-2xl font-black ${data.randomness.chi_square > data.randomness.chi_square_critical_p05 ? "text-amber-300" : "text-white"}`}>{data.randomness.chi_square}</p>
                  <p className="text-[10px] text-muted-foreground">random &lt; {data.randomness.chi_square_critical_p05}</p>
                </div>
              </div>

              <div className="overflow-x-auto scrollbar-hide rounded-2xl border border-white/5">
                <table className="w-full min-w-[580px] text-left text-xs">
                  <thead className="bg-white/5 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                    <tr>
                      <th className="p-3">Pattern</th>
                      <th className="p-3">Family</th>
                      <th className="p-3 text-right" title="First half of tested draws">Discovery</th>
                      <th className="p-3 text-right" title="Second half — unseen while discovering">Validation</th>
                      <th className="p-3 text-right">Top-3</th>
                      <th className="p-3 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {shown.map((r) => {
                      const consistent = r.top1_discovery_pct > 12 && r.top1_validation_pct > 12;
                      return (
                        <tr key={r.pattern} className="transition-colors hover:bg-white/[0.03]">
                          <td className="p-3 font-bold text-white/85">{label(r.pattern)}</td>
                          <td className="p-3">
                            <span className="rounded-lg border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-semibold text-purple-200">
                              {familyLabel(r.family)}
                            </span>
                          </td>
                          <td className={`p-3 text-right font-mono ${r.top1_discovery_pct > 10 ? "text-emerald-300" : "text-white/60"}`}>{r.top1_discovery_pct}%</td>
                          <td className={`p-3 text-right font-mono ${r.top1_validation_pct > 10 ? "text-emerald-300" : "text-white/60"}`}>{r.top1_validation_pct}%</td>
                          <td className="p-3 text-right font-mono text-white/70">{r.top3_pct}%</td>
                          <td className="p-3 text-center">
                            {r.validated || r.validated_top3 ? (
                              <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-black text-emerald-300">✓ Proven</span>
                            ) : consistent ? (
                              <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-black text-amber-300">Promising</span>
                            ) : (
                              <span className="text-[10px] font-bold text-white/30">Chance</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {rows.length > 10 && (
                <button type="button" onClick={() => setShowAll((s) => !s)} className="mt-3 text-xs font-bold text-purple-300 hover:text-purple-200">
                  {showAll ? "Show fewer" : `Show all ${rows.length} patterns`}
                </button>
              )}
              <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
                Random guessing scores 10% (Top-1) / 30% (Top-3). Our ensemble combines context-responsive patterns across distinct signal families so predictions adapt dynamically after every draw instead of locking onto a single static frequent digit.
              </p>
            </div>
          </div>

          {/* Part A / B / C Zone Probability Panel */}
          {partPred?.parts && (
            <div className="rounded-2xl border border-white/10 bg-gradient-to-r from-cyan-500/[0.06] via-black/30 to-emerald-500/[0.06] p-4 sm:p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-outfit text-sm font-bold text-white">Part A / B / C Last-Digit Zone Probability</h3>
                  <p className="text-[11px] text-muted-foreground">
                    Splits digits 0–9 into Part A (0,1,2,3), Part B (4,5,6), and Part C (7,8,9) using ensemble mass + zone Markov + weekday history
                  </p>
                </div>
                {partPred.backtest && (
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                    <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-emerald-300">
                      Top-1 Part Hit: {partPred.backtest.top1_hit_pct}%
                    </span>
                    <span className="rounded-full border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-0.5 text-cyan-200">
                      Top-2 Parts Cover: {partPred.backtest.top2_hit_pct}%
                    </span>
                    <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-white/75">
                      Last 12: {partPred.backtest.recent12_part_hits}/12 Top-1 · {partPred.backtest.recent12_top2_part_hits}/12 Top-2
                    </span>
                  </div>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                {["A", "B", "C"].map((zone) => {
                  const z = partPred.parts[zone];
                  if (!z) return null;
                  const isTop = partPred.top_part === zone;
                  const isRunner = partPred.runner_up_part === zone;
                  const barColor = isTop ? "bg-emerald-400" : isRunner ? "bg-cyan-400" : "bg-white/25";
                  const cardCls = isTop
                    ? "border-emerald-400/50 bg-emerald-500/10 shadow-[0_0_24px_rgba(16,185,129,0.12)]"
                    : isRunner
                    ? "border-cyan-400/35 bg-cyan-500/[0.07]"
                    : "border-white/10 bg-black/30";
                  return (
                    <div key={zone} className={`rounded-2xl border p-4 transition-all ${cardCls}`}>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className={`flex h-7 w-7 items-center justify-center rounded-lg font-outfit text-sm font-black ${isTop ? "bg-emerald-500/25 text-emerald-200" : isRunner ? "bg-cyan-500/20 text-cyan-200" : "bg-white/10 text-white/75"}`}>
                            {zone}
                          </span>
                          <div>
                            <p className="text-xs font-bold text-white">Part {zone}</p>
                            <p className="font-mono text-[10px] text-white/60">Digits: {z.digits.join(", ")}</p>
                          </div>
                        </div>
                        {isTop ? (
                          <span className="rounded-full border border-emerald-400/50 bg-emerald-500/20 px-2 py-0.5 text-[10px] font-black text-emerald-200">
                            ★ TOP PART
                          </span>
                        ) : isRunner ? (
                          <span className="rounded-full border border-cyan-400/40 bg-cyan-500/15 px-2 py-0.5 text-[10px] font-bold text-cyan-200">
                            2nd Best
                          </span>
                        ) : (
                          <span className="text-[10px] font-semibold text-white/40">3rd</span>
                        )}
                      </div>

                      <div className="mt-3 flex items-baseline justify-between">
                        <span className={`font-outfit text-3xl font-black ${isTop ? "text-emerald-300" : isRunner ? "text-cyan-200" : "text-white/80"}`}>
                          {z.prob_pct}%
                        </span>
                        <span className={`font-mono text-[11px] font-bold ${z.lift_pct >= 0 ? "text-emerald-300" : "text-rose-300"}`}>
                          {z.lift_pct >= 0 ? `+${z.lift_pct}%` : `${z.lift_pct}%`} vs {z.baseline_pct}% base
                        </span>
                      </div>

                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/10">
                        <div className={`h-full rounded-full transition-all duration-500 ${barColor}`} style={{ width: `${Math.min(100, Math.max(4, z.prob_pct))}%` }} />
                      </div>

                      <div className="mt-3 flex items-center justify-between text-[11px] text-white/70">
                        <span>
                          Best digit: <strong className="font-mono text-white">{z.top_digit}</strong>{" "}
                          <span className="text-white/45">({z.top_digit_prob}%)</span>
                        </span>
                        <span className="font-mono text-[10px] text-white/55" title="Historical hit rate when this part was ranked #1">
                          Hist: {z.hit_when_predicted_pct}%
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Low-Risk Daily Strategy & Selective Play Stats */}
          {strategy && (
            <div className="rounded-2xl border border-white/10 bg-gradient-to-r from-emerald-500/[0.07] via-black/25 to-purple-500/[0.07] p-4 sm:p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-outfit text-sm font-bold text-white">Low-Risk Selective Play & Loss-Control Guide</h3>
                  <p className="text-[11px] text-muted-foreground">
                    Walk-forward hit rates across {strategy.all_draws} draws — filtering out low-consensus days raises hit rate and cuts losing streaks
                  </p>
                </div>
                <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                  High-Consensus Days ({strategy.high_conf_share_pct}%): {strategy.high_conf_top1_pct}% Top-1 · {strategy.high_conf_top4_pct}% Top-4
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                <div className="rounded-xl border border-white/10 bg-black/30 p-3 text-center">
                  <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Top-1 (All)</p>
                  <p className="mt-0.5 font-outfit text-xl font-black text-white">{strategy.all_top1_pct}%</p>
                  <p className="text-[10px] text-white/45">random 10%</p>
                </div>
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-center">
                  <p className="text-[10px] font-black uppercase tracking-wider text-emerald-300">Top-1 (High Sig)</p>
                  <p className="mt-0.5 font-outfit text-xl font-black text-emerald-300">{strategy.high_conf_top1_pct}%</p>
                  <p className="text-[10px] text-emerald-200/70">{strategy.high_conf_draws} draws ≥7/10</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-black/30 p-3 text-center">
                  <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Top-3 Hit Rate</p>
                  <p className="mt-0.5 font-outfit text-xl font-black text-purple-200">{strategy.high_conf_top3_pct}%</p>
                  <p className="text-[10px] text-white/45">all: {strategy.all_top3_pct}%</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-black/30 p-3 text-center">
                  <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Top-4 Hit Rate</p>
                  <p className="mt-0.5 font-outfit text-xl font-black text-cyan-200">{strategy.high_conf_top4_pct}%</p>
                  <p className="text-[10px] text-white/45">all: {strategy.all_top4_pct}%</p>
                </div>
                <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 p-3 text-center">
                  <p className="text-[10px] font-black uppercase tracking-wider text-rose-300">Skipped Days</p>
                  <p className="mt-0.5 font-outfit text-xl font-black text-rose-200">{strategy.skipped_low_top1_pct}%</p>
                  <p className="text-[10px] text-rose-200/70">{strategy.skipped_low_draws} low-edge draws</p>
                </div>
              </div>
              <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
                <strong className="text-white/85">Risk control:</strong> No lottery model can guarantee daily profit. To limit losses, set a strict small daily cap, only play on <span className="text-emerald-300 font-semibold">High Signal</span> days (skip <span className="text-rose-300 font-semibold">Low Consensus</span> days), and never double stakes to chase a miss.
              </p>
            </div>
          )}

          {/* 6-Digit Number Generation & Position Structure Analysis */}
          {structure?.positions && (
            <div className="rounded-2xl border border-white/10 bg-black/25 p-4 sm:p-5">
              <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-outfit text-sm font-bold text-white">6-Digit Number Structure &amp; Generation Audit</h3>
                  <p className="text-[11px] text-muted-foreground">
                    {structure.generation_mechanism?.type || "Per-position wheel bias & independence analysis"} · {structure.tickets} 6-digit winners analysed
                  </p>
                </div>
                <span className="rounded-full border border-purple-500/35 bg-purple-500/15 px-2.5 py-0.5 text-[11px] font-bold text-purple-200">
                  {structure.any_positions_linked ? "⚠ Cross-position link detected" : "✓ All 6 wheels independent"}
                </span>
              </div>

              {structure.generation_mechanism?.summary && (
                <p className="mb-4 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-[11px] leading-relaxed text-white/75">
                  {structure.generation_mechanism.summary}
                </p>
              )}

              {/* 6-Position Grid */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                {structure.positions.map((pos) => (
                  <div
                    key={pos.position}
                    className={`rounded-xl border p-3 text-center ${
                      pos.position === 6
                        ? "border-emerald-500/40 bg-emerald-500/10"
                        : pos.biased
                        ? "border-amber-500/30 bg-amber-500/[0.07]"
                        : "border-white/10 bg-white/[0.03]"
                    }`}
                  >
                    <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                      Pos {pos.position}{pos.position === 6 ? " (Last)" : ""}
                    </p>
                    <p className={`mt-1 font-mono text-2xl font-black ${pos.position === 6 ? "text-emerald-300" : "text-white"}`}>
                      {pos.top3_next?.[0] ?? pos.most_common}
                    </p>
                    {pos.top3_next && (
                      <p className="font-mono text-[10px] text-white/60">Top 3: [{pos.top3_next.join(", ")}]</p>
                    )}
                    <p className={`mt-1.5 text-[10px] font-bold ${pos.biased ? "text-amber-300" : "text-white/40"}`}>
                      χ² {pos.chi_square} · {pos.biased ? "Skewed" : "Uniform"}
                    </p>
                  </div>
                ))}
              </div>

              {/* Generator Formula Audit & Last-Digit Persistence */}
              <div className="mt-4 grid gap-3 lg:grid-cols-2">
                {structure.generation_mechanism?.audit?.length > 0 && (
                  <div className="rounded-xl border border-white/10 bg-black/30 p-3">
                    <p className="mb-2 text-[10px] font-black uppercase tracking-wider text-purple-300">Deterministic / PRNG Formula Tests</p>
                    <div className="space-y-1.5">
                      {structure.generation_mechanism.audit.map((a, idx) => (
                        <div key={idx} className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="truncate text-white/75">{a.test}</span>
                          <span className="shrink-0 font-mono text-white/60">
                            {a.match_pct}% <span className="text-white/35">(rand {a.expected_random_pct}%)</span>
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {structure.last_digit_over_time?.length > 0 && (
                  <div className="rounded-xl border border-white/10 bg-black/30 p-3">
                    <p className="mb-2 text-[10px] font-black uppercase tracking-wider text-emerald-300">Last-Digit Skew Persistence Over Time</p>
                    <div className="space-y-1.5">
                      {structure.last_digit_over_time.map((period, idx) => (
                        <div key={idx} className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-mono text-white/65">{period.from} → {period.to}</span>
                          <span className="font-mono font-bold text-emerald-300">Top 3: [{period.top3.join(", ")}]</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Walk-forward recent draw verification */}
          {recentBacktest.length > 0 && (
            <div className="rounded-2xl border border-white/10 bg-black/25 p-4 sm:p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-outfit text-sm font-bold text-white">Walk-Forward Verification (Last {recentBacktest.length} Draws)</h3>
                  <p className="text-[11px] text-muted-foreground">What the context algorithm predicted before each draw vs actual winning last digit</p>
                </div>
                <div className="flex items-center gap-2 text-xs font-bold">
                  <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] text-emerald-300">
                    {pred.recent12_top1_hits}/{pred.recent12_total} Exact Top-1 ({Math.round((100 * (pred.recent12_top1_hits || 0)) / (pred.recent12_total || 1))}%)
                  </span>
                  <span className="rounded-full border border-purple-500/40 bg-purple-500/15 px-2.5 py-0.5 text-[11px] text-purple-200">
                    {pred.recent12_top3_hits}/{pred.recent12_total} in Top-3 ({Math.round((100 * (pred.recent12_top3_hits || 0)) / (pred.recent12_total || 1))}%)
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-6">
                {recentBacktest.map((item) => (
                  <div
                    key={item.date}
                    className={`rounded-xl border p-3 text-xs transition-all ${
                      item.hit_top1
                        ? "border-emerald-500/40 bg-emerald-500/10"
                        : item.hit_top3
                        ? "border-purple-500/35 bg-purple-500/10"
                        : "border-white/10 bg-white/[0.03]"
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                      <span className="font-mono">{item.date}</span>
                      {item.hit_top1 ? (
                        <span className="font-black text-emerald-300">✓ EXACT</span>
                      ) : item.hit_top3 ? (
                        <span className="font-black text-purple-300">✓ TOP-3</span>
                      ) : (
                        <span className="text-white/30">miss</span>
                      )}
                    </div>
                    <div className="mt-1 truncate text-[11px] font-bold text-white/85">{item.lottery}</div>
                    <div className="mt-2 flex items-baseline justify-between">
                      <div>
                        <span className="text-[10px] text-muted-foreground">Pred: </span>
                        <span className="font-mono text-base font-black text-white">{item.predicted}</span>
                        <span className="ml-1 font-mono text-[10px] text-white/50">[{item.top3.join(",")}]</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-muted-foreground">Won: </span>
                        <span className={`font-mono text-base font-black ${item.hit_top1 ? "text-emerald-300" : item.hit_top3 ? "text-purple-200" : "text-amber-300"}`}>
                          {item.actual}
                        </span>
                      </div>
                    </div>
                    {item.predicted_part && item.actual_part && (
                      <div className="mt-1.5 flex items-center justify-between border-t border-white/5 pt-1.5 text-[10px]">
                        <span className="text-white/55">
                          Part <strong className="text-white/85">{item.predicted_part}</strong> → <strong className={item.hit_part ? "text-emerald-300" : "text-white/70"}>{item.actual_part}</strong>
                        </span>
                        <span className={item.hit_part ? "font-bold text-emerald-300" : "text-white/35"}>
                          {item.hit_part ? "✓ Zone" : "—"}
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
