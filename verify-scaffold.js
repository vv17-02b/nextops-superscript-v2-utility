import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { COLLECTIONS, READ_ONLY_COLLECTIONS, getNames } from './scaffold-schema.js';

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'nextops-scaffold-verify-'));
const backendDir = path.join(tempDir, 'nextops-backend');
const frontendDir = path.join(tempDir, 'nextops-frontend');
let assertions = 0;

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
  assertions += 1;
}

function runNode(args, cwd) {
  const normalizedArgs = args.map((arg) => arg.replace(/\\/g, '/'));
  const result = spawnSync(process.execPath, normalizedArgs, {
    cwd,
    encoding: 'utf8',
    windowsHide: true
  });
  if (result.status !== 0) {
    throw new Error(`${args.join(' ')} failed:\n${result.stdout}${result.stderr}`);
  }
  return result.stdout;
}

async function listFiles(directory) {
  const entries = await fs.readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const fullPath = path.join(directory, entry.name);
      return entry.isDirectory() ? listFiles(fullPath) : [fullPath];
    })
  );
  return nested.flat();
}

async function assertProjectImportsResolve(directory) {
  const sourceFiles = (await listFiles(directory)).filter((file) => /\.(?:[cm]?js|tsx?)$/.test(file));
  const tsconfig = JSON.parse(await fs.readFile(path.join(directory, 'tsconfig.json'), 'utf8'));
  const candidatesFor = (base) => [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    `${base}.js`,
    `${base}.mjs`,
    path.join(base, 'index.ts'),
    path.join(base, 'index.tsx'),
    path.join(base, 'index.js')
  ];

  for (const sourceFile of sourceFiles) {
    const source = await fs.readFile(sourceFile, 'utf8');
    const importPattern = /(?:from\s*|import\s*)['"]([^'"]+)['"]/g;
    for (const match of source.matchAll(importPattern)) {
      const specifier = match[1];
      let resolvedBase;
      if (specifier.startsWith('.')) {
        resolvedBase = path.resolve(path.dirname(sourceFile), specifier);
      } else if (specifier.startsWith('@/')) {
        const aliasPath = tsconfig.compilerOptions?.paths?.['@/*']?.[0];
        assert(typeof aliasPath === 'string', `Missing @/* path mapping for ${path.relative(directory, sourceFile)}`);
        resolvedBase = path.resolve(directory, aliasPath.replace('*', specifier.slice(2)));
      } else {
        continue;
      }
      const candidates = candidatesFor(resolvedBase);
      const found = await Promise.any(
        candidates.map(async (candidate) => {
          const stat = await fs.stat(candidate);
          return stat.isFile();
        })
      ).catch(() => false);
      assert(found, `Unresolved import "${specifier}" in ${path.relative(directory, sourceFile)}`);
    }
  }
}

