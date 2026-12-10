// Small helpers shared by controllers: async error forwarding, typed HTTP errors, paging.

export class HttpError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

export const asyncHandler = (fn) => (req, res, next) =>
    Promise.resolve(fn(req, res, next)).catch(next);

export const parsePagination = (query, defaultLimit = 20, maxLimit = 100) => {
    const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
    const limit = Math.min(maxLimit, Math.max(1, Number.parseInt(query.limit, 10) || defaultLimit));
    return { page, limit, skip: (page - 1) * limit };
};

export const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Resolve a reporting window. Accepts ?range=7d|30d|90d|12m or explicit ?from=&to= (ISO dates).
export const resolveDateRange = (query, fallbackDays = 30) => {
    const now = new Date();
    let to = query.to ? new Date(query.to) : now;
    let from;

    if (query.from) {
        from = new Date(query.from);
    } else {
        const match = /^(\d+)([dm])$/.exec(query.range || "");
        const days = match ? Number(match[1]) * (match[2] === "m" ? 30 : 1) : fallbackDays;
        from = new Date(to.getTime() - days * 86400000);
    }

    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) {
        throw new HttpError(400, "Invalid date range");
    }

    // An explicit `to` date means "through the end of that day"
    if (query.to && /^\d{4}-\d{2}-\d{2}$/.test(query.to)) {
        to = new Date(to.getTime() + 86400000 - 1);
    }

    const span = to.getTime() - from.getTime();
    return { from, to, prevFrom: new Date(from.getTime() - span), prevTo: from };
};

export const roundMoney = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;
