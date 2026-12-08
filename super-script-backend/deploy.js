import fs from 'fs/promises';
import path from 'path';
import { COLLECTIONS, DTO_FIELDS, READ_ONLY_COLLECTIONS, getNames } from '../scaffold-schema.js';

const PROJECT_NAME = 'nextops';
const DATE_FIELDS = Object.fromEntries(
  Object.entries(DTO_FIELDS).map(([model, fields]) => [
    model,
    fields.filter((field) => field.kind === 'date').map((field) => field.name)
  ])
);
const SAFE_RESPONSE_FIELDS = {
  account: ['id', 'userId', 'type', 'provider', 'providerAccountId', 'expires_at', 'token_type', 'scope', 'session_state'],
  apihistory: ['id', 'endpoint', 'method', 'statusCode', 'durationMs', 'createdAt'],
  order: ['id', 'userId', 'status', 'paymentStatus', 'paymentMethod', 'paymentId', 'totalAmount', 'currency', 'shippingAddress', 'createdAt', 'updatedAt'],
  session: ['id', 'userId', 'expires'],
  user: ['id', 'name', 'email', 'emailVerified', 'image', 'role', 'createdAt', 'updatedAt'],
  verificationtoken: ['id', 'identifier', 'expires'],
  webhookconfig: ['id', 'projectId', 'url', 'events', 'isActive', 'createdAt', 'updatedAt']
};

