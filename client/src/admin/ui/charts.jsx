import { useState } from 'react';
import { Area, Bar, BarChart, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatBucket, formatMoney, formatNumber } from '../lib/format';

// Chart roles (validated with the dataviz palette checker: first 3 categorical slots pass
// all-pairs; aqua/orange sit under 3:1 contrast, so every part also gets a visible label).
export const CHART = {
    series: '#257de0', // primary series / single-hue magnitude
    comparison: '#9ca3af', // previous period (neutral, dashed)
    categorical: ['#257de0', '#f47230', '#00b894'],
    grid: '#eef0f2',
    axis: '#6b7280',
    text: '#111827',
};

const axisProps = { tick: { fill: CHART.axis, fontSize: 12 }, tickLine: false, axisLine: false };

const compactTick = (money, currency) => (v) => {
    if (money) return formatMoney(v, currency, { notation: Math.abs(v) >= 10000 ? 'compact' : 'standard', maximumFractionDigits: 0 });
    return Math.abs(v) >= 10000 ? new Intl.NumberFormat('en-US', { notation: 'compact' }).format(v) : formatNumber(v);
};

const TooltipBox = ({ active, payload, label, interval, money, currency, labels }) => {
    if (!active || !payload?.length) return null;
    return (
        <div className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs shadow-md">
            <p className="mb-1 font-semibold text-gray-900">{formatBucket(label, interval)}</p>
            {payload.map((p) => (
                <p key={p.dataKey} className="flex items-center gap-2 text-gray-700">
                    <span className="inline-block h-2 w-2 rounded-full" style={{ background: p.color || p.stroke }} />
                    <span>{labels?.[p.dataKey] || p.name}</span>
                    <span className="ml-auto pl-3 font-semibold tabular-nums text-gray-900">
                        {money ? formatMoney(p.value, currency) : formatNumber(p.value)}
                    </span>
                </p>
            ))}
        </div>
    );
};

/**
 * Line + soft area wash over time. `compare` adds the previous period as a dashed gray line
 * aligned by position (bucket 1 vs bucket 1). One y-axis only.
 */
export const TrendChart = ({ data, dataKey = 'revenue', compare, interval = 'day', money = true, currency = 'USD', height = 260, label = 'This period' }) => {
    const merged = data.map((d, i) => ({ ...d, previous: compare?.[i]?.[dataKey] ?? null }));
    const labels = { [dataKey]: label, previous: 'Previous period' };

    return (
        <div>
            {compare && (
                <div className="mb-3 flex flex-wrap items-center gap-4 text-xs text-gray-600" aria-hidden="true">
                    <span className="flex items-center gap-1.5">
                        <span className="h-0.5 w-4 rounded" style={{ background: CHART.series }} />
                        {label}
                    </span>
                    <span className="flex items-center gap-1.5">
                        <span className="h-0 w-4 border-t-2 border-dashed" style={{ borderColor: CHART.comparison }} />
                        Previous period
                    </span>
                </div>
            )}
            <div style={{ height }}>
                <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={merged} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                        <defs>
                            <linearGradient id={`wash-${dataKey}`} x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor={CHART.series} stopOpacity={0.14} />
                                <stop offset="100%" stopColor={CHART.series} stopOpacity={0.02} />
                            </linearGradient>
                        </defs>
                        <CartesianGrid vertical={false} stroke={CHART.grid} />
                        <XAxis dataKey="date" {...axisProps} tickFormatter={(v) => formatBucket(v, interval)} minTickGap={24} />
                        <YAxis {...axisProps} width={56} tickFormatter={compactTick(money, currency)} allowDecimals={false} />
                        <Tooltip
                            cursor={{ stroke: '#d1d5db', strokeWidth: 1 }}
                            content={<TooltipBox interval={interval} money={money} currency={currency} labels={labels} />}
                        />
                        {compare && (
                            <Line type="monotone" dataKey="previous" name="Previous period" stroke={CHART.comparison} strokeWidth={2} strokeDasharray="4 4" dot={false} activeDot={false} isAnimationActive={false} />
                        )}
                        <Area
                            type="monotone"
                            dataKey={dataKey}
                            name={label}
                            stroke={CHART.series}
                            strokeWidth={2}
                            fill={`url(#wash-${dataKey})`}
                            dot={false}
                            activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2, fill: CHART.series }}
                            isAnimationActive={false}
                        />
                    </ComposedChart>
                </ResponsiveContainer>
            </div>
        </div>
    );
};

