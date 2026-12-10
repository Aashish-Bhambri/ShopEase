import { useState } from 'react';
import { Copy, Pencil, Percent, Plus, Tag, Trash2 } from 'lucide-react';
import { adminDelete, adminGet, adminPost, adminPut, errorMessage } from '../lib/adminApi';
import { useApi, useDebounced } from '../lib/useApi';
import { formatDate, formatMoney, toDateInput } from '../lib/format';
import {
    Button,
    Card,
    ConfirmDialog,
    DataTable,
    EmptyState,
    ErrorState,
    IconButton,
    Input,
    Modal,
    PageHeader,
    Pagination,
    SearchInput,
    Select,
    StatusBadge,
    Tabs,
    Textarea,
    Toggle,
    useToast,
} from '../ui';

const STATES = [
    { value: '', label: 'All' },
    { value: 'active', label: 'Active' },
    { value: 'scheduled', label: 'Scheduled' },
    { value: 'expired', label: 'Expired' },
    { value: 'disabled', label: 'Disabled' },
];

const BLANK = {
    code: '',
    description: '',
    type: 'percent',
    value: '',
    minOrderValue: '',
    maxDiscount: '',
    startsAt: '',
    endsAt: '',
    usageLimit: '',
    perCustomerLimit: '',
    appliesTo: 'all',
    categories: [],
    active: true,
};

const describe = (c) => {
    if (c.type === 'percent') return `${c.value}% off${c.maxDiscount ? ` (max ${formatMoney(c.maxDiscount)})` : ''}`;
    if (c.type === 'fixed') return `${formatMoney(c.value)} off`;
    return 'Free shipping';
};

const scope = (c) => (c.appliesTo === 'categories' ? c.categories.join(', ') : c.appliesTo === 'products' ? `${c.products.length} products` : 'Entire order');

const randomCode = () => `SAVE${Math.random().toString(36).slice(2, 7).toUpperCase()}`;

