// Regras do domínio dos cards. O onError de app.ts transforma cada uma em resposta HTTP.

/** Uma das dependências não existe ou foi apagada. */
export class UnknownDependencyError extends Error {
  constructor(readonly ids: string[]) {
    super(`Unknown dependencies: [${ids.join(', ')}]`);
    this.name = 'UnknownDependencyError';
  }
}

/** A dependência fecharia um ciclo (A depende de B, que depende de A), incluindo depender de si mesmo. */
export class DependencyCycleError extends Error {
  constructor(cardId: string) {
    super(`Dependencies of card "${cardId}" would form a cycle`);
    this.name = 'DependencyCycleError';
  }
}
