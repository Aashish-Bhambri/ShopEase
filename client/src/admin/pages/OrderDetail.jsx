import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, Circle, Printer, RotateCcw, Truck, XCircle } from 'lucide-react';
import { adminGet, adminPatch, errorMessage } from '../lib/adminApi';
import { useApi } from '../lib/useApi';
import { formatDateTime, formatMoney, titleCase } from '../lib/format';
import { Button, Card, ErrorState, Modal, PageHeader, Skeleton, StatusBadge, Textarea, Thumb, Toggle, useToast } from '../ui';

const ACTION_COPY = {
    processing: { label: 'Mark as processing', icon: CheckCircle2, variant: 'primary', help: 'Confirm the order and start preparing it.' },
    shipped: { label: 'Mark as shipped', icon: Truck, variant: 'primary', help: 'The parcel has left the warehouse.' },
    delivered: { label: 'Mark as delivered', icon: CheckCircle2, variant: 'primary', help: 'The customer has received the order. Cash-on-delivery orders become paid.' },
    cancelled: { label: 'Cancel order', icon: XCircle, variant: 'danger-ghost', help: 'Cancels the order. Paid orders are marked refunded.' },
    refunded: { label: 'Refund order', icon: RotateCcw, variant: 'danger-ghost', help: 'Marks the payment refunded.' },
};

const PAYMENT_LABEL = { card: 'Credit card', applepay: 'Apple Pay / digital wallet', cod: 'Cash on delivery' };

