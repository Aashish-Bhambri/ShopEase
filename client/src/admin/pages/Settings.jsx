import { useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { adminGet, adminPost, adminPut, clearAdminSession, errorMessage } from '../lib/adminApi';
import { useApi } from '../lib/useApi';
import { formatDateTime, formatMoney } from '../lib/format';
import { Button, Card, ConfirmDialog, ErrorState, Input, PageHeader, Skeleton, Tabs, useToast } from '../ui';

const StoreTab = ({ settings, onSaved }) => {
    const toast = useToast();
    const [form, setForm] = useState(settings.store);
    const [saving, setSaving] = useState(false);
    const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

    const save = async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
            const res = await adminPut('/settings', { store: { ...form, currency: form.currency.trim().toUpperCase() } });
            onSaved(res.data);
            toast.success('Store details saved');
        } catch (err) {
            toast.error(errorMessage(err));
        } finally {
            setSaving(false);
        }
    };

    return (
        <form onSubmit={save}>
            <Card title="Store details" description="Shown on invoices and in customer emails.">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Input label="Store name" value={form.name} onChange={set('name')} required />
                    <Input label="Support email" type="email" value={form.email} onChange={set('email')} />
                    <Input label="Phone" value={form.phone} onChange={set('phone')} />
                    <Input label="Currency" value={form.currency} onChange={set('currency')} maxLength={3} hint="3-letter code, e.g. USD, EUR, INR" />
                    <Input label="Business address" value={form.address} onChange={set('address')} className="sm:col-span-2" />
                    <Input label="Logo URL" value={form.logoUrl} onChange={set('logoUrl')} className="sm:col-span-2" placeholder="https://…" />
                </div>
                <div className="mt-5 flex justify-end">
                    <Button type="submit" loading={saving}>Save</Button>
                </div>
            </Card>
        </form>
    );
};

const ShippingTab = ({ settings, onSaved }) => {
    const toast = useToast();
    const [shipping, setShipping] = useState(settings.shipping);
    const [taxRate, setTaxRate] = useState(settings.taxRate);
    const [saving, setSaving] = useState(false);
    const set = (k) => (e) => setShipping((s) => ({ ...s, [k]: e.target.value }));

    const save = async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
            const res = await adminPut('/settings', {
                shipping: {
                    standardRate: Number(shipping.standardRate) || 0,
                    expressRate: Number(shipping.expressRate) || 0,
                    freeShippingThreshold: Number(shipping.freeShippingThreshold) || 0,
                },
                taxRate: Number(taxRate) || 0,
            });
            onSaved(res.data);
            toast.success('Shipping and tax saved. Checkout uses the new rates right away.');
        } catch (err) {
            toast.error(errorMessage(err));
        } finally {
            setSaving(false);
        }
    };

    // Worked example so the effect of the numbers is obvious
    const sample = 60;
    const sampleShipping = Number(shipping.freeShippingThreshold) > 0 && sample >= Number(shipping.freeShippingThreshold) ? 0 : Number(shipping.standardRate) || 0;
    const sampleTax = (sample * (Number(taxRate) || 0)) / 100;

    return (
        <form onSubmit={save} className="space-y-6">
            <Card title="Shipping rates" description="Charged at checkout. Order totals are always calculated on the server.">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <Input label="Standard delivery" type="number" min="0" step="0.01" prefix="$" value={shipping.standardRate} onChange={set('standardRate')} hint="0 = free" />
                    <Input label="Express delivery" type="number" min="0" step="0.01" prefix="$" value={shipping.expressRate} onChange={set('expressRate')} />
                    <Input label="Free standard shipping over" type="number" min="0" step="0.01" prefix="$" value={shipping.freeShippingThreshold} onChange={set('freeShippingThreshold')} hint="0 = off" />
                </div>
            </Card>
            <Card title="Tax">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <Input label="Sales tax (%)" type="number" min="0" max="50" step="0.01" value={taxRate} onChange={(e) => setTaxRate(e.target.value)} hint="Applied after discounts, before shipping" />
                    <div className="rounded-xl bg-gray-50 p-4 text-sm text-gray-600 sm:col-span-2">
                        <p className="font-medium text-gray-900">Example: a {formatMoney(sample)} cart with standard delivery</p>
                        <p className="mt-1">
                            Shipping {sampleShipping ? formatMoney(sampleShipping) : 'free'} · tax {formatMoney(sampleTax)} · total{' '}
                            <span className="font-semibold text-gray-900">{formatMoney(sample + sampleShipping + sampleTax)}</span>
                        </p>
                    </div>
                </div>
            </Card>
            <div className="flex justify-end">
                <Button type="submit" loading={saving}>Save shipping & tax</Button>
            </div>
        </form>
    );
};

