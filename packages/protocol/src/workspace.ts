import { z } from 'zod';

// Public enrolment details only. Never include the outbound proxy URL or model credentials.
export const workspaceIdSchema = z.string().regex(/^[a-z][a-z0-9-]{0,30}[a-z0-9]$/);
export const workspaceSchema = z
  .object({
    id: workspaceIdSchema,
    mode: z.enum(['terminal', 'api-key']),
    network: z.enum(['direct', 'proxy']),
    browserProxy: z
      .string()
      .regex(/^[\p{L}\p{N} _.-]{1,64}$/u)
      .optional(),
  })
  .strict();
export type Workspace = z.infer<typeof workspaceSchema>;

// The proxy a service of its owner's own goes out through. Its password never leaves that server: the owner types it
// on the computer that starts a browser.
const proxyAddress = z
  .string()
  .max(280)
  .regex(/^https?:\/\/[a-zA-Z0-9.-]+:[0-9]{1,5}$/);
export const ownProxySchema = z.strictObject({
  proxy: proxyAddress,
  username: z.string().min(1).max(256),
});
export type OwnProxy = z.infer<typeof ownProxySchema>;

// Sensitive: native bridge only, never part of Workspace, ready or a broadcast.
export const workspaceProxySchema = z.strictObject({
  proxy: proxyAddress,
  username: z.string().min(1).max(256),
  password: z.string().min(1).max(1024),
});

export const workspaceNetworkSchema = z.discriminatedUnion('status', [
  z.strictObject({
    status: z.literal('reachable'),
    http: z.int().min(100).max(599),
    checkedAt: z.int().nonnegative(),
  }),
  z.strictObject({
    status: z.literal('failed'),
    stage: z.enum([
      'proxy-auth',
      'proxy-refused',
      'proxy-dns',
      'dns',
      'connect',
      'timeout',
      'tls',
      'certificate',
      'check',
    ]),
    checkedAt: z.int().nonnegative(),
  }),
]);
export type WorkspaceNetwork = z.infer<typeof workspaceNetworkSchema>;
