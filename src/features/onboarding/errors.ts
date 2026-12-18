export class InvalidOnboardingStatusError extends Error {
    constructor() {
        super("INVALID_ONBOARDING_STATUS");
        this.name = "InvalidOnboardingStatusError";
    }
}