const CouponForm = ({ open, initial, categories, onClose, onSaved }) => {
    const toast = useToast();
    const [form, setForm] = useState(initial);
    const [saving, setSaving] = useState(false);
    const isEdit = Boolean(initial._id);
    const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e?.target ? e.target.value : e }));

    const submit = async (e) => {
        e.preventDefault();
        const num = (v) => (v === '' || v === null ? null : Number(v));
        const payload = {
            code: form.code.trim().toUpperCase(),
            description: form.description,
            type: form.type,
            value: form.type === 'free_shipping' ? 0 : Number(form.value),
            minOrderValue: Number(form.minOrderValue) || 0,
            maxDiscount: form.type === 'percent' ? num(form.maxDiscount) : null,
            startsAt: form.startsAt ? new Date(`${form.startsAt}T00:00:00`).toISOString() : null,
            endsAt: form.endsAt ? new Date(`${form.endsAt}T23:59:59`).toISOString() : null,
            usageLimit: num(form.usageLimit),
            perCustomerLimit: num(form.perCustomerLimit),
            appliesTo: form.appliesTo,
            categories: form.appliesTo === 'categories' ? form.categories : [],
            active: form.active,
        };
        if (form.appliesTo === 'categories' && payload.categories.length === 0) {
            toast.error('Pick at least one category');
            return;
        }
        setSaving(true);
        try {
            if (isEdit) await adminPut(`/coupons/${initial._id}`, payload);
            else await adminPost('/coupons', payload);
            toast.success(isEdit ? 'Coupon updated' : `Coupon ${payload.code} created`);
            onSaved();
        } catch (err) {
            toast.error(errorMessage(err));
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal
            open={open}
            onClose={onClose}
            title={isEdit ? `Edit ${initial.code}` : 'New coupon'}
            size="lg"
            footer={
                <>
                    <Button variant="secondary" onClick={onClose}>Cancel</Button>
                    <Button type="submit" form="coupon-form" loading={saving}>{isEdit ? 'Save coupon' : 'Create coupon'}</Button>
                </>
            }
        >
            <form id="coupon-form" onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="flex items-end gap-2 sm:col-span-2">
                    <Input label="Code" value={form.code} onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '') }))} required minLength={3} maxLength={30} className="flex-1" hint="Letters, numbers, dashes. Shoppers type this at checkout." />
                    {!isEdit && <Button variant="secondary" onClick={() => setForm((f) => ({ ...f, code: randomCode() }))} className="mb-6">Generate</Button>}
                </div>
                <Select
                    label="Type"
                    value={form.type}
                    onChange={set('type')}
                    options={[{ value: 'percent', label: 'Percentage off' }, { value: 'fixed', label: 'Fixed amount off' }, { value: 'free_shipping', label: 'Free shipping' }]}
                />
                {form.type !== 'free_shipping' ? (
                    <Input
                        label={form.type === 'percent' ? 'Percent off' : 'Amount off'}
                        type="number"
                        min={form.type === 'percent' ? 1 : 0.01}
                        max={form.type === 'percent' ? 100 : undefined}
                        step={form.type === 'percent' ? 1 : 0.01}
                        prefix={form.type === 'fixed' ? '$' : undefined}
                        value={form.value}
                        onChange={set('value')}
                        required
                    />
                ) : (
                    <div />
                )}
                <Input label="Minimum order" type="number" min="0" step="0.01" prefix="$" value={form.minOrderValue} onChange={set('minOrderValue')} hint="Subtotal needed. Leave empty for none." />
                {form.type === 'percent' && <Input label="Maximum discount" type="number" min="0" step="0.01" prefix="$" value={form.maxDiscount ?? ''} onChange={set('maxDiscount')} hint="Cap on the discount. Leave empty for none." />}
                <Input label="Starts" type="date" value={form.startsAt} onChange={set('startsAt')} hint="Leave empty to start now" />
                <Input label="Ends" type="date" value={form.endsAt} min={form.startsAt || undefined} onChange={set('endsAt')} hint="Leave empty for no end date" />
                <Input label="Total uses" type="number" min="1" step="1" value={form.usageLimit ?? ''} onChange={set('usageLimit')} hint="Leave empty for unlimited" />
                <Input label="Uses per customer" type="number" min="1" step="1" value={form.perCustomerLimit ?? ''} onChange={set('perCustomerLimit')} hint="Leave empty for unlimited" />
                <Select
                    label="Applies to"
                    value={form.appliesTo}
                    onChange={set('appliesTo')}
                    options={[{ value: 'all', label: 'Entire order' }, { value: 'categories', label: 'Specific categories' }]}
                    className="sm:col-span-2"
                />
                {form.appliesTo === 'categories' && (
                    <fieldset className="sm:col-span-2">
                        <legend className="mb-2 text-sm font-medium text-gray-700">Categories</legend>
                        <div className="flex flex-wrap gap-2">
                            {categories.map((cat) => {
                                const on = form.categories.includes(cat);
                                return (
                                    <button
                                        key={cat}
                                        type="button"
                                        aria-pressed={on}
                                        onClick={() => setForm((f) => ({ ...f, categories: on ? f.categories.filter((c) => c !== cat) : [...f.categories, cat] }))}
                                        className={`rounded-full border px-3 py-1 text-sm transition ${on ? 'border-black bg-black text-white' : 'border-gray-300 text-gray-700 hover:border-gray-500'}`}
                                    >
                                        {cat}
                                    </button>
                                );
                            })}
                        </div>
                    </fieldset>
                )}
                <Textarea label="Internal description" rows={2} value={form.description || ''} onChange={set('description')} className="sm:col-span-2" placeholder="e.g. Instagram winter campaign" />
                <div className="sm:col-span-2">
                    <Toggle label="Active" description="Inactive coupons are rejected at checkout" checked={form.active} onChange={set('active')} />
                </div>
            </form>
        </Modal>
    );
};

