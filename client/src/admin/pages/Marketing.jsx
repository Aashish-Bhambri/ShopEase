import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Download, ImageOff, Mail, Megaphone, Pencil, Plus, Sparkles, Star, Trash2, X } from 'lucide-react';
import { adminDelete, adminGet, adminPost, adminPut, errorMessage } from '../lib/adminApi';
import { useApi, useDebounced } from '../lib/useApi';
import { downloadCsv, formatDate, formatNumber, toDateInput } from '../lib/format';
import {
    Badge,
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
    Skeleton,
    StatCard,
    Tabs,
    Textarea,
    Thumb,
    Toggle,
    useToast,
} from '../ui';

// ---- Banners --------------------------------------------------------------------------------

const BLANK_BANNER = { title: '', subtitle: '', tag: '', image: '', ctaText: 'Shop now', ctaLink: '/shop', active: true, startsAt: '', endsAt: '' };

const BannerForm = ({ initial, onClose, onSaved }) => {
    const toast = useToast();
    const [form, setForm] = useState(initial);
    const [saving, setSaving] = useState(false);
    const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e?.target ? e.target.value : e }));

    const submit = async (e) => {
        e.preventDefault();
        const payload = {
            ...form,
            startsAt: form.startsAt ? new Date(`${form.startsAt}T00:00:00`).toISOString() : null,
            endsAt: form.endsAt ? new Date(`${form.endsAt}T23:59:59`).toISOString() : null,
        };
        setSaving(true);
        try {
            if (initial._id) await adminPut(`/banners/${initial._id}`, payload);
            else await adminPost('/banners', payload);
            toast.success(initial._id ? 'Banner saved' : 'Banner added');
            onSaved();
        } catch (err) {
            toast.error(errorMessage(err));
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal
            open
            onClose={onClose}
            title={initial._id ? 'Edit banner' : 'New homepage banner'}
            size="lg"
            footer={
                <>
                    <Button variant="secondary" onClick={onClose}>Cancel</Button>
                    <Button type="submit" form="banner-form" loading={saving}>Save banner</Button>
                </>
            }
        >
            <form id="banner-form" onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="relative overflow-hidden rounded-xl bg-gray-900 sm:col-span-2">
                    {form.image ? <img src={form.image} alt="" className="h-40 w-full object-cover opacity-70" /> : <div className="flex h-40 items-center justify-center text-gray-500"><ImageOff size={28} /></div>}
                    <div className="absolute inset-0 flex flex-col justify-center p-5 text-white">
                        {form.tag && <span className="mb-1 text-[10px] font-bold tracking-widest">{form.tag}</span>}
                        <p className="whitespace-pre-line text-xl font-bold leading-tight">{form.title || 'Banner title'}</p>
                        {form.subtitle && <p className="mt-1 max-w-sm text-xs text-white/80">{form.subtitle}</p>}
                        {form.ctaText && <span className="mt-3 w-fit rounded-full bg-white px-3 py-1 text-xs font-semibold text-black">{form.ctaText}</span>}
                    </div>
                </div>
                <Input label="Image URL" value={form.image} onChange={set('image')} required className="sm:col-span-2" placeholder="/assets/products/… or https://…" hint="Wide images work best (at least 1600px across)." />
                <Textarea label="Title" rows={2} value={form.title} onChange={set('title')} required maxLength={120} hint="Press Enter for a line break" />
                <Input label="Small tag above the title" value={form.tag} onChange={set('tag')} maxLength={40} placeholder="NEW ARRIVALS" />
                <Textarea label="Subtitle" rows={2} value={form.subtitle} onChange={set('subtitle')} maxLength={300} className="sm:col-span-2" />
                <Input label="Button text" value={form.ctaText} onChange={set('ctaText')} />
                <Input label="Button link" value={form.ctaLink} onChange={set('ctaLink')} placeholder="/shop?category=Electronics" />
                <Input label="Show from" type="date" value={form.startsAt} onChange={set('startsAt')} hint="Empty = immediately" />
                <Input label="Show until" type="date" value={form.endsAt} min={form.startsAt || undefined} onChange={set('endsAt')} hint="Empty = no end" />
                <div className="sm:col-span-2">
                    <Toggle label="Active" description="Inactive banners are hidden from the homepage" checked={form.active} onChange={set('active')} />
                </div>
            </form>
        </Modal>
    );
};

