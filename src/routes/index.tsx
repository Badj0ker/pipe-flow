import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { PipeTile } from "@/components/game/PipeTile";
import {
  COLS, D, L, ROWS, U, PRESETS, computeFlow, key, outletStrength, randomBoard, randomCell, totalWin,
  type Board, type FlowResult, type PresetName,
} from "@/lib/pipes";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Pipe Flow – csőrendszer slot demó" },
      { name: "description", content: "Pörgess, és vezesd át a vizet a csöveken a bal széltől a jobbig." },
      { property: "og:title", content: "Pipe Flow – csőrendszer slot demó" },
      { property: "og:description", content: "Pörgess, és vezesd át a vizet a csöveken a bal széltől a jobbig." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Game,
});

type Phase = "idle" | "spin" | "tap" | "flow" | "result" | "reset";
const BETS = [1, 2, 5, 10, 20];
const fmt = (n: number) => n.toLocaleString("hu-HU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function Game() {
  const [board, setBoard] = useState<Board>(PRESETS.small);
  const [spinCols, setSpinCols] = useState<boolean[]>(Array(COLS).fill(false));
  const [phase, setPhase] = useState<Phase>("idle");
  const [flow, setFlow] = useState<FlowResult | null>(null);
  const [result, setResult] = useState<{ win: number; strength: "weak" | "strong" } | null>(null);
  const [timing, setTiming] = useState({ cellMs: 90, halfMs: 45 });
  const [balance, setBalance] = useState(1000);
  const [bet, setBet] = useState(2);
  const [lastWin, setLastWin] = useState(0);
  const [turbo, setTurbo] = useState(false);
  const [help, setHelp] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const spinRef = useRef<boolean[]>(Array(COLS).fill(false));

  useEffect(() => {
    if (!localStorage.getItem("pipeflow-intro")) setHelp(true);
    const t = timers.current;
    return () => t.forEach(clearTimeout);
  }, []);

  const closeHelp = () => {
    localStorage.setItem("pipeflow-intro", "1");
    setHelp(false);
  };

  const busy = phase !== "idle";

  const spin = useCallback(
    (preset?: PresetName) => {
      if (busy || balance < bet) return;
      const at = (ms: number, fn: () => void) => timers.current.push(setTimeout(fn, ms));
      setBalance((b) => Math.round((b - bet) * 100) / 100);
      setFlow(null);
      setResult(null);
      setPhase("spin");
      spinRef.current = Array(COLS).fill(true);
      setSpinCols([...spinRef.current]);
      const final = preset ? PRESETS[preset] : randomBoard();
      const f = computeFlow(final);
      const win = totalWin(f, bet);
      const hasWin = win > 0;

      const spinMs = turbo ? 350 : 1000;
      const colStop = turbo ? 60 : 150;
      const tapMs = turbo ? 100 : hasWin ? 300 : 150;
      const cellMs = turbo ? 0 : hasWin ? 90 : 55;
      const halfMs = turbo ? 90 : cellMs / 2;
      const flowMs = turbo ? 200 : (f.maxDist + 1) * cellMs + 60;
      const resultMs = hasWin ? (turbo ? 700 : 1300) : turbo ? 250 : 500;

      const iv = setInterval(() => {
        setBoard((prev) => prev.map((row) => row.map((cell, c) => (spinRef.current[c] ? randomCell() : cell))));
      }, 70);

      for (let c = 0; c < COLS; c++) {
        at(spinMs + c * colStop, () => {
          spinRef.current[c] = false;
          setSpinCols([...spinRef.current]);
          setBoard((prev) => prev.map((row, r) => row.map((cell, cc) => (cc === c ? final[r]![c]! : cell))));
        });
      }
      const stopped = spinMs + (COLS - 1) * colStop + 120;
      at(stopped, () => {
        clearInterval(iv);
        setBoard(final);
        setPhase("tap");
      });
      at(stopped + tapMs, () => {
        setTiming({ cellMs, halfMs });
        setFlow(f);
        setPhase("flow");
      });
      at(stopped + tapMs + flowMs, () => {
        setResult({ win, strength: outletStrength(win, bet) });
        setPhase("result");
      });
      at(stopped + tapMs + flowMs + resultMs, () => {
        if (hasWin) {
          setBalance((b) => Math.round((b + win) * 100) / 100);
        }
        setLastWin(win);
        setPhase("reset");
      });
      at(stopped + tapMs + flowMs + resultMs + 300, () => {
        setFlow(null);
        setResult(null);
        setPhase("idle");
      });
    },
    [busy, balance, bet, turbo],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Space" && !help && (e.target as HTMLElement).tagName !== "BUTTON") {
        e.preventDefault();
        spin();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [spin, help]);

  const winningOutlets = new Set<number>();
  if (flow && (phase === "result" || phase === "reset")) {
    for (const n of flow.networks) if (n.wins) n.outlets.forEach((r) => winningOutlets.add(r));
  }
  const valvesOpen = phase === "tap" || phase === "flow" || phase === "result";

  return (
    <main className="game-bg min-h-screen text-foreground">
      <div className="mx-auto flex max-w-5xl flex-col items-center gap-6 px-4 py-8">
        <header className="flex w-full items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl tracking-wide text-brass sm:text-4xl">Pipe Flow</h1>
            <p className="text-sm text-muted-foreground">Vezesd át a vizet balról jobbra.</p>
          </div>
          <button type="button" onClick={() => setHelp(true)} className="brass-btn-ghost">
            Így működik
          </button>
        </header>

        {/* Board with inlets, outlets and the single win display */}
        <div className="flex items-center">
          <div className="flex flex-col">
            {Array.from({ length: ROWS }, (_, r) => (
              <Inlet key={r} open={valvesOpen} active={!!((board[r]?.[0]?.mask ?? 0) & L) && valvesOpen} />
            ))}
          </div>
          <div className="board-frame">
            <div className="grid" style={{ gridTemplateColumns: `repeat(${COLS}, var(--cell))` }}>
              {board.map((row, r) =>
                row.map((cell, c) => {
                  const fc = flow?.cells.get(key(r, c));
                  const net = fc ? flow?.networks[fc.network] : undefined;
                  let state = "";
                  if (spinCols[c]) state = "cell-spin";
                  else if ((phase === "result" || phase === "reset") && net) state = net.wins ? "cell-win" : "cell-drain";
                  if (phase === "reset" && fc) state += " cell-empty";
                  return (
                    <div key={`${r}-${c}`} className={`cell ${state}`} data-testid={`cell-${r}-${c}`}>
                      <PipeTile
                        mask={cell.mask}
                        gold={cell.gold}
                        capTop={r === 0 && !!(cell.mask & U)}
                        capBottom={r === ROWS - 1 && !!(cell.mask & D)}
                        {...(fc && !spinCols[c]
                          ? { water: { entry: fc.entry, delayMs: fc.dist * timing.cellMs, halfMs: timing.halfMs } }
                          : {})}
                      />
                      {state.includes("cell-drain") && (
                        <span className="bubbles" aria-hidden>
                          <i /> <i /> <i />
                        </span>
                      )}
                    </div>
                  );
                }),
              )}
            </div>
          </div>
          <div className="flex flex-col">
            {Array.from({ length: ROWS }, (_, r) => (
              <Outlet key={r} on={winningOutlets.has(r)} strength={result?.strength ?? "weak"} />
            ))}
          </div>
          <div className="relative ml-2 w-28 sm:w-36">
            {result && result.win > 0 && (
              <div className={`win-badge ${phase === "reset" ? "win-fly" : ""}`} role="status">
                <span className="text-xs uppercase tracking-widest text-muted-foreground">Nyeremény</span>
                <span className="font-display text-2xl text-water sm:text-3xl">{fmt(result.win)}</span>
              </div>
            )}
          </div>
        </div>

        {/* Controls */}
        <section className="control-panel grid w-full max-w-3xl grid-cols-2 items-center gap-4 sm:grid-cols-[1fr_1fr_auto_1fr_1fr]">
          <Stat label="Egyenleg" value={fmt(balance)} testId="balance" />
          <div className="flex flex-col items-center gap-1">
            <span className="text-xs uppercase tracking-widest text-muted-foreground">Tét</span>
            <div className="flex items-center gap-2">
              <button type="button" aria-label="Tét csökkentése" className="round-btn" disabled={busy}
                onClick={() => setBet(BETS[Math.max(0, BETS.indexOf(bet) - 1)] ?? bet)}>−</button>
              <span className="w-10 text-center font-display text-xl">{bet}</span>
              <button type="button" aria-label="Tét növelése" className="round-btn" disabled={busy}
                onClick={() => setBet(BETS[Math.min(BETS.length - 1, BETS.indexOf(bet) + 1)] ?? bet)}>+</button>
            </div>
          </div>
          <button type="button" onClick={() => spin()} disabled={busy || balance < bet}
            className="spin-btn col-span-2 justify-self-center sm:col-span-1">
            Pörgetés
          </button>
          <Stat label="Utolsó nyeremény" value={fmt(lastWin)} testId="last-win" />
          <button type="button" onClick={() => setTurbo((t) => !t)} aria-pressed={turbo}
            className={`brass-btn-ghost justify-self-center ${turbo ? "turbo-on" : ""}`}>
            Turbo {turbo ? "be" : "ki"}
          </button>
        </section>

        <section className="flex flex-wrap items-center justify-center gap-2 text-sm">
          <span className="text-muted-foreground">Demó pörgetések:</span>
          <button type="button" className="chip" disabled={busy} onClick={() => spin("near")}>Majdnem átér</button>
          <button type="button" className="chip" disabled={busy} onClick={() => spin("small")}>Kis nyerés</button>
          <button type="button" className="chip" disabled={busy} onClick={() => spin("big")}>Nagy nyerés</button>
        </section>
      </div>

      {help && <HelpDialog onClose={closeHelp} />}
    </main>
  );
}

