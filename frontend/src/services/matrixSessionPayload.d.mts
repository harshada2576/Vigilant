export interface PersistedSessionRecord {
  key: string;
  session: string;
  storeName: string;
  userId: string;
  updatedAt: number;
}

export function isValidPersistedSession(record: unknown): record is PersistedSessionRecord;
export function selectMostRecentSession(records: unknown): PersistedSessionRecord | undefined;