const OrderDetail = () => {
    const { id } = useParams();
    const toast = useToast();
    const { data, loading, error, reload, setData } = useApi(() => adminGet(`/orders/${id}`), [id]);
    const [pending, setPending] = useState(null); // status being confirmed
    const [note, setNote] = useState('');
    const [restock, setRestock] = useState(true);
    const [saving, setSaving] = useState(false);
    const [notes, setNotes] = useState('');

    const order = data?.data;
    useEffect(() => setNotes(order?.notes || ''), [order?.notes]);

    const changeStatus = async () => {
        setSaving(true);
        try {
            const res = await adminPatch(`/orders/${id}/status`, { status: pending, note, restock });
            setData({ data: res.data, allowedTransitions: res.allowedTransitions });
            toast.success(res.message);
            setPending(null);
            setNote('');
        } catch (e) {
            toast.error(errorMessage(e));
        } finally {
            setSaving(false);
        }
    };

    const saveNotes = async () => {
        try {
            await adminPatch(`/orders/${id}/notes`, { notes });
            setData((d) => ({ ...d, data: { ...d.data, notes } }));
            toast.success('Note saved');
        } catch (e) {
            toast.error(errorMessage(e));
        }
    };

    if (error) return <ErrorState message={error} onRetry={reload} />;
    if (loading || !order) {
        return (
            <div className="space-y-4">
                <Skeleton className="h-8 w-56" />
                <div className="grid gap-6 xl:grid-cols-3">
                    <Skeleton className="h-80 xl:col-span-2" />
                    <Skeleton className="h-80" />
                </div>
            </div>
        );
    }

    const transitions = data.allowedTransitions || [];
    const closing = pending === 'cancelled' || pending === 'refunded';

    return (
        <>
            <PageHeader
                back={{ to: '/admin/orders', label: 'Orders' }}
                title={
                    <span className="flex flex-wrap items-center gap-3">
                        {order.orderNumber}
                        <StatusBadge status={order.status} />
                    </span>
                }
                description={`Placed ${formatDateTime(order.createdAt)}`}
                actions={
                    <>
                        <Button variant="secondary" icon={Printer} onClick={() => window.print()} className="print:hidden">
                            Print invoice
                        </Button>
                        {transitions.map((t) => {
                            const copy = ACTION_COPY[t];
                            return (
                                <Button key={t} variant={copy.variant} icon={copy.icon} onClick={() => { setPending(t); setRestock(true); }} className="print:hidden">
                                    {copy.label}
                                </Button>
                            );
                        })}
                    </>
                }
            />

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
                <div className="space-y-6 xl:col-span-2">
                    <Card title={`Items (${order.items.reduce((s, i) => s + i.quantity, 0)})`} padded={false}>
                        <ul className="divide-y divide-gray-100">
                            {order.items.map((item) => (
                                <li key={`${item.product}-${item.name}`} className="flex items-center gap-4 px-5 py-3">
                                    <Thumb src={item.image} className="h-12 w-12" />
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-sm font-medium text-gray-900">{item.name}</p>
                                        <p className="text-xs text-gray-500">
                                            {formatMoney(item.price, order.currency)} × {item.quantity}
                                            {item.category && ` · ${item.category}`}
                                        </p>
                                    </div>
                                    <span className="text-sm font-semibold tabular-nums text-gray-900">{formatMoney(item.lineTotal, order.currency)}</span>
                                </li>
                            ))}
                        </ul>
                        <dl className="space-y-1.5 border-t border-gray-100 px-5 py-4 text-sm">
                            <div className="flex justify-between text-gray-600"><dt>Subtotal</dt><dd className="tabular-nums">{formatMoney(order.subtotal, order.currency)}</dd></div>
                            {order.discount > 0 && (
                                <div className="flex justify-between text-emerald-700"><dt>Discount{order.couponCode && ` (${order.couponCode})`}</dt><dd className="tabular-nums">−{formatMoney(order.discount, order.currency)}</dd></div>
                            )}
                            <div className="flex justify-between text-gray-600"><dt>Shipping ({order.shippingMethod})</dt><dd className="tabular-nums">{order.shipping ? formatMoney(order.shipping, order.currency) : 'Free'}</dd></div>
                            <div className="flex justify-between text-gray-600"><dt>Tax</dt><dd className="tabular-nums">{formatMoney(order.tax, order.currency)}</dd></div>
                            <div className="flex justify-between border-t border-gray-100 pt-2 text-base font-bold text-gray-900"><dt>Total</dt><dd className="tabular-nums">{formatMoney(order.total, order.currency)}</dd></div>
                        </dl>
                    </Card>

                    <Card title="Timeline">
                        <ol className="relative space-y-5 border-l border-gray-200 pl-5">
                            {[...order.statusHistory].reverse().map((h, i) => (
                                <li key={`${h.status}-${h.at}`} className="relative">
                                    <span className="absolute -left-[27px] top-0.5 bg-white">
                                        {i === 0 ? <CheckCircle2 size={14} className="text-black" /> : <Circle size={14} className="text-gray-300" />}
                                    </span>
                                    <p className="text-sm font-medium text-gray-900">{titleCase(h.status)}</p>
                                    {h.note && <p className="text-sm text-gray-600">{h.note}</p>}
                                    <p className="text-xs text-gray-500">{formatDateTime(h.at)}</p>
                                </li>
                            ))}
                        </ol>
                    </Card>
                </div>

                <div className="space-y-6">
                    <Card title="Customer">
                        <Link to={`/admin/customers/${encodeURIComponent(order.customer.email)}`} className="font-medium text-gray-900 underline-offset-2 hover:underline">
                            {order.customer.firstName} {order.customer.lastName}
                        </Link>
                        <p className="mt-1 text-sm text-gray-600">{order.customer.email}</p>
                        {order.customer.phone && <p className="text-sm text-gray-600">{order.customer.phone}</p>}
                    </Card>

                    <Card title="Shipping address">
                        <address className="text-sm not-italic leading-6 text-gray-700">
                            {order.customer.firstName} {order.customer.lastName}
                            <br />
                            {order.shippingAddress.address}
                            <br />
                            {[order.shippingAddress.city, order.shippingAddress.state, order.shippingAddress.zip].filter(Boolean).join(', ')}
                            <br />
                            {order.shippingAddress.country}
                        </address>
                    </Card>

                    <Card title="Payment">
                        <div className="flex items-center justify-between text-sm">
                            <span className="text-gray-700">{PAYMENT_LABEL[order.paymentMethod]}</span>
                            <StatusBadge status={order.paymentStatus} />
                        </div>
                    </Card>

                    <Card title="Internal note" description="Only visible to admins" className="print:hidden">
                        <Textarea aria-label="Internal note" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Customer asked for gift wrap" />
                        <div className="mt-2 flex justify-end">
                            <Button size="sm" variant="secondary" disabled={notes === (order.notes || '')} onClick={saveNotes}>
                                Save note
                            </Button>
                        </div>
                    </Card>
                </div>
            </div>

            <Modal
                open={!!pending}
                onClose={() => setPending(null)}
                title={pending ? ACTION_COPY[pending].label : ''}
                description={pending ? ACTION_COPY[pending].help : ''}
                size="sm"
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setPending(null)}>Back</Button>
                        <Button variant={closing ? 'danger' : 'primary'} loading={saving} onClick={changeStatus}>
                            Confirm
                        </Button>
                    </>
                }
            >
                <div className="space-y-4">
                    <Textarea label="Note (optional)" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder={pending === 'shipped' ? 'e.g. Tracking number' : ''} />
                    {closing && !order.stockRestored && (
                        <Toggle label="Return items to stock" description="Adds the ordered quantities back to inventory" checked={restock} onChange={setRestock} />
                    )}
                </div>
            </Modal>
        </>
    );
};

export default OrderDetail;
