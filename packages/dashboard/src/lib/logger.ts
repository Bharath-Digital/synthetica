export const logger = {
  warn: (msg: string, ...args: unknown[]) => {
    if (typeof window !== 'undefined') console.warn('[Synthetica]', msg, ...args);
  },
  error: (msg: string, ...args: unknown[]) => {
    if (typeof window !== 'undefined') console.error('[Synthetica]', msg, ...args);
  },
  info: (msg: string, ...args: unknown[]) => {
    if (typeof window !== 'undefined') console.info('[Synthetica]', msg, ...args);
  },
};