function Stat({ label, value, testId }: { label: string; value: string; testId: string }) {
  return (
    <div className="flex flex-col items-center">
      <span className="text-xs uppercase tracking-widest text-muted-foreground">{label}</span>
      <span className="font-display text-xl" data-testid={testId}>{value}</span>
    </div>
  );
}

function Inlet({ open, active }: { open: boolean; active: boolean }) {
  return (
    <div className="relative flex h-(--cell) w-12 items-center justify-end">
      <svg viewBox="0 0 48 100" className="h-full w-full" aria-hidden>
        <rect x={0} y={34} width={48} height={32} fill="var(--pipe)" />
        <rect x={4} y={41} width={44} height={18} fill="var(--pipe-inner)" />
        {active && <rect x={4} y={43} width={44} height={14} fill="var(--water)" className="inlet-water" />}
        <rect x={10} y={22} width={8} height={56} rx={2} fill="var(--pipe-flange)" />
        <g className={`valve ${open ? "valve-open" : ""}`} style={{ transformOrigin: "14px 16px" }}>
          <rect x={12} y={8} width={4} height={14} fill="var(--pipe-flange)" />
          <ellipse cx={14} cy={8} rx={12} ry={4} fill="var(--valve)" />
        </g>
      </svg>
      {active && <span className="inlet-splash" aria-hidden />}
    </div>
  );
}

