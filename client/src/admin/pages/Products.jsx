import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Check, Download, Pencil, Plus, Star, Trash2, X } from 'lucide-react';
import { adminDelete, adminGet, adminPatch, adminPost, adminPut, errorMessage } from '../lib/adminApi';
import { useApi, useDebounced } from '../lib/useApi';
import { downloadCsv, formatMoney } from '../lib/format';
import {
    Badge,
    Button,
    Card,
    ConfirmDialog,
    DataTable,
    EmptyState,
    ErrorState,
    IconButton,
    PageHeader,
    Pagination,
    SearchInput,
    Select,
    StockBadge,
    Thumb,
    useToast,
} from '../ui';

const STOCK_FILTERS = [
    { value: '', label: 'All stock' },
    { value: 'in_stock', label: 'In stock' },
    { value: 'low_stock', label: 'Low stock (≤5)' },
    { value: 'out_of_stock', label: 'Out of stock' },
];

const SORTS = [
    { value: 'newest', label: 'Newest' },
    { value: 'name', label: 'Name A–Z' },
    { value: 'price_desc', label: 'Price: high to low' },
    { value: 'price_asc', label: 'Price: low to high' },
    { value: 'stock_asc', label: 'Stock: low to high' },
];

/** Click the stock number to edit it in place. */
const StockCell = ({ product, onSaved }) => {
    const toast = useToast();
    const [editing, setEditing] = useState(false);
    const [value, setValue] = useState(product.stock);
    const [saving, setSaving] = useState(false);

    const save = async () => {
        const stock = Number(value);
        if (!Number.isInteger(stock) || stock < 0) {
            toast.error('Stock must be a whole number of 0 or more');
            return;
        }
        setSaving(true);
        try {
            await adminPatch(`/products/${product._id}/stock`, { stock });
            onSaved(stock);
            setEditing(false);
            toast.success(`Stock for ${product.name} set to ${stock}`);
        } catch (e) {
            toast.error(errorMessage(e));
        } finally {
            setSaving(false);
        }
    };

    if (!editing) {
        return (
            <button type="button" onClick={(e) => { e.stopPropagation(); setValue(product.stock); setEditing(true); }} className="cursor-pointer" title="Edit stock">
                <StockBadge stock={product.stock} />
            </button>
        );
    }
    return (
        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
            <input
                type="number"
                min="0"
                autoFocus
                value={value}
                onChange={(e) => setValue(e.target.value)}
                onKeyDown={(e) => {
                    if (e.key === 'Enter') save();
                    if (e.key === 'Escape') setEditing(false);
                }}
                aria-label={`Stock for ${product.name}`}
                className="w-20 rounded-md border border-gray-300 px-2 py-1 text-sm focus:border-black focus:outline-none"
            />
            <IconButton icon={Check} label="Save stock" onClick={save} disabled={saving} />
            <IconButton icon={X} label="Cancel" onClick={() => setEditing(false)} />
        </div>
    );
};

