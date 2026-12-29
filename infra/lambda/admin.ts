import {
  AdminCreateUserCommand, CognitoIdentityProviderClient, ListUsersCommandOutput, paginateListUsers,
} from '@aws-sdk/client-cognito-identity-provider';

const cognito = new CognitoIdentityProviderClient({});
const UserPoolId = process.env.USER_POOL_ID!;
const ADMIN_GROUP = process.env.ADMIN_GROUP!;
const EMAIL = /^[^\s@"\\]+@[^\s@"\\]+\.[^\s@"\\]+$/;

const reply = (statusCode: number, body: unknown) => ({
  statusCode, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
});

export const isAdmin = (claim: unknown) =>
  String(claim ?? '').replace(/^\[|\]$/g, '').split(/[\s,]+/).includes(ADMIN_GROUP);

export async function handler(event: any) {
  if (!isAdmin(event.requestContext.authorizer.jwt.claims['cognito:groups'])) return reply(403, { error: 'Admins only' });
  if (event.requestContext.http.method === 'GET') return reply(200, await listUsers());

  let body: any;
  try { body = JSON.parse(event.body); } catch { return reply(400, { error: 'Invalid JSON' }); }
  const email = typeof body?.email === 'string' ? body.email.trim() : '';
  if (email.length > 128 || !EMAIL.test(email)) return reply(400, { error: 'Enter a valid email' });
  return invite(email, body.resend === true);
}

async function listUsers() {
  const users: NonNullable<ListUsersCommandOutput['Users']> = [];
  for await (const page of paginateListUsers({ client: cognito }, { UserPoolId })) users.push(...(page.Users ?? []));
  return users.map(u => ({
    email: u.Attributes?.find(a => a.Name === 'email')?.Value ?? u.Username,
    status: u.UserStatus,
    enabled: u.Enabled,
    createdAt: u.UserCreateDate?.toISOString(),
  }));
}

async function invite(email: string, resend: boolean) {
  try {
    await cognito.send(new AdminCreateUserCommand({
      UserPoolId,
      Username: email,
      DesiredDeliveryMediums: ['EMAIL'],
      ...(resend
        ? { MessageAction: 'RESEND' }
        : { UserAttributes: [{ Name: 'email', Value: email }, { Name: 'email_verified', Value: 'true' }] }),
    }));
  } catch (e) {
    const { name } = e as Error;
    if (name === 'UsernameExistsException') return reply(409, { error: 'That user already exists' });
    if (name === 'UserNotFoundException') return reply(404, { error: 'No such user' });
    if (name === 'UnsupportedUserStateException') return reply(409, { error: 'That user has already signed in' });
    throw e;
  }
  return reply(201, {});
}
