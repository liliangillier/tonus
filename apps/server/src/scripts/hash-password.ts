/**
 * Prints the APP_PASSWORD_HASH value for a password.
 * Usage: pnpm --filter @libero/server hash-password
 * The password is read from standard input, so it does not end up in the shell history.
 */
import { createInterface } from 'node:readline/promises';
import { hashPassword } from '../auth/password.js';

const rl = createInterface({ input: process.stdin, output: process.stderr });
const password = (await rl.question('Mot de passe : ')).trim();
rl.close();

if (password.length < 12) {
  console.error('Le mot de passe doit faire au moins 12 caractères.');
  process.exit(1);
}

console.log(await hashPassword(password));