/** Vertical columns over time (single series, so no legend). */
export const ColumnChart = ({ data, dataKey = 'orders', interval = 'day', money = false, currency = 'USD', height = 220, label = 'Orders' }) => (
    <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap="20%">
                <CartesianGrid vertical={false} stroke={CHART.grid} />
                <XAxis dataKey="date" {...axisProps} tickFormatter={(v) => formatBucket(v, interval)} minTickGap={24} />
                <YAxis {...axisProps} width={56} tickFormatter={compactTick(money, currency)} allowDecimals={false} />
                <Tooltip cursor={{ fill: 'rgba(17,24,39,0.04)' }} content={<TooltipBox interval={interval} money={money} currency={currency} labels={{ [dataKey]: label }} />} />
                <Bar dataKey={dataKey} name={label} fill={CHART.series} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
            </BarChart>
        </ResponsiveContainer>
    </div>
);

/** Horizontal magnitude bars as HTML (one hue). rows: [{ label, value, sub? }] */
export const BarList = ({ rows, money = true, currency = 'USD', emptyText = 'No sales in this period' }) => {
    if (!rows?.length) return <p className="py-8 text-center text-sm text-gray-500">{emptyText}</p>;
    const max = Math.max(...rows.map((r) => r.value), 1);
    return (
        <ul className="space-y-3">
            {rows.map((row) => (
                <li key={row.label} title={`${row.label}: ${money ? formatMoney(row.value, currency) : formatNumber(row.value)}${row.sub ? ` · ${row.sub}` : ''}`}>
                    <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                        <span className="truncate font-medium text-gray-800">{row.label}</span>
                        <span className="shrink-0 font-semibold tabular-nums text-gray-900">{money ? formatMoney(row.value, currency) : formatNumber(row.value)}</span>
                    </div>
                    <div className="h-2 rounded-full bg-gray-100">
                        <div className="h-2 rounded-full" style={{ width: `${Math.max(2, (row.value / max) * 100)}%`, background: CHART.series }} />
                    </div>
                    {row.sub && <p className="mt-1 text-xs text-gray-500">{row.sub}</p>}
                </li>
            ))}
        </ul>
    );
};

/** One whole split into parts (<= 3 parts so the colors stay distinguishable). parts: [{ label, value }] */
export const SegmentedBar = ({ parts, money = false, currency = 'USD' }) => {
    const total = parts.reduce((s, p) => s + p.value, 0);
    const [hover, setHover] = useState(null);
    if (!total) return <p className="py-6 text-center text-sm text-gray-500">No data in this period</p>;
    const fmt = (v) => (money ? formatMoney(v, currency) : formatNumber(v));

    return (
        <div>
            <div className="flex h-3 gap-[2px] overflow-hidden rounded-full" role="img" aria-label={parts.map((p) => `${p.label} ${Math.round((p.value / total) * 100)}%`).join(', ')}>
                {parts.map((p, i) =>
                    p.value > 0 ? (
                        <div
                            key={p.label}
                            onMouseEnter={() => setHover(i)}
                            onMouseLeave={() => setHover(null)}
                            style={{ width: `${(p.value / total) * 100}%`, background: CHART.categorical[i], opacity: hover === null || hover === i ? 1 : 0.45 }}
                            className="transition-opacity"
                        />
                    ) : null,
                )}
            </div>
            <ul className="mt-4 space-y-2">
                {parts.map((p, i) => (
                    <li key={p.label} className="flex items-center gap-2 text-sm" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: CHART.categorical[i] }} />
                        <span className="text-gray-700">{p.label}</span>
                        <span className="ml-auto font-semibold tabular-nums text-gray-900">{fmt(p.value)}</span>
                        <span className="w-12 text-right text-xs tabular-nums text-gray-500">{Math.round((p.value / total) * 100)}%</span>
                    </li>
                ))}
            </ul>
        </div>
    );
};

/** Small toggle that swaps a chart for its data table (accessibility + exact values). */
export const ChartOrTable = ({ chart, columns, rows }) => {
    const [mode, setMode] = useState('chart');
    return (
        <div>
            <div className="mb-2 flex justify-end">
                <div className="inline-flex rounded-lg bg-gray-100 p-0.5 text-xs font-medium">
                    {['chart', 'table'].map((m) => (
                        <button
                            key={m}
                            type="button"
                            onClick={() => setMode(m)}
                            aria-pressed={mode === m}
                            className={`rounded-md px-2.5 py-1 capitalize transition ${mode === m ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-800'}`}
                        >
                            {m}
                        </button>
                    ))}
                </div>
            </div>
            {mode === 'chart' ? (
                chart
            ) : (
                <div className="max-h-72 overflow-auto rounded-lg border border-gray-100">
                    <table className="w-full text-left text-sm">
                        <thead className="sticky top-0 bg-gray-50 text-xs uppercase text-gray-500">
                            <tr>
                                {columns.map((c) => (
                                    <th key={c.header} className="px-3 py-2 font-semibold">
                                        {c.header}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {rows.map((r, i) => (
                                <tr key={i}>
                                    {columns.map((c) => (
                                        <td key={c.header} className="px-3 py-1.5 tabular-nums text-gray-700">
                                            {c.value(r)}
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
};
