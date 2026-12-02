export function parseId(raw: unknown): number | null {
    const value = Array.isArray(raw) ? raw[0] : raw
    if (typeof value !== "string" || !/^\d+$/.test(value)) return null
    const id = Number.parseInt(value, 10)
    return Number.isSafeInteger(id) && id > 0 ? id : null
}

export function parsePagination(query: Record<string, unknown>): {
    limit: number | undefined
    skip: number | undefined
} {
    const rawLimit = Array.isArray(query.limit) ? query.limit[0] : query.limit
    const rawSkip = Array.isArray(query.skip) ? query.skip[0] : query.skip

    let limit: number | undefined
    if (typeof rawLimit === "string" && rawLimit.trim() !== "") {
        const parsed = Number.parseInt(rawLimit, 10)
        if (Number.isFinite(parsed) && parsed > 0) {
            limit = Math.min(parsed, 100)
        }
    }

    let skip: number | undefined
    if (typeof rawSkip === "string" && rawSkip.trim() !== "") {
        const parsed = Number.parseInt(rawSkip, 10)
        if (Number.isFinite(parsed) && parsed >= 0) {
            skip = parsed
        }
    }

    return { limit, skip }
}