const BannersTab = () => {
    const toast = useToast();
    const { data, loading, error, reload, setData } = useApi(() => adminGet('/banners'), []);
    const [editing, setEditing] = useState(null);
    const [deleting, setDeleting] = useState(null);
    const banners = data?.data || [];

    const move = async (index, dir) => {
        const next = [...banners];
        const [item] = next.splice(index, 1);
        next.splice(index + dir, 0, item);
        setData((d) => ({ ...d, data: next }));
        try {
            await adminPut('/banners/reorder', { ids: next.map((b) => b._id) });
        } catch (e) {
            toast.error(errorMessage(e));
            reload({ silent: true });
        }
    };

    const toggle = async (b) => {
        setData((d) => ({ ...d, data: d.data.map((x) => (x._id === b._id ? { ...x, active: !b.active } : x)) }));
        try {
            await adminPut(`/banners/${b._id}`, { active: !b.active });
        } catch (e) {
            toast.error(errorMessage(e));
            reload({ silent: true });
        }
    };

    const remove = async () => {
        try {
            await adminDelete(`/banners/${deleting._id}`);
            toast.success('Banner deleted');
            setDeleting(null);
            reload({ silent: true });
        } catch (e) {
            toast.error(errorMessage(e));
        }
    };

    if (error) return <ErrorState message={error} onRetry={reload} />;

    return (
        <Card
            title="Homepage banners"
            description="The hero slideshow on the home page, shown in this order. With no active banners, the built-in slides are used."
            actions={<Button icon={Plus} size="sm" onClick={() => setEditing({ ...BLANK_BANNER })}>Add banner</Button>}
            padded={false}
        >
            {loading ? (
                <div className="space-y-3 p-5">{[0, 1].map((i) => <Skeleton key={i} className="h-20 w-full" />)}</div>
            ) : banners.length === 0 ? (
                <EmptyState icon={Megaphone} title="No banners yet" description="Add a banner to promote a collection or sale on the home page." action={<Button icon={Plus} onClick={() => setEditing({ ...BLANK_BANNER })}>Add banner</Button>} />
            ) : (
                <ul className="divide-y divide-gray-100">
                    {banners.map((b, i) => (
                        <li key={b._id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
                            <div className="flex flex-row gap-1 sm:flex-col">
                                <IconButton icon={ArrowUp} label="Move up" disabled={i === 0} onClick={() => move(i, -1)} className="disabled:opacity-30" />
                                <IconButton icon={ArrowDown} label="Move down" disabled={i === banners.length - 1} onClick={() => move(i, 1)} className="disabled:opacity-30" />
                            </div>
                            <img src={b.image} alt="" className="h-20 w-full rounded-lg bg-gray-100 object-cover sm:w-36" />
                            <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                    <p className="truncate font-semibold text-gray-900">{b.title.replace(/\n/g, ' ')}</p>
                                    {!b.active && <Badge>Hidden</Badge>}
                                    {b.endsAt && new Date(b.endsAt) < new Date() && <Badge tone="amber">Ended</Badge>}
                                    {b.startsAt && new Date(b.startsAt) > new Date() && <Badge tone="blue">Starts {formatDate(b.startsAt)}</Badge>}
                                </div>
                                <p className="truncate text-sm text-gray-500">{b.subtitle}</p>
                                <p className="text-xs text-gray-400">{b.ctaText} → {b.ctaLink}</p>
                            </div>
                            <div className="flex items-center gap-1">
                                <Toggle checked={b.active} onChange={() => toggle(b)} />
                                <IconButton icon={Pencil} label="Edit banner" onClick={() => setEditing({ ...BLANK_BANNER, ...b, startsAt: toDateInput(b.startsAt), endsAt: toDateInput(b.endsAt) })} />
                                <IconButton icon={Trash2} label="Delete banner" className="hover:text-red-600" onClick={() => setDeleting(b)} />
                            </div>
                        </li>
                    ))}
                </ul>
            )}
            {editing && <BannerForm initial={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload({ silent: true }); }} />}
            <ConfirmDialog open={!!deleting} title="Delete banner?" message="It will be removed from the homepage." confirmLabel="Delete" onConfirm={remove} onCancel={() => setDeleting(null)} />
        </Card>
    );
};

// ---- Featured & new arrivals -----------------------------------------------------------------

