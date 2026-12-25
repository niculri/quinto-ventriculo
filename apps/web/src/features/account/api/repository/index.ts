// The account: its domain, the port, the adapter over the API and the in-memory repository.
export { AccountError } from './model';
export type { AccountState } from './model';
export type { AccountRepository } from './port';
export { accountError, remoteAccountRepository } from './remote';
export { localAccountRepository } from './memory';
