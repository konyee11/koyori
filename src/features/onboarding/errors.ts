export class InvalidOnboardingStatusError extends Error {
    constructor() {
        super("INVALID_ONBOARDING_STATUS");
        this.name = "InvalidOnboardingStatusError";
    }
}

export class InvalidProfileBookSelectionError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "InvalidProfileBookSelectionError";
    }
}

export class ReadingRecordNotFoundError extends Error {
    constructor() {
        super("READING_RECORD_NOT_FOUND");
        this.name = "ReadingRecordNotFoundError";
    }
}

export class ReadingRecordNotFinishedError extends Error {
    constructor() {
        super("READING_RECORD_NOT_FINISHED");
        this.name = "ReadingRecordNotFinishedError";
    }
}