function Outlet({ on, strength }: { on: boolean; strength: "weak" | "strong" }) {
  return (
    <div className="relative flex h-(--cell) w-14 items-center">
      <svg viewBox="0 0 56 100" className="h-full w-full" aria-hidden>
        <rect x={0} y={34} width={40} height={32} fill="var(--pipe)" />
        <rect x={0} y={41} width={44} height={18} fill="var(--pipe-inner)" />
        <rect x={38} y={28} width={10} height={44} rx={2} fill="var(--pipe-flange)" />
        {on && <rect x={0} y={43} width={48} height={14} fill="var(--water)" />}
      </svg>
      {on && (
        <span className={`jet jet-${strength}`} aria-hidden>
          <i /> <i /> <i /> {strength === "strong" && (<><i /> <i /> <i /></>)}
        </span>
      )}
    </div>
  );
}

function HelpDialog({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Így működik">
      <div className="control-panel max-w-lg space-y-4 p-6">
        <h2 className="font-display text-2xl text-brass">Így működik</h2>
        <ol className="space-y-3 text-sm">
          <li><b className="text-brass">1. Pörgess.</b> Minden cellában egy csőelem áll meg, oszloponként balról jobbra.</li>
          <li><b className="text-brass">2. Csapnyitás.</b> A bal oldali csapok kinyílnak, és a víz minden bal felé nyitott csőbe befolyik.</li>
          <li><b className="text-brass">3. Áramlás.</b> A víz ott folyik tovább, ahol két szomszédos cső nyílása egymással szemben van. Elágazásnál minden irányba megy egyszerre.</li>
          <li><b className="text-brass">4. Nyerés.</b> Ha a víz kiér egy jobb oldali kifolyón, az egész összefüggő hálózat nyer, a zsákutcákkal együtt. Minél több cella, annál nagyobb a nyeremény. Az arany cső duplázza a hálózatát.</li>
          <li><b className="text-brass">A tábla teteje és alja zárt:</b> ami oda vezet, azt kupak zárja le.</li>
        </ol>
        <p className="text-xs text-muted-foreground">Demó: a kifizetés helyőrző, cellánként a tét 0,4-szerese. Szóköz = pörgetés.</p>
        <button type="button" className="spin-btn w-full" onClick={onClose}>Értem, játsszunk</button>
      </div>
    </div>
  );
}