const Products = () => {
    const navigate = useNavigate();
    const toast = useToast();
    const [params, setParams] = useSearchParams();
    const [search, setSearch] = useState(params.get('search') || '');
    const debouncedSearch = useDebounced(search);
    const [selected, setSelected] = useState(new Set());
    const [confirm, setConfirm] = useState(null); // { ids, label }
    const [busy, setBusy] = useState(false);

    const category = params.get('category') || '';
    const stockStatus = params.get('stockStatus') || '';
    const sort = params.get('sort') || 'newest';
    const page = Number(params.get('page')) || 1;

    const setParam = (key, value) => {
        const next = new URLSearchParams(params);
        if (value) next.set(key, value);
        else next.delete(key);
        if (key !== 'page') next.delete('page');
        setParams(next, { replace: true });
        setSelected(new Set());
    };

    const facets = useApi(() => adminGet('/products/categories'), []);
    const { data, loading, error, reload, setData } = useApi(
        () => adminGet('/products', { search: debouncedSearch, category, stockStatus, sort, page, limit: 12 }),
        [debouncedSearch, category, stockStatus, sort, page],
    );

    const patchRow = (id, changes) =>
        setData((d) => ({ ...d, data: d.data.map((p) => (p._id === id ? { ...p, ...changes } : p)) }));

    const toggleFeatured = async (product) => {
        patchRow(product._id, { featured: !product.featured });
        try {
            await adminPut(`/products/${product._id}`, { featured: !product.featured });
        } catch (e) {
            patchRow(product._id, { featured: product.featured });
            toast.error(errorMessage(e));
        }
    };

    const runBulk = async (action) => {
        setBusy(true);
        try {
            const res = await adminPost('/products/bulk', { ids: [...selected], action });
            toast.success(res.message);
            setSelected(new Set());
            reload({ silent: true });
        } catch (e) {
            toast.error(errorMessage(e));
        } finally {
            setBusy(false);
        }
    };

    const confirmDelete = async () => {
        setBusy(true);
        try {
            if (confirm.ids.length === 1) await adminDelete(`/products/${confirm.ids[0]}`);
            else await adminPost('/products/bulk', { ids: confirm.ids, action: 'delete' });
            toast.success(`Deleted ${confirm.label}`);
            setSelected(new Set());
            setConfirm(null);
            reload({ silent: true });
        } catch (e) {
            toast.error(errorMessage(e));
        } finally {
            setBusy(false);
        }
    };

    const exportCsv = async () => {
        try {
            const all = await adminGet('/products', { search: debouncedSearch, category, stockStatus, sort, limit: 100 });
            downloadCsv('products.csv', [
                { header: 'Name', value: (p) => p.name },
                { header: 'Brand', value: (p) => p.brand },
                { header: 'Category', value: (p) => p.category },
                { header: 'Price', value: (p) => p.price },
                { header: 'Original price', value: (p) => p.originalPrice },
                { header: 'Stock', value: (p) => p.stock },
                { header: 'Featured', value: (p) => (p.featured ? 'yes' : 'no') },
                { header: 'Slug', value: (p) => p.slug },
            ], all.data);
        } catch (e) {
            toast.error(errorMessage(e));
        }
    };

    const columns = [
        {
            key: 'name',
            header: 'Product',
            render: (p) => (
                <div className="flex min-w-[220px] items-center gap-3">
                    <Thumb src={p.image} alt="" />
                    <div className="min-w-0">
                        <p className="truncate font-medium text-gray-900">{p.name}</p>
                        <p className="truncate text-xs text-gray-500">{p.brand}</p>
                    </div>
                </div>
            ),
        },
        { key: 'category', header: 'Category', render: (p) => <span className="whitespace-nowrap">{p.category}</span> },
        {
            key: 'price',
            header: 'Price',
            render: (p) => (
                <div className="whitespace-nowrap tabular-nums">
                    <span className="font-medium text-gray-900">{formatMoney(p.price, p.currency)}</span>
                    {p.originalPrice > p.price && <span className="ml-1.5 text-xs text-gray-400 line-through">{formatMoney(p.originalPrice, p.currency)}</span>}
                </div>
            ),
        },
        { key: 'stock', header: 'Stock', render: (p) => <StockCell product={p} onSaved={(stock) => patchRow(p._id, { stock })} /> },
        {
            key: 'flags',
            header: 'Featured',
            render: (p) => (
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); toggleFeatured(p); }}
                        aria-pressed={p.featured}
                        aria-label={p.featured ? `Unfeature ${p.name}` : `Feature ${p.name}`}
                        title={p.featured ? 'Featured on the storefront' : 'Not featured'}
                        className="cursor-pointer rounded p-1 hover:bg-gray-100"
                    >
                        <Star size={16} className={p.featured ? 'fill-amber-400 text-amber-400' : 'text-gray-300'} />
                    </button>
                    {p.isNewArrival && <Badge tone="blue">New</Badge>}
                </div>
            ),
        },
        {
            key: 'actions',
            header: <span className="sr-only">Actions</span>,
            className: 'text-right',
            render: (p) => (
                <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                    <IconButton icon={Pencil} label={`Edit ${p.name}`} onClick={() => navigate(`/admin/products/${p._id}/edit`)} />
                    <IconButton icon={Trash2} label={`Delete ${p.name}`} className="hover:text-red-600" onClick={() => setConfirm({ ids: [p._id], label: p.name })} />
                </div>
            ),
        },
    ];

    const categoryOptions = [{ value: '', label: 'All categories' }, ...(facets.data?.categories || []).map((c) => ({ value: c, label: c }))];

    return (
        <>
            <PageHeader
                title="Products"
                description="Your catalog, pricing and inventory."
                actions={
                    <>
                        <Button variant="secondary" icon={Download} onClick={exportCsv}>
                            Export
                        </Button>
                        <Button icon={Plus} to="/admin/products/new">
                            Add product
                        </Button>
                    </>
                }
            />

            {error && !data ? (
                <ErrorState message={error} onRetry={reload} />
            ) : (
                <Card padded={false}>
                    <div className="flex flex-col gap-3 border-b border-gray-100 p-4 lg:flex-row lg:items-center">
                        <SearchInput value={search} onChange={(v) => { setSearch(v); setParam('page', ''); }} placeholder="Search name or brand" className="lg:w-72" />
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:ml-auto lg:flex">
                            <Select value={category} onChange={(e) => setParam('category', e.target.value)} options={categoryOptions} selectClassName="lg:w-48" />
                            <Select value={stockStatus} onChange={(e) => setParam('stockStatus', e.target.value)} options={STOCK_FILTERS} selectClassName="lg:w-44" />
                            <Select value={sort} onChange={(e) => setParam('sort', e.target.value)} options={SORTS} selectClassName="lg:w-48" />
                        </div>
                    </div>

                    {selected.size > 0 && (
                        <div className="flex flex-wrap items-center gap-2 border-b border-gray-100 bg-gray-50 px-4 py-2.5 text-sm">
                            <span className="mr-2 font-medium text-gray-900">{selected.size} selected</span>
                            <Button size="sm" variant="secondary" loading={busy} onClick={() => runBulk('feature')}>Feature</Button>
                            <Button size="sm" variant="secondary" disabled={busy} onClick={() => runBulk('unfeature')}>Unfeature</Button>
                            <Button size="sm" variant="secondary" disabled={busy} onClick={() => runBulk('new')}>Mark new arrival</Button>
                            <Button size="sm" variant="secondary" disabled={busy} onClick={() => runBulk('not_new')}>Unmark new</Button>
                            <Button size="sm" variant="danger-ghost" icon={Trash2} disabled={busy} onClick={() => setConfirm({ ids: [...selected], label: `${selected.size} products` })}>
                                Delete
                            </Button>
                            <button type="button" className="ml-auto text-xs font-medium text-gray-500 hover:text-gray-900" onClick={() => setSelected(new Set())}>
                                Clear selection
                            </button>
                        </div>
                    )}

                    <DataTable
                        columns={columns}
                        rows={data?.data}
                        loading={loading && !data}
                        onRowClick={(p) => navigate(`/admin/products/${p._id}/edit`)}
                        selection={{ selected, onChange: setSelected }}
                        empty={
                            <EmptyState
                                title="No products match"
                                description="Try a different search or clear the filters."
                                action={<Button variant="secondary" onClick={() => { setSearch(''); setParams({}, { replace: true }); }}>Clear filters</Button>}
                            />
                        }
                    />
                    {data && <Pagination page={data.page} totalPages={data.totalPages} total={data.total} label="products" onPage={(p) => setParam('page', String(p))} />}
                </Card>
            )}

            <ConfirmDialog
                open={!!confirm}
                title="Delete products?"
                message={`This permanently deletes ${confirm?.label}. Past orders keep their copy of the product details.`}
                confirmLabel="Delete"
                loading={busy}
                onConfirm={confirmDelete}
                onCancel={() => setConfirm(null)}
            />
        </>
    );
};

export default Products;