async function verify() {
  runNode(['--check', path.join(rootDir, 'super-script-backend', 'deploy.js')], rootDir);
  runNode(['--check', path.join(rootDir, 'super-script-frontend', 'super-script-frontend.js')], rootDir);
  runNode(['--check', path.join(rootDir, 'verify-scaffold.js')], rootDir);

  runNode([path.join(rootDir, 'super-script-backend', 'deploy.js')], tempDir);
  runNode([path.join(rootDir, 'super-script-frontend', 'super-script-frontend.js')], tempDir);

  const backendManifest = JSON.parse(await fs.readFile(path.join(backendDir, 'package.json'), 'utf8'));
  const frontendManifest = JSON.parse(await fs.readFile(path.join(frontendDir, 'package.json'), 'utf8'));
  const backendTsconfig = JSON.parse(await fs.readFile(path.join(backendDir, 'tsconfig.json'), 'utf8'));
  const frontendEnvExample = await fs.readFile(path.join(frontendDir, '.env.example'), 'utf8');
  const schema = await fs.readFile(path.join(backendDir, 'prisma', 'schema.prisma'), 'utf8');
  const workspaceController = await fs.readFile(path.join(backendDir, 'src', 'workspace', 'workspace.controller.ts'), 'utf8');
  const workspaceService = await fs.readFile(path.join(backendDir, 'src', 'workspace', 'workspace.service.ts'), 'utf8');
  const appModule = await fs.readFile(path.join(backendDir, 'src', 'app.module.ts'), 'utf8');
  const apiClient = await fs.readFile(path.join(frontendDir, 'src', 'lib', 'api.ts'), 'utf8');
  const databasePage = await fs.readFile(path.join(frontendDir, 'src', 'app', 'workspace', 'database', 'page.tsx'), 'utf8');
  const workbenchPage = await fs.readFile(path.join(frontendDir, 'src', 'app', 'workspace', 'api', 'page.tsx'), 'utf8');
  const sidebar = await fs.readFile(path.join(frontendDir, 'src', 'components', 'ui', 'sidebar.tsx'), 'utf8');
  const layout = await fs.readFile(path.join(frontendDir, 'src', 'app', 'layout.tsx'), 'utf8');
  const aiService = await fs.readFile(path.join(backendDir, 'src', 'ai', 'ai.service.ts'), 'utf8');
  const authService = await fs.readFile(path.join(backendDir, 'src', 'auth', 'auth.service.ts'), 'utf8');
  const jwtStrategy = await fs.readFile(path.join(backendDir, 'src', 'auth', 'strategies', 'jwt.strategy.ts'), 'utf8');
  const main = await fs.readFile(path.join(backendDir, 'src', 'main.ts'), 'utf8');
  const adminScript = path.join(backendDir, 'scripts', 'create-admin.js');
  const userService = await fs.readFile(path.join(backendDir, 'src', 'user', 'user.service.ts'), 'utf8');
  const accountService = await fs.readFile(path.join(backendDir, 'src', 'account', 'account.service.ts'), 'utf8');
  const orderService = await fs.readFile(path.join(backendDir, 'src', 'order', 'order.service.ts'), 'utf8');
  const webhookService = await fs.readFile(path.join(backendDir, 'src', 'webhookconfig', 'webhookconfig.service.ts'), 'utf8');

  assert(backendManifest.scripts['admin:create'] === 'node scripts/create-admin.js', 'Admin bootstrap command is missing');
  assert(Boolean(backendManifest.dependencies.argon2), 'Backend Argon2 dependency is missing');
  assert(Boolean(backendManifest.dependencies.dotenv), 'Backend dotenv dependency is missing');
  assert(Boolean(backendManifest.devDependencies['dotenv-cli']), 'Backend dotenv-cli dependency is missing');
  assert(backendManifest.scripts['prisma:validate'].includes('dotenv -e .env'), 'Prisma validation does not explicitly load .env');
  assert(backendManifest.scripts['prisma:push'].includes('dotenv -e .env'), 'Prisma db push does not explicitly load .env');
  assert(backendTsconfig.compilerOptions.strictNullChecks === false, 'Generated backend strictNullChecks must be disabled');
  assert(backendTsconfig.compilerOptions.noImplicitAny === false, 'Generated backend noImplicitAny must be disabled');
  assert(backendTsconfig.compilerOptions.rootDir === './src', 'Generated backend rootDir must be ./src');
  assert(aiService.includes('export interface SeoRecommendation'), 'SEO recommendation interface is not exported');
  assert(workspaceController.includes("@Controller('workspace')") && workspaceController.includes("@Roles('ADMIN')"), 'Database overview endpoint is not admin-protected');
  assert(workspaceController.includes("@Get('database')"), 'Database overview endpoint is missing');
  assert(workspaceService.includes('Promise.all(') && workspaceService.includes('totalRecords'), 'Database overview does not return aggregate counts');
  assert(appModule.includes('WorkspaceModule'), 'Workspace module is not registered in the backend application');
  assert(apiClient.includes('export async function apiFetch') && apiClient.includes("credentials: 'include'"), 'Raw API client does not preserve cookie authentication');
  assert(databasePage.includes("'/api/workspace/database'"), 'Database overview UI is not connected to the backend endpoint');
  assert(workbenchPage.includes('NEXT_PUBLIC_ENABLE_API_WORKBENCH') && workbenchPage.includes('window.confirm'), 'API Workbench is not gated or does not confirm write requests');
  assert(workbenchPage.includes('apiFetch(endpoint'), 'API Workbench does not use the shared API client');
  assert(frontendEnvExample.includes('NEXT_PUBLIC_ENABLE_API_WORKBENCH="false"'), 'API Workbench is not disabled by default');
  assert(sidebar.includes("'/workspace/database'") && sidebar.includes("'/workspace/api'"), 'Workspace tools are missing from sidebar navigation');
  assert(sidebar.includes('md:hidden') && sidebar.includes('aria-expanded={mobileOpen}'), 'Sidebar is missing its accessible mobile navigation');
  assert(sidebar.includes('md:translate-x-0') && sidebar.includes('-translate-x-full'), 'Sidebar does not adapt between mobile and desktop layouts');
  assert(sidebar.includes("event.key === 'Escape'") && sidebar.includes("document.body.style.overflow = 'hidden'"), 'Mobile navigation lacks keyboard dismissal or background scroll locking');
  assert(layout.includes('pt-20') && layout.includes('md:ml-64'), 'Application content does not account for mobile header and desktop sidebar');
  assert(databasePage.includes('setOverview(null)') && databasePage.includes('setError(null)'), 'Database overview can display stale data after refresh failure');
  assert(Boolean(frontendManifest.dependencies.next), 'Frontend Next.js dependency is missing');
  assert(frontendManifest.scripts.dev === 'yarn run next dev', 'Frontend dev script does not invoke Next through Yarn');
  assert(frontendManifest.scripts.typecheck === 'yarn run tsc --noEmit', 'Frontend typecheck script does not invoke TypeScript through Yarn');
  assert(schema.includes('sessionToken String   @unique'), 'Prisma Session model is missing its unique token');
  assert(authService.includes("process.env.ALLOW_PUBLIC_REGISTRATION !== 'true'"), 'Registration is not disabled by default');
  assert(authService.includes('this.prisma.session.create'), 'Login/register do not persist sessions');
  assert(jwtStrategy.includes('this.prisma.session.findUnique'), 'JWT strategy does not check persisted sessions');
  assert(jwtStrategy.includes('session.expires <= new Date()'), 'JWT strategy does not reject expired sessions');

  const loginLimit = main.match(/app\.use\('\/api\/auth\/login', rateLimit\(\{([\s\S]*?)\}\)\);/);
  assert(Boolean(loginLimit && /limit:\s*5/.test(loginLimit[1])), 'Dedicated login rate limit is missing or misconfigured');
  const authLimit = main.match(/app\.use\('\/api\/auth', rateLimit\(\{([\s\S]*?)\}\)\);/);
  assert(Boolean(authLimit && /limit:\s*20/.test(authLimit[1])), 'Authentication rate limit is missing or misconfigured');
  assert(main.includes('legacyHeaders: false'), 'Rate-limit legacy headers are unexpectedly enabled');

  assert(!userService.includes('passwordHash: true'), 'User CRUD selects password hashes');
  assert(!accountService.includes('refresh_token: true') && !accountService.includes('access_token: true'), 'Account CRUD selects OAuth tokens');
  assert(!orderService.includes('paymentRawResponse: true'), 'Order CRUD selects raw payment responses');
  assert(!webhookService.includes('secret: true'), 'Webhook CRUD selects secrets');

  const generatedAdminScript = await fs.readFile(adminScript, 'utf8');
  assert(generatedAdminScript.includes('existingAdmin'), 'Bootstrap script does not refuse duplicate administrators');
  assert(generatedAdminScript.includes("require('dotenv').config()"), 'Admin bootstrap script does not load local environment configuration');
  runNode(['--check', adminScript], backendDir);

  for (const collection of COLLECTIONS) {
    const { lower, pascal } = getNames(collection);
    const controller = await fs.readFile(
      path.join(backendDir, 'src', lower, `${lower}.controller.ts`),
      'utf8'
    );
    const page = await fs.readFile(
      path.join(frontendDir, 'src', 'app', lower, 'page.tsx'),
      'utf8'
    );
    const form = await fs.readFile(
      path.join(frontendDir, 'src', 'components', lower, `${lower}-form.tsx`),
      'utf8'
    );
    const hook = await fs.readFile(
      path.join(frontendDir, 'src', 'hooks', `use${pascal}.ts`),
      'utf8'
    );

    assert(controller.includes(`@Controller('${lower}')`), `Missing controller route for ${collection}`);
    assert(page.includes(`Backend endpoint: /api/${lower}`), `Missing frontend page for ${collection}`);
    assert(page.includes('overflow-x-auto') && page.includes('min-w-max'), `${collection} table is not horizontally scrollable on narrow screens`);
    assert(form.startsWith('"use client";\n'), `Generated ${lower} form is missing its client directive`);
    assert(!form.includes('@ts-nocheck'), `Generated ${lower} form suppresses TypeScript checks`);
    assert(form.includes('type FieldKind ='), `Generated ${lower} form does not use the shared field-kind union`);
    if (!READ_ONLY_COLLECTIONS.includes(collection)) {
      assert(form.includes('onDelete: (id: string) => Promise<boolean>'), `${collection} edit form has no delete callback`);
      assert(form.includes('Delete this record permanently?'), `${collection} form deletion lacks confirmation`);
      assert(form.includes('onDelete(initialData.id)'), `${collection} form does not delete the current record`);
      assert(hook.includes('setData((current) => current.filter((item) => item.id !== id))'), `${collection} hook does not remove deleted records from the UI`);
      assert(page.includes('onDelete={deleteItem}'), `${collection} page does not wire deletion to the edit form`);
    }
    assert(workspaceService.includes(`${lower}: countValues[${COLLECTIONS.indexOf(collection)}]`), `Database overview is missing a count for ${collection}`);
    assert(workbenchPage.includes(`name: '${pascal}', endpoint: '/api/${lower}'`), `API Workbench is missing ${collection}`);
    if (READ_ONLY_COLLECTIONS.includes(collection)) {
      assert(!/@(?:Post|Patch|Delete)\(/.test(controller), `${collection} controller exposes a write route`);
      assert(!page.includes(`<${pascal}Form`), `${collection} page exposes a form`);
      assert(!page.includes('aria-label="Delete"'), `${collection} page exposes a delete action`);
    }
  }

  await assertProjectImportsResolve(backendDir);
  await assertProjectImportsResolve(frontendDir);
  console.log(`PASS: ${assertions} scaffold assertions passed; generated relative and alias imports resolve.`);
  console.log('NOTE: TypeScript and Prisma builds are not run because generated dependencies are not installed.');
}

try {
  await verify();
} catch (error) {
  console.error('FAIL: scaffold verification failed.');
  console.error(error instanceof Error ? error.message : 'Unexpected error');
  process.exitCode = 1;
} finally {
  try {
    await fs.rm(tempDir, { recursive: true, force: true, maxRetries: 3 });
  } catch {
    // Ігноруємо помилку очищення тимчасової директорії, щоб не приховати результат перевірки
  }
}