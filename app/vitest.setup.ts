import { randomUUID } from 'node:crypto';
import { vi } from 'vitest';

// expo-crypto is a native module; under Node the built-in generator stands in for it.
vi.mock('expo-crypto', () => ({ randomUUID: () => randomUUID() }));
