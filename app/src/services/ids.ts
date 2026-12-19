import { randomUUID } from 'expo-crypto';

/**
 * New record ids are UUID v4, the same type as the database's primary keys, so a record keeps its id
 * when it syncs. Hermes has no crypto.randomUUID, and Math.random isn't collision-safe; expo-crypto
 * uses the platform's secure generator.
 */
export const newId = (): string => randomUUID();