const ProductPicker = ({ flag, title, onClose, onAdded }) => {
    const toast = useToast();
    const [search, setSearch] = useState('');
    const debounced = useDebounced(search);
    const { data, loading } = useApi(() => adminGet('/products', { search: debounced, [flag]: 'false', limit: 8 }), [debounced]);

    const add = async (p) => {
        try {
            await adminPut(`/products/${p._id}`, { [flag]: true });
            toast.success(`${p.name} added`);
            onAdded();
        } catch (e) {
            toast.error(errorMessage(e));
        }
    };

    return (
        <Modal open onClose={onClose} title={title} size="md">
            <SearchInput value={search} onChange={setSearch} placeholder="Search products" />
            <ul className="mt-3 divide-y divide-gray-100">
                {loading && !data ? [0, 1, 2].map((i) => <li key={i} className="py-2"><Skeleton className="h-10 w-full" /></li>) : null}
                {data?.data.map((p) => (
                    <li key={p._id} className="flex items-center gap-3 py-2">
                        <Thumb src={p.image} />
                        <span className="min-w-0 flex-1 truncate text-sm font-medium text-gray-900">{p.name}</span>
                        <Button size="sm" variant="secondary" icon={Plus} onClick={() => add(p)}>Add</Button>
                    </li>
                ))}
                {data?.data.length === 0 && <li className="py-6 text-center text-sm text-gray-500">No matching products</li>}
            </ul>
        </Modal>
    );
};

const FlagList = ({ flag, title, description, icon }) => {
    const toast = useToast();
    const [picking, setPicking] = useState(false);
    const { data, loading, reload, setData } = useApi(() => adminGet('/products', { [flag]: 'true', limit: 50, sort: 'name' }), []);

    const removeFlag = async (p) => {
        setData((d) => ({ ...d, data: d.data.filter((x) => x._id !== p._id), total: d.total - 1 }));
        try {
            await adminPut(`/products/${p._id}`, { [flag]: false });
        } catch (e) {
            toast.error(errorMessage(e));
            reload({ silent: true });
        }
    };

    return (
        <Card title={`${title}${data ? ` (${data.total})` : ''}`} description={description} padded={false} actions={<Button size="sm" variant="secondary" icon={Plus} onClick={() => setPicking(true)}>Add</Button>}>
            {loading && !data ? (
                <div className="space-y-2 p-5">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
            ) : data.data.length === 0 ? (
                <EmptyState icon={icon} title={`No ${title.toLowerCase()} yet`} />
            ) : (
                <ul className="max-h-[420px] divide-y divide-gray-100 overflow-y-auto">
                    {data.data.map((p) => (
                        <li key={p._id} className="flex items-center gap-3 px-5 py-2.5">
                            <Thumb src={p.image} />
                            <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-medium text-gray-900">{p.name}</p>
                                <p className="text-xs text-gray-500">{p.category}</p>
                            </div>
                            <IconButton icon={X} label={`Remove ${p.name}`} onClick={() => removeFlag(p)} />
                        </li>
                    ))}
                </ul>
            )}
            {picking && <ProductPicker flag={flag} title={`Add to ${title.toLowerCase()}`} onClose={() => setPicking(false)} onAdded={() => reload({ silent: true })} />}
        </Card>
    );
};

// ---- Newsletter -----------------------------------------------------------------------------