const AccountTab = () => {
    const toast = useToast();
    const navigate = useNavigate();
    const { admin } = useOutletContext() || {};
    const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });
    const [saving, setSaving] = useState(false);
    const [confirmLogoutAll, setConfirmLogoutAll] = useState(false);
    const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
    const mismatch = form.confirm && form.newPassword !== form.confirm;

    const changePassword = async (e) => {
        e.preventDefault();
        if (form.newPassword !== form.confirm) return;
        setSaving(true);
        try {
            const res = await adminPut('/account/password', { currentPassword: form.currentPassword, newPassword: form.newPassword });
            // The server signs out other sessions and gives this one fresh tokens
            localStorage.setItem('adminAccessToken', res.accessToken);
            localStorage.setItem('adminToken', res.accessToken);
            localStorage.setItem('adminRefreshToken', res.refreshToken);
            setForm({ currentPassword: '', newPassword: '', confirm: '' });
            toast.success(res.message);
        } catch (err) {
            toast.error(errorMessage(err));
        } finally {
            setSaving(false);
        }
    };

    const logoutAll = async () => {
        try {
            await adminPost('/account/logout-all');
            clearAdminSession();
            navigate('/admin/login');
        } catch (err) {
            toast.error(errorMessage(err));
        }
    };

    return (
        <div className="space-y-6">
            <form onSubmit={changePassword}>
                <Card title="Change password" description={`Signed in as ${admin?.email || 'admin'}`}>
                    <div className="grid max-w-md grid-cols-1 gap-4">
                        <Input label="Current password" type="password" autoComplete="current-password" value={form.currentPassword} onChange={set('currentPassword')} required />
                        <Input label="New password" type="password" autoComplete="new-password" minLength={8} value={form.newPassword} onChange={set('newPassword')} required hint="At least 8 characters" />
                        <Input label="Confirm new password" type="password" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} required error={mismatch ? "Passwords don't match" : undefined} />
                    </div>
                    <div className="mt-5">
                        <Button type="submit" loading={saving} disabled={!form.currentPassword || form.newPassword.length < 8 || mismatch}>Update password</Button>
                    </div>
                </Card>
            </form>
            <Card title="Sessions">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-sm text-gray-600">Sign out of the admin panel on every device, including this one.</p>
                    <Button variant="danger-ghost" icon={LogOut} onClick={() => setConfirmLogoutAll(true)}>Sign out everywhere</Button>
                </div>
            </Card>
            <ConfirmDialog
                open={confirmLogoutAll}
                title="Sign out everywhere?"
                message="Every admin session ends within 15 minutes, and this one ends now. You'll need to sign in again."
                confirmLabel="Sign out everywhere"
                onConfirm={logoutAll}
                onCancel={() => setConfirmLogoutAll(false)}
            />
        </div>
    );
};

const Settings = () => {
    const [tab, setTab] = useState('store');
    const { data, loading, error, reload, setData } = useApi(() => adminGet('/settings'), []);
    const settings = data?.data;
    // Remount a tab's form whenever saved settings change, so it shows the stored values
    const version = settings?.updatedAt || 'initial';

    const onSaved = (updated) => setData((d) => ({ ...d, data: updated }));

    return (
        <>
            <PageHeader title="Settings" description={settings?.updatedAt ? `Last changed ${formatDateTime(settings.updatedAt)}` : 'Store-wide configuration.'} />
            <Tabs value={tab} onChange={setTab} tabs={[{ value: 'store', label: 'Store' }, { value: 'shipping', label: 'Shipping & tax' }, { value: 'account', label: 'Account & security' }]} />
            {error ? (
                <ErrorState message={error} onRetry={reload} />
            ) : loading || !settings ? (
                <Skeleton className="h-72 w-full" />
            ) : (
                <div className="max-w-4xl">
                    {tab === 'store' && <StoreTab key={`s${version}`} settings={settings} onSaved={onSaved} />}
                    {tab === 'shipping' && <ShippingTab key={`h${version}`} settings={settings} onSaved={onSaved} />}
                    {tab === 'account' && <AccountTab />}
                </div>
            )}
        </>
    );
};

export default Settings;
