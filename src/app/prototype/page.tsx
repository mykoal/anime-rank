"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { type RulesConfig, rulesConfig } from "@/rules/config";
import { type Answer, type Placement, answer, startPlacement, undo } from "@/rules/placement";
import { type Bucket, type BucketCounts, displayScore, scoreBands, scoreStatus } from "@/rules/score";
import * as R from "./ranking";

const empty: R.Ranking = { liked: [], fine: [], disliked: [] };
const name = { liked: "Liked", fine: "Fine", disliked: "Disliked" } as const;
const tint = { liked: "bg-emerald-500/30", fine: "bg-sky-500/30", disliked: "bg-rose-500/30" } as const;
const said: Record<Answer, string> = {
  "new-is-better": "New one is better",
  "opponent-is-better": "Opponent is better",
  "too-tough": "Too tough",
  skip: "Skip",
};
type Placing = { title: string; bucket: Bucket; placement: Placement<string> };

/** Throwaway page for tuning §4.1–4.4 (issue #10). Everything is computed by src/rules. */
export default function ScoringPrototype() {
  const [config, setConfig] = useState<RulesConfig>(rulesConfig);
  const [ranking, setRanking] = useState<R.Ranking>(empty);
  const [previous, setPrevious] = useState<R.Ranking>();
  const [placing, setPlacing] = useState<Placing>();
  const [title, setTitle] = useState("");
  const [sizes, setSizes] = useState<BucketCounts>({ liked: 6, fine: 4, disliked: 2 });
  const [pasted, setPasted] = useState("");
  const [pasteError, setPasteError] = useState("");

  const load = (next: R.Ranking) => {
    setRanking(next);
    setPrevious(undefined);
    setPlacing(undefined);
  };
  const p = placing?.placement;
  // A finished Placement is previewed against the Ranking as it stands; otherwise show moves since the last save.
  const shown = placing && p?.finished ? R.withPlaced(ranking, placing.bucket, placing.title, p.index) : ranking;
  const base = shown === ranking ? previous : ranking;

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-6 p-6 text-sm">
      <h1 className="text-2xl font-semibold">Scoring prototype</h1>

      <Section title="Constants (src/rules/config.ts)">
        <div className="flex flex-wrap items-end gap-4">
          {(Object.keys(rulesConfig) as (keyof RulesConfig)[]).map((key) => (
            <label key={key} className="flex flex-col gap-1">
              {key}
              <input
                type="number"
                step={key === "bandCap" ? 0.1 : key === "bandMultiplier" ? 0.5 : 1}
                className="w-24 rounded border px-2 py-1"
                value={config[key]}
                onChange={(e) => setConfig({ ...config, [key]: Number(e.target.value) })}
              />
            </label>
          ))}
          <Button variant="outline" onClick={() => setConfig(rulesConfig)}>Reset</Button>
        </div>
        {config.bandCap >= 5 / 3 && <p className="text-destructive">A band cap of 5/3 or more can close the Fine band.</p>}
      </Section>

      <Section title="Ranking">
        <div className="flex flex-wrap items-end gap-3">
          {R.buckets.map((b) => (
            <label key={b} className="flex flex-col gap-1">
              {name[b]}
              <input type="number" min={0} className="w-20 rounded border px-2 py-1" value={sizes[b]}
                onChange={(e) => setSizes({ ...sizes, [b]: Math.max(0, Number(e.target.value)) })} />
            </label>
          ))}
          <Button onClick={() => load(R.generateRanking(sizes))}>Generate</Button>
          <Button variant="outline" onClick={() => load(empty)}>Empty Ranking</Button>
          <Button variant="outline" onClick={() => setPasted(R.formatRanking(ranking))}>Copy Ranking into box</Button>
        </div>
        <textarea rows={5} className="w-full rounded border p-2 font-mono text-xs" value={pasted}
          placeholder={"Liked\nFrieren\nMushishi\n\nFine\nK-On!\n\nDisliked\nAnother"}
          onChange={(e) => setPasted(e.target.value)} />
        <div className="flex items-center gap-3">
          <Button variant="outline" onClick={() => {
            try { load(R.parseRanking(pasted)); setPasteError(""); }
            catch (error) { setPasteError((error as Error).message); }
          }}>Load pasted Ranking</Button>
          <span className="text-destructive">{pasteError}</span>
        </div>
      </Section>

      <Section title="Placement">
        {!placing ? (
          <div className="flex flex-wrap items-center gap-2">
            <input className="w-64 rounded border px-2 py-1" placeholder="Anime to place" value={title}
              onChange={(e) => setTitle(e.target.value)} />
            <Button variant="outline" onClick={() => setTitle(R.randomTitle(ranking))}>Random</Button>
            {R.buckets.map((b) => (
              <Button key={b} disabled={!title.trim() || R.buckets.some((x) => ranking[x].includes(title.trim()))}
                onClick={() => setPlacing({ title: title.trim(), bucket: b, placement: startPlacement(ranking[b], { config }) })}>
                Place in {name[b]}
              </Button>
            ))}
          </div>
        ) : (
          <PlacementPanel placing={placing} setPlacing={setPlacing} onSave={() => {
            setPrevious(ranking);
            setRanking(shown);
            setPlacing(undefined);
            setTitle("");
          }} />
        )}
      </Section>

      <Section title={placing && p?.finished ? "Ranking if saved (moves vs. now)" : "Ranking (moves since last save)"}>
        <Bands ranking={shown} before={base} config={config} />
        <RankingTable ranking={shown} before={base} config={config} highlight={p?.finished ? placing?.title : undefined} />
      </Section>
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-lg border p-4">
      <h2 className="font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function PlacementPanel({ placing, setPlacing, onSave }: {
  placing: Placing; setPlacing: (p?: Placing) => void; onSave: () => void;
}) {
  const { title, bucket, placement } = placing;
  const set = (next: Placement<string>) => setPlacing({ ...placing, placement: next });
  const slot = (index: number) => `#${index + 1}`;
  const answered = placement.comparisons.filter((c) => c.answer !== "skip").length;
  // Replay the answers one at a time through the real module to explain each step.
  const steps: Placement<string>[] = [startPlacement(placement.opponents, { config: { ...rulesConfig, comparisonCap: placement.comparisonCap } })];
  for (const c of placement.comparisons) {
    const last = steps.at(-1)!;
    if (!last.finished) steps.push(answer(last, c.answer, c.answeredAt));
  }
  const range = (p: Placement<string>) => {
    if (p.finished) return `lands at ${slot(p.index)}`;
    const { highest, lowest } = R.slotsLeft(p);
    return `open slots ${slot(highest)}–${slot(lowest)}`;
  };

  return (
    <div className="flex flex-col gap-3">
      <p>
        Placing <b>{title}</b> in <b>{name[bucket]}</b> ({placement.opponents.length} Anime there).
        Answered {answered} of a Comparison cap of {placement.comparisonCap} (fixed when this Placement started;
        Abandon and start again to try another). Skips and Undos don&apos;t count.
      </p>
      <ol className="list-decimal pl-6 font-mono text-xs">
        {placement.comparisons.map((c, i) => (
          <li key={i}>
            vs {c.opponent} ({slot(placement.opponents.indexOf(c.opponent))}) with {range(steps[i])} → {said[c.answer]} → {range(steps[i + 1])}
          </li>
        ))}
      </ol>
      {placement.finished ? (
        <p className="rounded bg-muted p-2">
          Lands at <b>{slot(placement.index)}</b> of {name[bucket]}. {explain(placement, name[bucket])}
        </p>
      ) : (
        <div className="flex flex-col gap-2 rounded bg-muted p-2">
          <p>Which did you like more? <b>{title}</b> or <b>{placement.opponent}</b> ({slot(placement.opponents.indexOf(placement.opponent))}), with {range(placement)}.</p>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(said) as Answer[]).map((a) => (
              <Button key={a} variant={a === "skip" ? "outline" : "default"} onClick={() => set(answer(placement, a))}>{said[a]}</Button>
            ))}
          </div>
        </div>
      )}
      <div className="flex gap-2">
        {placement.finished && <Button onClick={onSave}>Save</Button>}
        <Button variant="outline" disabled={!placement.comparisons.length} onClick={() => set(undo(placement))}>Undo</Button>
        <Button variant="ghost" onClick={() => setPlacing(undefined)}>Abandon</Button>
      </div>
    </div>
  );
}

