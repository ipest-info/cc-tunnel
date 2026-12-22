import { randomBytes } from 'node:crypto';
import { get } from 'node:http';
import { workspaceProxySchema } from '@cc-tunnel/protocol';

// Only the isolated relay holds proxy credentials. It redeems this short-lived,
// single-use challenge at the fixed service on its private Compose network. Never
// send the workspace bearer token to the relay or the Roxy key to this service.
export function roxyExchange(relay = 'http://egress-only:3128') {
  const pending = new Set<string>();
  return {
    redeem(ticket: string) {
      return pending.delete(ticket);
    },
    async read() {
      if (pending.size >= 8) throw new Error('Busy');
      const ticket = randomBytes(32).toString('hex');
      pending.add(ticket);
      try {
        return await new Promise<ReturnType<typeof workspaceProxySchema.parse>>(
          (resolve, reject) => {
            const fail = () => reject(new Error('Workspace proxy unavailable'));
            const req = get(
              `${relay}/internal/roxy`,
              {
                agent: false,
                signal: AbortSignal.timeout(5000),
                headers: { 'x-cctun-ticket': ticket },
              },
              (res) => {
                res.on('error', fail);
                if (res.statusCode !== 200 || pending.has(ticket)) {
                  res.destroy();
                  return fail();
                }
                const chunks: Buffer[] = [];
                let size = 0;
                res.on('data', (chunk: Buffer) => {
                  if ((size += chunk.length) > 16384) {
                    res.destroy();
                    return fail();
                  }
                  chunks.push(chunk);
                });
                res.on('end', () => {
                  try {
                    resolve(
                      workspaceProxySchema.parse(JSON.parse(Buffer.concat(chunks).toString())),
                    );
                  } catch {
                    fail();
                  }
                });
              },
            );
            req.on('error', fail);
          },
        );
      } finally {
        pending.delete(ticket);
      }
    },
  };
}
