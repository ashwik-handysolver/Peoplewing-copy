import { BarChart, Bar, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Cell, Tooltip as RTooltip } from "recharts";

export interface GcrChartRow {
  name: string;
  rate: number;
  total: number;
  judged: number;
  onTime: number;
  late: number;
  overdue: number;
}

const barColor = (rate: number) =>
  rate >= 80 ? "hsl(var(--success))" : rate >= 50 ? "hsl(var(--warning))" : "hsl(var(--destructive))";

/** Chart-only view of GCR. Split into its own chunk so recharts loads on demand. */
export default function GcrChart({ data }: { data: GcrChartRow[] }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4 md:p-6">
      <div className="mb-4">
        <h3 className="font-display font-bold text-foreground">GCR by user</h3>
        <p className="text-xs text-muted-foreground">Goal completion rate (0–100) across all judged goals.</p>
      </div>
      <div style={{ width: "100%", height: Math.max(240, data.length * 38) }}>
        <ResponsiveContainer>
          <BarChart data={data} layout="vertical" margin={{ top: 8, right: 24, left: 8, bottom: 8 }}>
            <CartesianGrid horizontal={false} stroke="hsl(var(--border))" strokeDasharray="3 3" />
            <XAxis type="number" domain={[0, 100]} stroke="hsl(var(--muted-foreground))" fontSize={11} />
            <YAxis
              type="category"
              dataKey="name"
              width={120}
              fontSize={11}
              stroke="hsl(var(--muted-foreground))"
              tick={{ fill: "hsl(var(--foreground))" }}
            />
            <RTooltip
              cursor={{ fill: "hsl(var(--muted) / 0.4)" }}
              content={({ active, payload, label }: any) => {
                if (!active || !payload?.length) return null;
                const d = payload[0].payload as GcrChartRow;
                return (
                  <div className="rounded-xl border border-border bg-card p-3 shadow-lg">
                    <p className="text-sm font-semibold text-foreground">{label}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {d.rate} GCR · {d.total} goals · {d.judged} judged
                    </p>
                    <div className="flex gap-2 mt-1.5 text-[11px] text-muted-foreground flex-wrap">
                      <span><b className="text-success">{d.onTime}</b> on time</span>
                      <span><b className="text-warning">{d.late}</b> late</span>
                      <span><b className="text-destructive">{d.overdue}</b> overdue</span>
                    </div>
                  </div>
                );
              }}
            />
            <Bar dataKey="rate" radius={[4, 4, 4, 4]} barSize={14}>
              {data.map((d, i) => (
                <Cell key={i} fill={barColor(d.rate)} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
