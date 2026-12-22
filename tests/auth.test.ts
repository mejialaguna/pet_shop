import bcrypt from 'bcryptjs';
import assert from 'node:assert/strict';
import Module from 'node:module';
import test from 'node:test';

// Runs the real sign-in rules from src/lib/auth.ts with an in-memory account. NextAuth itself is replaced,
// because it needs the Next.js runtime. No database or network is used.
type Account = {
  id: string;
  name: string;
  email: string;
  password: string;
  hasAccess: boolean;
  demoAccess: boolean;
};
type Token = Record<string, unknown>;
type Session = { user: { id?: string; hasAccess?: boolean; demoAccess?: boolean } };
type Rules = {
  providers: { authorize: (credentials: object) => Promise<object | null> }[];
  callbacks: {
    jwt: (input: object) => Promise<Token>;
    session: (input: { session: Session; token: Token }) => Session;
    authorized: (input: object) => boolean | Response;
  };
};

const password = 'test-password';
let account: Account;
let writes: object[] = [];

(globalThis as unknown as { prisma: object }).prisma = {
  user: {
    findUnique: async ({ where }: { where: Partial<Account> }) =>
      where.id === account.id || where.email === account.email ? { ...account } : null,
    update: async ({ data }: { data: Partial<Account> }) => {
      writes.push(data);
      Object.assign(account, data);
      return { ...account };
    },
  },
};

const loader = Module as unknown as { _load: (request: string, ...rest: unknown[]) => unknown };
const load = loader._load;
loader._load = function (request, ...rest) {
  if (request === 'next-auth') return { __esModule: true, default: () => ({}) };
  if (request === 'next-auth/providers/credentials')
    return { __esModule: true, default: (options: object) => options };
  return load.call(this, request, ...rest);
};

// The demo switch is read when the files load, so load them again for each setting.
async function rules(demo: string | undefined) {
  if (demo === undefined) delete process.env.PETCARE_DEMO_CHECKOUT;
  else process.env.PETCARE_DEMO_CHECKOUT = demo;
  for (const file of ['auth', 'auth.config', 'checkout'])
    delete require.cache[require.resolve('../src/lib/' + file)];
  return (await import('../src/lib/auth')).serverConfig as unknown as Rules;
}

function reset(changes: Partial<Account> = {}) {
  writes = [];
  account = {
    id: 'u1',
    name: 'Test',
    email: 'test@example.com',
    password: bcrypt.hashSync(password, 4),
    hasAccess: false,
    demoAccess: false,
    ...changes,
  };
}

async function login({ providers, callbacks }: Rules) {
  const user = await providers[0].authorize({ email: account.email, password });
  assert(user);
  return callbacks.jwt({ token: {}, user, trigger: 'signIn' });
}

const payDemo = ({ callbacks }: Rules, token: Token) =>
  callbacks.jwt({ token, trigger: 'update', session: { demoCheckout: 'approved' } });

const read = ({ callbacks }: Rules, token: Token) => callbacks.session({ session: { user: {} }, token }).user;

// Where a request ends up: the page itself, or the redirect target.
function open({ callbacks }: Rules, token: Token, path: string) {
  const nextUrl = new URL(path, 'https://example.com');
  const auth = callbacks.session({ session: { user: {} }, token });
  const result = callbacks.authorized({ auth, request: { nextUrl } });
  return result instanceof Response ? new URL(result.headers.get('location')!).pathname : result && path;
}

test('the demo checkout is remembered at the next login and never counts as paid', async () => {
  reset();
  const live = await rules('true');
  const first = await login(live);
  assert.equal(open(live, first, '/app/dashboard'), '/payment');
  const paid = await payDemo(live, first);
  assert.equal(open(live, paid, '/app/dashboard'), '/app/dashboard');
  const again = await login(live);
  assert.equal(open(live, again, '/app/dashboard'), '/app/dashboard');
  assert.equal(open(live, again, '/payment'), '/app/dashboard');
  assert.deepEqual(read(live, again), { id: 'u1', demoAccess: true, hasAccess: true });
  assert.equal(account.hasAccess, false);
  assert.deepEqual(writes, [{ demoAccess: true }]);
});

test('a live site without the switch gives no demo access, even to accounts that had it', async () => {
  for (const setting of [undefined, '', 'false']) {
    reset();
    const live = await rules(setting);
    const token = await payDemo(live, await login(live));
    assert.equal(open(live, token, '/app/dashboard'), '/payment');
    assert.deepEqual(writes, []);
    reset({ demoAccess: true });
    assert.equal(open(live, await login(live), '/app/dashboard'), '/payment');
  }
});

test('only an approved demo checkout gives access', async () => {
  const live = await rules('true');
  for (const session of [
    undefined,
    {},
    { demoCheckout: 'declined' },
    { demoAccess: true, hasAccess: true },
  ]) {
    reset();
    const token = await live.callbacks.jwt({ token: await login(live), trigger: 'update', session });
    assert.equal(open(live, token, '/app/dashboard'), '/payment');
    assert.deepEqual(writes, []);
  }
});

test('a paid account keeps lifetime access with the switch on or off', async () => {
  for (const setting of ['true', undefined]) {
    reset({ hasAccess: true, demoAccess: true });
    const live = await rules(setting);
    assert.deepEqual(read(live, await login(live)), { id: 'u1', demoAccess: false, hasAccess: true });
  }
});

test('a wrong password is refused', async () => {
  reset();
  assert.equal(
    await (await rules('true')).providers[0].authorize({ email: account.email, password: 'wrong' }),
    null
  );
});
