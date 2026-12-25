// The game used to be at warp-trader.lab115.com. A browser keeps what a page saved for that address
// alone, and the token in there is the whole account, so the old address sends it along.
const OLD_HOST = 'warp-trader.lab115.com';
const NEW_HOME = 'https://shardbay.lab115.com/';
const OLD_PREFIX = 'space-trader-';
const NEW_PREFIX = 'shardbay-';
const MARK = '#moved=';

/** True on the old address, which is about to be left: the game must not start there, or it would make a new account. */
export const leaving = location.hostname === OLD_HOST;

if (leaving) {
  const saved = Object.entries({ ...localStorage }).filter(([key]) => key.startsWith(OLD_PREFIX)).map(([key, value]) => [key.slice(OLD_PREFIX.length), value]);
  // After the #, so it never reaches a server or its logs.
  location.replace(NEW_HOME + (saved.length ? MARK + encodeURIComponent(JSON.stringify(saved)) : ''));
} else if (location.hash.startsWith(MARK)) {
  try {
    // Never over an account that is already here: a link must not be able to take it away.
    if (!localStorage.getItem(`${NEW_PREFIX}token`)) {
      for (const [key, value] of JSON.parse(decodeURIComponent(location.hash.slice(MARK.length)))) localStorage.setItem(NEW_PREFIX + key, String(value));
    }
  } catch { /* A broken link: start as anyone new does. */ }
  history.replaceState(null, '', location.pathname);
}
// Which summary was read is the server's to remember now.
localStorage.removeItem(`${NEW_PREFIX}season-read`);
