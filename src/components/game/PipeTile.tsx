import { D, DIRS, L, R, U, type Dir } from "@/lib/pipes";

const EDGE: Record<number, [number, number]> = { [U]: [50, 0], [R]: [100, 50], [D]: [50, 100], [L]: [0, 50] };

type Props = {
  mask: number;
  gold: boolean;
  capTop: boolean;
  capBottom: boolean;
  /** Water state; undefined while dry. */
  water?: { entry: Dir; delayMs: number; halfMs: number };
};

export function PipeTile({ mask, gold, capTop, capBottom, water }: Props) {
  const arms = DIRS.filter((d) => mask & d);
  const outer = gold ? "var(--gold)" : "var(--pipe)";
  return (
    <svg viewBox="0 0 100 100" className="block h-full w-full" aria-hidden>
      {arms.map((d) => {
        const [x, y] = EDGE[d]!;
        return <line key={`o${d}`} x1={50} y1={50} x2={x} y2={y} stroke={outer} strokeWidth={40} />;
      })}
      <circle cx={50} cy={50} r={20} fill={outer} />
      {arms.map((d) => {
        const [x, y] = EDGE[d]!;
        const horiz = d === L || d === R;
        const fx = horiz ? (x === 0 ? 2 : 92) : 26;
        const fy = horiz ? 26 : y === 0 ? 2 : 92;
        return (
          <rect key={`f${d}`} x={fx} y={fy} width={horiz ? 6 : 48} height={horiz ? 48 : 6} rx={1.5} fill="var(--pipe-flange)" />
        );
      })}
      {arms.map((d) => {
        const [x, y] = EDGE[d]!;
        return <line key={`i${d}`} x1={50} y1={50} x2={x} y2={y} stroke="var(--pipe-inner)" strokeWidth={20} />;
      })}
      <circle cx={50} cy={50} r={10} fill="var(--pipe-inner)" />
      {water && (
        <g className="water">
          {arms.map((d) => {
            const [x, y] = EDGE[d]!;
            const isEntry = d === water.entry;
            const path = isEntry ? `M${x} ${y}L50 50` : `M50 50L${x} ${y}`;
            return (
              <path
                key={`w${d}`}
                d={path}
                pathLength={1}
                className="water-arm"
                style={{
                  animationDuration: `${water.halfMs}ms`,
                  animationDelay: `${water.delayMs + (isEntry ? 0 : water.halfMs)}ms`,
                }}
              />
            );
          })}
          <circle
            cx={50}
            cy={50}
            r={8}
            className="water-core"
            style={{ animationDelay: `${water.delayMs + water.halfMs * 0.8}ms` }}
          />
        </g>
      )}
      {gold && <path d="M50 40l8 10-8 10-8-10z" fill="var(--gem)" stroke="var(--gold)" strokeWidth={1.5} />}
      {capTop && <Cap y={0} />}
      {capBottom && <Cap y={88} />}
    </svg>
  );
}

function Cap({ y }: { y: number }) {
  return (
    <g>
      <rect x={22} y={y} width={56} height={12} rx={3} fill="var(--cap)" stroke="var(--pipe-flange)" strokeWidth={2} />
      <circle cx={32} cy={y + 6} r={2.2} fill="var(--pipe-flange)" />
      <circle cx={68} cy={y + 6} r={2.2} fill="var(--pipe-flange)" />
    </g>
  );
}
