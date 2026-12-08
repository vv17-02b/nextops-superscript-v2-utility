import fs from 'fs/promises';
import path from 'path';
import { COLLECTIONS, DTO_FIELDS, READ_ONLY_COLLECTIONS, getNames } from '../scaffold-schema.js';

const PROJECT_NAME = 'nextops';

async function writeGeneratedFile(baseDir, relativePath, content) {
  const filePath = path.join(baseDir, relativePath);
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, content);
}

function frontendType(type) {
  if (type === 'string[]') return 'string[]';
  if (type === 'Record<string, unknown>') return 'Record<string, unknown>';
  return type;
}

function renderEntityType(pascal, fields) {
  const properties = fields.map((field) =>
    `  ${field.name}${field.optional ? '?' : ''}: ${frontendType(field.type)}${field.optional ? ' | null' : ''};`
  );
  return `export interface ${pascal} extends BaseEntity {\n${properties.join('\n')}\n  createdAt?: string;\n  updatedAt?: string;\n}\n`;
}

function renderHook(pascal, lower, fields) {
  const createFields = fields.map((field) =>
    `  ${field.name}${field.optional ? '?' : ''}: ${frontendType(field.type)};`
  );
  return `import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../lib/api';
import type { ${pascal} } from '../types';

export type Create${pascal}Input = {
${createFields.join('\n')}
};
export type Update${pascal}Input = Partial<Create${pascal}Input>;

export function use${pascal}() {
  const [data, setData] = useState<${pascal}[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async (): Promise<boolean> => {
    setLoading(true);
    setError(null);
    try {
      const records = await apiRequest<${pascal}[]>('/api/${lower}');
      if (!Array.isArray(records)) throw new Error('Backend returned an invalid collection response');
      setData(records);
      return true;
    } catch (requestError: unknown) {
      setError(requestError instanceof Error ? requestError.message : 'Unknown request error');
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  const createItem = useCallback(async (input: Create${pascal}Input): Promise<boolean> => {
    setError(null);
    try {
      await apiRequest<${pascal}>('/api/${lower}', {
        method: 'POST',
        body: JSON.stringify(input)
      });
      await fetchData();
      return true;
    } catch (requestError: unknown) {
      setError(requestError instanceof Error ? requestError.message : 'Unknown request error');
      return false;
    }
  }, [fetchData]);

  const updateItem = useCallback(async (id: string, input: Update${pascal}Input): Promise<boolean> => {
    setError(null);
    try {
      await apiRequest<${pascal}>(\`/api/${lower}/\${encodeURIComponent(id)}\`, {
        method: 'PATCH',
        body: JSON.stringify(input)
      });
      await fetchData();
      return true;
    } catch (requestError: unknown) {
      setError(requestError instanceof Error ? requestError.message : 'Unknown request error');
      return false;
    }
  }, [fetchData]);

  const deleteItem = useCallback(async (id: string): Promise<boolean> => {
    setError(null);
    try {
      await apiRequest<${pascal}>(\`/api/${lower}/\${encodeURIComponent(id)}\`, {
        method: 'DELETE'
      });
      setData((current) => current.filter((item) => item.id !== id));
      return true;
    } catch (requestError: unknown) {
      setError(requestError instanceof Error ? requestError.message : 'Unknown request error');
      return false;
    }
  }, []);

  useEffect(() => { void fetchData(); }, [fetchData]);

  return { data, loading, error, refetch: fetchData, createItem, updateItem, deleteItem };
}
`;
}

