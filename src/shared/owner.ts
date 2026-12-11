/*
  The founder's account: the only one that may erase its own progress and start again from zero,
  to play the onboarding as a newcomer (founder, 11 Dec 2026: "pour le bien du test", "enleve cette
  fonctionalite a part a moi").

  The server checks it on every request (server/restart.ts); the client reads it only to draw the
  row at the end of the TRAVEL tab (client/restart.tsx). A public address, lower case, already in
  scene.json as the World's owner.
*/
export const OWNER = '0x981f6e0ea94f45fdb8ee7680dc862212e3c720e0'

export function isOwner(address: string): boolean {
  return address.toLowerCase() === OWNER
}
