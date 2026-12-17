// Identidade sem login: um id aleatório por navegador (votos) e o último nome usado (autor).

const VOTER_KEY = 'modboard.voterId';
const AUTHOR_KEY = 'modboard.authorName';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function voterId(storage: Storage = localStorage): string {
  const stored = storage.getItem(VOTER_KEY);
  if (stored && UUID_PATTERN.test(stored)) {
    return stored;
  }
  const created = crypto.randomUUID();
  storage.setItem(VOTER_KEY, created);
  return created;
}

export function rememberedAuthor(storage: Storage = localStorage): string {
  return storage.getItem(AUTHOR_KEY) ?? '';
}

export function rememberAuthor(name: string, storage: Storage = localStorage): void {
  storage.setItem(AUTHOR_KEY, name.trim());
}