const CategorySale = ({ categories }) => {
    const toast = useToast();
    const [category, setCategory] = useState('');
    const [pct, setPct] = useState('');
    const [busy, setBusy] = useState(false);
    const [confirm, setConfirm] = useState(null);

    const apply = async (value) => {
        setBusy(true);
        try {
            const res = await adminPost('/products/bulk-discount', { category, discountPercentage: value });
            toast.success(res.message);
            setConfirm(null);
        } catch (e) {
            toast.error(errorMessage(e));
        } finally {
            setBusy(false);
        }
    };

    return (
        <Card title="Category sale" description="Put every product in a category on sale. Prices show crossed out on the storefront.">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_140px_auto_auto] sm:items-end">
                <Select label="Category" value={category} onChange={(e) => setCategory(e.target.value)} options={[{ value: '', label: 'Choose a category' }, ...categories.map((c) => ({ value: c, label: c }))]} />
                <Input label="Percent off" type="number" min="1" max="90" value={pct} onChange={(e) => setPct(e.target.value)} />
                <Button icon={Percent} disabled={!category || !(Number(pct) > 0 && Number(pct) <= 90)} onClick={() => setConfirm({ value: Number(pct) })}>
                    Apply sale
                </Button>
                <Button variant="secondary" disabled={!category} onClick={() => setConfirm({ value: 0 })}>
                    End sale
                </Button>
            </div>
            <ConfirmDialog
                open={!!confirm}
                tone="primary"
                title={confirm?.value ? `Apply ${confirm.value}% off?` : 'End the sale?'}
                message={confirm?.value ? `Every product in ${category} will be priced ${confirm.value}% below its compare-at price.` : `Products in ${category} go back to their full price.`}
                confirmLabel={confirm?.value ? 'Apply' : 'End sale'}
                loading={busy}
                onConfirm={() => apply(confirm.value)}
                onCancel={() => setConfirm(null)}
            />
        </Card>
    );
};

