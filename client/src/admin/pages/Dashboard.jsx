import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, DollarSign, PackageOpen, Receipt, ShoppingBag, UserPlus } from 'lucide-react';
import { adminGet } from '../lib/adminApi';
import { useApi } from '../lib/useApi';
import { browserTimezone, formatMoney, formatNumber, formatRelative } from '../lib/format';
import { Button, Card, EmptyState, ErrorState, PageHeader, Select, Skeleton, StatCard, StatusBadge, Thumb } from '../ui';
import { TrendChart } from '../ui/charts';

const RANGES = [
    { value: '7d', label: 'Last 7 days' },
    { value: '30d', label: 'Last 30 days' },
    { value: '90d', label: 'Last 90 days' },
];

const Dashboard = () => {
    const navigate = useNavigate();
    const [range, setRange] = useState('30d');
    const { data, loading, error, reload } = useApi(() => adminGet('/dashboard/summary', { range, tz: browserTimezone() }), [range]);

    const rangeLabel = RANGES.find((r) => r.value === range)?.label.toLowerCase();
    const k = data?.kpis;

    return (
        <>
            <PageHeader
                title="Dashboard"
                description="How the store is doing and what needs your attention."
                actions={<Select value={range} onChange={(e) => setRange(e.target.value)} options={RANGES} selectClassName="w-44" />}
            />

            {error && !data ? (
                <ErrorState message={error} onRetry={reload} />
            ) : (
                <div className="space-y-6">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                        <StatCard label="Revenue" icon={DollarSign} loading={loading && !data} value={formatMoney(k?.revenue.value)} change={k?.revenue.change} hint={`vs previous ${range}`} />
                        <StatCard label="Orders" icon={ShoppingBag} loading={loading && !data} value={formatNumber(k?.orders.value)} change={k?.orders.change} hint={`vs previous ${range}`} />
                        <StatCard label="Average order value" icon={Receipt} loading={loading && !data} value={formatMoney(k?.aov.value)} change={k?.aov.change} hint={`vs previous ${range}`} />
                        <StatCard label="New customers" icon={UserPlus} loading={loading && !data} value={formatNumber(k?.newCustomers.value)} change={k?.newCustomers.change} hint={`vs previous ${range}`} />
                    </div>

                    {/* Needs attention */}
                    {data && (data.toFulfil.pending || data.toFulfil.processing || data.inventory.outOfStock) ? (
                        <div className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center">
                            <AlertTriangle size={18} className="shrink-0 text-amber-700" />
                            <p className="flex-1 text-sm text-amber-900">
                                {[
                                    data.toFulfil.pending && `${data.toFulfil.pending} new order${data.toFulfil.pending > 1 ? 's' : ''} to confirm`,
                                    data.toFulfil.processing && `${data.toFulfil.processing} to ship`,
                                    data.inventory.outOfStock && `${data.inventory.outOfStock} product${data.inventory.outOfStock > 1 ? 's' : ''} out of stock`,
                                ]
                                    .filter(Boolean)
                                    .join(' · ')}
                            </p>
                            <div className="flex gap-2">
                                {(data.toFulfil.pending || data.toFulfil.processing) > 0 && (
                                    <Button size="sm" variant="secondary" to="/admin/orders?status=pending">
                                        Review orders
                                    </Button>
                                )}
                                {data.inventory.outOfStock > 0 && (
                                    <Button size="sm" variant="secondary" to="/admin/products?stockStatus=out_of_stock">
                                        Restock
                                    </Button>
                                )}
                            </div>
                        </div>
                    ) : null}

                    <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
                        <Card title="Revenue" description={`Daily revenue, ${rangeLabel}`} className="xl:col-span-2">
                            {loading && !data ? <Skeleton className="h-[260px] w-full" /> : <TrendChart data={data.series} />}
                        </Card>

                        <Card title="Top products" description={`By revenue, ${rangeLabel}`} padded={false} bodyClassName="px-5 py-2">
                            {loading && !data ? (
                                <div className="space-y-3 py-3">
                                    {[0, 1, 2, 3].map((i) => (
                                        <Skeleton key={i} className="h-10 w-full" />
                                    ))}
                                </div>
                            ) : data.topProducts.length === 0 ? (
                                <EmptyState icon={ShoppingBag} title="No sales yet" description="Top sellers appear here once orders come in." />
                            ) : (
                                <ul className="divide-y divide-gray-100">
                                    {data.topProducts.map((p, i) => (
                                        <li key={p._id} className="flex items-center gap-3 py-3">
                                            <span className="w-4 text-xs font-semibold text-gray-400">{i + 1}</span>
                                            <Thumb src={p.image} />
                                            <div className="min-w-0 flex-1">
                                                <p className="truncate text-sm font-medium text-gray-900">{p.name}</p>
                                                <p className="text-xs text-gray-500">{formatNumber(p.units)} sold</p>
                                            </div>
                                            <span className="text-sm font-semibold tabular-nums text-gray-900">{formatMoney(p.revenue)}</span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Card>
                    </div>

                    <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
                        <Card
                            title="Recent orders"
                            className="xl:col-span-2"
                            padded={false}
                            actions={
                                <Button size="sm" variant="ghost" to="/admin/orders">
                                    View all
                                </Button>
                            }
                        >
                            {loading && !data ? (
                                <div className="space-y-3 p-5">
                                    {[0, 1, 2, 3].map((i) => (
                                        <Skeleton key={i} className="h-8 w-full" />
                                    ))}
                                </div>
                            ) : data.recentOrders.length === 0 ? (
                                <EmptyState icon={ShoppingBag} title="No orders yet" description="Orders placed at checkout show up here." />
                            ) : (
                                <ul className="divide-y divide-gray-100">
                                    {data.recentOrders.map((o) => (
                                        <li key={o._id}>
                                            <button
                                                type="button"
                                                onClick={() => navigate(`/admin/orders/${o._id}`)}
                                                className="flex w-full cursor-pointer items-center gap-4 px-5 py-3 text-left transition hover:bg-gray-50"
                                            >
                                                <div className="min-w-0 flex-1">
                                                    <p className="text-sm font-semibold text-gray-900">{o.orderNumber}</p>
                                                    <p className="truncate text-xs text-gray-500">
                                                        {o.customer.firstName} {o.customer.lastName} · {formatRelative(o.createdAt)}
                                                    </p>
                                                </div>
                                                <StatusBadge status={o.status} />
                                                <span className="w-24 text-right text-sm font-semibold tabular-nums text-gray-900">{formatMoney(o.total)}</span>
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Card>

                        <Card
                            title="Low stock"
                            description="5 or fewer left"
                            padded={false}
                            bodyClassName="px-5 py-2"
                            actions={
                                <Button size="sm" variant="ghost" to="/admin/products?stockStatus=low_stock">
                                    Manage
                                </Button>
                            }
                        >
                            {loading && !data ? (
                                <div className="space-y-3 py-3">
                                    {[0, 1, 2].map((i) => (
                                        <Skeleton key={i} className="h-10 w-full" />
                                    ))}
                                </div>
                            ) : data.lowStock.length === 0 ? (
                                <EmptyState icon={PackageOpen} title="Stock looks healthy" description={`All ${data.inventory.total} products have more than 5 units.`} />
                            ) : (
                                <ul className="divide-y divide-gray-100">
                                    {data.lowStock.map((p) => (
                                        <li key={p._id}>
                                            <Link to={`/admin/products/${p._id}/edit`} className="flex items-center gap-3 py-3 hover:opacity-80">
                                                <Thumb src={p.image} />
                                                <span className="min-w-0 flex-1 truncate text-sm font-medium text-gray-900">{p.name}</span>
                                                <span className={`text-sm font-semibold tabular-nums ${p.stock <= 0 ? 'text-red-600' : 'text-amber-700'}`}>
                                                    {p.stock <= 0 ? 'Out' : `${p.stock} left`}
                                                </span>
                                            </Link>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Card>
                    </div>
                </div>
            )}
        </>
    );
};

export default Dashboard;
