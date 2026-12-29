import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DeleteCommand, DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, paginateQuery,
} from '@aws-sdk/lib-dynamodb';
import { Kind, isId, isKind, isSingleton, pick, schemas } from './validate';

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } });
const TableName = process.env.TABLE!;
const MAX_IMPORT = 100;

const reply = (statusCode: number, body: unknown) => ({
  statusCode, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
});
const sortKey = (kind: Kind, id: string) => isSingleton(kind) ? schemas[kind].prefix : `${schemas[kind].prefix}${id}`;
const isStale = (e: unknown) => (e as Error).name === 'ConditionalCheckFailedException';

export async function handler(event: any) {
  const PK = `USER#${event.requestContext.authorizer.jwt.claims.sub}`;
  const method: string = event.requestContext.http.method;

  if (method === 'GET') return reply(200, await listItems(PK));

  const { kind, id } = event.pathParameters ?? {};
  if (method === 'DELETE') {
    if (!isKind(kind) || !schemas[kind].deletable || !isId(id)) return reply(400, { error: 'Invalid item' });
    if (kind === 'category' && await categoryInUse(PK, id as string)) {
      return reply(409, { error: 'This category is in use. Archive it instead.' });
    }
    await db.send(new DeleteCommand({ TableName, Key: { PK, SK: sortKey(kind, id) } }));
    return reply(200, {});
  }

  let body: any;
  try { body = JSON.parse(event.body); } catch { return reply(400, { error: 'Invalid JSON' }); }

  if (method === 'POST') return importTransactions(PK, body);

  if (!isKind(kind) || !isId(id)) return reply(400, { error: 'Invalid item' });
  const fields = pick(kind, body);
  const version = body?.version ?? 0;
  if (!fields || !Number.isSafeInteger(version) || version < 0) return reply(400, { error: `Invalid ${kind}` });
  if (kind === 'settings' && await changesLockedCurrency(PK, fields.baseCurrency)) {
    return reply(409, { error: 'Base currency is locked once transactions exist' });
  }
  const item = buildItem(PK, kind, id, fields, version, body.createdAt);
  try {
    await putItem(item, version);
  } catch (e) {
    if (isStale(e)) return reply(409, { error: 'This was changed elsewhere. The latest data has been loaded.' });
    throw e;
  }
  return reply(version ? 200 : 201, item);
}

async function listItems(PK: string) {
  const items: unknown[] = [];
  const pages = paginateQuery({ client: db }, {
    TableName, KeyConditionExpression: 'PK = :pk', ExpressionAttributeValues: { ':pk': PK },
  });
  for await (const page of pages) items.push(...(page.Items ?? []));
  return items;
}

async function categoryInUse(PK: string, id: string) {
  const pages = paginateQuery({ client: db }, {
    TableName, ConsistentRead: true, KeyConditionExpression: 'PK = :pk', FilterExpression: 'categoryId = :c',
    ExpressionAttributeValues: { ':pk': PK, ':c': id },
  });
  for await (const page of pages) if (page.Count) return true;
  return false;
}

function buildItem(PK: string, kind: Kind, id: string, fields: object, version: number, createdAt?: unknown) {
  const now = new Date().toISOString();
  return {
    ...fields,
    PK, SK: sortKey(kind, id), id,
    createdAt: version && typeof createdAt === 'string' ? createdAt.slice(0, 30) : now,
    updatedAt: now,
    version: version + 1,
  };
}

const putItem = (Item: Record<string, unknown>, version: number) => db.send(new PutCommand({
  TableName, Item,
  ...(version
    ? { ConditionExpression: '#v = :v', ExpressionAttributeNames: { '#v': 'version' }, ExpressionAttributeValues: { ':v': version } }
    : { ConditionExpression: 'attribute_not_exists(PK)' }),
}));

async function changesLockedCurrency(PK: string, next: unknown) {
  const { Item } = await db.send(new GetCommand({ TableName, Key: { PK, SK: 'SETTINGS' }, ConsistentRead: true }));
  if (!Item || Item.baseCurrency === next) return false;
  const { Count } = await db.send(new QueryCommand({
    TableName, Limit: 1, ConsistentRead: true,
    KeyConditionExpression: 'PK = :pk AND begins_with(SK, :tx)',
    ExpressionAttributeValues: { ':pk': PK, ':tx': 'TX#' },
  }));
  return !!Count;
}

async function importTransactions(PK: string, body: any) {
  const rows: any[] = body?.transactions;
  if (!Array.isArray(rows) || !rows.length || rows.length > MAX_IMPORT) return reply(400, { error: 'Invalid import' });
  const items = rows.map(row => {
    const fields = pick('tx', row);
    return fields && isId(row.id) ? buildItem(PK, 'tx', row.id, fields, 0) : undefined;
  });
  if (items.some(item => !item)) return reply(400, { error: 'Invalid transaction in import' });
  const created = await Promise.all(items.map(item => putItem(item!, 0).then(() => item, e => {
    if (isStale(e)) return undefined;
    throw e;
  })));
  return reply(200, created.filter(Boolean));
}