const Discounts = () => {
    const toast = useToast();
    const [state, setState] = useState('');
    const [search, setSearch] = useState('');
    const debounced = useDebounced(search);
    const [page, setPage] = useState(1);
    const [editing, setEditing] = useState(null);
    const [deleting, setDeleting] = useState(null);
    const [busy, setBusy] = useState(false);

    const facets = useApi(() => adminGet('/products/categories'), []);
    const { data, loading, error, reload, setData } = useApi(() => adminGet('/coupons', { state, search: debounced, page }), [state, debounced, page]);
    const categories = facets.data?.categories || [];

    const openEdit = (c) =>
        setEditing({
            ...BLANK,
            ...c,
            minOrderValue: c.minOrderValue || '',
            startsAt: toDateInput(c.startsAt),
            endsAt: toDateInput(c.endsAt),
        });

    const duplicate = (c) => {
        const { _id: _omitId, usedCount: _used, createdAt: _created, updatedAt: _updated, state: _state, ...rest } = c;
        openEdit({ ...rest, code: `${c.code}-COPY`.slice(0, 30) });
    };

    const toggleActive = async (c) => {
        setData((d) => ({ ...d, data: d.data.map((x) => (x._id === c._id ? { ...x, active: !c.active } : x)) }));
        try {
            await adminPut(`/coupons/${c._id}`, { active: !c.active });
            toast.success(`${c.code} ${c.active ? 'disabled' : 'enabled'}`);
            reload({ silent: true });
        } catch (e) {
            toast.error(errorMessage(e));
            reload({ silent: true });
        }
    };

    const remove = async () => {
        setBusy(true);
        try {
            await adminDelete(`/coupons/${deleting._id}`);
            toast.success(`${deleting.code} deleted`);
            setDeleting(null);
            reload({ silent: true });
        } catch (e) {
            toast.error(errorMessage(e));
        } finally {
            setBusy(false);
        }
    };

    const columns = [
        {
            key: 'code',
            header: 'Code',
            render: (c) => (
                <div>
                    <p className="font-mono font-semibold text-gray-900">{c.code}</p>
                    {c.description && <p className="max-w-[220px] truncate text-xs text-gray-500">{c.description}</p>}
                </div>
            ),
        },
        { key: 'discount', header: 'Discount', render: (c) => <div><p className="whitespace-nowrap font-medium text-gray-900">{describe(c)}</p><p className="text-xs text-gray-500">{scope(c)}{c.minOrderValue ? ` · min ${formatMoney(c.minOrderValue)}` : ''}</p></div> },
        { key: 'usage', header: 'Used', render: (c) => <span className="tabular-nums">{c.usedCount}{c.usageLimit ? ` / ${c.usageLimit}` : ''}</span> },
        {
            key: 'dates',
            header: 'Valid',
            render: (c) => <span className="whitespace-nowrap text-xs">{c.startsAt || c.endsAt ? `${c.startsAt ? formatDate(c.startsAt) : 'Now'} → ${c.endsAt ? formatDate(c.endsAt) : 'No end'}` : 'Always'}</span>,
        },
        { key: 'state', header: 'Status', render: (c) => <StatusBadge status={c.state} /> },
        {
            key: 'actions',
            header: <span className="sr-only">Actions</span>,
            className: 'text-right',
            render: (c) => (
                <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                    <Toggle checked={c.active} onChange={() => toggleActive(c)} />
                    <IconButton icon={Copy} label={`Duplicate ${c.code}`} onClick={() => duplicate(c)} />
                    <IconButton icon={Pencil} label={`Edit ${c.code}`} onClick={() => openEdit(c)} />
                    <IconButton icon={Trash2} label={`Delete ${c.code}`} className="hover:text-red-600" onClick={() => setDeleting(c)} />
                </div>
            ),
        },
    ];

    return (
        <>
            <PageHeader
                title="Discounts"
                description="Coupon codes shoppers enter at checkout, and category-wide sales."
                actions={<Button icon={Plus} onClick={() => setEditing({ ...BLANK })}>Create coupon</Button>}
            />

            <div className="space-y-6">
                <div>
                    <Tabs value={state} onChange={(v) => { setState(v); setPage(1); }} tabs={STATES} />
                    {error && !data ? (
                        <ErrorState message={error} onRetry={reload} />
                    ) : (
                        <Card padded={false}>
                            <div className="border-b border-gray-100 p-4">
                                <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search codes" className="sm:w-72" />
                            </div>
                            <DataTable
                                columns={columns}
                                rows={data?.data}
                                loading={loading && !data}
                                onRowClick={openEdit}
                                empty={
                                    <EmptyState
                                        icon={Tag}
                                        title={state || debounced ? 'No coupons match' : 'No coupons yet'}
                                        description="Create a code like WELCOME10 to give shoppers a discount at checkout."
                                        action={<Button icon={Plus} onClick={() => setEditing({ ...BLANK })}>Create coupon</Button>}
                                    />
                                }
                            />
                            {data && <Pagination page={data.page} totalPages={data.totalPages} total={data.total} label="coupons" onPage={setPage} />}
                        </Card>
                    )}
                </div>

                <CategorySale categories={categories} />
            </div>

            {editing && (
                <CouponForm
                    open
                    initial={editing}
                    categories={categories}
                    onClose={() => setEditing(null)}
                    onSaved={() => {
                        setEditing(null);
                        reload({ silent: true });
                    }}
                />
            )}

            <ConfirmDialog
                open={!!deleting}
                title={`Delete ${deleting?.code}?`}
                message="Shoppers will no longer be able to use this code. Past orders keep their discount."
                confirmLabel="Delete"
                loading={busy}
                onConfirm={remove}
                onCancel={() => setDeleting(null)}
            />
        </>
    );
};

export default Discounts;
