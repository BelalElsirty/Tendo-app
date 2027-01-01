import { afterEach, describe, expect, it, vi } from 'vitest';

async function loadAuth(dev: boolean, flag?: string) {
  vi.resetModules();
  vi.stubGlobal('__DEV__', dev);
  if (flag === undefined) delete process.env.EXPO_PUBLIC_LOCAL_AUTH;
  else process.env.EXPO_PUBLIC_LOCAL_AUTH = flag;
  return import('../auth');
}

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.EXPO_PUBLIC_LOCAL_AUTH;
});

describe('local stand-in auth', () => {
  it('refuses everyone in a production build', async () => {
    const { localAuth, AuthUnavailableError } = await loadAuth(false);
    await expect(localAuth.signIn('a@x.io', 'anything')).rejects.toBeInstanceOf(AuthUnavailableError);
    await expect(localAuth.register({ name: 'A', email: 'a@x.io', password: 'password1' })).rejects.toBeInstanceOf(AuthUnavailableError);
    await expect(localAuth.verifyEmail('a@x.io', '123456')).rejects.toBeInstanceOf(AuthUnavailableError);
    await expect(localAuth.signInWithProvider('apple')).rejects.toBeInstanceOf(AuthUnavailableError);
    // These send email in a real build: claiming success here would leave people waiting for nothing.
    await expect(localAuth.sendPasswordReset('a@x.io')).rejects.toBeInstanceOf(AuthUnavailableError);
    await expect(localAuth.resendCode('a@x.io')).rejects.toBeInstanceOf(AuthUnavailableError);
  });

  it('runs in development and in builds that opt in', async () => {
    expect((await loadAuth(true)).localAuthAllowed).toBe(true);
    expect((await loadAuth(false, '1')).localAuthAllowed).toBe(true);
    expect((await loadAuth(false, 'true')).localAuthAllowed).toBe(false);
  });
});
