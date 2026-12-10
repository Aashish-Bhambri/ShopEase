import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Download, ShoppingCart } from 'lucide-react';
import { adminGet, errorMessage } from '../lib/adminApi';
import { useApi, useDebounced } from '../lib/useApi';
import { downloadCsv, formatDateTime, formatMoney, formatRelative, titleCase } from '../lib/format';
import { Button, Card, DataTable, EmptyState, ErrorState, Input, PageHeader, Pagination, SearchInput, Select, StatusBadge, Tabs, useToast } from '../ui';

const STATUS_TABS = ['', 'pending', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded'];

const Orders = () => {
    const navigate = useNavigate();
    const toast = useToast();
    const [params, setParams] = useSearchParams();
    const [search, setSearch] = useState(params.get('search') || '');
    const debouncedSearch = useDebounced(search);

    const status = params.get('status') || '';
    const paymentStatus = params.get('paymentStatus') || '';
    const from = params.get('from') || '';
    const to = params.get('to') || '';
    const sort = params.get('sort') || 'newest';
    const page = Number(params.get('page')) || 1;

    const setParam = (key, value) => {
        const next = new URLSearchParams(params);
        if (value) next.set(key, value);
        else next.delete(key);
        if (key !== 'page') next.delete('page');
        setParams(next, { replace: true });
    };

    const query = { search: debouncedSearch, status, paymentStatus, from, to, sort };
    const { data, loading, error, reload } = useApi(() => adminGet('/orders', { ...query, page, limit: 15 }), [debouncedSearch, status, paymentStatus, from, to, sort, page]);

    const counts = data?.counts || {};
    const allCount = Object.values(counts).reduce((s, n) => s + n, 0);

    const exportCsv = async () => {
        try {
            const all = await adminGet('/orders', { ...query, limit: 100 });
            downloadCsv('orders.csv', [
                { header: 'Order', value: (o) => o.orderNumber },
                { header: 'Date', value: (o) => new Date(o.createdAt).toISOString() },
                { header: 'Customer', value: (o) => `${o.customer.firstName} ${o.customer.lastName}` },
                { header: 'Email', value: (o) => o.customer.email },
                { header: 'Items', value: (o) => o.itemCount },
                { header: 'Total', value: (o) => o.total },
                { header: 'Payment', value: (o) => o.paymentMethod },
                { header: 'Payment status', value: (o) => o.paymentStatus },
                { header: 'Status', value: (o) => o.status },
                { header: 'Coupon', value: (o) => o.couponCode },
            ], all.data);
            if (all.total > all.data.length) toast.success(`Exported the latest ${all.data.length} of ${all.total} orders`);
        } catch (e) {
            toast.error(errorMessage(e));
        }
    };

    const columns = [
        {
            key: 'orderNumber',
            header: 'Order',
            render: (o) => (
                <div>
                    <p className="font-semibold text-gray-900">{o.orderNumber}</p>
                    <p className="text-xs text-gray-500" title={formatDateTime(o.createdAt)}>{formatRelative(o.createdAt)}</p>
                </div>
            ),
        },
        {
            key: 'customer',
            header: 'Customer',
            render: (o) => (
                <div className="min-w-0">
                    <p className="truncate font-medium text-gray-900">{o.customer.firstName} {o.customer.lastName}</p>
                    <p className="truncate text-xs text-gray-500">{o.customer.email}</p>
                </div>
            ),
        },
        { key: 'items', header: 'Items', render: (o) => <span className="tabular-nums">{o.itemCount}</span> },
        {
            key: 'payment',
            header: 'Payment',
            render: (o) => (
                <div className="flex flex-col items-start gap-1">
                    <StatusBadge status={o.paymentStatus} />
                    <span className="text-xs text-gray-500">{o.paymentMethod === 'cod' ? 'Cash on delivery' : titleCase(o.paymentMethod === 'applepay' ? 'Apple Pay' : 'Card')}</span>
                </div>
            ),
        },
        { key: 'status', header: 'Status', render: (o) => <StatusBadge status={o.status} /> },
        { key: 'total', header: 'Total', className: 'text-right', headerClassName: 'text-right', render: (o) => <span className="font-semibold tabular-nums text-gray-900">{formatMoney(o.total, o.currency)}</span> },
    ];

    return (
        <>
            <PageHeader
                title="Orders"
                description="Track, fulfil and refund customer orders."
                actions={<Button variant="secondary" icon={Download} onClick={exportCsv}>Export CSV</Button>}
            />

            <Tabs
                value={status}
                onChange={(v) => setParam('status', v)}
                tabs={STATUS_TABS.map((s) => ({ value: s, label: s ? titleCase(s) : 'All', count: s ? counts[s] || 0 : allCount }))}
            />

            {error && !data ? (
                <ErrorState message={error} onRetry={reload} />
            ) : (
                <Card padded={false}>
                    <div className="grid grid-cols-1 gap-3 border-b border-gray-100 p-4 sm:grid-cols-2 lg:grid-cols-[1fr_auto_auto_auto_auto] lg:items-end">
                        <SearchInput value={search} onChange={(v) => { setSearch(v); setParam('page', ''); }} placeholder="Order #, name or email" />
                        <Select
                            value={paymentStatus}
                            onChange={(e) => setParam('paymentStatus', e.target.value)}
                            options={[{ value: '', label: 'Any payment' }, { value: 'paid', label: 'Paid' }, { value: 'pending', label: 'Payment pending' }, { value: 'refunded', label: 'Refunded' }]}
                        />
                        <Input type="date" aria-label="From date" value={from} max={to || undefined} onChange={(e) => setParam('from', e.target.value)} />
                        <Input type="date" aria-label="To date" value={to} min={from || undefined} onChange={(e) => setParam('to', e.target.value)} />
                        <Select
                            value={sort}
                            onChange={(e) => setParam('sort', e.target.value)}
                            options={[{ value: 'newest', label: 'Newest first' }, { value: 'oldest', label: 'Oldest first' }, { value: 'total_desc', label: 'Highest total' }, { value: 'total_asc', label: 'Lowest total' }]}
                        />
                    </div>
                    <DataTable
                        columns={columns}
                        rows={data?.data}
                        loading={loading && !data}
                        onRowClick={(o) => navigate(`/admin/orders/${o._id}`)}
                        empty={
                            <EmptyState
                                icon={ShoppingCart}
                                title={allCount ? 'No orders match these filters' : 'No orders yet'}
                                description={allCount ? 'Try clearing the search or date range.' : 'Orders placed at checkout will appear here.'}
                                action={allCount ? <Button variant="secondary" onClick={() => { setSearch(''); setParams({}, { replace: true }); }}>Clear filters</Button> : null}
                            />
                        }
                    />
                    {data && <Pagination page={data.page} totalPages={data.totalPages} total={data.total} label="orders" onPage={(p) => setParam('page', String(p))} />}
                </Card>
            )}
        </>
    );
};

export default Orders;
