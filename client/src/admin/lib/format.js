// Formatting + CSV helpers shared across admin pages.

export const formatMoney = (value, currency = 'USD', options = {}) =>
    new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency,
        maximumFractionDigits: 2,
        ...options,
    }).format(Number(value) || 0);

export const formatCompactMoney = (value, currency = 'USD') =>
    formatMoney(value, currency, { notation: Math.abs(value) >= 10000 ? 'compact' : 'standard', maximumFractionDigits: Math.abs(value) >= 10000 ? 1 : 0 });

export const formatNumber = (value) => new Intl.NumberFormat('en-US').format(Number(value) || 0);

export const formatDate = (value, options = { month: 'short', day: 'numeric', year: 'numeric' }) =>
    value ? new Intl.DateTimeFormat('en-US', options).format(new Date(value)) : '—';

export const formatDateTime = (value) =>
    formatDate(value, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });

export const formatRelative = (value) => {
    if (!value) return '—';
    const diff = (Date.now() - new Date(value).getTime()) / 1000;
    if (diff < 60) return 'just now';
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    if (diff < 86400 * 7) return `${Math.floor(diff / 86400)}d ago`;
    return formatDate(value);
};

// Chart axis labels for "YYYY-MM-DD" or "YYYY-MM" bucket keys
export const formatBucket = (key, interval = 'day') => {
    if (!key) return '';
    if (interval === 'month' || key.length === 7) {
        return new Intl.DateTimeFormat('en-US', { month: 'short', year: '2-digit' }).format(new Date(`${key}-01T00:00:00`));
    }
    return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(new Date(`${key}T00:00:00`));
};

export const toDateInput = (value) => {
    if (!value) return '';
    const d = new Date(value);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export const browserTimezone = () => {
    try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    } catch {
        return 'UTC';
    }
};

export const titleCase = (value) =>
    String(value || '')
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());

const csvCell = (value) => {
    if (value === null || value === undefined) return '';
    const text = String(value);
    // Guard against spreadsheet formula injection, then quote if needed
    const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
    return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** columns: [{ header, value: (row) => any }] */
export const downloadCsv = (filename, columns, rows) => {
    const lines = [columns.map((c) => csvCell(c.header)).join(',')];
    for (const row of rows) lines.push(columns.map((c) => csvCell(c.value(row))).join(','));
    const blob = new Blob([`﻿${lines.join('\n')}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
};