function renderForm(pascal, lower, fields) {
  const formFields = fields.map(({ name, label, kind, optional, options }) => ({
    name,
    label,
    kind,
    optional,
    options: options ?? []
  }));
  const fieldsJson = JSON.stringify(formFields, null, 2);
  const submitFields = fields.map((field) => {
    let expression = `values.${field.name}.trim()`;
    if (field.kind === 'number') expression = `parseNumberValue(values.${field.name}, '${field.label}')`;
    if (field.kind === 'boolean') expression = `values.${field.name} === 'true'`;
    if (field.kind === 'json') expression = `parseJsonObject(values.${field.name})`;
    if (field.kind === 'array') expression = `parseStringArray(values.${field.name})`;
    if (field.kind === 'date') expression = `new Date(values.${field.name}).toISOString()`;
    if (field.optional) {
      return `        ...(values.${field.name}.trim() === '' ? {} : { ${field.name}: ${expression} }),`;
    }
    return `        ${field.name}: ${expression},`;
  }).join('\n');
  const fieldNameType = fields.map((field) => `'${field.name}'`).join(' | ');

  return `"use client";

import { useEffect, useState, type FormEvent } from 'react';
import { Trash2 } from 'lucide-react';
import type { ${pascal} } from '@/types';
import type { Create${pascal}Input } from '@/hooks/use${pascal}';

type FieldName = ${fieldNameType};
type FieldKind = 'text' | 'email' | 'url' | 'password' | 'number' | 'boolean' | 'json' | 'array' | 'date' | 'select';
interface FormField {
  name: FieldName;
  label: string;
  kind: FieldKind;
  optional: boolean;
  options: readonly string[];
}
const fields: readonly FormField[] = ${fieldsJson};
type FormValues = Record<FieldName, string>;

function parseNumberValue(value: string, label: string): number {
  const trimmed = value.trim();
  if (trimmed === '') {
    throw new Error(\`Expected a valid number for \${label}\`);
  }
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) {
    throw new Error(\`Expected a valid number for \${label}\`);
  }
  return parsed;
}

function parseJsonObject(value: string): Record<string, unknown> {
  const parsed: unknown = JSON.parse(value);
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('Expected a JSON object');
  }
  const result: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(parsed)) {
    result[key] = val;
  }
  return result;
}

function parseStringArray(value: string): string[] {
  const parsed: unknown = JSON.parse(value);
  if (!Array.isArray(parsed) || !parsed.every((item: unknown): item is string => typeof item === 'string')) {
    throw new Error('Expected a JSON array of strings');
  }
  return parsed;
}

interface ${pascal}FormProps {
  initialData: ${pascal} | null;
  onSubmit: (input: Create${pascal}Input, id?: string) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
  onCancelEdit: () => void;
}

function emptyValues(): FormValues {
  const entries = fields.map((field): [FieldName, string] => [
    field.name,
    field.kind === 'array' ? '[]' : field.kind === 'json' ? '{}' : field.kind === 'boolean' ? 'true' : ''
  ]);
  return Object.fromEntries(entries) as FormValues;
}

function valueForForm(value: unknown, kind: FieldKind): string {
  if (value === null || value === undefined) return '';
  if (kind === 'json' || kind === 'array') return JSON.stringify(value, null, 2);
  if (kind === 'date' && typeof value === 'string') {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    const pad = (part: number) => String(part).padStart(2, '0');
    return \`\${date.getFullYear()}-\${pad(date.getMonth() + 1)}-\${pad(date.getDate())}T\${pad(date.getHours())}:\${pad(date.getMinutes())}\`;
  }
  return String(value);
}

function readRecordField(record: ${pascal}, fieldName: FieldName): unknown {
  const asMap: Readonly<Record<string, unknown>> = record;
  return asMap[fieldName];
}

export default function ${pascal}Form({ initialData, onSubmit, onDelete, onCancelEdit }: ${pascal}FormProps) {
  const [values, setValues] = useState<FormValues>(emptyValues);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const editing = initialData !== null;

  useEffect(() => {
    if (!initialData) {
      setValues(emptyValues());
      return;
    }
    const entries = fields.map((field): [FieldName, string] => [
      field.name,
      valueForForm(readRecordField(initialData, field.name), field.kind)
    ]);
    setValues(Object.fromEntries(entries) as FormValues);
  }, [initialData]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const input: Create${pascal}Input = {
${submitFields}
      };
      const succeeded = await onSubmit(input, initialData?.id);
      if (!succeeded) {
        setError('Request failed. See the API error above or check required fields.');
        return;
      }
      setValues(emptyValues());
      if (editing) onCancelEdit();
    } catch (submitError: unknown) {
      setError(submitError instanceof Error ? submitError.message : 'Unable to submit form');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!initialData || loading) return;
    if (!window.confirm('Delete this record permanently? This action cannot be undone.')) return;

    setLoading(true);
    setError(null);
    try {
      const succeeded = await onDelete(initialData.id);
      if (!succeeded) {
        setError('The record could not be deleted. Check the API error and try again.');
        return;
      }
      setValues(emptyValues());
      onCancelEdit();
    } catch (deleteError: unknown) {
      setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete record');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="rounded-xl border bg-white p-4 shadow-sm sm:p-5">
      <h2 className="mb-4 text-lg font-semibold">{editing ? 'Edit ${pascal}' : 'Create ${pascal}'}</h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {fields.map((field) => (
          <label key={field.name} className="space-y-1 text-sm">
            <span className="block font-medium text-gray-700">
              {field.label}{field.optional ? ' (optional)' : ' *'}
            </span>
            {field.kind === 'select' ? (
              <select
                required={!field.optional}
                value={values[field.name]}
                onChange={(event) => setValues((current) => ({ ...current, [field.name]: event.target.value }))}
                className="w-full rounded border px-3 py-2"
              >
                {(field.options ?? []).map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
            ) : field.kind === 'json' || field.kind === 'array' ? (
              <textarea
                required={!field.optional}
                rows={4}
                value={values[field.name]}
                onChange={(event) => setValues((current) => ({ ...current, [field.name]: event.target.value }))}
                className="w-full rounded border px-3 py-2 font-mono text-sm"
                placeholder={field.kind === 'array' ? '[]' : '{}'}
              />
            ) : field.kind === 'boolean' ? (
              <select
                value={values[field.name] || 'true'}
                onChange={(event) => setValues((current) => ({ ...current, [field.name]: event.target.value }))}
                className="w-full rounded border px-3 py-2"
              >
                <option value="true">true</option>
                <option value="false">false</option>
              </select>
            ) : (
              <input
                required={!field.optional}
                type={field.kind === 'number' ? 'number' : field.kind === 'date' ? 'datetime-local' : field.kind}
                step={field.kind === 'number' ? 'any' : undefined}
                value={values[field.name]}
                onChange={(event) => setValues((current) => ({ ...current, [field.name]: event.target.value }))}
                className="w-full rounded border px-3 py-2"
              />
            )}
          </label>
        ))}
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <button disabled={loading} className="rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-50">
          {loading ? 'Saving...' : editing ? 'Save changes' : 'Create'}
        </button>
        {editing && (
          <>
            <button type="button" disabled={loading} onClick={onCancelEdit} className="rounded border px-4 py-2 disabled:opacity-50">
              Cancel
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => void handleDelete()}
              aria-label="Delete this record"
              className="inline-flex items-center gap-2 rounded border border-red-200 px-4 py-2 text-red-700 hover:bg-red-50 disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4" />
              {loading ? 'Working...' : 'Delete record'}
            </button>
          </>
        )}
      </div>
    </form>
  );
}
`;
}

