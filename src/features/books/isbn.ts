function isValidIsbn10(isbn: string): boolean {
    if (!/^[0-9]{9}[0-9X]$/.test(isbn)) return false;

    let result = 0;
    for (let i = 0; i < isbn.length; i++) {
        const digit = isbn[i] === "X" ? 10 : Number(isbn[i]);
        result += digit * (10 - i);
    }
    return result % 11 === 0;
}

function isValidIsbn13(isbn: string): boolean {
    if (!/^(978|979)[0-9]{10}$/.test(isbn)) return false;

    let result = 0;
    for (let i = 0; i < isbn.length; i++) {
        const digit = Number(isbn[i]);
        const weight = i % 2 === 0 ? 1 : 3;
        result += digit * weight;
    }

    return result % 10 === 0;
}

export function normalizeBookSearchQuery(query: string): string | null {
    const normalizedString = query.replace(/[-\s]/g, "").toUpperCase();

    const isIsbnCandidate =
        (normalizedString.length === 10 || normalizedString.length === 13) &&
        /^[0-9X]+$/.test(normalizedString) &&
        /[0-9]/.test(normalizedString);
    if (!isIsbnCandidate) return query;

    if (isValidIsbn10(normalizedString) || isValidIsbn13(normalizedString)) {
        return "isbn:" + normalizedString;
    }
    return null;
}
