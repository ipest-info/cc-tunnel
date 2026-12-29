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

// Which of the user's computers and how many browsers are connected, for the website to show them. The website reads
// 1 KiB at most, so a few names go with the count of all.
const written = new Map<string, string>();
export function publishWorkspaceClients(
  directory: string,
  id: string,
  { computers, browsers }: { computers: string[]; browsers: number },
) {
  const text = JSON.stringify({
    id,
    computers: computers.slice(0, 5).map((name) => [...name].slice(0, 30).join('')),
    total: computers.length,
    browsers,
  });
  const file = join(directory, 'workspace-clients.json');
  if (written.get(file) === text) return;
  try {
    replaceFile(file, text);
    written.set(file, text);
  } catch {
    // The website then shows none, or the last ones. Keep serving the workspace.
  }
}
