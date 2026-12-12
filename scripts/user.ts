/**
 * Accounts from the server's terminal (there is no sign-up page):
 *   npm run user -- add <email> "<name>" [admin]
 *   npm run user -- reset <email>
 *   npm run user -- list
 * The generated password is printed once.
 */
import { createUser, resetPassword, users, normEmail } from '../src/auth.js';

const [cmd, email, name, role] = process.argv.slice(2);
try {
  if (cmd === 'add' && email) {
    const { user, password } = createUser({ email, name, role: role === 'admin' ? 'admin' : 'user' });
    console.log(`Cont creat: ${user.email} (${user.role}). Parola, afișată o singură dată: ${password}`);
  } else if (cmd === 'reset' && email) {
    const u = users.find((x) => x.email === normEmail(email));
    if (!u) throw new Error('Nu există un cont cu acest email.');
    console.log(`Parolă nouă pentru ${u.email}, afișată o singură dată: ${resetPassword(u.id)}`);
  } else if (cmd === 'list') {
    for (const u of users.all()) console.log(`${u.email}\t${u.role}\t${u.disabled ? 'dezactivat' : 'activ'}`);
  } else {
    console.log('Folosire: npm run user -- add <email> "<nume>" [admin] | reset <email> | list');
    process.exitCode = 1;
  }
} catch (e) {
  console.error((e as Error).message);
  process.exitCode = 1;
}
