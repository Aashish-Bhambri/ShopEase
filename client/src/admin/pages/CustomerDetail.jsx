import { useNavigate, useParams } from 'react-router-dom';
import { Mail, Phone, MapPin } from 'lucide-react';
import { adminGet } from '../lib/adminApi';
import { useApi } from '../lib/useApi';
import { formatDate, formatMoney, formatNumber } from '../lib/format';
import { Card, DataTable, ErrorState, PageHeader, Skeleton, StatCard, StatusBadge } from '../ui';
import { BarList } from '../ui/charts';

const CustomerDetail = () => {
    const { email } = useParams();
    const navigate = useNavigate();
    const { data, loading, error, reload } = useApi(() => adminGet(`/customers/${encodeURIComponent(email)}`), [email]);
    const c = data?.data;

    if (error) return <ErrorState message={error} onRetry={reload} />;
    if (loading || !c) {
        return (
            <div className="space-y-4">
                <Skeleton className="h-8 w-56" />
                <div className="grid gap-4 sm:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div>
                <Skeleton className="h-72" />
            </div>
        );
    }

    return (
        <>
            <PageHeader
                back={{ to: '/admin/customers', label: 'Customers' }}
                title={
                    <span className="flex flex-wrap items-center gap-3">
                        {c.firstName} {c.lastName}
                        <StatusBadge status={c.segment} label={c.segment === 'vip' ? 'VIP' : undefined} />
                    </span>
                }
                description={`Customer since ${formatDate(c.firstOrderAt)}`}
            />

            <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
                <StatCard label="Lifetime spend" value={formatMoney(c.totalSpent)} />
                <StatCard label="Orders" value={formatNumber(c.orderCount)} />
                <StatCard label="Average order" value={formatMoney(c.averageOrderValue)} />
                <StatCard label="Last order" value={formatDate(c.lastOrderAt, { month: 'short', day: 'numeric' })} hint={formatDate(c.lastOrderAt, { year: 'numeric' })} />
            </div>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
                <Card title="Order history" padded={false} className="xl:col-span-2">
                    <DataTable
                        rows={c.orders}
                        onRowClick={(o) => navigate(`/admin/orders/${o._id}`)}
                        columns={[
                            { key: 'orderNumber', header: 'Order', render: (o) => <span className="font-semibold text-gray-900">{o.orderNumber}</span> },
                            { key: 'date', header: 'Date', render: (o) => formatDate(o.createdAt) },
                            { key: 'items', header: 'Items', render: (o) => <span className="tabular-nums">{o.itemCount}</span> },
                            { key: 'status', header: 'Status', render: (o) => <StatusBadge status={o.status} /> },
                            { key: 'total', header: 'Total', className: 'text-right', headerClassName: 'text-right', render: (o) => <span className="font-semibold tabular-nums">{formatMoney(o.total)}</span> },
                        ]}
                    />
                </Card>

                <div className="space-y-6">
                    <Card title="Contact">
                        <ul className="space-y-2.5 text-sm text-gray-700">
                            <li className="flex items-center gap-2"><Mail size={15} className="text-gray-400" /><a href={`mailto:${c.email}`} className="hover:underline">{c.email}</a></li>
                            {c.phone && <li className="flex items-center gap-2"><Phone size={15} className="text-gray-400" />{c.phone}</li>}
                            {(c.city || c.country) && <li className="flex items-center gap-2"><MapPin size={15} className="text-gray-400" />{[c.city, c.country].filter(Boolean).join(', ')}</li>}
                        </ul>
                    </Card>
                    <Card title="Favourite categories" description="By spend">
                        <BarList rows={c.topCategories.map((t) => ({ label: t._id || 'Uncategorised', value: t.revenue, sub: `${t.units} items` }))} emptyText="No completed purchases yet" />
                    </Card>
                </div>
            </div>
        </>
    );
};

export default CustomerDetail;