function renderDtoFields(className, fields) {
  const validatorNames = new Set();
  const propertyLines = fields.map(({ name, type, optional, validators }) => {
    const decorators = validators.map((validator) => {
      const match = validator.match(/^([A-Za-z]+)\(/);
      if (match) validatorNames.add(match[1]);
      return `  @${validator}`;
    });
    if (optional) {
      validatorNames.add('IsOptional');
      decorators.unshift('  @IsOptional()');
    }
    return `${decorators.join('\n')}\n  ${name}${optional ? '?' : '!'}: ${type};`;
  });
  const transformerImport = [...validatorNames].some((name) => name === 'Type');
  const imports =
    `import { ${[...validatorNames].filter((name) => name !== 'Type').sort().join(', ')} } from 'class-validator';\n` +
    (transformerImport ? `import { Type } from 'class-transformer';\n` : '');
  return `${imports}\nexport class ${className} {\n${propertyLines.join('\n\n')}\n}\n`;
}

async function writeFileIfMissing(filePath, content) {
  try {
    await fs.writeFile(filePath, content, { flag: 'wx' });
  } catch (error) {
    const err = error instanceof Error ? /** @type {NodeJS.ErrnoException} */ (error) : null;
    if (err?.code !== 'EEXIST') {
      throw error;
    }
  }
}

async function bootstrapPlatform() {
  const rootDir = process.cwd();
  const backendDir = path.join(rootDir, `${PROJECT_NAME}-backend`);
  const srcPath = path.join(backendDir, 'src');

  console.log(`\n🪐 [NextOps CLI] Запуск автоматичного розгортання платформи Enterprise...`);

  console.log(' ⚙ Створення файлів конфігурації .env.example та .gitignore...');
  await fs.mkdir(backendDir, { recursive: true });

  const envContent = `DATABASE_URL="mongodb+srv://<username>:<password>@<cluster>/<database>?retryWrites=true&w=majority"
JWT_SECRET="replace-with-a-random-secret-of-at-least-32-characters"
PORT=3001
FRONTEND_URL="http://localhost:3000"
AUTH_COOKIE_SAME_SITE="lax"
ALLOW_PUBLIC_REGISTRATION="false"
AI_ENABLED="false"
API_HISTORY_RETENTION_DAYS="30"
`;
  await fs.writeFile(path.join(backendDir, '.env.example'), envContent);
  await writeFileIfMissing(path.join(backendDir, '.gitignore'), `.env\nnode_modules/\ndist/\n.nestjs/\n`);

  console.log(' Створення системних та доменних папок платформи...');

  const staticFolders = [
    `${PROJECT_NAME}-backend/src/auth/dto`,
    `${PROJECT_NAME}-backend/src/auth/strategies`,
    `${PROJECT_NAME}-backend/src/auth/guards`,
    `${PROJECT_NAME}-backend/src/common/pipes`,
    `${PROJECT_NAME}-backend/src/common/utils`,
    `${PROJECT_NAME}-backend/src/config`,
    `${PROJECT_NAME}-backend/src/prisma`,
    `${PROJECT_NAME}-backend/scripts`
  ];

  for (const f of staticFolders) {
    await fs.mkdir(path.join(rootDir, f), { recursive: true });
  }

  for (const name of COLLECTIONS) {
    const { lower } = getNames(name);
    await fs.mkdir(path.join(srcPath, lower, 'dto'), { recursive: true });
  }

  const packageJsonContent = `{
  "name": "nextops-backend",
  "version": "1.0.0",
  "private": true,
  "scripts": {
    "build": "nest build",
    "start": "nest start",
    "start:dev": "nest start --watch",
    "start:prod": "node dist/main",
    "admin:create": "node scripts/create-admin.js",
    "prisma:generate": "dotenv -e .env -- prisma generate",
    "prisma:validate": "dotenv -e .env -- prisma validate",
    "prisma:push": "dotenv -e .env -- prisma db push"
  },
  "dependencies": {
    "@nestjs/common": "^10.4.15",
    "@nestjs/config": "^3.3.0",
    "@nestjs/core": "^10.4.15",
    "@nestjs/jwt": "^10.2.0",
    "@nestjs/mapped-types": "^2.0.6",
    "@nestjs/passport": "^10.0.3",
    "@nestjs/platform-express": "^10.4.15",
    "@prisma/client": "^6.2.1",
    "argon2": "^0.41.1",
    "cookie-parser": "^1.4.7",
    "class-transformer": "^0.5.1",
    "class-validator": "^0.14.1",
    "dotenv": "^16.4.7",
    "express-rate-limit": "^7.5.0",
    "helmet": "^8.0.0",
    "passport": "^0.7.0",
    "passport-jwt": "^4.0.1",
    "reflect-metadata": "^0.2.2",
    "rxjs": "^7.8.1"
  },
  "devDependencies": {
    "@nestjs/cli": "^10.4.9",
    "@nestjs/schematics": "^10.2.3",
    "@types/cookie-parser": "^1.4.8",
    "@types/express": "^4.17.21",
    "@types/node": "^20.17.10",
    "@types/passport": "^1.0.17",
    "@types/passport-jwt": "^4.0.1",
    "dotenv-cli": "^8.0.0",
    "prisma": "^6.2.1",
    "typescript": "^5.7.2"
  }
}
`;
  await fs.writeFile(path.join(backendDir, 'package.json'), packageJsonContent);

  await fs.writeFile(
    path.join(backendDir, 'tsconfig.json'),
    `{
  "compilerOptions": {
    "module": "commonjs",
    "declaration": true,
    "removeComments": true,
    "emitDecoratorMetadata": true,
    "experimentalDecorators": true,
    "allowSyntheticDefaultImports": true,
    "target": "ES2021",
    "sourceMap": true,
    "outDir": "./dist",
    "rootDir": "./src",
    "baseUrl": "./",
    "incremental": true,
    "skipLibCheck": true,
    "strictNullChecks": false,
    "noImplicitAny": false,
    "strictBindCallApply": true,
    "forceConsistentCasingInFileNames": true,
    "noFallthroughCasesInSwitch": true,
    "esModuleInterop": true
  }
}
`
  );

  await fs.writeFile(
    path.join(backendDir, 'nest-cli.json'),
    `{
  "$schema": "https://json.schemastore.org/nest-cli",
  "collection": "@nestjs/schematics",
  "sourceRoot": "src"
}
`
  );

  await fs.writeFile(
    path.join(backendDir, 'scripts', 'create-admin.js'),
    `require('dotenv').config();
const readline = require('node:readline');
const { PrismaClient } = require('@prisma/client');
const argon2 = require('argon2');

function getSafeErrorMessage(error) {
  if (error instanceof Error && typeof error.message === 'string') {
    return error.message.slice(0, 300);
  }
  return 'Unexpected error';
}

function readPasswordFromStdin() {
  return new Promise((resolve, reject) => {
    if (process.stdin.isTTY) {
      const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout
      });
      rl.question('Enter bootstrap admin password (12-128 chars): ', (answer) => {
        rl.close();
        resolve(answer);
      });
      rl.on('error', reject);
      return;
    }

    let data = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => {
      data += chunk;
    });
    process.stdin.on('end', () => {
      resolve(data.replace(/\\r?\\n$/, ''));
    });
    process.stdin.on('error', reject);
  });
}

async function main() {
  const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
  const envPassword = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  const password = typeof envPassword === 'string' && envPassword.length > 0
    ? envPassword
    : await readPasswordFromStdin();

  if (!email || !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) {
    throw new Error('Set a valid BOOTSTRAP_ADMIN_EMAIL before running npm run admin:create.');
  }
  if (!password || password.length < 12 || password.length > 128) {
    throw new Error('Provide a bootstrap admin password between 12 and 128 characters.');
  }

  const prisma = new PrismaClient();
  try {
    const existingAdmin = await prisma.user.findFirst({ where: { role: 'ADMIN' }, select: { id: true } });
    if (existingAdmin) {
      throw new Error('An ADMIN account already exists; refusing to create another bootstrap admin.');
    }

    const existingUser = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (existingUser) {
      throw new Error('That email already belongs to an account; refusing to change an existing user.');
    }

    const passwordHash = await argon2.hash(password);
    await prisma.user.create({
      data: { email, passwordHash, role: 'ADMIN' }
    });
    console.log(\`Bootstrap administrator \${email} is ready.\`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error('Admin bootstrap failed:', getSafeErrorMessage(error));
  process.exitCode = 1;
});
`
  );

  // 3. Запис Enterprise-схеми Prisma
  console.log(' Запис NoSQL схеми у schema.prisma...');
  const schemaContent = `datasource db {
  provider = "mongodb"
  url      = env("DATABASE_URL")
}

generator client {
  provider = "prisma-client-js"
}

model User {
  id            String         @id @default(auto()) @map("_id") @db.ObjectId
  name          String?
  email         String         @unique
  emailVerified DateTime?
  image         String?
  passwordHash  String?
  role          String         @default("USER")
  createdAt     DateTime       @default(now())
  updatedAt     DateTime       @updatedAt
  accounts      Account[]
  sessions      Session[]
  projects      Project[]
  reviews       Review[]
  userAiBudgets UserAiBudget[]
}

model Account {
  id                String  @id @default(auto()) @map("_id") @db.ObjectId
  userId            String  @db.ObjectId
  type              String
  provider          String
  providerAccountId String
  refresh_token     String?
  access_token      String?
  expires_at        Int?
  token_type        String?
  scope             String?
  id_token          String?
  session_state     String?
  user              User    @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([provider, providerAccountId])
}

model Session {
  id           String   @id @default(auto()) @map("_id") @db.ObjectId
  sessionToken String   @unique
  userId       String   @db.ObjectId
  expires      DateTime
  user         User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([expires])
}

model VerificationToken {
  id         String   @id @default(auto()) @map("_id") @db.ObjectId
  identifier String
  token      String   @unique
  expires    DateTime

  @@unique([identifier, token])
}

model Project {
  id                  String               @id @default(auto()) @map("_id") @db.ObjectId
  userId              String               @db.ObjectId
  name                String
  description         String?
  createdAt           DateTime             @default(now())
  updatedAt           DateTime             @updatedAt
  user                User                 @relation(fields: [userId], references: [id], onDelete: Cascade)
  agentKnowledgeBases AgentKnowledgeBase[]
  webhookConfigs      WebhookConfig[]
}

model AgentKnowledgeBase {
  id        String  @id @default(auto()) @map("_id") @db.ObjectId
  title     String
  content   String
  projectId String  @db.ObjectId
  project   Project @relation(fields: [projectId], references: [id], onDelete: Cascade)

  @@index([projectId])
}

model UserAiBudget {
  id          String @id @default(auto()) @map("_id") @db.ObjectId
  userId      String @db.ObjectId
  totalBudget Float
  usedBudget  Float  @default(0)
  currency    String @default("USD")
  user        User   @relation(fields: [userId], references: [id], onDelete: Cascade)
}

model Category {
  id          String     @id @default(auto()) @map("_id") @db.ObjectId
  name        String
  slug        String     @unique
  description String?
  parentId    String?    @db.ObjectId
  parent      Category?  @relation("CategoryToCategory", fields: [parentId], references: [id], onDelete: NoAction, onUpdate: NoAction)
  children    Category[] @relation("CategoryToCategory")
  products    Product[]
}

model Product {
  id             String      @id @default(auto()) @map("_id") @db.ObjectId
  name           String
  slug           String      @unique
  description    String?
  price          Float
  compareAtPrice Float?
  images         String[]
  isActive       Boolean     @default(true)
  categoryId     String      @db.ObjectId
  category       Category    @relation(fields: [categoryId], references: [id])
  reviews        Review[]
  orderItems     OrderItem[]
  warehouseId    String?     @db.ObjectId
  warehouse      Warehouse?  @relation(fields: [warehouseId], references: [id])
  createdAt      DateTime    @default(now())
  updatedAt      DateTime    @updatedAt
}

model Warehouse {
  id          String    @id @default(auto()) @map("_id") @db.ObjectId
  name        String
  location    String
  description String?
  products    Product[]
}

model Review {
  id        String   @id @default(auto()) @map("_id") @db.ObjectId
  userId    String   @db.ObjectId
  productId String   @db.ObjectId
  rating    Int
  comment   String?
  createdAt DateTime @default(now())
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  product   Product  @relation(fields: [productId], references: [id], onDelete: Cascade)
}

model Order {
  id                 String      @id @default(auto()) @map("_id") @db.ObjectId
  userId             String?     @db.ObjectId
  status             String      @default("PENDING")
  paymentStatus      String      @default("UNPAID")
  paymentMethod      String      @default("CARD")
  paymentId          String?
  paymentRawResponse String?
  totalAmount        Float
  currency           String      @default("UAH")
  shippingAddress    Json
  createdAt          DateTime    @default(now())
  updatedAt          DateTime    @updatedAt
  items              OrderItem[]
  payments           Payment[]
}

model OrderItem {
  id        String  @id @default(auto()) @map("_id") @db.ObjectId
  orderId   String  @db.ObjectId
  productId String  @db.ObjectId
  quantity  Int
  price     Float
  order     Order   @relation(fields: [orderId], references: [id], onDelete: Cascade)
  product   Product @relation(fields: [productId], references: [id])
}

model Payment {
  id                String   @id @default(auto()) @map("_id") @db.ObjectId
  orderId           String   @db.ObjectId
  provider          String
  providerPaymentId String?
  status            String   @default("PENDING")
  amount            Float
  currency          String   @default("UAH")
  method            String?
  createdAt         DateTime @default(now())
  updatedAt         DateTime @updatedAt
  order             Order    @relation(fields: [orderId], references: [id], onDelete: Cascade)
}

model WebhookConfig {
  id        String   @id @default(auto()) @map("_id") @db.ObjectId
  projectId String   @db.ObjectId
  url       String
  secret    String?
  events    String[]
  isActive  Boolean  @default(true)
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  project   Project  @relation(fields: [projectId], references: [id], onDelete: Cascade)
}

model ApiHistory {
  id         String   @id @default(auto()) @map("_id") @db.ObjectId
  endpoint   String
  method     String
  statusCode Int
  durationMs Int
  createdAt  DateTime @default(now())

  @@index([createdAt])
}
`;

  const prismaFolder = path.join(backendDir, 'prisma');
  await fs.mkdir(prismaFolder, { recursive: true });
  await fs.writeFile(path.join(prismaFolder, 'schema.prisma'), schemaContent);

  const safeErrorUtilContent = `export function getSafeErrorMessage(error: unknown): string {
  if (error instanceof Error && typeof error.message === 'string') {
    return error.message.slice(0, 300);
  }
  return 'Unexpected error';
}
`;
  await fs.writeFile(path.join(srcPath, 'common', 'utils', 'safe-error.util.ts'), safeErrorUtilContent);

  const prismaServiceContent = `import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit() { await this.$connect(); }
  async onModuleDestroy() { await this.$disconnect(); }
}
`;
  await fs.writeFile(path.join(srcPath, 'prisma', 'prisma.service.ts'), prismaServiceContent);

  const prismaModuleContent = `import { Module, Global } from '@nestjs/common';
import { PrismaService } from './prisma.service';

@Global()
@Module({ providers: [PrismaService], exports: [PrismaService] })
export class PrismaModule {}
`;
  await fs.writeFile(path.join(srcPath, 'prisma', 'prisma.module.ts'), prismaModuleContent);

  await fs.writeFile(
    path.join(srcPath, 'auth', 'roles.decorator.ts'),
    `import { SetMetadata } from '@nestjs/common';

export const ROLES_KEY = 'roles';
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);
`
  );

  await fs.writeFile(
    path.join(srcPath, 'auth', 'guards', 'roles.guard.ts'),
    `import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../roles.decorator';

interface AuthenticatedRequest {
  user?: { role?: string };
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass()
    ]);
    if (!roles?.length) return true;
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    return Boolean(request.user?.role && roles.includes(request.user.role));
  }
}
`
  );

  await fs.writeFile(
    path.join(srcPath, 'common', 'pipes', 'parse-mongo-id.pipe.ts'),
    `import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

@Injectable()
export class ParseMongoIdPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (!/^[a-fA-F0-9]{24}$/.test(value)) {
      throw new BadRequestException('Некоректний MongoDB ID');
    }
    return value;
  }
}
`
  );

  await fs.writeFile(
    path.join(srcPath, 'auth', 'cookie-options.ts'),
    `import type { CookieOptions } from 'express';

export const AUTH_COOKIE_NAME = 'nextops_access_token';

export function getAuthCookieOptions(): CookieOptions {
  const sameSiteSetting = process.env.AUTH_COOKIE_SAME_SITE ?? 'lax';
  if (sameSiteSetting !== 'lax' && sameSiteSetting !== 'none') {
    throw new Error('AUTH_COOKIE_SAME_SITE must be "lax" or "none"');
  }
  const sameSite = sameSiteSetting;
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production' || sameSite === 'none',
    sameSite,
    path: '/',
    maxAge: 15 * 60 * 1000
  };
}
`
  );

  await fs.writeFile(
    path.join(srcPath, 'auth', 'guards', 'csrf.guard.ts'),
    `import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';

interface OriginRequest {
  method: string;
  headers: {
    origin?: string;
    referer?: string;
  };
}

@Injectable()
export class CsrfGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<OriginRequest>();
    if (['GET', 'HEAD', 'OPTIONS'].includes(request.method.toUpperCase())) return true;

    const configuredFrontend = process.env.FRONTEND_URL;
    if (!configuredFrontend) throw new ForbiddenException('FRONTEND_URL is required for cookie-authenticated requests');

    let expectedOrigin: string;
    try {
      expectedOrigin = new URL(configuredFrontend).origin;
    } catch {
      throw new ForbiddenException('FRONTEND_URL is invalid');
    }

    const source = request.headers.origin || request.headers.referer;
    if (!source) throw new ForbiddenException('Origin header is required');

    let requestOrigin: string;
    try {
      requestOrigin = new URL(source).origin;
    } catch {
      throw new ForbiddenException('Request origin is invalid');
    }

    if (requestOrigin !== expectedOrigin) throw new ForbiddenException('Cross-origin request rejected');
    return true;
  }
}
`
  );

  console.log(' Prisma schema збережено. Після встановлення залежностей виконайте: npm run prisma:generate');

  console.log(' 🦾 Інтеграція CRUD компонентів у доменні папки платформи...');

  for (const name of COLLECTIONS) {
    const { lower, pascal, camel } = getNames(name);
    const baseDir = path.join(srcPath, lower);
    const isUser = lower === 'user';
    const safeFields = SAFE_RESPONSE_FIELDS[lower];
    const safePickType = safeFields
      ? `Pick<${pascal}, ${safeFields.map((field) => `'${field}'`).join(' | ')}>`
      : pascal;
    const controllerRecordType = safePickType;
    const isReadOnly = READ_ONLY_COLLECTIONS.includes(pascal);

    const createDto = renderDtoFields(`Create${pascal}Dto`, DTO_FIELDS[lower]);
    const updateDto = `import { PartialType } from '@nestjs/mapped-types';\nimport { Create${pascal}Dto } from './create-${lower}.dto';\n\nexport class Update${pascal}Dto extends PartialType(Create${pascal}Dto) {}\n`;
    await fs.writeFile(path.join(baseDir, 'dto', `create-${lower}.dto.ts`), createDto);
    await fs.writeFile(path.join(baseDir, 'dto', `update-${lower}.dto.ts`), updateDto);

    const dateFields = JSON.stringify(DATE_FIELDS[lower] || []);
    const recordType = safePickType;
    const responseSelect = safeFields
      ? `, select: { ${safeFields.map((field) => `${field}: true`).join(', ')} }`
      : '';
    const importedModelTypes = safeFields ? `, ${pascal}` : '';

    const serviceContent = `import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma${importedModelTypes} } from '@prisma/client';
import { Create${pascal}Dto } from './dto/create-${lower}.dto';
import { Update${pascal}Dto } from './dto/update-${lower}.dto';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ${pascal}Service {
  constructor(private readonly prisma: PrismaService) {}

  private prepareData(dto: object): Record<string, unknown> {
    const data: Record<string, unknown> = { ...dto };
    ${isUser ? "if (typeof data.email === 'string') data.email = data.email.trim().toLowerCase();" : ''}
    for (const field of ${dateFields}) {
      const value = data[field];
      if (typeof value === 'string') {
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) {
          throw new BadRequestException(\`Некоректна дата у полі \${field}\`);
        }
        data[field] = date;
      }
    }
    return data;
  }

  private async execute<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') throw new ConflictException('Запис із такими унікальними даними вже існує');
        if (error.code === 'P2003') throw new BadRequestException('Вказане пов’язане значення не існує');
        if (error.code === 'P2025') throw new NotFoundException('Запис не знайдено');
      }
      throw error;
    }
  }

  async create(dto: Create${pascal}Dto): Promise<${recordType}> {
    return this.execute(() => this.prisma.${camel}.create({
      data: this.prepareData(dto) as Prisma.${pascal}UncheckedCreateInput${responseSelect ? `,\n      ${responseSelect.replace(/^, /, '')}` : ''}
    }));
  }

  async findAll(): Promise<${recordType}[]> {
    return this.execute(() => this.prisma.${camel}.findMany({${responseSelect.replace(/^, /, '')}}));
  }

  async findOne(id: string): Promise<${recordType}> {
    const item = await this.execute(() => this.prisma.${camel}.findUnique({
      where: { id }${responseSelect}
    }));
    if (!item) throw new NotFoundException(\`Запис з ID \${id} не знайдено\`);
    return item;
  }

  async update(id: string, dto: Update${pascal}Dto): Promise<${recordType}> {
    if (Object.keys(dto).length === 0) {
      throw new BadRequestException('Для оновлення передайте хоча б одне поле');
    }
    return this.execute(() => this.prisma.${camel}.update({
      where: { id },
      data: this.prepareData(dto) as Prisma.${pascal}UncheckedUpdateInput${responseSelect ? `,\n      ${responseSelect.replace(/^, /, '')}` : ''}
    }));
  }

  async remove(id: string): Promise<${recordType}> {
    return this.execute(() => this.prisma.${camel}.delete({
      where: { id }${responseSelect}
    }));
  }
}
`;
    await fs.writeFile(path.join(baseDir, `${lower}.service.ts`), serviceContent);

    const controllerMutations = isReadOnly
      ? ''
      : `
  @Post()
  create(@Body() dto: Create${pascal}Dto): Promise<${controllerRecordType}> { return this.service.create(dto); }

  @Patch(':id')
  update(@Param('id', ParseMongoIdPipe) id: string, @Body() dto: Update${pascal}Dto): Promise<${controllerRecordType}> { return this.service.update(id, dto); }

  @Delete(':id')
  remove(@Param('id', ParseMongoIdPipe) id: string): Promise<${controllerRecordType}> { return this.service.remove(id); }
`;

    const controllerContent = `import { Controller, Get, Post, Body, Param, Delete, Patch, UseGuards } from '@nestjs/common';
import { ${pascal}Service } from './${lower}.service';
import { Create${pascal}Dto } from './dto/create-${lower}.dto';
import { Update${pascal}Dto } from './dto/update-${lower}.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { ParseMongoIdPipe } from '../common/pipes/parse-mongo-id.pipe';
import type { ${pascal} } from '@prisma/client';

@Controller('${lower}')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class ${pascal}Controller {
  constructor(private readonly service: ${pascal}Service) {}

  @Get()
  findAll(): Promise<${controllerRecordType}[]> { return this.service.findAll(); }

  @Get(':id')
  findOne(@Param('id', ParseMongoIdPipe) id: string): Promise<${controllerRecordType}> { return this.service.findOne(id); }
${controllerMutations}
}
`;
    await fs.writeFile(path.join(baseDir, `${lower}.controller.ts`), controllerContent);

    const moduleContent = `import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ${pascal}Service } from './${lower}.service';
import { ${pascal}Controller } from './${lower}.controller';

@Module({
  imports: [AuthModule],
  controllers: [${pascal}Controller],
  providers: [${pascal}Service],
  exports: [${pascal}Service]
})
export class ${pascal}Module {}
`;
    await fs.writeFile(path.join(baseDir, `${lower}.module.ts`), moduleContent);
  }

  const registerDtoContent = `import { IsEmail, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class RegisterDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  name?: string;

  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @MinLength(12)
  @MaxLength(128)
  password!: string;
}
`;
  await fs.writeFile(path.join(srcPath, 'auth', 'dto', 'register.dto.ts'), registerDtoContent);

  const loginDtoContent = `import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @MinLength(12)
  @MaxLength(128)
  password!: string;
}
`;
  await fs.writeFile(path.join(srcPath, 'auth', 'dto', 'login.dto.ts'), loginDtoContent);

  const aiDtoContent = `import { IsMongoId, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class SeoAnalysisDto {
  @IsOptional()
  @IsMongoId()
  projectId?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(12000)
  content!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  keywords?: string;
}
`;
  await fs.mkdir(path.join(srcPath, 'ai', 'dto'), { recursive: true });
  await fs.writeFile(path.join(srcPath, 'ai', 'dto', 'seo-analysis.dto.ts'), aiDtoContent);

  const searchDtoContent = `import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsMongoId, IsNotEmpty, IsOptional, IsString, Max, Min, MinLength, MaxLength } from 'class-validator';

export class SearchDto {
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @IsNotEmpty()
  @MinLength(1)
  @MaxLength(120)
  q!: string;

  @IsOptional()
  @IsIn(['all', 'knowledge', 'api-history'])
  source?: 'all' | 'knowledge' | 'api-history';

  @IsOptional()
  @IsMongoId()
  projectId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  page = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit = 20;
}
`;
  await fs.mkdir(path.join(srcPath, 'search', 'dto'), { recursive: true });
  await fs.writeFile(path.join(srcPath, 'search', 'dto', 'search.dto.ts'), searchDtoContent);

  const searchServiceContent = `import { BadRequestException, Injectable, OnModuleInit } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SearchDto } from './dto/search.dto';

interface RawSearchPage {
  ids: string[];
  total: number;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function readObjectId(value: unknown): string | null {
  if (typeof value === 'string') return value;
  const objectId = asRecord(value)?.$oid;
  return typeof objectId === 'string' ? objectId : null;
}

@Injectable()
export class SearchService implements OnModuleInit {
  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit(): Promise<void> {
    await this.prisma.$runCommandRaw({
      createIndexes: 'AgentKnowledgeBase',
      indexes: [{
        key: { title: 'text', content: 'text' },
        name: 'agent_knowledge_text_search',
        default_language: 'none',
        weights: { title: 10, content: 1 }
      }]
    });
    await this.prisma.$runCommandRaw({
      createIndexes: 'ApiHistory',
      indexes: [{
        key: { endpoint: 'text', method: 'text' },
        name: 'api_history_text_search',
        default_language: 'none'
      }]
    });
  }

  private async searchCollection(
    collection: 'AgentKnowledgeBase' | 'ApiHistory',
    query: string,
    page: number,
    limit: number,
    projectId?: string
  ): Promise<RawSearchPage> {
    const filter: Prisma.InputJsonObject = {
      $text: { $search: query },
      ...(collection === 'AgentKnowledgeBase' && projectId ? { projectId: { $oid: projectId } } : {})
    };
    const [findResult, countResult] = await Promise.all([
      this.prisma.$runCommandRaw({
        find: collection,
        filter,
        projection: { _id: 1, score: { $meta: 'textScore' } },
        sort: { score: { $meta: 'textScore' } },
        skip: (page - 1) * limit,
        limit
      }),
      this.prisma.$runCommandRaw({ count: collection, query: filter })
    ]);

    const cursor = asRecord(asRecord(findResult)?.cursor);
    const firstBatch = cursor?.firstBatch;
    const ids = Array.isArray(firstBatch)
      ? firstBatch.map((entry) => readObjectId(asRecord(entry)?._id)).filter((id): id is string => id !== null)
      : [];
    const total = asRecord(countResult)?.n;
    if (typeof total !== 'number') {
      throw new Error(\`MongoDB returned an invalid count response for \${collection} search\`);
    }
    return { ids, total };
  }

  async search(dto: SearchDto) {
    const query = dto.q.trim();
    if (!query) throw new BadRequestException('Search query cannot be empty');
    const source = dto.source ?? 'all';
    const includeKnowledge = source === 'all' || source === 'knowledge';
    const includeApiHistory = source === 'all' || source === 'api-history';

    const [knowledgePage, apiHistoryPage] = await Promise.all([
      includeKnowledge
        ? this.searchCollection('AgentKnowledgeBase', query, dto.page, dto.limit, dto.projectId)
        : Promise.resolve({ ids: [], total: 0 }),
      includeApiHistory
        ? this.searchCollection('ApiHistory', query, dto.page, dto.limit)
        : Promise.resolve({ ids: [], total: 0 })
    ]);
    const [knowledgeRecords, apiHistoryRecords] = await Promise.all([
      knowledgePage.ids.length > 0
        ? this.prisma.agentKnowledgeBase.findMany({
          where: { id: { in: knowledgePage.ids } },
          select: { id: true, projectId: true, title: true, content: true }
        })
        : Promise.resolve([]),
      apiHistoryPage.ids.length > 0
        ? this.prisma.apiHistory.findMany({
          where: { id: { in: apiHistoryPage.ids } },
          select: { id: true, endpoint: true, method: true, statusCode: true, durationMs: true, createdAt: true }
        })
        : Promise.resolve([])
    ]);
    const knowledgeById = new Map(knowledgeRecords.map((entry) => [entry.id, entry]));
    const apiHistoryById = new Map(apiHistoryRecords.map((entry) => [entry.id, entry]));

    return {
      query,
      page: dto.page,
      limit: dto.limit,
      results: {
        knowledge: {
          items: knowledgePage.ids
            .map((id) => knowledgeById.get(id))
            .filter((entry) => entry !== undefined)
            .map((entry) => ({ ...entry, content: entry.content.slice(0, 1000) })),
          total: knowledgePage.total
        },
        apiHistory: {
          items: apiHistoryPage.ids
            .map((id) => apiHistoryById.get(id))
            .filter((entry) => entry !== undefined),
          total: apiHistoryPage.total
        }
      }
    };
  }
}
`;
  await fs.writeFile(path.join(srcPath, 'search', 'search.service.ts'), searchServiceContent);

  const searchControllerContent = `import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { SearchDto } from './dto/search.dto';
import { SearchService } from './search.service';

@Controller('search')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  @Get()
  search(@Query() dto: SearchDto) {
    return this.searchService.search(dto);
  }
}
`;
  await fs.writeFile(path.join(srcPath, 'search', 'search.controller.ts'), searchControllerContent);

  const searchModuleContent = `import { Module } from '@nestjs/common';
import { SearchController } from './search.controller';
import { SearchService } from './search.service';

@Module({
  controllers: [SearchController],
  providers: [SearchService]
})
export class SearchModule {}
`;
  await fs.writeFile(path.join(srcPath, 'search', 'search.module.ts'), searchModuleContent);

  const workspaceFolder = path.join(srcPath, 'workspace');
  await fs.mkdir(workspaceFolder, { recursive: true });
  const workspaceCountQueries = COLLECTIONS.map((name) => {
    const { camel } = getNames(name);
    return `this.prisma.${camel}.count()`;
  }).join(',\n');
  const workspaceCountFields = COLLECTIONS.map((name, index) => {
    const { lower } = getNames(name);
    return `        ${lower}: countValues[${index}]`;
  }).join(',\n');

  const workspaceServiceContent = `import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { getSafeErrorMessage } from '../common/utils/safe-error.util';

@Injectable()
export class WorkspaceService {
  constructor(private readonly prisma: PrismaService) {}

  async getDatabaseOverview() {
    try {
      const countValues = await Promise.all([
${workspaceCountQueries}
      ]);
      const counts = {
${workspaceCountFields}
      };
      return {
        status: 'connected' as const,
        checkedAt: new Date().toISOString(),
        totalRecords: Object.values(counts).reduce((total, count) => total + count, 0),
        collections: counts
      };
    } catch (error) {
      console.error('Database overview request failed:', getSafeErrorMessage(error));
      throw new ServiceUnavailableException('Database overview is currently unavailable');
    }
  }
}
`;
  await fs.writeFile(path.join(workspaceFolder, 'workspace.service.ts'), workspaceServiceContent);

  const workspaceControllerContent = `import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { WorkspaceService } from './workspace.service';

@Controller('workspace')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class WorkspaceController {
  constructor(private readonly workspaceService: WorkspaceService) {}

  @Get('database')
  getDatabaseOverview() {
    return this.workspaceService.getDatabaseOverview();
  }
}
`;
  await fs.writeFile(path.join(workspaceFolder, 'workspace.controller.ts'), workspaceControllerContent);

  const workspaceModuleContent = `import { Module } from '@nestjs/common';
import { WorkspaceController } from './workspace.controller';
import { WorkspaceService } from './workspace.service';

@Module({
  controllers: [WorkspaceController],
  providers: [WorkspaceService]
})
export class WorkspaceModule {}
`;
  await fs.writeFile(path.join(workspaceFolder, 'workspace.module.ts'), workspaceModuleContent);

  await fs.mkdir(path.join(srcPath, 'api-history'), { recursive: true });
  const apiHistoryMaintenanceContent = `import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { getSafeErrorMessage } from '../common/utils/safe-error.util';

const CLEANUP_INTERVAL_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class ApiHistoryMaintenanceService implements OnModuleInit, OnModuleDestroy {
  private cleanupTimer: NodeJS.Timeout | undefined;
  private retentionDays = 30;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit(): void {
    const configuredDays = Number(process.env.API_HISTORY_RETENTION_DAYS ?? '30');
    if (!Number.isInteger(configuredDays) || configuredDays < 1 || configuredDays > 3650) {
      throw new Error('API_HISTORY_RETENTION_DAYS must be an integer between 1 and 3650');
    }
    this.retentionDays = configuredDays;
    void this.cleanupExpiredRecords();
    this.cleanupTimer = setInterval(() => {
      void this.cleanupExpiredRecords();
    }, CLEANUP_INTERVAL_MS);
    this.cleanupTimer.unref();
  }

  onModuleDestroy(): void {
    if (this.cleanupTimer) clearInterval(this.cleanupTimer);
  }

  private async cleanupExpiredRecords(): Promise<void> {
    const cutoff = new Date(Date.now() - this.retentionDays * 24 * 60 * 60 * 1000);
    try {
      await this.prisma.apiHistory.deleteMany({ where: { createdAt: { lt: cutoff } } });
      await this.prisma.session.deleteMany({ where: { expires: { lt: new Date() } } });
    } catch (error) {
      console.error('Expired API history/session cleanup failed:', getSafeErrorMessage(error));
    }
  }
}
`;
  await fs.writeFile(path.join(srcPath, 'api-history', 'api-history-maintenance.service.ts'), apiHistoryMaintenanceContent);

  const apiHistoryModuleContent = `import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { ApiHistoryMaintenanceService } from './api-history-maintenance.service';

@Module({
  imports: [PrismaModule],
  providers: [ApiHistoryMaintenanceService]
})
export class ApiHistoryMaintenanceModule {}
`;
  await fs.writeFile(path.join(srcPath, 'api-history', 'api-history-maintenance.module.ts'), apiHistoryModuleContent);

  const aiServiceContent = `import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SeoAnalysisDto } from './dto/seo-analysis.dto';

export interface SeoRecommendation {
  priority: 'high' | 'medium' | 'low';
  code: string;
  message: string;
}

@Injectable()
export class AiService {
  constructor(private readonly prisma: PrismaService) {}

  private ensureEnabled(): void {
    if (process.env.AI_ENABLED !== 'true') {
      throw new ServiceUnavailableException('Local analysis is disabled. Set AI_ENABLED=true to enable it.');
    }
  }

  async analyzeSeo(dto: SeoAnalysisDto) {
    this.ensureEnabled();
    const words = dto.content.match(/[\\p{L}\\p{N}]+/gu) ?? [];
    const normalizedWords = words.map((word) => word.toLocaleLowerCase());
    const keywords = (dto.keywords ?? '').split(',').map((keyword) => keyword.trim()).filter(Boolean);
    const recommendations: SeoRecommendation[] = [];
    let score = 100;

    if (dto.title.length < 30 || dto.title.length > 60) {
      score -= 15;
      recommendations.push({
        priority: 'high',
        code: 'title_length',
        message: \`Title is \${dto.title.length} characters; aim for about 30-60 characters.\`
      });
    }
    const descriptionLength = dto.description?.trim().length ?? 0;
    if (descriptionLength < 120 || descriptionLength > 160) {
      score -= 15;
      recommendations.push({
        priority: 'high',
        code: 'description_length',
        message: \`Meta description is \${descriptionLength} characters; aim for about 120-160 characters.\`
      });
    }
    if (words.length < 300) {
      score -= 20;
      recommendations.push({
        priority: 'medium',
        code: 'content_length',
        message: \`Content has \${words.length} words. Review whether it fully answers the visitor's search intent; 300 words is a heuristic, not a ranking requirement.\`
      });
    }
    if (keywords.length === 0) {
      score -= 10;
      recommendations.push({
        priority: 'medium',
        code: 'keywords_missing',
        message: 'Add one or more target phrases to compare against the title and content.'
      });
    } else {
      const titleText = dto.title.toLocaleLowerCase();
      const missingKeywords = keywords.filter((keyword) => !titleText.includes(keyword.toLocaleLowerCase()));
      if (missingKeywords.length > 0) {
        score -= 10;
        recommendations.push({
          priority: 'medium',
          code: 'keyword_title_match',
          message: \`Consider whether the title naturally reflects these target phrases: \${missingKeywords.join(', ')}.\`
        });
      }
      const keywordOccurrences = normalizedWords.filter((word) =>
        keywords.some((keyword) => keyword.toLocaleLowerCase().split(/\\s+/).includes(word))
      ).length;
      const keywordDensity = words.length === 0 ? 0 : (keywordOccurrences / words.length) * 100;
      if (keywordDensity > 3) {
        score -= 10;
        recommendations.push({
          priority: 'medium',
          code: 'keyword_stuffing_risk',
          message: \`Target-word occurrence is about \${keywordDensity.toFixed(1)}% of content. Check that repetition reads naturally.\`
        });
      }
    }

    if (recommendations.length === 0) {
      recommendations.push({
        priority: 'low',
        code: 'baseline_ok',
        message: 'No basic length or keyword warnings were detected. This is not a guarantee of search ranking or SEO quality.'
      });
    }

    const knowledgeTerms = [...new Set([...keywords, ...dto.title.split(/\\s+/)].filter((term) => term.length >= 3))].slice(0, 8);
    const knowledgeEntries =
      dto.projectId && knowledgeTerms.length > 0
        ? await this.prisma.agentKnowledgeBase.findMany({
            where: {
              projectId: dto.projectId,
              OR: knowledgeTerms.flatMap((term) => [
                { title: { contains: term } },
                { content: { contains: term } }
              ])
            },
            select: { title: true },
            take: 5
          })
        : [];

    return {
      engine: 'nextops-local-rules',
      score: Math.max(0, score),
      metrics: {
        titleCharacters: dto.title.length,
        descriptionCharacters: descriptionLength,
        contentWords: words.length,
        targetKeywords: keywords
      },
      knowledgeMatches: knowledgeEntries.map((entry) => entry.title),
      recommendations
    };
  }

  async analyzeApiHistory() {
    this.ensureEnabled();
    const recentRequests = await this.prisma.apiHistory.findMany({
      orderBy: { createdAt: 'desc' },
      take: 500,
      select: { endpoint: true, method: true, statusCode: true, durationMs: true }
    });
    const failures = recentRequests.filter((request) => request.statusCode >= 500);
    const clientErrors = recentRequests.filter((request) => request.statusCode >= 400 && request.statusCode < 500);
    const averageDurationMs =
      recentRequests.length === 0
        ? 0
        : Math.round(recentRequests.reduce((total, request) => total + request.durationMs, 0) / recentRequests.length);
    const endpointFailures = new Map<string, number>();
    for (const request of failures) {
      const key = \`\${request.method.toUpperCase()} \${request.endpoint}\`;
      endpointFailures.set(key, (endpointFailures.get(key) ?? 0) + 1);
    }
    const recommendations: string[] = [];
    if (recentRequests.length === 0) {
      recommendations.push('No ApiHistory records exist yet. Add records before interpreting API health results.');
    } else {
      if (failures.length > 0) recommendations.push(\`\${failures.length} server errors found; inspect the most affected endpoints.\`);
      if (clientErrors.length > 0) recommendations.push(\`\${clientErrors.length} client errors found; review validation and request usage.\`);
      if (averageDurationMs > 1000) {
        recommendations.push('Average recorded request time exceeds one second; investigate slow routes and database queries.');
      }
      if (recommendations.length === 0) {
        recommendations.push('No elevated server-error count or average latency warning found in the latest recorded requests.');
      }
    }

    return {
      engine: 'nextops-local-rules',
      analyzedRecords: recentRequests.length,
      serverErrorCount: failures.length,
      clientErrorCount: clientErrors.length,
      averageDurationMs,
      mostFrequentServerErrors: [...endpointFailures.entries()]
        .sort((left, right) => right[1] - left[1])
        .slice(0, 5)
        .map(([endpoint, count]) => ({ endpoint, count })),
      recommendations
    };
  }
}
`;
  await fs.writeFile(path.join(srcPath, 'ai', 'ai.service.ts'), aiServiceContent);

  const aiControllerContent = `import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { AiService } from './ai.service';
import { SeoAnalysisDto } from './dto/seo-analysis.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/roles.decorator';

@Controller('ai')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Post('seo-analysis')
  analyzeSeo(@Body() dto: SeoAnalysisDto) {
    return this.aiService.analyzeSeo(dto);
  }

  @Get('api-history-analysis')
  analyzeApiHistory() {
    return this.aiService.analyzeApiHistory();
  }
}
`;
  await fs.writeFile(path.join(srcPath, 'ai', 'ai.controller.ts'), aiControllerContent);

  const aiModuleContent = `import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AiController } from './ai.controller';
import { AiService } from './ai.service';

@Module({
  imports: [PrismaModule],
  controllers: [AiController],
  providers: [AiService]
})
export class AiModule {}
`;
  await fs.writeFile(path.join(srcPath, 'ai', 'ai.module.ts'), aiModuleContent);

  const jwtSecretContent = `export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('JWT_SECRET must contain at least 32 characters');
  }
  return secret;
}
`;
  await fs.writeFile(path.join(srcPath, 'config', 'jwt-secret.ts'), jwtSecretContent);

  const authServiceContent = `import { ConflictException, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma, User } from '@prisma/client';
import * as argon2 from 'argon2';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

type SafeUser = Pick<User, 'id' | 'name' | 'email' | 'role' | 'createdAt'>;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService
  ) {}

  private toSafeUser(user: User): SafeUser {
    const { id, name, email, role, createdAt } = user;
    return { id, name, email, role, createdAt };
  }

  private async issueToken(user: User): Promise<{ accessToken: string; user: SafeUser }> {
    const sessionToken = randomUUID();
    const expires = new Date(Date.now() + 15 * 60 * 1000);
    await this.prisma.session.create({
      data: { sessionToken, userId: user.id, expires }
    });
    const accessToken = await this.jwtService.signAsync({
      sub: user.id,
      email: user.email,
      role: user.role,
      jti: sessionToken
    });
    return { accessToken, user: this.toSafeUser(user) };
  }

  async revokeSession(sessionToken: string): Promise<void> {
    await this.prisma.session.deleteMany({ where: { sessionToken } });
  }

  async register(dto: RegisterDto): Promise<{ accessToken: string; user: SafeUser }> {
    if (process.env.ALLOW_PUBLIC_REGISTRATION !== 'true') {
      throw new ForbiddenException('Public registration is disabled. Ask an administrator to provision an account.');
    }
    const email = dto.email.trim().toLowerCase();
    const passwordHash = await argon2.hash(dto.password);
    try {
      const user = await this.prisma.user.create({
        data: { email, name: dto.name?.trim(), passwordHash }
      });
      return this.issueToken(user);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Не вдалося створити обліковий запис');
      }
      throw error;
    }
  }

  async login(dto: LoginDto): Promise<{ accessToken: string; user: SafeUser }> {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.trim().toLowerCase() }
    });
    if (!user?.passwordHash || !(await argon2.verify(user.passwordHash, dto.password))) {
      throw new UnauthorizedException('Невірна електронна адреса або пароль');
    }
    return this.issueToken(user);
  }
}
`;
  await fs.writeFile(path.join(srcPath, 'auth', 'auth.service.ts'), authServiceContent);

  const authControllerContent = `import { Body, Controller, Get, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { AUTH_COOKIE_NAME, getAuthCookieOptions } from './cookie-options';
import { JwtAuthGuard } from './guards/jwt-auth.guard';

interface SessionRequest extends Request {
  user: { id: string; email: string; role: string; sessionToken: string };
}

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Get('session')
  @UseGuards(JwtAuthGuard)
  session(@Req() request: SessionRequest) {
    const { id, email, role } = request.user;
    return { user: { id, email, role } };
  }

  private setAuthCookie(response: Response, result: { accessToken: string }): void {
    response.cookie(AUTH_COOKIE_NAME, result.accessToken, getAuthCookieOptions());
  }

  @Post('register')
  async register(@Body() dto: RegisterDto, @Res({ passthrough: true }) response: Response) {
    const result = await this.authService.register(dto);
    this.setAuthCookie(response, result);
    return { user: result.user };
  }

  @Post('login')
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) response: Response) {
    const result = await this.authService.login(dto);
    this.setAuthCookie(response, result);
    return { user: result.user };
  }

  @Post('logout')
  @UseGuards(JwtAuthGuard)
  async logout(
    @Req() request: SessionRequest,
    @Res({ passthrough: true }) response: Response
  ): Promise<{ success: true }> {
    await this.authService.revokeSession(request.user.sessionToken);
    const { maxAge: _maxAge, ...clearOptions } = getAuthCookieOptions();
    response.clearCookie(AUTH_COOKIE_NAME, clearOptions);
    return { success: true };
  }
}
`;
  await fs.writeFile(path.join(srcPath, 'auth', 'auth.controller.ts'), authControllerContent);

  const jwtStrategyContent = `import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { Request } from 'express';
import { getJwtSecret } from '../../config/jwt-secret';
import { AUTH_COOKIE_NAME } from '../cookie-options';
import { PrismaService } from '../../prisma/prisma.service';

interface JwtPayload { sub: string; email: string; role: string; jti: string; }
interface CookieRequest extends Request { cookies?: Record<string, string | undefined>; }

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly prisma: PrismaService) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        (request: CookieRequest) => request.cookies?.[AUTH_COOKIE_NAME] ?? null,
        ExtractJwt.fromAuthHeaderAsBearerToken()
      ]),
      ignoreExpiration: false,
      secretOrKey: getJwtSecret()
    });
  }

  async validate(payload: JwtPayload) {
    const session = await this.prisma.session.findUnique({
      where: { sessionToken: payload.jti },
      select: { userId: true, expires: true }
    });
    if (!session || session.userId !== payload.sub || session.expires <= new Date()) {
      throw new UnauthorizedException('Session expired or revoked');
    }
    return {
      id: payload.sub,
      email: payload.email,
      role: payload.role,
      sessionToken: payload.jti
    };
  }
}
`;
  await fs.writeFile(path.join(srcPath, 'auth', 'strategies', 'jwt.strategy.ts'), jwtStrategyContent);

  const authModuleContent = `import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { getJwtSecret } from '../config/jwt-secret';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RolesGuard } from './guards/roles.guard';
import { JwtStrategy } from './strategies/jwt.strategy';
import { CsrfGuard } from './guards/csrf.guard';

@Module({
  imports: [
    PassportModule,
    JwtModule.registerAsync({
      useFactory: () => ({
        secret: getJwtSecret(),
        signOptions: { expiresIn: '15m' }
      })
    })
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy, JwtAuthGuard, RolesGuard, CsrfGuard],
  exports: [JwtAuthGuard, RolesGuard, CsrfGuard]
})
export class AuthModule {}
`;
  await fs.writeFile(path.join(srcPath, 'auth', 'auth.module.ts'), authModuleContent);

  const jwtGuardContent = `import { Injectable, ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

interface JwtPayloadUser { id: string; email: string; }

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  canActivate(context: ExecutionContext) { return super.canActivate(context); }
  handleRequest<TUser = JwtPayloadUser>(err: unknown, user: TUser | false, _info: unknown): TUser {
    if (err || !user) {
      throw err || new UnauthorizedException('Доступ заблоковано. Необхідно надати валідний JWT-токен');
    }
    return user;
  }
}
`;
  await fs.writeFile(path.join(srcPath, 'auth', 'guards', 'jwt-auth.guard.ts'), jwtGuardContent);

  console.log(' Автоматична лінковка кореневого app.module.ts...');
  const appImports = COLLECTIONS.map(
    (name) => `import { ${getNames(name).pascal}Module } from './${getNames(name).lower}/${getNames(name).lower}.module';`
  ).join('\n');
  const appModules = COLLECTIONS.map((name) => `${getNames(name).pascal}Module`).join(',\n    ');

  const appModuleContent = `import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { AiModule } from './ai/ai.module';
import { SearchModule } from './search/search.module';
import { WorkspaceModule } from './workspace/workspace.module';
import { ApiHistoryMaintenanceModule } from './api-history/api-history-maintenance.module';
${appImports}

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    AuthModule,
    AiModule,
    SearchModule,
    WorkspaceModule,
    ApiHistoryMaintenanceModule,
    ${appModules}
  ]
})
export class AppModule {}
`;
  await fs.writeFile(path.join(srcPath, 'app.module.ts'), appModuleContent);

  const mainTsContent = `import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { CsrfGuard } from './auth/guards/csrf.guard';
import type { NextFunction, Request, Response } from 'express';
import { PrismaService } from './prisma/prisma.service';
import { getSafeErrorMessage } from './common/utils/safe-error.util';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api');
  app.use(helmet());
  app.use(cookieParser());

  const prisma = app.get(PrismaService);
  app.use((request: Request, response: Response, next: NextFunction) => {
    const startedAt = Date.now();
    response.once('finish', () => {
      if (!request.path.startsWith('/api/')) return;
      const registeredRoute = typeof request.route?.path === 'string'
        ? \`\${request.baseUrl}\${request.route.path}\`
        : request.path;
      const endpoint = registeredRoute
        .replace(/\\/[0-9a-f]{24}(?=\\/|$)/gi, '/:id')
        .replace(/\\/\\d+(?=\\/|$)/g, '/:id')
        .slice(0, 200);
      void prisma.apiHistory.create({
        data: {
          endpoint,
          method: request.method.toUpperCase().slice(0, 16),
          statusCode: response.statusCode,
          durationMs: Math.max(0, Date.now() - startedAt)
        }
      }).catch((error: unknown) => {
        console.error('API history write failed:', getSafeErrorMessage(error));
      });
    });
    next();
  });

  app.use('/api/auth', rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false
  }));
  app.use('/api/auth/login', rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: true,
    legacyHeaders: false
  }));
  app.use('/api/auth/register', rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false
  }));
  app.use('/api/search', rateLimit({
    windowMs: 5 * 60 * 1000,
    limit: 60,
    standardHeaders: true,
    legacyHeaders: false
  }));
  app.use('/api/ai', rateLimit({
    windowMs: 5 * 60 * 1000,
    limit: 5,
    standardHeaders: true,
    legacyHeaders: false
  }));

  app.useGlobalGuards(app.get(CsrfGuard));
  app.useGlobalPipes(new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true
  }));

  const frontendUrl = process.env.FRONTEND_URL;
  app.enableCors(frontendUrl ? { origin: frontendUrl, credentials: true } : { origin: false });
  const port = Number(process.env.PORT || 3001);
  await app.listen(port);
  console.log(\` Backend is listening on port \${port}\`);
}

bootstrap().catch((error: unknown) => {
  console.error('Backend startup failed:', getSafeErrorMessage(error));
  process.exitCode = 1;
});
`;
  await fs.writeFile(path.join(srcPath, 'main.ts'), mainTsContent);

  console.log(`\n [УСПІХ] Структуру backend згенеровано. Перед production-деплоєм налаштуйте залежності, секрети та перевірки.`);
}

bootstrapPlatform().catch((error) => {
  console.error('Помилка генерації backend-проєкту:', error instanceof Error ? error.message : 'Unexpected error');
  process.exitCode = 1;
});