function explain(placement: Placement<string> & { finished: true }, bucket: string): string {
  switch (R.finishReason(placement)) {
    case "empty-bucket": return `${bucket} was empty, so no Comparisons were needed.`;
    case "too-tough": return `Too tough: directly below ${placement.comparisons.at(-1)!.opponent}.`;
    case "comparison-cap": return `The Comparison cap of ${placement.comparisonCap} was reached with slots still open, so it goes in the middle of them.`;
    case "all-skipped": return "Every Anime left in range was skipped, so it goes in the middle of the range.";
    case "range-closed": return "The answers narrowed it to exactly one slot.";
  }
}

function Bands({ ranking, before, config }: { ranking: R.Ranking; before?: R.Ranking; config: RulesConfig }) {
  const counts = R.bucketCounts(ranking);
  const total = counts.liked + counts.fine + counts.disliked;
  const bands = scoreBands(counts, config);
  // An empty Ranking keeps every band at its default width.
  const defaults = scoreBands({ liked: 0, fine: 0, disliked: 0 }, config);
  const was = before && scoreBands(R.bucketCounts(before), config);
  const status = scoreStatus(counts, config);
  const edge = (n: number) => n.toFixed(2);
  return (
    <div className="flex flex-col gap-2">
      <p>
        <b>{total}</b> Ranked Anime: Scores are <b>{status}</b>
        {status === "locked" && ` (users see them at ${config.unlockAt}; shown here greyed)`}
        {status === "settling" && ` ("Scores settle as you rank more" until ${config.settledAt})`}.
      </p>
      <div className="relative h-8 w-full rounded border">
        {R.buckets.map((b) => (
          <div key={b} className={`absolute inset-y-0 ${tint[b]}`}
            style={{ left: `${bands[b].bottom * 10}%`, width: `${(bands[b].top - bands[b].bottom) * 10}%` }} />
        ))}
        {R.scoreRanking(ranking, config).map((row) => (
          <div key={row.title} title={`${row.title} ${displayScore(row.score)}`} className="absolute inset-y-1 w-px bg-foreground"
            style={{ left: `${row.score * 10}%` }} />
        ))}
      </div>
      <ul className="font-mono text-xs">
        {R.buckets.map((b) => {
          const width = (band: { bottom: number; top: number }) => band.top - band.bottom;
          const shift = width(bands[b]) - width(defaults[b]);
          const capped = b !== "fine" && Math.abs(Math.abs(shift) - config.bandCap) < 1e-9;
          return (
            <li key={b}>
              {name[b].padEnd(9)} {counts[b]}/{total || 0} ({total ? Math.round((100 * counts[b]) / total) : 0}%)
              {b === "fine" ? " takes what's left" : ` → width ${shift >= 0 ? "+" : ""}${shift.toFixed(2)} from the default${capped ? " (at the cap)" : ""}`}
              {" "}→ band {edge(bands[b].bottom)}–{edge(bands[b].top)}
              {was && ` (was ${edge(was[b].bottom)}–${edge(was[b].top)})`}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function RankingTable({ ranking, before, config, highlight }: {
  ranking: R.Ranking; before?: R.Ranking; config: RulesConfig; highlight?: string;
}) {
  const counts = R.bucketCounts(ranking);
  const locked = scoreStatus(counts, config) === "locked";
  const bands = scoreBands(counts, config);
  const rows = R.scoreRanking(ranking, config, before);
  if (!rows.length) return <p className="text-muted-foreground">Empty Ranking: the first Anime in any Bucket needs no Comparisons.</p>;
  return (
    <table className="w-full text-left">
      <thead className="text-muted-foreground">
        <tr><th>#</th><th>Bucket</th><th>Anime</th><th>Score</th><th>Full precision</th><th>Move</th><th>Why</th></tr>
      </thead>
      <tbody className={locked ? "[&_.score]:text-muted-foreground" : ""}>
        {rows.map((row, i) => {
          const move = row.before === undefined ? undefined : row.score - row.before;
          return (
            <tr key={row.title} className={`border-t ${row.title === highlight ? "bg-amber-500/20" : ""}`}>
              <td>{i + 1}</td>
              <td>{name[row.bucket]} #{row.position + 1}</td>
              <td>{row.title}</td>
              <td className="score font-semibold">{displayScore(row.score)}</td>
              <td className="score font-mono text-xs">{row.score.toFixed(4)}</td>
              <td className="font-mono text-xs">
                {before && (move === undefined ? "new" : Math.abs(move) < 5e-4 ? "–" : `${move > 0 ? "+" : ""}${move.toFixed(3)}`)}
              </td>
              <td className="text-xs text-muted-foreground">
                midpoint of slice {row.position + 1} of {counts[row.bucket]} in {bands[row.bucket].bottom.toFixed(2)}–{bands[row.bucket].top.toFixed(2)}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
