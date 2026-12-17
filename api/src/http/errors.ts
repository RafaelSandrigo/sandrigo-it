// Erros que as rotas lançam. Viram resposta HTTP num único lugar: o onError de app.ts.

export class ValidationError extends Error {
  constructor(readonly fields: string[]) {
    super(`Invalid input: expected valid values for [${fields.join(', ')}]`);
    this.name = 'ValidationError';
  }
}

export class NotFoundError extends Error {
  constructor(resource: string, id: string) {
    super(`${resource} "${id}" not found`);
    this.name = 'NotFoundError';
  }
}

export class ImageTooLargeError extends Error {
  constructor(size: number, maxBytes: number) {
    super(`Image too large: got ${size} bytes, expected at most ${maxBytes}`);
    this.name = 'ImageTooLargeError';
  }
}
