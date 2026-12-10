import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { adminGet } from '../lib/adminApi';
import { useApi } from '../lib/useApi';
import { browserTimezone, downloadCsv, formatBucket, formatDate, formatMoney, formatNumber, toDateInput } from '../lib/format';
import { Button, Card, DataTable, ErrorState, Input, PageHeader, Select, Skeleton, StatCard, Thumb } from '../ui';
import { BarList, ChartOrTable, ColumnChart, SegmentedBar, TrendChart } from '../ui/charts';

const PRESETS = [
    { value: '7d', label: 'Last 7 days', interval: 'day' },
    { value: '30d', label: 'Last 30 days', interval: 'day' },
    { value: '90d', label: 'Last 90 days', interval: 'week' },
    { value: '12m', label: 'Last 12 months', interval: 'month' },
    { value: 'custom', label: 'Custom range', interval: 'day' },
];

const PAYMENT_LABELS = { card: 'Card', applepay: 'Apple Pay', cod: 'Cash on delivery' };

const Analysis = () => {
    const [preset, setPreset] = useState('30d');
    const [interval, setGroupBy] = useState('day');
    const [today] = useState(() => toDateInput(Date.now()));
    const [custom, setCustom] = useState(() => ({ from: toDateInput(Date.now() - 29 * 86400000), to: toDateInput(Date.now()) }));

    const query =
        preset === 'custom'
            ? { from: custom.from, to: custom.to, interval, tz: browserTimezone() }
            : { range: preset, interval, tz: browserTimezone() };

    const { data, loading, error, reload } = useApi(() => adminGet('/analytics', query), [preset, interval, custom.from, custom.to]);

    const choosePreset = (value) => {
        setPreset(value);
        setGroupBy(PRESETS.find((p) => p.value === value).interval);
    };

    const k = data?.kpis;
    const series = data?.series || [];
    const rangeText = data ? `${formatDate(data.range.from)} – ${formatDate(data.range.to)}` : '';

    const paymentParts = useMemo(
        () => ['card', 'applepay', 'cod'].map((m) => ({ label: PAYMENT_LABELS[m], value: data?.payments.find((p) => p.method === m)?.revenue || 0 })),
        [data],
    );

    const exportAll = () => {
        downloadCsv(`sales-${data.range.interval}.csv`, [
            { header: 'Period', value: (r) => r.date },
            { header: 'Revenue', value: (r) => r.revenue },
            { header: 'Orders', value: (r) => r.orders },
            { header: 'Units', value: (r) => r.units },
            { header: 'Average order value', value: (r) => r.aov },
        ], series);
    };

    const exportProducts = () =>
        downloadCsv('top-products.csv', [
            { header: 'Product', value: (r) => r.name },
            { header: 'Category', value: (r) => r.category },
            { header: 'Units', value: (r) => r.units },
            { header: 'Revenue', value: (r) => r.revenue },
        ], data.topProducts);

    const exportCategories = () =>
        downloadCsv('sales-by-category.csv', [
            { header: 'Category', value: (r) => r.category },
            { header: 'Revenue', value: (r) => r.revenue },
            { header: 'Units', value: (r) => r.units },
            { header: 'Orders', value: (r) => r.orders },
        ], data.byCategory);

    const seriesTable = {
        columns: [
            { header: 'Period', value: (r) => formatBucket(r.date, interval) },
            { header: 'Revenue', value: (r) => formatMoney(r.revenue) },
            { header: 'Orders', value: (r) => formatNumber(r.orders) },
        ],
        rows: series,
    };

    return (
        <>
            <PageHeader
                title="Analysis"
                description={rangeText ? `${rangeText}, compared with the period before` : 'Sales performance over time.'}
                actions={
                    <Button variant="secondary" icon={Download} disabled={!data} onClick={exportAll}>
                        Export sales CSV
                    </Button>
                }
            />

            {/* Filters: one row above the charts */}
            <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-gray-200 bg-white p-4 sm:flex-row sm:flex-wrap sm:items-end">
                <Select label="Date range" value={preset} onChange={(e) => choosePreset(e.target.value)} options={PRESETS} selectClassName="sm:w-48" />
                {preset === 'custom' && (
                    <>
                        <Input label="From" type="date" value={custom.from} max={custom.to} onChange={(e) => e.target.value && setCustom((c) => ({ ...c, from: e.target.value }))} />
                        <Input label="To" type="date" value={custom.to} min={custom.from} max={today} onChange={(e) => e.target.value && setCustom((c) => ({ ...c, to: e.target.value }))} />
                    </>
                )}
                <Select
                    label="Group by"
                    value={interval}
                    onChange={(e) => setGroupBy(e.target.value)}
                    options={[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]}
                    selectClassName="sm:w-32"
                />
            </div>

            {error && !data ? (
                <ErrorState message={error} onRetry={reload} />
            ) : (
                <div className="space-y-6">
                    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                        <StatCard label="Revenue" loading={!data} value={formatMoney(k?.revenue.value)} change={k?.revenue.change} />
                        <StatCard label="Orders" loading={!data} value={formatNumber(k?.orders.value)} change={k?.orders.change} />
                        <StatCard label="Average order value" loading={!data} value={formatMoney(k?.aov.value)} change={k?.aov.change} />
                        <StatCard label="Units sold" loading={!data} value={formatNumber(k?.units.value)} change={k?.units.change} />
                    </div>

                    <div className={loading && data ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
                        <div className="space-y-6">
                            <Card title="Revenue over time" description={`By ${interval}. Dashed line: the previous period, lined up by position.`}>
                                {!data ? (
                                    <Skeleton className="h-[280px] w-full" />
                                ) : (
                                    <ChartOrTable chart={<TrendChart data={series} compare={data.previousSeries} interval={interval} height={280} />} {...seriesTable} />
                                )}
                            </Card>

                            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                                <Card title="Orders over time" description={`Orders per ${interval}`}>
                                    {!data ? <Skeleton className="h-[220px] w-full" /> : <ColumnChart data={series} interval={interval} />}
                                </Card>
                                <Card title="Average order value" description={`Per ${interval}`}>
                                    {!data ? <Skeleton className="h-[220px] w-full" /> : <TrendChart data={series} dataKey="aov" interval={interval} height={220} label="Average order value" />}
                                </Card>
                            </div>

                            <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
                                <Card
                                    title="Sales by category"
                                    className="xl:col-span-2"
                                    actions={data?.byCategory.length ? <Button size="sm" variant="ghost" icon={Download} onClick={exportCategories}>CSV</Button> : null}
                                >
                                    {!data ? (
                                        <Skeleton className="h-48 w-full" />
                                    ) : (
                                        <BarList rows={data.byCategory.map((c) => ({ label: c.category || 'Uncategorised', value: c.revenue, sub: `${formatNumber(c.units)} units · ${formatNumber(c.orders)} orders` }))} />
                                    )}
                                </Card>

                                <div className="space-y-6">
                                    <Card title="Payment methods" description="Share of revenue">
                                        {!data ? <Skeleton className="h-28 w-full" /> : <SegmentedBar parts={paymentParts} money />}
                                    </Card>
                                    <Card title="Customers" description="Who bought in this period">
                                        {!data ? (
                                            <Skeleton className="h-28 w-full" />
                                        ) : (
                                            <SegmentedBar
                                                parts={[
                                                    { label: 'New customers', value: k.newCustomers.value },
                                                    { label: 'Returning customers', value: k.returningCustomers.value },
                                                ]}
                                            />
                                        )}
                                    </Card>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                                <Card
                                    title="Best sellers"
                                    description="Top 10 by revenue"
                                    padded={false}
                                    actions={data?.topProducts.length ? <Button size="sm" variant="ghost" icon={Download} onClick={exportProducts}>CSV</Button> : null}
                                >
                                    <ProductTable rows={data?.topProducts} loading={!data} empty="No sales in this period" />
                                </Card>
                                <Card title="Slowest movers" description="Fewest units sold, including products with no sales" padded={false}>
                                    <ProductTable rows={data?.bottomProducts} loading={!data} showStock />
                                </Card>
                            </div>

                            <Card title="Coupon performance" padded={false}>
                                <DataTable
                                    rows={data?.coupons}
                                    loading={!data}
                                    rowKey={(r) => r.code}
                                    skeletonRows={3}
                                    columns={[
                                        { key: 'code', header: 'Code', render: (r) => <span className="font-mono font-semibold text-gray-900">{r.code}</span> },
                                        { key: 'uses', header: 'Orders', render: (r) => <span className="tabular-nums">{formatNumber(r.uses)}</span> },
                                        { key: 'discount', header: 'Discount given', render: (r) => <span className="tabular-nums">{formatMoney(r.discount)}</span> },
                                        { key: 'revenue', header: 'Revenue', className: 'text-right', headerClassName: 'text-right', render: (r) => <span className="font-semibold tabular-nums">{formatMoney(r.revenue)}</span> },
                                    ]}
                                    empty={<p className="px-5 py-8 text-center text-sm text-gray-500">No coupons were used in this period.</p>}
                                />
                            </Card>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
};

const ProductTable = ({ rows, loading, empty = 'No products', showStock }) => (
    <DataTable
        rows={rows}
        loading={loading}
        skeletonRows={5}
        columns={[
            {
                key: 'name',
                header: 'Product',
                render: (p) => (
                    <div className="flex min-w-[180px] items-center gap-3">
                        <Thumb src={p.image} className="h-8 w-8" />
                        <span className="truncate font-medium text-gray-900">{p.name}</span>
                    </div>
                ),
            },
            { key: 'units', header: 'Units', render: (p) => <span className="tabular-nums">{formatNumber(p.units)}</span> },
            ...(showStock ? [{ key: 'stock', header: 'In stock', render: (p) => <span className="tabular-nums">{formatNumber(p.stock)}</span> }] : []),
            { key: 'revenue', header: 'Revenue', className: 'text-right', headerClassName: 'text-right', render: (p) => <span className="font-semibold tabular-nums">{formatMoney(p.revenue)}</span> },
        ]}
        empty={<p className="px-5 py-8 text-center text-sm text-gray-500">{empty}</p>}
    />
);

export default Analysis;
