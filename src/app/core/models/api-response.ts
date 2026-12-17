export interface ApiResponse<T> {
    isSuccess: boolean;
    status: number;
    errors: string[] | null;
    data: T;
}

interface ApiErrorObject {
    code?: string;
    message?: string;
}

export function extractApiErrorMessage(err: any, fallback: string): string {
    const body = err?.error;
    if (!body) {
        return typeof err?.message === 'string' && err.message ? err.message : fallback;
    }

    if (typeof body === 'string' && body.trim().length > 0) {
        return body;
    }

    if (Array.isArray(body.errors) && body.errors.length > 0) {
        const messages = body.errors
            .map((item: string | ApiErrorObject) => (typeof item === 'string' ? item : item?.message))
            .filter((msg: unknown): msg is string => typeof msg === 'string' && msg.trim().length > 0);
        if (messages.length > 0) {
            return messages.join(' • ');
        }
    }

    if (body.errors && typeof body.errors === 'object' && !Array.isArray(body.errors)) {
        const flatMessages = Object.values(body.errors)
            .flat()
            .filter((msg): msg is string => typeof msg === 'string' && msg.trim().length > 0);
        if (flatMessages.length > 0) {
            return flatMessages.join(' • ');
        }
    }

    if (typeof body.title === 'string' && body.title.trim().length > 0) {
        return body.title;
    }

    return fallback;
}
