"use client";

import { Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { BurndownPoint } from "@/lib/sprint-math";

const shortDay = (day: string) => {
  const d = new Date(`${day}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) ? day : new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", timeZone: "UTC" }).format(d);
};

const tick = { fill: "var(--muted)", fontSize: 11 };
const tooltipStyle = { background: "var(--ink)", border: "none", borderRadius: 12, color: "var(--bg)", fontSize: 12, padding: "8px 12px" };
const tooltipItem = { color: "var(--bg)", padding: 0 };

function Swatch({ dashed, color, label }: { dashed?: boolean; color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <svg width="22" height="6" aria-hidden>
        <line x1="1" y1="3" x2="21" y2="3" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeDasharray={dashed ? "5 4" : undefined} />
      </svg>
      {label}
    </span>
  );
}

/** Ideal (dashed) and actual remaining (solid) story points per day of a sprint. */
export function BurndownChart({ data, label }: { data: BurndownPoint[]; label: string }) {
  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted">
        <Swatch color="var(--sky-ink)" label="Remaining points" />
        <Swatch dashed color="var(--faint)" label="Ideal pace" />
      </div>
      <div role="img" aria-label={label} className="h-[260px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -18 }}>
            <CartesianGrid stroke="var(--line)" vertical={false} />
            <XAxis dataKey="day" tickFormatter={shortDay} tick={tick} tickLine={false} axisLine={{ stroke: "var(--line)" }} minTickGap={24} />
            <YAxis tick={tick} tickLine={false} axisLine={false} allowDecimals={false} domain={[0, "auto"]} />
            <Tooltip contentStyle={tooltipStyle} itemStyle={tooltipItem} labelFormatter={(l) => shortDay(String(l))} cursor={{ stroke: "var(--line)" }} />
            <Line type="linear" dataKey="ideal" name="Ideal pace" stroke="var(--faint)" strokeWidth={2} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
            <Line type="linear" dataKey="remaining" name="Remaining" stroke="var(--sky-ink)" strokeWidth={2.5} dot={{ r: 2.5, fill: "var(--sky-ink)", strokeWidth: 0 }} connectNulls={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/** Completed story points per finished sprint, with the average as a dashed line. */
export function VelocityChart({ data, average, label }: { data: { name: string; points: number }[]; average: number; label: string }) {
  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: "var(--mint-ink)" }} aria-hidden />
          Points completed
        </span>
        <Swatch dashed color="var(--faint)" label={`Average (${average})`} />
      </div>
      <div role="img" aria-label={label} className="h-[260px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -18 }}>
            <CartesianGrid stroke="var(--line)" vertical={false} />
            <XAxis dataKey="name" tick={tick} tickLine={false} axisLine={{ stroke: "var(--line)" }} interval="preserveStartEnd" minTickGap={12} />
            <YAxis tick={tick} tickLine={false} axisLine={false} allowDecimals={false} />
            <Tooltip contentStyle={tooltipStyle} itemStyle={tooltipItem} cursor={{ fill: "var(--line)", opacity: 0.5 }} />
            <Bar dataKey="points" name="Points completed" fill="var(--mint-ink)" radius={[6, 6, 0, 0]} maxBarSize={48} isAnimationActive={false} />
            {data.length > 0 && <ReferenceLine y={average} stroke="var(--faint)" strokeWidth={2} strokeDasharray="5 4" />}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