function renderPage(pascal, lower, fields, readOnly = false) {
  const tableFields = fields.map(({ name, label }) => ({ name, label }));
  return `"use client";

import { useState } from 'react';
import { Pencil, RefreshCw, Trash2 } from 'lucide-react';
import { use${pascal} } from '@/hooks/use${pascal}';
import ${pascal}Form from '@/components/${lower}/${lower}-form';
import type { ${pascal} } from '@/types';

const columns = ${JSON.stringify(tableFields, null, 2)} as const;

function displayValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '-';
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
}

function readCell(item: ${pascal}, columnName: string): unknown {
  const asMap: Readonly<Record<string, unknown>> = item;
  return asMap[columnName];
}

export default function ${pascal}Page() {
  const { data, loading, error, refetch, createItem, updateItem, deleteItem } = use${pascal}();
  const [editing, setEditing] = useState<${pascal} | null>(null);

  const saveItem = (input: Parameters<typeof createItem>[0], id?: string) =>
    id ? updateItem(id, input) : createItem(input);

  const removeItem = async (item: ${pascal}) => {
    if (!window.confirm('Delete this record?')) return;
    const deleted = await deleteItem(item.id);
    if (deleted && editing?.id === item.id) setEditing(null);
  };

  return (
    <main className="min-w-0 space-y-4 sm:space-y-6">
      <header className="flex items-start justify-between gap-3 rounded-xl border bg-white p-4 sm:gap-4 sm:p-6">
        <div>
          <h1 className="break-words text-xl font-bold sm:text-2xl">${pascal}</h1>
          <p className="mt-1 break-all text-xs text-gray-600 sm:text-sm">Backend endpoint: /api/${lower} (ADMIN access)</p>
        </div>
        <button onClick={() => void refetch()} disabled={loading} aria-label="Refresh" className="rounded border p-2">
          <RefreshCw className="h-4 w-4" />
        </button>
      </header>

      {error && <p role="alert" className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}

      ${readOnly ? `<p className="rounded border bg-gray-50 p-3 text-sm text-gray-600">This record type is read-only in the admin UI.</p>` : `<${pascal}Form
        initialData={editing}
        onSubmit={saveItem}
        onDelete={deleteItem}
        onCancelEdit={() => setEditing(null)}
      />`}

      <section className="min-w-0 overflow-hidden rounded-xl border bg-white">
        {loading && <p className="p-4 text-sm text-gray-600">Loading...</p>}
        {!loading && data.length === 0 && <p className="p-6 text-sm text-gray-600">No records found.</p>}
        {data.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-max text-left text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-3 py-3 sm:px-4">ID</th>
                  {columns.map((column) => <th key={column.name} className="px-3 py-3 sm:px-4">{column.label}</th>)}
                  ${readOnly ? '' : '<th className="px-3 py-3 text-right sm:px-4">Actions</th>'}
                </tr>
              </thead>
              <tbody className="divide-y">
                {data.map((item) => (
                  <tr key={item.id}>
                    <td className="px-3 py-3 font-mono text-xs sm:px-4">{item.id}</td>
                    {columns.map((column) => (
                      <td key={column.name} className="max-w-xs truncate px-3 py-3 sm:px-4">
                        {displayValue(readCell(item, column.name))}
                      </td>
                    ))}
                    ${readOnly ? '' : `<td className="whitespace-nowrap px-4 py-3 text-right">
                      <button onClick={() => setEditing(item)} aria-label="Edit" className="mr-2 rounded p-2 hover:bg-gray-100">
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button onClick={() => void removeItem(item)} aria-label="Delete" className="rounded p-2 text-red-600 hover:bg-red-50">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>`}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
`;
}

