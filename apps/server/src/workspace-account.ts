import { join } from 'node:path';
import type { AccountState } from '@cc-tunnel/protocol';
import { replaceFile } from './replace-file.ts';

// Which Claude account a hosted workspace works with, for the website to show its user before they connect. Nothing
// that signs in goes with it: the official CLI keeps that.
export function publishWorkspaceAccount(
  directory: string,
  id: string,
  { loggedIn, email, subscriptionType, use }: Omit<AccountState, 'login' | 'notice'>,
) {
  try {
    replaceFile(
      join(directory, 'workspace-account.json'),
      JSON.stringify({
        id,
        loggedIn,
        ...(email && { email }),
        ...(subscriptionType && { plan: subscriptionType }),
        apiKey: use === 'api-key',
      }),
    );
  } catch {
    // The website then shows no account, or the last one. Keep serving the workspace.
  }
}
