export const COLLECTIONS = [
  'Account',
  'AgentKnowledgeBase',
  'ApiHistory',
  'Category',
  'Order',
  'OrderItem',
  'Payment',
  'Product',
  'Project',
  'Review',
  'Session',
  'User',
  'UserAiBudget',
  'VerificationToken',
  'Warehouse',
  'WebhookConfig'
];

export const READ_ONLY_COLLECTIONS = ['ApiHistory', 'Session', 'VerificationToken'];

const CAMEL_CASE_MAP = {
  agentknowledgebase: 'agentKnowledgeBase',
  apihistory: 'apiHistory',
  orderitem: 'orderItem',
  useraibudget: 'userAiBudget',
  verificationtoken: 'verificationToken',
  webhookconfig: 'webhookConfig'
};

export function getNames(rawName) {
  const normalized = String(rawName).trim();
  const lower = normalized.toLowerCase();
  const pascal = normalized.charAt(0).toUpperCase() + normalized.slice(1);
  const camel = CAMEL_CASE_MAP[lower] ?? (normalized.charAt(0).toLowerCase() + normalized.slice(1));

  return { lower, pascal, camel };
}

export const DTO_FIELDS = {
  account: [
    { name: 'userId', type: 'string', label: 'User ID', kind: 'text', validators: ['IsMongoId()'] },
    { name: 'type', type: 'string', label: 'Account type', kind: 'text', validators: ['IsString()', 'IsNotEmpty()', 'MaxLength(100)'] },
    { name: 'provider', type: 'string', label: 'Provider', kind: 'text', validators: ['IsString()', 'IsNotEmpty()', 'MaxLength(100)'] },
    { name: 'providerAccountId', type: 'string', label: 'Provider account ID', kind: 'text', validators: ['IsString()', 'IsNotEmpty()', 'MaxLength(200)'] },
    { name: 'expires_at', type: 'number', label: 'Expires at (Unix time)', kind: 'number', optional: true, validators: ['Type(() => Number)', 'IsInt()', 'Min(0)'] },
    { name: 'token_type', type: 'string', label: 'Token type', kind: 'text', optional: true, validators: ['IsString()', 'MaxLength(100)'] },
    { name: 'scope', type: 'string', label: 'Scope', kind: 'text', optional: true, validators: ['IsString()', 'MaxLength(500)'] },
    { name: 'session_state', type: 'string', label: 'Session state', kind: 'text', optional: true, validators: ['IsString()', 'MaxLength(500)'] }
  ],
  agentknowledgebase: [
    { name: 'title', type: 'string', label: 'Title', kind: 'text', validators: ['IsString()', 'IsNotEmpty()', 'MaxLength(200)'] },
    { name: 'content', type: 'string', label: 'Content', kind: 'text', validators: ['IsString()', 'IsNotEmpty()', 'MaxLength(50000)'] },
    { name: 'projectId', type: 'string', label: 'Project ID', kind: 'text', validators: ['IsMongoId()'] }
  ],
  apihistory: [
    { name: 'endpoint', type: 'string', label: 'Endpoint', kind: 'text', validators: ['IsString()', 'IsNotEmpty()', 'MaxLength(200)'] },
    { name: 'method', type: 'string', label: 'HTTP method', kind: 'text', validators: ['IsString()', 'IsNotEmpty()', 'MaxLength(16)'] },
    { name: 'statusCode', type: 'number', label: 'Status code', kind: 'number', validators: ['Type(() => Number)', 'IsInt()', 'Min(100)', 'Max(599)'] },
    { name: 'durationMs', type: 'number', label: 'Duration (ms)', kind: 'number', validators: ['Type(() => Number)', 'IsInt()', 'Min(0)'] }
  ],
  category: [
    { name: 'name', type: 'string', label: 'Name', kind: 'text', validators: ['IsString()', 'IsNotEmpty()', 'MaxLength(120)'] },
    { name: 'slug', type: 'string', label: 'Slug', kind: 'text', validators: ['IsString()', 'IsNotEmpty()', 'MaxLength(160)'] },
    { name: 'description', type: 'string', label: 'Description', kind: 'text', optional: true, validators: ['IsString()', 'MaxLength(2000)'] },
    { name: 'parentId', type: 'string', label: 'Parent category ID', kind: 'text', optional: true, validators: ['IsMongoId()'] }
  ],
  order: [
    { name: 'userId', type: 'string', label: 'User ID', kind: 'text', optional: true, validators: ['IsMongoId()'] },
    { name: 'status', type: 'string', label: 'Status', kind: 'text', optional: true, validators: ['IsString()', 'MaxLength(50)'] },
    { name: 'paymentStatus', type: 'string', label: 'Payment status', kind: 'text', optional: true, validators: ['IsString()', 'MaxLength(50)'] },
    { name: 'paymentMethod', type: 'string', label: 'Payment method', kind: 'text', optional: true, validators: ['IsString()', 'MaxLength(50)'] },
    { name: 'paymentId', type: 'string', label: 'Payment ID', kind: 'text', optional: true, validators: ['IsString()', 'MaxLength(200)'] },
    { name: 'totalAmount', type: 'number', label: 'Total amount', kind: 'number', validators: ['Type(() => Number)', 'IsNumber()', 'Min(0)'] },
    { name: 'currency', type: 'string', label: 'Currency', kind: 'text', optional: true, validators: ['IsString()', 'Length(3, 3)'] },
    { name: 'shippingAddress', type: 'Record<string, unknown>', label: 'Shipping address (JSON)', kind: 'json', validators: ['IsObject()'] }
  ],
  orderitem: [
    { name: 'orderId', type: 'string', label: 'Order ID', kind: 'text', validators: ['IsMongoId()'] },
    { name: 'productId', type: 'string', label: 'Product ID', kind: 'text', validators: ['IsMongoId()'] },
    { name: 'quantity', type: 'number', label: 'Quantity', kind: 'number', validators: ['Type(() => Number)', 'IsInt()', 'Min(1)'] },
    { name: 'price', type: 'number', label: 'Unit price', kind: 'number', validators: ['Type(() => Number)', 'IsNumber()', 'Min(0)'] }
  ],
  payment: [
    { name: 'orderId', type: 'string', label: 'Order ID', kind: 'text', validators: ['IsMongoId()'] },
    { name: 'provider', type: 'string', label: 'Payment provider', kind: 'text', validators: ['IsString()', 'IsNotEmpty()', 'MaxLength(100)'] },
    { name: 'providerPaymentId', type: 'string', label: 'Provider payment ID', kind: 'text', optional: true, validators: ['IsString()', 'MaxLength(200)'] },
    {
      name: 'status',
      type: 'string',
      label: 'Status',
      kind: 'select',
      optional: true,
      options: ['PENDING', 'AUTHORIZED', 'SUCCEEDED', 'FAILED', 'CANCELLED', 'REFUNDED'],
      validators: ['IsIn(["PENDING", "AUTHORIZED", "SUCCEEDED", "FAILED", "CANCELLED", "REFUNDED"])']
    },
    { name: 'amount', type: 'number', label: 'Amount', kind: 'number', validators: ['Type(() => Number)', 'IsNumber()', 'Min(0)'] },
    { name: 'currency', type: 'string', label: 'Currency', kind: 'text', optional: true, validators: ['IsString()', 'Length(3, 3)'] },
    { name: 'method', type: 'string', label: 'Payment method', kind: 'text', optional: true, validators: ['IsString()', 'MaxLength(100)'] }
  ],
  product: [
    { name: 'name', type: 'string', label: 'Name', kind: 'text', validators: ['IsString()', 'IsNotEmpty()', 'MaxLength(200)'] },
    { name: 'slug', type: 'string', label: 'Slug', kind: 'text', validators: ['IsString()', 'IsNotEmpty()', 'MaxLength(200)'] },
    { name: 'description', type: 'string', label: 'Description', kind: 'text', optional: true, validators: ['IsString()', 'MaxLength(10000)'] },
    { name: 'price', type: 'number', label: 'Price', kind: 'number', validators: ['Type(() => Number)', 'IsNumber()', 'Min(0)'] },
    { name: 'compareAtPrice', type: 'number', label: 'Compare-at price', kind: 'number', optional: true, validators: ['Type(() => Number)', 'IsNumber()', 'Min(0)'] },
    { name: 'images', type: 'string[]', label: 'Image URLs (JSON array)', kind: 'array', validators: ['IsArray()', 'ArrayMaxSize(20)', 'IsString({ each: true })'] },
    { name: 'isActive', type: 'boolean', label: 'Active', kind: 'boolean', optional: true, validators: ['IsBoolean()'] },
    { name: 'categoryId', type: 'string', label: 'Category ID', kind: 'text', validators: ['IsMongoId()'] },
    { name: 'warehouseId', type: 'string', label: 'Warehouse ID', kind: 'text', optional: true, validators: ['IsMongoId()'] }
  ],
  project: [
    { name: 'userId', type: 'string', label: 'User ID', kind: 'text', validators: ['IsMongoId()'] },
    { name: 'name', type: 'string', label: 'Name', kind: 'text', validators: ['IsString()', 'IsNotEmpty()', 'MaxLength(200)'] },
    { name: 'description', type: 'string', label: 'Description', kind: 'text', optional: true, validators: ['IsString()', 'MaxLength(5000)'] }
  ],
  review: [
    { name: 'userId', type: 'string', label: 'User ID', kind: 'text', validators: ['IsMongoId()'] },
    { name: 'productId', type: 'string', label: 'Product ID', kind: 'text', validators: ['IsMongoId()'] },
    { name: 'rating', type: 'number', label: 'Rating (1-5)', kind: 'number', validators: ['Type(() => Number)', 'IsInt()', 'Min(1)', 'Max(5)'] },
    { name: 'comment', type: 'string', label: 'Comment', kind: 'text', optional: true, validators: ['IsString()', 'MaxLength(2000)'] }
  ],
  session: [
    { name: 'userId', type: 'string', label: 'User ID', kind: 'text', validators: ['IsMongoId()'] },
    { name: 'expires', type: 'string', label: 'Expires (ISO date)', kind: 'date', validators: ['IsDateString()'] }
  ],
  user: [
    { name: 'name', type: 'string', label: 'Name', kind: 'text', optional: true, validators: ['IsString()', 'MaxLength(120)'] },
    { name: 'email', type: 'string', label: 'Email', kind: 'email', validators: ['IsEmail()', 'MaxLength(254)'] },
    { name: 'emailVerified', type: 'string', label: 'Email verified (ISO date)', kind: 'date', optional: true, validators: ['IsDateString()'] },
    { name: 'image', type: 'string', label: 'Image URL', kind: 'url', optional: true, validators: ['IsUrl({ require_protocol: true })'] }
  ],
  useraibudget: [
    { name: 'userId', type: 'string', label: 'User ID', kind: 'text', validators: ['IsMongoId()'] },
    { name: 'totalBudget', type: 'number', label: 'Total budget', kind: 'number', validators: ['Type(() => Number)', 'IsNumber()', 'Min(0)'] },
    { name: 'usedBudget', type: 'number', label: 'Used budget', kind: 'number', optional: true, validators: ['Type(() => Number)', 'IsNumber()', 'Min(0)'] },
    { name: 'currency', type: 'string', label: 'Currency', kind: 'text', optional: true, validators: ['IsString()', 'Length(3, 3)'] }
  ],
  verificationtoken: [
    { name: 'identifier', type: 'string', label: 'Identifier', kind: 'text', validators: ['IsString()', 'IsNotEmpty()', 'MaxLength(320)'] },
    { name: 'expires', type: 'string', label: 'Expires (ISO date)', kind: 'date', validators: ['IsDateString()'] }
  ],
  warehouse: [
    { name: 'name', type: 'string', label: 'Name', kind: 'text', validators: ['IsString()', 'IsNotEmpty()', 'MaxLength(200)'] },
    { name: 'location', type: 'string', label: 'Location', kind: 'text', validators: ['IsString()', 'IsNotEmpty()', 'MaxLength(300)'] },
    { name: 'description', type: 'string', label: 'Description', kind: 'text', optional: true, validators: ['IsString()', 'MaxLength(2000)'] }
  ],
  webhookconfig: [
    { name: 'projectId', type: 'string', label: 'Project ID', kind: 'text', validators: ['IsMongoId()'] },
    { name: 'url', type: 'string', label: 'HTTPS URL', kind: 'url', validators: ['IsUrl({ protocols: ["https"], require_protocol: true })'] },
    { name: 'secret', type: 'string', label: 'Secret', kind: 'password', optional: true, validators: ['IsString()', 'MaxLength(500)'] },
    { name: 'events', type: 'string[]', label: 'Events (JSON array)', kind: 'array', validators: ['IsArray()', 'ArrayMaxSize(50)', 'IsString({ each: true })'] },
    { name: 'isActive', type: 'boolean', label: 'Active', kind: 'boolean', optional: true, validators: ['IsBoolean()'] }
  ]
};