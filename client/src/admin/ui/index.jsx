import { useEffect, useId, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownRight, ArrowUpRight, ChevronLeft, ChevronRight, Inbox, Loader2, Search, X } from 'lucide-react';
import { titleCase } from '../lib/format';

export { ToastProvider, useToast } from './Toast';

const cx = (...classes) => classes.filter(Boolean).join(' ');

// ---- layout -------------------------------------------------------------------------------

export const PageHeader = ({ title, description, actions, back }) => (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
            {back && (
                <Link to={back.to} className="mb-2 inline-flex items-center gap-1 text-sm font-medium text-gray-500 hover:text-gray-900">
                    <ChevronLeft size={16} />
                    {back.label}
                </Link>
            )}
            <h1 className="text-2xl font-bold tracking-tight text-gray-900">{title}</h1>
            {description && <p className="mt-1 text-sm text-gray-500">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
);

export const Card = ({ title, description, actions, children, className, bodyClassName, padded = true }) => (
    <section className={cx('rounded-2xl border border-gray-200 bg-white', className)}>
        {(title || actions) && (
            <div className="flex items-start justify-between gap-3 border-b border-gray-100 px-5 py-4">
                <div className="min-w-0">
                    {title && <h2 className="text-base font-semibold text-gray-900">{title}</h2>}
                    {description && <p className="mt-0.5 text-xs text-gray-500">{description}</p>}
                </div>
                {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
            </div>
        )}
        <div className={cx(padded && 'p-5', bodyClassName)}>{children}</div>
    </section>
);

// ---- buttons ------------------------------------------------------------------------------

const BUTTON_VARIANTS = {
    primary: 'bg-black text-white hover:bg-neutral-800 disabled:bg-neutral-400',
    secondary: 'border border-gray-300 bg-white text-gray-800 hover:bg-gray-50 disabled:text-gray-400',
    ghost: 'text-gray-700 hover:bg-gray-100 disabled:text-gray-400',
    danger: 'bg-red-600 text-white hover:bg-red-700 disabled:bg-red-300',
    'danger-ghost': 'text-red-600 hover:bg-red-50 disabled:text-red-300',
};

export const Button = ({ variant = 'primary', size = 'md', loading, icon: Icon, children, className, to, disabled, ...props }) => {
    const classes = cx(
        'inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition disabled:cursor-not-allowed cursor-pointer whitespace-nowrap',
        size === 'sm' ? 'px-2.5 py-1.5 text-xs' : 'px-3.5 py-2 text-sm',
        BUTTON_VARIANTS[variant],
        className,
    );
    const content = (
        <>
            {loading ? <Loader2 size={size === 'sm' ? 14 : 16} className="animate-spin" /> : Icon && <Icon size={size === 'sm' ? 14 : 16} />}
            {children}
        </>
    );
    if (to) {
        return (
            <Link to={to} className={classes}>
                {content}
            </Link>
        );
    }
    return (
        <button type="button" className={classes} {...props} disabled={loading || disabled}>
            {content}
        </button>
    );
};

export const IconButton = ({ icon: Icon, label, className, ...props }) => (
    <button
        type="button"
        aria-label={label}
        title={label}
        className={cx('inline-flex h-8 w-8 items-center justify-center rounded-lg text-gray-500 transition hover:bg-gray-100 hover:text-gray-900 cursor-pointer', className)}
        {...props}
    >
        <Icon size={16} />
    </button>
);

// ---- stats --------------------------------------------------------------------------------

export const Delta = ({ change, invert = false }) => {
    if (change === null) return <span className="text-xs font-medium text-gray-500">New</span>;
    if (change === undefined) return null;
    const up = change > 0;
    const good = invert ? !up : up;
    if (change === 0) return <span className="text-xs font-medium text-gray-500">No change</span>;
    return (
        <span className={cx('inline-flex items-center gap-0.5 text-xs font-semibold', good ? 'text-emerald-600' : 'text-red-600')}>
            {up ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
            {Math.abs(change)}%
        </span>
    );
};

export const StatCard = ({ label, value, change, hint, icon: Icon, loading }) => (
    <div className="rounded-2xl border border-gray-200 bg-white p-5">
        <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-gray-500">{label}</span>
            {Icon && (
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gray-100 text-gray-700">
                    <Icon size={16} />
                </span>
            )}
        </div>
        {loading ? (
            <Skeleton className="mt-3 h-8 w-28" />
        ) : (
            <p className="mt-2 text-2xl font-bold tracking-tight text-gray-900 tabular-nums">{value}</p>
        )}
        <div className="mt-1 flex items-center gap-2">
            {!loading && <Delta change={change} />}
            {hint && <span className="text-xs text-gray-500">{hint}</span>}
        </div>
    </div>
);

// ---- badges -------------------------------------------------------------------------------

const BADGE_TONES = {
    gray: 'bg-gray-100 text-gray-700',
    green: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
    amber: 'bg-amber-50 text-amber-800 ring-amber-600/20',
    red: 'bg-red-50 text-red-700 ring-red-600/20',
    blue: 'bg-blue-50 text-blue-700 ring-blue-600/20',
    violet: 'bg-violet-50 text-violet-700 ring-violet-600/20',
    black: 'bg-black text-white',
};

export const Badge = ({ tone = 'gray', children, className }) => (
    <span className={cx('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ring-transparent whitespace-nowrap', BADGE_TONES[tone], className)}>
        {children}
    </span>
);

const STATUS_TONES = {
    pending: 'amber',
    processing: 'blue',
    shipped: 'violet',
    delivered: 'green',
    cancelled: 'gray',
    refunded: 'red',
    paid: 'green',
    active: 'green',
    scheduled: 'blue',
    expired: 'gray',
    used_up: 'amber',
    disabled: 'gray',
    vip: 'black',
    repeat: 'blue',
    new: 'gray',
};

export const StatusBadge = ({ status, label }) => <Badge tone={STATUS_TONES[status] || 'gray'}>{label || titleCase(status)}</Badge>;

export const StockBadge = ({ stock }) => {
    if (stock <= 0) return <Badge tone="red">Out of stock</Badge>;
    if (stock <= 5) return <Badge tone="amber">Low · {stock}</Badge>;
    return <Badge tone="green">{stock} in stock</Badge>;
};

// ---- feedback -----------------------------------------------------------------------------

export const Skeleton = ({ className }) => <div className={cx('animate-pulse rounded-md bg-gray-200/70', className)} />;

export const EmptyState = ({ icon: Icon = Inbox, title, description, action }) => (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-gray-100 text-gray-500">
            <Icon size={22} />
        </span>
        <p className="mt-4 text-sm font-semibold text-gray-900">{title}</p>
        {description && <p className="mt-1 max-w-sm text-sm text-gray-500">{description}</p>}
        {action && <div className="mt-5">{action}</div>}
    </div>
);

export const ErrorState = ({ message, onRetry }) => (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-red-200 bg-red-50 px-6 py-10 text-center">
        <p className="text-sm font-medium text-red-800">{message}</p>
        {onRetry && (
            <Button variant="secondary" size="sm" onClick={() => onRetry()}>
                Try again
            </Button>
        )}
    </div>
);

// ---- overlays -----------------------------------------------------------------------------

export const Modal = ({ open, onClose, title, description, children, footer, size = 'md' }) => {
    const panel = useRef(null);
    const titleId = useId();

    useEffect(() => {
        if (!open) return undefined;
        const onKey = (e) => e.key === 'Escape' && onClose?.();
        document.addEventListener('keydown', onKey);
        const previous = document.activeElement;
        panel.current?.focus();
        document.body.style.overflow = 'hidden';
        return () => {
            document.removeEventListener('keydown', onKey);
            document.body.style.overflow = '';
            previous?.focus?.();
        };
    }, [open, onClose]);

    if (!open) return null;
    const widths = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl' };

    return (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
            <div
                ref={panel}
                tabIndex={-1}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                className={cx('flex max-h-[92vh] w-full flex-col rounded-t-2xl bg-white shadow-xl outline-none sm:rounded-2xl', widths[size])}
            >
                <div className="flex items-start justify-between gap-4 border-b border-gray-100 px-5 py-4">
                    <div>
                        <h2 id={titleId} className="text-lg font-semibold text-gray-900">
                            {title}
                        </h2>
                        {description && <p className="mt-0.5 text-sm text-gray-500">{description}</p>}
                    </div>
                    <IconButton icon={X} label="Close" onClick={onClose} />
                </div>
                <div className="overflow-y-auto px-5 py-4">{children}</div>
                {footer && <div className="flex justify-end gap-2 border-t border-gray-100 px-5 py-3">{footer}</div>}
            </div>
        </div>
    );
};

export const ConfirmDialog = ({ open, title, message, confirmLabel = 'Confirm', tone = 'danger', loading, onConfirm, onCancel }) => (
    <Modal
        open={open}
        onClose={onCancel}
        title={title}
        size="sm"
        footer={
            <>
                <Button variant="secondary" onClick={onCancel}>
                    Cancel
                </Button>
                <Button variant={tone === 'danger' ? 'danger' : 'primary'} loading={loading} onClick={onConfirm}>
                    {confirmLabel}
                </Button>
            </>
        }
    >
        <p className="text-sm text-gray-600">{message}</p>
    </Modal>
);

// ---- form controls ------------------------------------------------------------------------

const inputClasses =
    'w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-black focus:outline-none focus:ring-1 focus:ring-black disabled:bg-gray-50 disabled:text-gray-500';

export const Field = ({ label, hint, error, children, htmlFor, className }) => (
    <div className={cx('flex flex-col gap-1.5', className)}>
        {label && (
            <label htmlFor={htmlFor} className="text-sm font-medium text-gray-700">
                {label}
            </label>
        )}
        {children}
        {error ? <p className="text-xs text-red-600">{error}</p> : hint && <p className="text-xs text-gray-500">{hint}</p>}
    </div>
);

export const Input = ({ label, hint, error, className, prefix, ...props }) => {
    const id = useId();
    return (
        <Field label={label} hint={hint} error={error} htmlFor={id} className={className}>
            <div className="relative">
                {prefix && <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-500">{prefix}</span>}
                <input id={id} className={cx(inputClasses, prefix && 'pl-7')} {...props} />
            </div>
        </Field>
    );
};

export const Textarea = ({ label, hint, error, className, ...props }) => {
    const id = useId();
    return (
        <Field label={label} hint={hint} error={error} htmlFor={id} className={className}>
            <textarea id={id} rows={4} className={inputClasses} {...props} />
        </Field>
    );
};

export const Select = ({ label, hint, options, className, selectClassName, ...props }) => {
    const id = useId();
    const control = (
        <select id={id} className={cx(inputClasses, 'cursor-pointer pr-8', selectClassName)} {...props}>
            {options.map((o) => (
                <option key={o.value} value={o.value}>
                    {o.label}
                </option>
            ))}
        </select>
    );
    if (!label) return <div className={className}>{control}</div>;
    return (
        <Field label={label} hint={hint} htmlFor={id} className={className}>
            {control}
        </Field>
    );
};

export const Toggle = ({ checked, onChange, label, description, disabled }) => (
    <label className={cx('flex items-start justify-between gap-4', disabled ? 'opacity-60' : 'cursor-pointer')}>
        {(label || description) && (
            <span>
                {label && <span className="block text-sm font-medium text-gray-900">{label}</span>}
                {description && <span className="block text-xs text-gray-500">{description}</span>}
            </span>
        )}
        <span className="relative inline-flex shrink-0">
            <input type="checkbox" className="peer sr-only" checked={!!checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
            <span className="h-5 w-9 rounded-full bg-gray-300 transition peer-checked:bg-black peer-focus-visible:ring-2 peer-focus-visible:ring-black peer-focus-visible:ring-offset-2" />
            <span className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition peer-checked:translate-x-4" />
        </span>
    </label>
);

export const SearchInput = ({ value, onChange, placeholder = 'Search…', className }) => (
    <div className={cx('relative', className)}>
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        <input
            type="search"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            aria-label={placeholder}
            className={cx(inputClasses, 'pl-9')}
        />
    </div>
);

/** Free-text list editor: type and press Enter (or comma) to add a chip. */
export const TagInput = ({ label, hint, value = [], onChange, placeholder = 'Type and press Enter' }) => {
    const id = useId();
    const add = (raw) => {
        const parts = raw.split(',').map((s) => s.trim()).filter(Boolean);
        const next = [...value];
        for (const part of parts) if (!next.includes(part)) next.push(part);
        onChange(next);
    };
    return (
        <Field label={label} hint={hint} htmlFor={id}>
            <div className="flex min-h-[42px] flex-wrap items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-2 py-1.5 focus-within:border-black focus-within:ring-1 focus-within:ring-black">
                {value.map((tag) => (
                    <span key={tag} className="inline-flex items-center gap-1 rounded-md bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-800">
                        {tag}
                        <button type="button" onClick={() => onChange(value.filter((t) => t !== tag))} aria-label={`Remove ${tag}`} className="text-gray-500 hover:text-gray-900">
                            <X size={12} />
                        </button>
                    </span>
                ))}
                <input
                    id={id}
                    placeholder={value.length ? '' : placeholder}
                    className="min-w-[120px] flex-1 border-0 bg-transparent px-1 py-0.5 text-sm outline-none"
                    onKeyDown={(e) => {
                        if ((e.key === 'Enter' || e.key === ',') && e.currentTarget.value.trim()) {
                            e.preventDefault();
                            add(e.currentTarget.value);
                            e.currentTarget.value = '';
                        } else if (e.key === 'Backspace' && !e.currentTarget.value && value.length) {
                            onChange(value.slice(0, -1));
                        }
                    }}
                    onBlur={(e) => {
                        if (e.currentTarget.value.trim()) {
                            add(e.currentTarget.value);
                            e.currentTarget.value = '';
                        }
                    }}
                />
            </div>
        </Field>
    );
};

export const Tabs = ({ tabs, value, onChange }) => (
    <div className="-mx-1 mb-5 flex gap-1 overflow-x-auto border-b border-gray-200 px-1" role="tablist">
        {tabs.map((tab) => (
            <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={value === tab.value}
                onClick={() => onChange(tab.value)}
                className={cx(
                    '-mb-px flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium transition cursor-pointer',
                    value === tab.value ? 'border-black text-gray-900' : 'border-transparent text-gray-500 hover:text-gray-800',
                )}
            >
                {tab.label}
                {tab.count !== undefined && (
                    <span className={cx('rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums', value === tab.value ? 'bg-black text-white' : 'bg-gray-100 text-gray-600')}>
                        {tab.count}
                    </span>
                )}
            </button>
        ))}
    </div>
);

// ---- tables -------------------------------------------------------------------------------

/**
 * columns: [{ key, header, render?: (row) => node, className?, headerClassName? }]
 * selection (optional): { selected: Set, onChange: (Set) => void }
 */
export const DataTable = ({ columns, rows, rowKey = (r) => r._id, loading, empty, onRowClick, selection, skeletonRows = 6 }) => {
    const allSelected = selection && rows?.length > 0 && rows.every((r) => selection.selected.has(rowKey(r)));
    const toggleAll = () => {
        const next = new Set(selection.selected);
        rows.forEach((r) => (allSelected ? next.delete(rowKey(r)) : next.add(rowKey(r))));
        selection.onChange(next);
    };
    const toggleOne = (key) => {
        const next = new Set(selection.selected);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        selection.onChange(next);
    };

    return (
        <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
                <thead>
                    <tr className="border-b border-gray-200 bg-gray-50/80 text-xs font-semibold uppercase tracking-wide text-gray-500">
                        {selection && (
                            <th className="w-10 px-4 py-3">
                                <input type="checkbox" className="h-4 w-4 cursor-pointer accent-black" checked={!!allSelected} onChange={toggleAll} aria-label="Select all rows" />
                            </th>
                        )}
                        {columns.map((col) => (
                            <th key={col.key} className={cx('px-4 py-3 font-semibold', col.headerClassName)}>
                                {col.header}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                    {loading &&
                        Array.from({ length: skeletonRows }).map((_, i) => (
                            <tr key={`s${i}`}>
                                {selection && <td className="px-4 py-4" />}
                                {columns.map((col) => (
                                    <td key={col.key} className="px-4 py-4">
                                        <Skeleton className="h-4 w-full max-w-[140px]" />
                                    </td>
                                ))}
                            </tr>
                        ))}
                    {!loading &&
                        rows?.map((row) => {
                            const key = rowKey(row);
                            return (
                                <tr
                                    key={key}
                                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                                    className={cx('transition', onRowClick && 'cursor-pointer hover:bg-gray-50', selection?.selected.has(key) && 'bg-gray-50')}
                                >
                                    {selection && (
                                        <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                                            <input type="checkbox" className="h-4 w-4 cursor-pointer accent-black" checked={selection.selected.has(key)} onChange={() => toggleOne(key)} aria-label="Select row" />
                                        </td>
                                    )}
                                    {columns.map((col) => (
                                        <td key={col.key} className={cx('px-4 py-3 align-middle text-gray-700', col.className)}>
                                            {col.render ? col.render(row) : row[col.key]}
                                        </td>
                                    ))}
                                </tr>
                            );
                        })}
                </tbody>
            </table>
            {!loading && rows?.length === 0 && (empty || <EmptyState title="Nothing here yet" />)}
        </div>
    );
};

export const Pagination = ({ page, totalPages, total, onPage, label = 'results' }) => {
    if (!total) return null;
    return (
        <div className="flex items-center justify-between gap-3 border-t border-gray-100 px-4 py-3 text-sm text-gray-600">
            <span>
                {total} {label}
            </span>
            <div className="flex items-center gap-2">
                <span className="tabular-nums">
                    Page {page} of {totalPages}
                </span>
                <IconButton icon={ChevronLeft} label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)} className="disabled:opacity-40" />
                <IconButton icon={ChevronRight} label="Next page" disabled={page >= totalPages} onClick={() => onPage(page + 1)} className="disabled:opacity-40" />
            </div>
        </div>
    );
};

export const Thumb = ({ src, alt, className }) => (
    <img src={src} alt={alt || ''} loading="lazy" className={cx('h-10 w-10 shrink-0 rounded-lg bg-gray-100 object-cover', className)} />
);
