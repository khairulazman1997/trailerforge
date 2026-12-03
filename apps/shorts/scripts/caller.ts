import path from 'node:path';

// The folder the user ran the command from. pnpm runs the kit's scripts inside apps/shorts and keeps the
// caller's folder in INIT_CWD, so relative paths on the command line mean what the user typed.
export const callerDir = () => process.env.INIT_CWD ?? process.cwd();

// A path argument as the user meant it; URLs are left alone
export const fromCaller = (p: string) =>
  /^[a-z][a-z0-9+.-]*:\/\//i.test(p) ? p : path.resolve(callerDir(), p);
