// What each student read of the announcements: the port, the adapter over the API and the in-memory repository.
export type { NewsRepository } from './port';
export { remoteNewsRepository } from './remote';
export { localNewsRepository } from './memory';