async function bootstrapFrontend() {
  const frontendDir = path.join(process.cwd(), `${PROJECT_NAME}-frontend`);
  const frontendSrc = path.join(frontendDir, 'src');
  console.log('\n[NextOps CLI] Generating frontend synchronized with the shared backend schema...');

  const packageJson = {
    name: 'nextops-frontend',
    version: '1.0.0',
    private: true,
    scripts: {
      dev: 'yarn run next dev',
      build: 'next build',
      start: 'next start',
      typecheck: 'yarn run tsc --noEmit'
    },
    dependencies: {
      'lucide-react': '^0.468.0',
      next: '^14.2.21',
      react: '^18.3.1',
      'react-dom': '^18.3.1'
    },
    devDependencies: {
      '@types/node': '^20.17.10',
      '@types/react': '^18.3.12',
      '@types/react-dom': '^18.3.1',
      autoprefixer: '^10.4.20',
      postcss: '^8.4.49',
      tailwindcss: '^3.4.16',
      typescript: '^5.7.2'
    }
  };
  await writeGeneratedFile(frontendDir, 'package.json', `${JSON.stringify(packageJson, null, 2)}\n`);
  await writeGeneratedFile(
    frontendDir,
    '.env.example',
    'NEXT_PUBLIC_API_URL="http://localhost:3001"\nNEXT_PUBLIC_ENABLE_API_WORKBENCH="false"\n'
  );
  await writeGeneratedFile(frontendDir, '.gitignore', 'node_modules/\n.next/\nout/\n.env\n.env.local\n');
  await writeGeneratedFile(
    frontendDir,
    'tsconfig.json',
    `${JSON.stringify({
      compilerOptions: {
        target: 'ES2022',
        lib: ['dom', 'dom.iterable', 'esnext'],
        allowJs: false,
        skipLibCheck: true,
        strict: true,
        noEmit: true,
        esModuleInterop: true,
        module: 'esnext',
        moduleResolution: 'bundler',
        resolveJsonModule: true,
        isolatedModules: true,
        jsx: 'preserve',
        incremental: true,
        plugins: [{ name: 'next' }],
        paths: { '@/*': ['./src/*'] }
      },
      include: ['next-env.d.ts', '.next/types/**/*.ts', '**/*.ts', '**/*.tsx'],
      exclude: ['node_modules']
    }, null, 2)}\n`
  );
  await writeGeneratedFile(frontendDir, 'next-env.d.ts', '/// <reference types="next" />\n/// <reference types="next/image-types/global" />\n');
  await writeGeneratedFile(frontendDir, 'next.config.mjs', '/** @type {import("next").NextConfig} */\nconst nextConfig = {};\nexport default nextConfig;\n');
  await writeGeneratedFile(
    frontendDir,
    'tailwind.config.ts',
    `import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: { extend: {} },
  plugins: []
};

export default config;
`
  );
  await writeGeneratedFile(frontendDir, 'postcss.config.mjs', 'const config = { plugins: { tailwindcss: {}, autoprefixer: {} } };\nexport default config;\n');

  await writeGeneratedFile(
    frontendSrc,
    'types.ts',
    `export interface BaseEntity {
  id: string;
}

${COLLECTIONS.map((name) => {
      const { lower, pascal } = getNames(name);
      return renderEntityType(pascal, DTO_FIELDS[lower]);
    }).join('\n')}
`
  );

  await writeGeneratedFile(
    frontendSrc,
    'lib/api.ts',
    `const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001').replace(/\\/$/, '');

export async function apiFetch(endpoint: string, options: RequestInit = {}): Promise<Response> {
  const headers = new Headers(options.headers);
  if (options.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const response = await fetch(\`\${API_BASE_URL}\${endpoint}\`, {
    ...options,
    headers,
    credentials: 'include',
    cache: 'no-store'
  });
  if (!response.ok && response.status === 401 && typeof window !== 'undefined' && !endpoint.startsWith('/api/auth/')) {
    window.location.assign('/login');
  }
  return response;
}

export async function apiRequest<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const response = await apiFetch(endpoint, options);
  if (!response.ok) {
    let message = \`Request failed (\${response.status})\`;
    try {
      const payload: unknown = await response.json();
      if (typeof payload === 'object' && payload !== null && 'message' in payload) {
        const apiMessage = payload.message;
        message = Array.isArray(apiMessage) ? apiMessage.join(', ') : String(apiMessage);
      }
    } catch {
      // Keep the HTTP status message when the server does not return JSON.
    }
    throw new Error(message);
  }

  if (response.status === 204) {
    const emptyBody: unknown = undefined;
    return emptyBody as T;
  }
  return await response.json() as T;
}
`
  );

  await writeGeneratedFile(
    frontendSrc,
    'app/page.tsx',
    `import { redirect } from 'next/navigation';

export default function HomePage(): never {
  redirect('/login');
}
`
  );

  await writeGeneratedFile(
    frontendSrc,
    'app/login/page.tsx',
    `"use client";

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { apiRequest } from '@/lib/api';

interface LoginResponse {
  user: { id: string; email: string; role: string };
}

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const result = await apiRequest<LoginResponse>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password })
      });
      if (!result.user?.id) throw new Error('Backend returned an invalid login response');
      router.replace('/category');
    } catch (requestError: unknown) {
      setError(requestError instanceof Error ? requestError.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="mx-auto mt-8 max-w-md rounded-xl border bg-white p-5 shadow-sm sm:mt-16 sm:p-8">
      <h1 className="text-xl font-bold sm:text-2xl">Administrator sign in</h1>
      <p className="mt-2 text-sm text-gray-600">CRUD screens require an account with the ADMIN role.</p>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <label className="block text-sm font-medium">
          Email
          <input required type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} className="mt-1 w-full rounded border px-3 py-2" />
        </label>
        <label className="block text-sm font-medium">
          Password
          <input required type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1 w-full rounded border px-3 py-2" />
        </label>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <button disabled={loading} className="w-full rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-50">
          {loading ? 'Signing in...' : 'Sign in'}
        </button>
      </form>
    </main>
  );
}
`
  );

  for (const name of COLLECTIONS) {
    const { lower, pascal } = getNames(name);
    const fields = DTO_FIELDS[lower];
    await writeGeneratedFile(frontendSrc, `hooks/use${pascal}.ts`, renderHook(pascal, lower, fields));
    await writeGeneratedFile(frontendSrc, `components/${lower}/${lower}-form.tsx`, renderForm(pascal, lower, fields));
    await writeGeneratedFile(
      frontendSrc,
      `app/${lower}/page.tsx`,
      renderPage(pascal, lower, fields, READ_ONLY_COLLECTIONS.includes(name))
    );
  }

  await writeGeneratedFile(
    frontendSrc,
    'app/ai/page.tsx',
    `"use client";

import { useState, type FormEvent } from 'react';
import { apiRequest } from '@/lib/api';

interface SeoAnalysisResponse {
  engine: string;
  score: number;
  metrics: {
    titleCharacters: number;
    descriptionCharacters: number;
    contentWords: number;
    targetKeywords: string[];
  };
  knowledgeMatches: string[];
  recommendations: Array<{ priority: 'high' | 'medium' | 'low'; code: string; message: string }>;
}

interface ApiHistoryAnalysisResponse {
  engine: string;
  analyzedRecords: number;
  serverErrorCount: number;
  clientErrorCount: number;
  averageDurationMs: number;
  mostFrequentServerErrors: Array<{ endpoint: string; count: number }>;
  recommendations: string[];
}

export default function AiPage() {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [keywords, setKeywords] = useState('');
  const [projectId, setProjectId] = useState('');
  const [content, setContent] = useState('');
  const [analysis, setAnalysis] = useState<SeoAnalysisResponse | null>(null);
  const [apiAnalysis, setApiAnalysis] = useState<ApiHistoryAnalysisResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [apiLoading, setApiLoading] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setAnalysis(null);
    setApiError(null);
    try {
      const result = await apiRequest<SeoAnalysisResponse>('/api/ai/seo-analysis', {
        method: 'POST',
        body: JSON.stringify({
          title,
          description,
          keywords,
          content,
          ...(projectId.trim() ? { projectId: projectId.trim() } : {})
        })
      });
      if (!result.engine || !Array.isArray(result.recommendations)) {
        throw new Error('Local analyzer returned an invalid response');
      }
      setAnalysis(result);
    } catch (requestError: unknown) {
      setError(requestError instanceof Error ? requestError.message : 'SEO analysis failed');
    } finally {
      setLoading(false);
    }
  };

  const analyzeApiHistory = async () => {
    setApiLoading(true);
    setApiError(null);
    setApiAnalysis(null);
    try {
      const result = await apiRequest<ApiHistoryAnalysisResponse>('/api/ai/api-history-analysis');
      if (!result.engine || !Array.isArray(result.recommendations)) {
        throw new Error('Local analyzer returned an invalid response');
      }
      setApiAnalysis(result);
    } catch (requestError: unknown) {
      setApiError(requestError instanceof Error ? requestError.message : 'API history analysis failed');
    } finally {
      setApiLoading(false);
    }
  };

  return (
    <main className="mx-auto max-w-3xl space-y-4 sm:space-y-6">
      <header className="rounded-xl border bg-white p-4 sm:p-6">
        <h1 className="text-xl font-bold sm:text-2xl">Optional local analysis</h1>
        <p className="mt-2 text-sm text-gray-600">
          This project-native rules engine uses no external AI service, model, or AI library. Enable it with AI_ENABLED=true.
          SEO checks are heuristics, not ranking guarantees, and results are never saved or applied automatically.
        </p>
      </header>
      <form onSubmit={submit} className="space-y-4 rounded-xl border bg-white p-4 sm:p-6">
        <label className="block text-sm font-medium">
          Page title
          <input required maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} className="mt-1 w-full rounded border px-3 py-2" />
        </label>
        <label className="block text-sm font-medium">
          Meta description
          <input maxLength={500} value={description} onChange={(event) => setDescription(event.target.value)} className="mt-1 w-full rounded border px-3 py-2" />
        </label>
        <label className="block text-sm font-medium">
          Target keywords
          <input maxLength={500} value={keywords} onChange={(event) => setKeywords(event.target.value)} className="mt-1 w-full rounded border px-3 py-2" />
        </label>
        <label className="block text-sm font-medium">
          Project ID for AgentKnowledgeBase context (optional)
          <input maxLength={24} value={projectId} onChange={(event) => setProjectId(event.target.value)} className="mt-1 w-full rounded border px-3 py-2 font-mono" />
        </label>
        <label className="block text-sm font-medium">
          Page content
          <textarea required maxLength={12000} rows={10} value={content} onChange={(event) => setContent(event.target.value)} className="mt-1 w-full rounded border px-3 py-2" />
        </label>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <button disabled={loading} className="rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-50">
          {loading ? 'Analyzing...' : 'Analyze SEO'}
        </button>
      </form>
      {analysis && (
        <section className="rounded-xl border bg-white p-4 sm:p-6">
          <h2 className="font-semibold">SEO checks: {analysis.score}/100</h2>
          <p className="mt-2 text-xs text-gray-500">Engine: {analysis.engine}; title {analysis.metrics.titleCharacters} chars; description {analysis.metrics.descriptionCharacters} chars; content {analysis.metrics.contentWords} words.</p>
          {analysis.knowledgeMatches.length > 0 && (
            <p className="mt-2 text-sm text-gray-600">Matched project knowledge: {analysis.knowledgeMatches.join(', ')}</p>
          )}
          <ul className="mt-4 space-y-2">
            {analysis.recommendations.map((item) => (
              <li key={item.code} className="break-words rounded border p-3 text-sm">
                <span className="mr-2 font-semibold uppercase">{item.priority}</span>{item.message}
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="space-y-4 rounded-xl border bg-white p-4 sm:p-6">
        <div>
          <h2 className="text-lg font-semibold">Analyze API history</h2>
          <p className="mt-1 text-sm text-gray-600">Summarizes up to the latest 500 records from ApiHistory locally.</p>
        </div>
        {apiError && <p role="alert" className="text-sm text-red-700">{apiError}</p>}
        <button onClick={() => void analyzeApiHistory()} disabled={apiLoading} className="rounded border px-4 py-2 disabled:opacity-50">
          {apiLoading ? 'Analyzing...' : 'Analyze API history'}
        </button>
        {apiAnalysis && (
          <div>
            <p className="break-words text-sm">Records: {apiAnalysis.analyzedRecords}; server errors: {apiAnalysis.serverErrorCount}; client errors: {apiAnalysis.clientErrorCount}; average duration: {apiAnalysis.averageDurationMs} ms.</p>
            <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
              {apiAnalysis.recommendations.map((item) => <li key={item}>{item}</li>)}
              {apiAnalysis.mostFrequentServerErrors.map((item) => (
                <li key={item.endpoint}>{item.endpoint}: {item.count} server errors</li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </main>
  );
}
`
  );

  await writeGeneratedFile(
    frontendSrc,
    'app/search/page.tsx',
    `"use client";

import { useState, type FormEvent } from 'react';
import { apiRequest } from '@/lib/api';

interface SearchResponse {
  query: string;
  page: number;
  limit: number;
  results: {
    knowledge: {
      items: Array<{ id: string; projectId: string; title: string; content: string }>;
      total: number;
    };
    apiHistory: {
      items: Array<{ id: string; endpoint: string; method: string; statusCode: number; durationMs: number; createdAt: string }>;
      total: number;
    };
  };
}

export default function SearchPage() {
  const [query, setQuery] = useState('');
  const [source, setSource] = useState<'all' | 'knowledge' | 'api-history'>('all');
  const [projectId, setProjectId] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<SearchResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const runSearch = async (requestedPage: number) => {
    if (!query.trim()) {
      setError('Enter a search phrase.');
      return;
    }
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({
      q: query.trim(),
      source,
      page: String(requestedPage),
      limit: '20'
    });
    if (source !== 'api-history' && projectId.trim()) params.set('projectId', projectId.trim());
    try {
      const response = await apiRequest<SearchResponse>(\`/api/search?\${params.toString()}\`);
      setResult(response);
      setPage(requestedPage);
    } catch (searchError: unknown) {
      setError(searchError instanceof Error ? searchError.message : 'Search failed');
    } finally {
      setLoading(false);
    }
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void runSearch(1);
  };

  const hasMore = result !== null && (source === 'all'
    ? result.results.knowledge.total > page * result.limit || result.results.apiHistory.total > page * result.limit
    : source === 'knowledge'
      ? result.results.knowledge.total > page * result.limit
      : result.results.apiHistory.total > page * result.limit);

  return (
    <main className="mx-auto max-w-5xl space-y-4 sm:space-y-6">
      <header className="rounded-xl border bg-white p-4 sm:p-6">
        <h1 className="text-xl font-bold sm:text-2xl">Project data search</h1>
        <p className="mt-2 text-sm text-gray-600">
          Searches AgentKnowledgeBase titles/content and ApiHistory endpoints/methods. Results are paginated separately by data source.
        </p>
      </header>
      <form onSubmit={submit} className="grid min-w-0 gap-4 rounded-xl border bg-white p-4 sm:grid-cols-2 sm:p-6">
        <label className="text-sm font-medium sm:col-span-2">
          Search phrase
          <input required maxLength={120} value={query} onChange={(event) => setQuery(event.target.value)} className="mt-1 w-full rounded border px-3 py-2" />
        </label>
        <label className="text-sm font-medium">
          Data source
          <select value={source} onChange={(event) => setSource(event.target.value as typeof source)} className="mt-1 w-full rounded border px-3 py-2">
            <option value="all">Knowledge and API history</option>
            <option value="knowledge">AgentKnowledgeBase</option>
            <option value="api-history">ApiHistory</option>
          </select>
        </label>
        <label className="text-sm font-medium">
          Project ID filter (knowledge only)
          <input maxLength={24} value={projectId} onChange={(event) => setProjectId(event.target.value)} className="mt-1 w-full rounded border px-3 py-2 font-mono" />
        </label>
        {error && <p role="alert" className="text-sm text-red-700 sm:col-span-2">{error}</p>}
        <button disabled={loading} className="w-fit rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-50">
          {loading ? 'Searching...' : 'Search'}
        </button>
      </form>
      {result && (
        <div className="space-y-5">
          {(source === 'all' || source === 'knowledge') && (
            <section className="space-y-3 rounded-xl border bg-white p-5">
              <h2 className="font-semibold">AgentKnowledgeBase ({result.results.knowledge.total})</h2>
              {result.results.knowledge.items.map((item) => (
                <article key={item.id} className="min-w-0 rounded border p-3">
                  <h3 className="break-words font-medium">{item.title}</h3>
                  <p className="mt-1 break-words whitespace-pre-wrap text-sm text-gray-600">{item.content}</p>
                  <p className="mt-2 font-mono text-xs text-gray-400">Project: {item.projectId}</p>
                </article>
              ))}
              {result.results.knowledge.total === 0 && <p className="text-sm text-gray-500">No matching knowledge records.</p>}
            </section>
          )}
          {(source === 'all' || source === 'api-history') && (
            <section className="space-y-3 rounded-xl border bg-white p-5">
              <h2 className="break-words font-semibold">ApiHistory ({result.results.apiHistory.total})</h2>
              {result.results.apiHistory.items.map((item) => (
                <article key={item.id} className="flex min-w-0 flex-wrap justify-between gap-2 rounded border p-3 text-sm">
                  <span className="break-all font-mono">{item.method} {item.endpoint}</span>
                  <span className="break-words">Status {item.statusCode} · {item.durationMs} ms · {new Date(item.createdAt).toLocaleString()}</span>
                </article>
              ))}
              {result.results.apiHistory.total === 0 && <p className="text-sm text-gray-500">No matching API history records.</p>}
            </section>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" disabled={loading || page <= 1} onClick={() => void runSearch(page - 1)} className="rounded border px-3 py-2 disabled:opacity-50">Previous</button>
            <span className="text-sm">Page {page}</span>
            <button type="button" disabled={loading || !hasMore} onClick={() => void runSearch(page + 1)} className="rounded border px-3 py-2 disabled:opacity-50">Next</button>
          </div>
        </div>
      )}
    </main>
  );
}
`
  );

  const workbenchTargets = COLLECTIONS.map((name) => {
    const { lower, pascal } = getNames(name);
    return `  { name: '${pascal}', endpoint: '/api/${lower}', readOnly: ${READ_ONLY_COLLECTIONS.includes(name)} }`;
  }).join(',\n');

  await writeGeneratedFile(
    frontendSrc,
    'app/workspace/api/page.tsx',
    `"use client";

import { useState, type FormEvent } from 'react';
import { apiFetch } from '@/lib/api';

type RequestMethod = 'GET' | 'POST' | 'PATCH' | 'DELETE';
const targets = [
${workbenchTargets}
];
const methods: RequestMethod[] = ['GET', 'POST', 'PATCH', 'DELETE'];

function formatResponse(text: string): string {
  if (!text) return '(empty response)';
  try {
    return JSON.stringify(JSON.parse(text) as unknown, null, 2);
  } catch {
    return text;
  }
}

export default function ApiWorkbenchPage() {
  const [targetIndex, setTargetIndex] = useState(0);
  const [method, setMethod] = useState<RequestMethod>('GET');
  const [recordId, setRecordId] = useState('');
  const [payload, setPayload] = useState('{}');
  const [responseStatus, setResponseStatus] = useState<number | null>(null);
  const [responseBody, setResponseBody] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const target = targets[targetIndex];
  const availableMethods = target.readOnly ? (['GET'] as const) : methods;
  const needsRecordId = method === 'PATCH' || method === 'DELETE';
  const supportsRecordId = method === 'GET' || needsRecordId;
  const enabled = process.env.NEXT_PUBLIC_ENABLE_API_WORKBENCH === 'true';

  const changeTarget = (index: number) => {
    setTargetIndex(index);
    setMethod('GET');
    setRecordId('');
    setResponseStatus(null);
    setResponseBody('');
    setError(null);
  };

  const execute = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!enabled || sending || (needsRecordId && !recordId.trim())) return;
    const mutating = method !== 'GET';
    const recordPath = supportsRecordId && recordId.trim() ? \`/\${recordId.trim()}\` : '';
    if (mutating && !window.confirm(\`\${method} \${target.endpoint}\${recordPath} will change data. Continue?\`)) return;

    let body: string | undefined;
    if (method === 'POST' || method === 'PATCH') {
      try {
        const parsed: unknown = JSON.parse(payload);
        if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
          throw new Error('Request body must be a JSON object');
        }
        body = JSON.stringify(parsed);
      } catch (requestError: unknown) {
        setError(requestError instanceof Error ? requestError.message : 'Invalid JSON request body');
        return;
      }
    }

    setSending(true);
    setError(null);
    setResponseStatus(null);
    setResponseBody('');
    try {
      const path = supportsRecordId && recordId.trim()
        ? \`/\${encodeURIComponent(recordId.trim())}\`
        : '';
      const endpoint = \`\${target.endpoint}\${path}\`;
      if (!endpoint.startsWith('/api/')) throw new Error('Only generated /api endpoints are allowed');
      const response = await apiFetch(endpoint, { method, ...(body ? { body } : {}) });
      const text = await response.text();
      setResponseStatus(response.status);
      setResponseBody(formatResponse(text));
      if (!response.ok) setError(\`Request failed with status \${response.status}\`);
    } catch (requestError: unknown) {
      setError(requestError instanceof Error ? requestError.message : 'API request failed');
    } finally {
      setSending(false);
    }
  };

  if (!enabled) {
    return (
      <main className="mx-auto max-w-3xl space-y-4 rounded-xl border bg-white p-4 sm:p-6">
        <h1 className="text-xl font-bold sm:text-2xl">API Workbench</h1>
        <p role="status" className="break-words text-sm text-gray-700">
          This development tool is disabled. Set NEXT_PUBLIC_ENABLE_API_WORKBENCH=&quot;true&quot; in .env.local and restart the frontend to enable it.
        </p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl space-y-4 sm:space-y-6">
      <header className="rounded-xl border bg-white p-4 sm:p-6">
        <h1 className="text-xl font-bold sm:text-2xl">API Workbench</h1>
        <p className="mt-2 text-sm text-gray-600">Test generated admin endpoints using the application session. Write requests require confirmation.</p>
      </header>
      <form onSubmit={execute} className="space-y-4 rounded-xl border bg-white p-4 sm:p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1 text-sm font-medium">
            Model
            <select value={targetIndex} onChange={(event) => changeTarget(Number(event.target.value))} className="w-full rounded border px-3 py-2">
              {targets.map((item, index) => <option key={item.endpoint} value={index}>{item.name}{item.readOnly ? ' (read-only)' : ''}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-sm font-medium">
            Method
            <select value={method} onChange={(event) => setMethod(event.target.value as RequestMethod)} className="w-full rounded border px-3 py-2">
              {availableMethods.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
        </div>
        {supportsRecordId && (
          <label className="block space-y-1 text-sm font-medium">
            Record ID{needsRecordId ? ' (required)' : ' (optional)'}
            <input required={needsRecordId} value={recordId} onChange={(event) => setRecordId(event.target.value)} className="w-full min-w-0 rounded border px-3 py-2 font-mono" />
          </label>
        )}
        {(method === 'POST' || method === 'PATCH') && (
          <label className="block space-y-1 text-sm font-medium">
            JSON body
            <textarea value={payload} onChange={(event) => setPayload(event.target.value)} rows={8} className="w-full min-w-0 rounded border px-3 py-2 font-mono text-sm" />
          </label>
        )}
        <button disabled={sending} className="rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-50">
          {sending ? 'Sending...' : \`Send \${method} \${target.endpoint}\${needsRecordId && recordId ? '/…' : ''}\`}
        </button>
        {error && <p role="alert" className="rounded bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        {responseStatus !== null && (
          <section aria-live="polite" className="space-y-2">
            <h2 className="font-semibold">Response: {responseStatus}</h2>
            <pre className="max-h-96 overflow-auto break-all whitespace-pre-wrap rounded bg-gray-950 p-3 text-xs text-gray-100 sm:p-4 sm:text-sm">{responseBody}</pre>
          </section>
        )}
      </form>
    </main>
  );
}
`
  );

  const workspaceCollectionNames = COLLECTIONS.map((name) => getNames(name).lower);
  await writeGeneratedFile(
    frontendSrc,
    'app/workspace/database/page.tsx',
    `"use client";

import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '@/lib/api';

interface DatabaseOverview {
  status: 'connected';
  checkedAt: string;
  totalRecords: number;
  collections: Record<string, number>;
}

const collectionNames = ${JSON.stringify(workspaceCollectionNames)};

export default function DatabaseOverviewPage() {
  const [overview, setOverview] = useState<DatabaseOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    setOverview(null);
    try {
      setOverview(await apiRequest<DatabaseOverview>('/api/workspace/database'));
    } catch (requestError: unknown) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load database overview');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  return (
    <main className="mx-auto max-w-5xl space-y-4 sm:space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-white p-4 sm:p-6">
        <div>
          <h1 className="text-xl font-bold sm:text-2xl">Database overview</h1>
          <p className="mt-1 text-sm text-gray-600">Aggregated record counts from the protected backend. No collection records are exposed here.</p>
        </div>
        <button onClick={() => void refresh()} disabled={loading} className="rounded border px-4 py-2 disabled:opacity-50">
          {loading ? 'Refreshing...' : 'Refresh'}
        </button>
      </header>
      {error && <p role="alert" className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {loading && !overview && <p role="status" className="rounded border bg-white p-6">Loading database status...</p>}
      {overview && (
        <>
          <section className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border bg-white p-5">
              <p className="text-sm text-gray-600">Database status</p>
              <p className="mt-2 text-xl font-bold text-green-700">Connected</p>
            </div>
            <div className="rounded-xl border bg-white p-5">
              <p className="text-sm text-gray-600">Total records</p>
              <p className="mt-2 text-xl font-bold">{overview.totalRecords.toLocaleString()}</p>
            </div>
          </section>
          <section className="rounded-xl border bg-white p-4 sm:p-6">
            <h2 className="text-lg font-semibold">Records by model</h2>
            <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {collectionNames.map((name) => (
                <div key={name} className="flex items-center justify-between rounded border p-3">
                  <dt className="capitalize">{name}</dt>
                  <dd className="font-mono font-semibold">{overview.collections[name].toLocaleString()}</dd>
                </div>
              ))}
            </dl>
          </section>
          <p className="text-xs text-gray-500">Last checked: {new Date(overview.checkedAt).toLocaleString()}</p>
        </>
      )}
    </main>
  );
}
`
  );

  const links =
    COLLECTIONS.map((name) => {
      const { lower, pascal } = getNames(name);
      return `  { name: '${pascal}', href: '/${lower}' }`;
    }).join(',\n') +
    `,
  { name: 'Search', href: '/search' },
  { name: 'AI SEO', href: '/ai' },
  { name: 'Database overview', href: '/workspace/database' },
  { name: 'API Workbench', href: '/workspace/api' }`;

  await writeGeneratedFile(
    frontendSrc,
    'components/ui/sidebar.tsx',
    `"use client";

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { apiRequest } from '@/lib/api';

const links = [
${links}
];

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const [authenticated, setAuthenticated] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
    if (pathname === '/login') return;
    void apiRequest<{ user: { id: string } }>('/api/auth/session')
      .then(() => setAuthenticated(true))
      .catch(() => setAuthenticated(false));
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [mobileOpen]);

  if (pathname === '/login') return null;

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-30 flex h-14 items-center justify-between border-b border-gray-700 bg-gray-900 px-4 text-gray-100 md:hidden">
        <Link href="/login" className="text-base font-bold">NextOps Admin</Link>
        <button
          type="button"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileOpen}
          aria-controls="primary-navigation"
          onClick={() => setMobileOpen((open) => !open)}
          className="rounded p-2 hover:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-400"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </header>
      {mobileOpen && (
        <button
          type="button"
          aria-label="Close navigation menu"
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-30 bg-black/50 md:hidden"
        />
      )}
      <aside className={\`fixed inset-y-0 left-0 z-40 flex w-72 max-w-[85vw] flex-col bg-gray-900 text-gray-200 transition-transform duration-200 md:z-20 md:w-64 md:max-w-none md:translate-x-0 \${mobileOpen ? 'translate-x-0' : '-translate-x-full'}\`}>
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-gray-700 px-5 md:h-auto md:py-5">
          <Link href="/login" className="text-lg font-bold">NextOps Admin</Link>
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setMobileOpen(false)}
            className="rounded p-2 hover:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-400 md:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <nav id="primary-navigation" aria-label="Main navigation" className="flex-1 space-y-1 overflow-y-auto p-3">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setMobileOpen(false)}
              aria-current={pathname === link.href ? 'page' : undefined}
              className={\`block rounded px-3 py-2.5 text-sm hover:bg-gray-800 \${pathname === link.href ? 'bg-blue-700 text-white' : ''}\`}
            >
              {link.name}
            </Link>
          ))}
        </nav>
        {authenticated && (
          <button
            className="shrink-0 border-t border-gray-700 p-4 text-left text-sm hover:bg-gray-800"
            onClick={async () => {
              setError(null);
              try {
                await apiRequest<{ success: true }>('/api/auth/logout', { method: 'POST' });
                setAuthenticated(false);
                setMobileOpen(false);
                router.replace('/login');
              } catch (logoutError: unknown) {
                setError(logoutError instanceof Error ? logoutError.message : 'Sign out failed');
              }
            }}
          >
            Sign out
          </button>
        )}
        {error && <p role="alert" className="shrink-0 border-t border-gray-700 p-3 text-sm text-red-300">{error}</p>}
      </aside>
    </>
  );
}
`
  );

  await writeGeneratedFile(
    frontendSrc,
    'app/layout.tsx',
    `import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Sidebar from '@/components/ui/sidebar';
import './globals.css';

export const metadata: Metadata = {
  title: 'NextOps Admin',
  description: 'Administration UI for the NextOps backend'
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-gray-50 text-gray-900">
        <Sidebar />
        <div className="min-h-screen min-w-0 px-4 pb-6 pt-20 sm:px-6 md:ml-64 md:pt-6">{children}</div>
      </body>
    </html>
  );
}
`
  );

  await writeGeneratedFile(
    frontendSrc,
    'app/globals.css',
    `@tailwind base;
@tailwind components;
@tailwind utilities;

html, body { min-height: 100%; width: 100%; }
body { margin: 0; font-family: Arial, Helvetica, sans-serif; }
*, *::before, *::after { box-sizing: border-box; }
`
  );

  console.log(`Generated frontend with shared schema, authenticated CRUD hooks, forms, and build configuration for ${COLLECTIONS.length} models.`);
}

bootstrapFrontend().catch((error) => {
  console.error('Frontend generation failed:', error);
  process.exitCode = 1;
});