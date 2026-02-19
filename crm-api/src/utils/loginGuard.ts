type LoginGuardConfig = {
  maxAttempts: number;
  windowMs: number;
  lockMs: number;
};

type LoginState = {
  count: number;
  windowStart: number;
  lockUntil?: number;
};

const attemptsByKey = new Map<string, LoginState>();

const getNow = () => Date.now();

const getOrInitState = (key: string) => {
  const now = getNow();
  const current = attemptsByKey.get(key);

  if (!current) {
    const initial: LoginState = { count: 0, windowStart: now };
    attemptsByKey.set(key, initial);
    return initial;
  }

  return current;
};

const cleanupState = (key: string, state: LoginState, config: LoginGuardConfig) => {
  const now = getNow();
  const lockActive = state.lockUntil && state.lockUntil > now;
  const windowExpired = now - state.windowStart > config.windowMs;

  if (!lockActive && windowExpired && state.count === 0) {
    attemptsByKey.delete(key);
  }
};

export const getLockRemainingMs = (key: string, config: LoginGuardConfig) => {
  const state = attemptsByKey.get(key);
  if (!state?.lockUntil) return 0;

  const remaining = state.lockUntil - getNow();
  if (remaining <= 0) {
    state.lockUntil = undefined;
    state.count = 0;
    state.windowStart = getNow();
    cleanupState(key, state, config);
    return 0;
  }

  return remaining;
};

export const registerLoginFailure = (key: string, config: LoginGuardConfig) => {
  const now = getNow();
  const state = getOrInitState(key);

  if (now - state.windowStart > config.windowMs) {
    state.count = 0;
    state.windowStart = now;
  }

  state.count += 1;

  if (state.count >= config.maxAttempts) {
    state.lockUntil = now + config.lockMs;
    state.count = 0;
    state.windowStart = now;
  }

  attemptsByKey.set(key, state);
};

export const clearLoginFailures = (key: string, config: LoginGuardConfig) => {
  const state = attemptsByKey.get(key);
  if (!state) return;

  state.count = 0;
  state.lockUntil = undefined;
  state.windowStart = getNow();
  cleanupState(key, state, config);
};

export const getLoginGuardKey = (email: string, ip: string) =>
  `${email.toLowerCase().trim()}::${ip}`;
