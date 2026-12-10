import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Download, Users } from 'lucide-react';
import { adminGet, errorMessage } from '../lib/adminApi';
import { useApi, useDebounced } from '../lib/useApi';
import { downloadCsv, formatDate, formatMoney, formatNumber, formatRelative } from '../lib/format';
import { Button, Card, DataTable, EmptyState, ErrorState, PageHeader, Pagination, SearchInput, Select, StatusBadge, Tabs, useToast } from '../ui';

const SEGMENTS = [
    { value: '', label: 'All' },
    { value: 'new', label: 'New' },
    { value: 'repeat', label: 'Repeat' },
    { value: 'vip', label: 'VIP' },
];

const Customers = () => {
    const navigate = useNavigate();
    const toast = useToast();
    const [params, setParams] = useSearchParams();
    const [search, setSearch] = useState('');
    const debouncedSearch = useDebounced(search);
    const segment = params.get('segment') || '';
    const sort = params.get('sort') || 'recent';
    const page = Number(params.get('page')) || 1;

    const setParam = (key, value) => {
        const next = new URLSearchParams(params);
        if (value) next.set(key, value);
        else next.delete(key);
        if (key !== 'page') next.delete('page');
        setParams(next, { replace: true });
    };

    const { data, loading, error, reload } = useApi(
        () => adminGet('/customers', { search: debouncedSearch, segment, sort, page, limit: 15 }),
        [debouncedSearch, segment, sort, page],
    );
    const segments = data?.segments || {};
    const allCount = Object.values(segments).reduce((s, n) => s + n, 0);

    const exportCsv = async () => {
        try {
            const all = await adminGet('/customers', { search: debouncedSearch, segment, sort, limit: 100 });
            downloadCsv('customers.csv', [
                { header: 'Name', value: (c) => `${c.firstName} ${c.lastName}` },
                { header: 'Email', value: (c) => c.email },
                { header: 'Phone', value: (c) => c.phone },
                { header: 'Orders', value: (c) => c.orderCount },
                { header: 'Total spent', value: (c) => c.totalSpent },
                { header: 'First order', value: (c) => new Date(c.firstOrderAt).toISOString() },
                { header: 'Last order', value: (c) => new Date(c.lastOrderAt).toISOString() },
                { header: 'Segment', value: (c) => c.segment },
            ], all.data);
        } catch (e) {
            toast.error(errorMessage(e));
        }
    };

    const columns = [
        {
            key: 'name',
            header: 'Customer',
            render: (c) => (
                <div className="flex min-w-[200px] items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gray-100 text-sm font-semibold text-gray-700">
                        {(c.firstName?.[0] || '?').toUpperCase()}
                        {(c.lastName?.[0] || '').toUpperCase()}
                    </span>
                    <div className="min-w-0">
                        <p className="truncate font-medium text-gray-900">{c.firstName} {c.lastName}</p>
                        <p className="truncate text-xs text-gray-500">{c.email}</p>
                    </div>
                </div>
            ),
        },
        { key: 'segment', header: 'Segment', render: (c) => <StatusBadge status={c.segment} label={c.segment === 'vip' ? 'VIP' : undefined} /> },
        { key: 'orders', header: 'Orders', render: (c) => <span className="tabular-nums">{formatNumber(c.orderCount)}</span> },
        { key: 'spent', header: 'Total spent', render: (c) => <span className="font-semibold tabular-nums text-gray-900">{formatMoney(c.totalSpent)}</span> },
        { key: 'location', header: 'Location', render: (c) => <span className="whitespace-nowrap">{[c.city, c.country].filter(Boolean).join(', ') || '—'}</span> },
        { key: 'last', header: 'Last order', render: (c) => <span title={formatDate(c.lastOrderAt)}>{formatRelative(c.lastOrderAt)}</span> },
    ];

    return (
        <>
            <PageHeader
                title="Customers"
                description="Everyone who has ordered, grouped by email. VIP = $1,000+ spent or 5+ orders."
                actions={<Button variant="secondary" icon={Download} onClick={exportCsv}>Export CSV</Button>}
            />
            <Tabs value={segment} onChange={(v) => setParam('segment', v)} tabs={SEGMENTS.map((s) => ({ ...s, count: s.value ? segments[s.value] || 0 : allCount }))} />

            {error && !data ? (
                <ErrorState message={error} onRetry={reload} />
            ) : (
                <Card padded={false}>
                    <div className="flex flex-col gap-3 border-b border-gray-100 p-4 sm:flex-row sm:items-center">
                        <SearchInput value={search} onChange={(v) => { setSearch(v); setParam('page', ''); }} placeholder="Search name or email" className="sm:w-72" />
                        <Select
                            value={sort}
                            onChange={(e) => setParam('sort', e.target.value)}
                            options={[{ value: 'recent', label: 'Most recent order' }, { value: 'spent', label: 'Highest spend' }, { value: 'orders', label: 'Most orders' }, { value: 'name', label: 'Name A–Z' }]}
                            className="sm:ml-auto"
                            selectClassName="sm:w-52"
                        />
                    </div>
                    <DataTable
                        columns={columns}
                        rows={data?.data}
                        rowKey={(c) => c.email}
                        loading={loading && !data}
                        onRowClick={(c) => navigate(`/admin/customers/${encodeURIComponent(c.email)}`)}
                        empty={<EmptyState icon={Users} title={allCount ? 'No customers match' : 'No customers yet'} description={allCount ? 'Try another search.' : 'Customers appear after their first order.'} />}
                    />
                    {data && <Pagination page={data.page} totalPages={data.totalPages} total={data.total} label="customers" onPage={(p) => setParam('page', String(p))} />}
                </Card>
            )}
        </>
    );
};

export default Customers;