const NewsletterTab = () => {
    const toast = useToast();
    const [search, setSearch] = useState('');
    const debounced = useDebounced(search);
    const [page, setPage] = useState(1);
    const { data, loading, error, reload } = useApi(() => adminGet('/subscribers', { search: debounced, page }), [debounced, page]);

    const exportCsv = async () => {
        try {
            const all = await adminGet('/subscribers', { limit: 5000 });
            downloadCsv('subscribers.csv', [
                { header: 'Email', value: (s) => s.email },
                { header: 'Source', value: (s) => s.source },
                { header: 'Subscribed', value: (s) => new Date(s.createdAt).toISOString() },
            ], all.data);
        } catch (e) {
            toast.error(errorMessage(e));
        }
    };

    const remove = async (s) => {
        try {
            await adminDelete(`/subscribers/${s._id}`);
            toast.success(`${s.email} removed`);
            reload({ silent: true });
        } catch (e) {
            toast.error(errorMessage(e));
        }
    };

    if (error && !data) return <ErrorState message={error} onRetry={reload} />;

    return (
        <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <StatCard label="Subscribers" loading={!data} value={formatNumber(data?.total)} />
                <StatCard label="Joined in last 30 days" loading={!data} value={formatNumber(data?.last30)} />
            </div>
            <Card
                title="Newsletter subscribers"
                description="People who signed up in the storefront footer. Export the list to use it in your email tool."
                padded={false}
                actions={<Button size="sm" variant="secondary" icon={Download} onClick={exportCsv} disabled={!data?.total}>Export CSV</Button>}
            >
                <div className="border-b border-gray-100 p-4">
                    <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search email" className="sm:w-72" />
                </div>
                <DataTable
                    rows={data?.data}
                    loading={loading && !data}
                    columns={[
                        { key: 'email', header: 'Email', render: (s) => <span className="font-medium text-gray-900">{s.email}</span> },
                        { key: 'source', header: 'Source', render: (s) => <Badge>{s.source}</Badge> },
                        { key: 'createdAt', header: 'Subscribed', render: (s) => formatDate(s.createdAt) },
                        { key: 'actions', header: <span className="sr-only">Actions</span>, className: 'text-right', render: (s) => <IconButton icon={Trash2} label={`Remove ${s.email}`} className="hover:text-red-600" onClick={() => remove(s)} /> },
                    ]}
                    empty={<EmptyState icon={Mail} title="No subscribers yet" description="Signups from the storefront footer appear here." />}
                />
                {data && <Pagination page={data.page} totalPages={data.totalPages} total={data.total} label="subscribers" onPage={setPage} />}
            </Card>
        </div>
    );
};

// ---- Announcement bar -----------------------------------------------------------------------

const AnnouncementTab = () => {
    const toast = useToast();
    const { data, loading, error, reload } = useApi(() => adminGet('/settings'), []);
    const [form, setForm] = useState({ enabled: false, text: '', link: '' });
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (data?.data.announcement) setForm(data.data.announcement);
    }, [data]);

    const save = async () => {
        setSaving(true);
        try {
            await adminPut('/settings', { announcement: form });
            toast.success(form.enabled ? 'Announcement is live' : 'Announcement saved (hidden)');
        } catch (e) {
            toast.error(errorMessage(e));
        } finally {
            setSaving(false);
        }
    };

    if (error) return <ErrorState message={error} onRetry={reload} />;
    if (loading) return <Skeleton className="h-64 w-full" />;

    return (
        <Card title="Announcement bar" description="A slim message across the top of every storefront page.">
            <div className="space-y-4">
                <div className="overflow-hidden rounded-lg border border-gray-200">
                    <div className="bg-black px-4 py-2 text-center text-xs font-medium text-white">{form.text || 'Free shipping on orders over $50'}</div>
                    <div className="h-10 bg-gray-50" />
                </div>
                <Toggle label="Show announcement" checked={form.enabled} onChange={(v) => setForm((f) => ({ ...f, enabled: v }))} />
                <Input label="Message" value={form.text} maxLength={160} onChange={(e) => setForm((f) => ({ ...f, text: e.target.value }))} hint={`${form.text.length}/160`} />
                <Input label="Link (optional)" value={form.link} onChange={(e) => setForm((f) => ({ ...f, link: e.target.value }))} placeholder="/shop" />
                <div className="flex justify-end">
                    <Button loading={saving} disabled={form.enabled && !form.text.trim()} onClick={save}>Save</Button>
                </div>
            </div>
        </Card>
    );
};

// ---- Page -----------------------------------------------------------------------------------

const Marketing = () => {
    const [tab, setTab] = useState('banners');
    return (
        <>
            <PageHeader title="Marketing" description="What shoppers see first, and who hears from you." />
            <Tabs
                value={tab}
                onChange={setTab}
                tabs={[
                    { value: 'banners', label: 'Homepage banners' },
                    { value: 'merch', label: 'Featured & new' },
                    { value: 'newsletter', label: 'Newsletter' },
                    { value: 'announcement', label: 'Announcement bar' },
                ]}
            />
            {tab === 'banners' && <BannersTab />}
            {tab === 'merch' && (
                <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                    <FlagList flag="featured" title="Featured products" description="Highlighted with a Featured badge across the shop" icon={Star} />
                    <FlagList flag="isNewArrival" title="New arrivals" description="Tagged as new in the shop" icon={Sparkles} />
                </div>
            )}
            {tab === 'newsletter' && <NewsletterTab />}
            {tab === 'announcement' && <AnnouncementTab />}
        </>
    );
};

export default Marketing;
