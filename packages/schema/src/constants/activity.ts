// The limits of the usage events each student's browser sends, shared with record_activity() of the users' database.

/** Has to match `activity_limits()` of the users' database (per call, per student in 24 hours, privacy version). */
export const ACTIVITY_LIMITS = { perCall: 50, perDay: 3000, privacyFrom: '7' } as const;

export const DEVICES = ['phone', 'tablet', 'computer'] as const;
export type Device = (typeof DEVICES)[number];
