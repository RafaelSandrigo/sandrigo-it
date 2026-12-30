import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Card } from '../src/api/schemas';
import { App } from '../src/App';
import { aCard, imageFileOf, jsonResponse } from './fixtures';

interface Call {
  method: string;
  url: string;
  body: FormData | null;
}

/** API falsa: devolve a lista atual e registra as escritas. */
function fakeApi(initial: Card[]) {
  let cards = [...initial];
  const calls: Call[] = [];
  const replies = new Map<string, Response>();

  const fetchMock = vi.fn(async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    calls.push({ method, url, body: (init.body as FormData | undefined) ?? null });
    const reply = replies.get(`${method} ${url}`);
    if (reply) {
      replies.delete(`${method} ${url}`);
      return reply;
    }
    if (method === 'GET') {
      return jsonResponse(cards);
    }
    if (method === 'POST' && url === '/api/cards') {
      const form = init.body as FormData;
      const created = aCard({ title: String(form.get('title')), authorName: String(form.get('authorName')) });
      cards = [...cards, created];
      return jsonResponse(created, 201);
    }
    if (method === 'POST' && url.endsWith('/vote')) {
      return jsonResponse({ votesCount: 1, votedByMe: true });
    }
    if (method === 'PATCH') {
      const id = url.split('/').pop();
      const form = init.body as FormData;
      const current = cards.find((card) => card.id === id)!;
      const updated: Card = {
        ...current,
        status: (form.get('status') as Card['status'] | null) ?? current.status,
        priority: (form.get('priority') as Card['priority'] | null) ?? current.priority,
        dependsOn: form.has('dependsOn') ? String(form.get('dependsOn')).split(',').filter(Boolean) : current.dependsOn,
      };
      cards = cards.map((card) => (card.id === id ? updated : card));
      return jsonResponse(updated);
    }
    if (method === 'DELETE') {
      cards = cards.filter((card) => !url.endsWith(card.id));
      return new Response(null, { status: 204 });
    }
    throw new Error(`fakeApi: unexpected ${method} ${url}`);
  });
  vi.stubGlobal('fetch', fetchMock);

  return {
    calls,
    writes: () => calls.filter((call) => call.method !== 'GET'),
    replyOnce: (key: string, response: Response) => replies.set(key, response),
  };
}

/** DataTransfer mínimo: o jsdom não implementa o arrastar nativo. */
function fakeDataTransfer() {
  const data = new Map<string, string>();
  return {
    dropEffect: 'none',
    effectAllowed: 'all',
    get types() {
      return [...data.keys()];
    },
    setData: (type: string, value: string) => void data.set(type, value),
    getData: (type: string) => data.get(type) ?? '',
  };
}

async function dragCard(title: string, target: string) {
  const dataTransfer = fakeDataTransfer();
  const postIt = (await screen.findByRole('button', { name: `Abrir ${title}` })).closest('article')!;
  const column = screen.getByRole('region', { name: target });
  fireEvent.dragStart(postIt, { dataTransfer });
  fireEvent.dragEnter(column, { dataTransfer });
  fireEvent.dragOver(column, { dataTransfer });
  fireEvent.drop(column, { dataTransfer });
  fireEvent.dragEnd(postIt, { dataTransfer });
}

function renderApp() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  );
}

describe('mural', () => {
  it('mostra os cards nas colunas do status', async () => {
    fakeApi([aCard({ title: 'Espada de cristal' }), aCard({ title: 'Bioma de gelo', status: 'done' })]);

    renderApp();

    const idea = await screen.findByRole('region', { name: 'Ideia' });
    expect(within(idea).getByText('Espada de cristal')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Feito' })).getByText('Bioma de gelo')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Em desenvolvimento' })).getByText('Nenhuma ideia aqui ainda.')).toBeInTheDocument();
  });

  it('vota com um clique e mostra a nova contagem', async () => {
    const card = aCard({ title: 'Espada de cristal' });
    const server = fakeApi([card]);
    renderApp();

    await userEvent.click(await screen.findByRole('button', { name: /votar em espada de cristal/i }));

    expect(server.writes()).toEqual([expect.objectContaining({ method: 'POST', url: `/api/cards/${card.id}/vote` })]);
    const voteButton = await screen.findByRole('button', { name: /votar em espada de cristal/i, pressed: true });
    expect(voteButton).toHaveTextContent('1');
  });

  it('avisa quando o voto é recusado pelo limite de requisições', async () => {
    const card = aCard({ title: 'Espada de cristal' });
    const server = fakeApi([card]);
    server.replyOnce(`POST /api/cards/${card.id}/vote`, new Response('', { status: 429 }));
    renderApp();

    await userEvent.click(await screen.findByRole('button', { name: /votar em espada de cristal/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Muitas ações seguidas');
  });
});

describe('criar ideia', () => {
  it('preenche o nome lembrado, envia e fecha o modal', async () => {
    localStorage.setItem('modboard.authorName', 'Bia');
    const server = fakeApi([]);
    renderApp();

    await userEvent.click(await screen.findByRole('button', { name: 'Nova ideia' }));
    const dialog = screen.getByRole('dialog', { name: 'Nova ideia' });
    expect(within(dialog).getByLabelText('Seu nome')).toHaveValue('Bia');
    await userEvent.type(within(dialog).getByLabelText('Título'), 'Arco de fogo');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Salvar' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const [post] = server.writes();
    expect(post?.body?.get('title')).toBe('Arco de fogo');
    expect(post?.body?.get('authorName')).toBe('Bia');
    expect(await screen.findByText('Arco de fogo')).toBeInTheDocument();
  });

  it('guarda o nome usado para a próxima ideia', async () => {
    fakeApi([]);
    renderApp();

    await userEvent.click(await screen.findByRole('button', { name: 'Nova ideia' }));
    await userEvent.type(screen.getByLabelText('Título'), 'Arco');
    await userEvent.type(screen.getByLabelText('Seu nome'), 'Caio');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() => expect(localStorage.getItem('modboard.authorName')).toBe('Caio'));
  });

  it('mostra o erro de validação do servidor e mantém o modal aberto', async () => {
    const server = fakeApi([]);
    server.replyOnce('POST /api/cards', jsonResponse({ error: 'invalid_input', fields: ['title'] }, 400));
    renderApp();

    await userEvent.click(await screen.findByRole('button', { name: 'Nova ideia' }));
    await userEvent.type(screen.getByLabelText('Título'), 'x');
    await userEvent.type(screen.getByLabelText('Seu nome'), 'Ana');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(await within(screen.getByRole('dialog')).findByRole('alert')).toHaveTextContent('Confira: Título.');
  });

  it('aceita imagem colada com Ctrl+V e a envia', async () => {
    const server = fakeApi([]);
    renderApp();
    await userEvent.click(await screen.findByRole('button', { name: 'Nova ideia' }));
    const dialog = screen.getByRole('dialog');
    const pasted = imageFileOf(100, 'image/png', 'print.png');

    fireEvent.paste(dialog, { clipboardData: { files: [pasted], items: [] } });

    expect(await within(dialog).findByRole('img', { name: 'Pré-visualização da imagem' })).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Título'), 'Com print');
    await userEvent.type(screen.getByLabelText('Seu nome'), 'Ana');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(server.writes()).toHaveLength(1));
    expect(server.writes()[0]?.body?.get('image')).toBe(pasted);
  });

  it('recusa imagem acima de 8 MB antes de enviar', async () => {
    const server = fakeApi([]);
    renderApp();
    await userEvent.click(await screen.findByRole('button', { name: 'Nova ideia' }));

    await userEvent.upload(screen.getByLabelText('Escolher imagem'), imageFileOf(8 * 1024 * 1024 + 1));

    expect(within(screen.getByRole('dialog')).getByRole('alert')).toHaveTextContent('A imagem passa de 8 MB.');
    expect(server.writes()).toEqual([]);
  });

  it('fecha com Esc sem enviar nada', async () => {
    const server = fakeApi([]);
    renderApp();
    await userEvent.click(await screen.findByRole('button', { name: 'Nova ideia' }));

    await userEvent.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(server.writes()).toEqual([]);
  });
});

describe('arrastar entre colunas', () => {
  it('muda o status ao soltar o card em outra coluna, enviando só o status', async () => {
    const card = aCard({ title: 'Espada de cristal' });
    const server = fakeApi([card]);
    renderApp();

    await dragCard('Espada de cristal', 'Feito');

    const done = screen.getByRole('region', { name: 'Feito' });
    expect(await within(done).findByText('Espada de cristal')).toBeInTheDocument();
    await waitFor(() => expect(server.writes()).toHaveLength(1));
    const [write] = server.writes();
    expect(write).toMatchObject({ method: 'PATCH', url: `/api/cards/${card.id}` });
    expect([...write!.body!.keys()]).toEqual(['status']);
    expect(write!.body!.get('status')).toBe('done');
  });

  it('não envia nada ao soltar na própria coluna', async () => {
    const server = fakeApi([aCard({ title: 'Espada de cristal' })]);
    renderApp();

    await dragCard('Espada de cristal', 'Ideia');

    expect(server.writes()).toEqual([]);
  });

  it('ignora o que não é card, como um arquivo arrastado', async () => {
    const server = fakeApi([aCard({ title: 'Espada de cristal' })]);
    renderApp();
    const column = await screen.findByRole('region', { name: 'Feito' });

    const dataTransfer = fakeDataTransfer();
    dataTransfer.setData('text/plain', 'qualquer coisa');
    fireEvent.drop(column, { dataTransfer });

    expect(server.writes()).toEqual([]);
  });

  it('devolve o card à coluna original e avisa quando o servidor recusa', async () => {
    const card = aCard({ title: 'Espada de cristal' });
    const server = fakeApi([card]);
    server.replyOnce(`PATCH /api/cards/${card.id}`, new Response('', { status: 429 }));
    renderApp();

    await dragCard('Espada de cristal', 'Feito');

    expect(await screen.findByRole('alert')).toHaveTextContent('Muitas ações seguidas');
    const idea = screen.getByRole('region', { name: 'Ideia' });
    expect(await within(idea).findByText('Espada de cristal')).toBeInTheDocument();
  });
});

describe('mover pelo card (toque, onde não há arrastar)', () => {
  it('muda o status pelo seletor do post-it, enviando só o status', async () => {
    const card = aCard({ title: 'Espada de cristal' });
    const server = fakeApi([card]);
    renderApp();

    await userEvent.selectOptions(await screen.findByRole('combobox', { name: 'Mover Espada de cristal' }), 'Feito');

    const done = screen.getByRole('region', { name: 'Feito' });
    expect(await within(done).findByText('Espada de cristal')).toBeInTheDocument();
    await waitFor(() => expect(server.writes()).toHaveLength(1));
    expect([...server.writes()[0]!.body!.entries()]).toEqual([['status', 'done']]);
  });

  it('avisa da dependência pendente também pelo seletor', async () => {
    const biome = aCard({ title: 'Bioma de cristal' });
    fakeApi([biome, aCard({ title: 'Espada de cristal', dependsOn: [biome.id] })]);
    renderApp();

    await userEvent.selectOptions(
      await screen.findByRole('combobox', { name: 'Mover Espada de cristal' }),
      'Em desenvolvimento',
    );

    expect(await screen.findByRole('alert')).toHaveTextContent('depende de "Bioma de cristal"');
  });
});

describe('prioridade e dependências', () => {
  it('mostra a prioridade e de quem o card depende enquanto a dependência não termina', async () => {
    const biome = aCard({ title: 'Bioma de cristal' });
    const finished = aCard({ title: 'Minério novo', status: 'done' });
    const sword = aCard({ title: 'Espada de cristal', priority: 'high', dependsOn: [biome.id, finished.id] });
    fakeApi([biome, finished, sword]);
    renderApp();

    const postIt = (await screen.findByRole('button', { name: 'Abrir Espada de cristal' })).closest('article')!;

    expect(within(postIt).getByText('Alta')).toBeInTheDocument();
    expect(within(postIt).getByText(/Depende de: Bioma de cristal$/)).toBeInTheDocument();
  });

  it('define prioridade e dependência no modal e envia as duas', async () => {
    const biome = aCard({ title: 'Bioma de cristal' });
    const sword = aCard({ title: 'Espada de cristal' });
    const server = fakeApi([biome, sword]);
    renderApp();

    await userEvent.click(await screen.findByRole('button', { name: 'Abrir Espada de cristal' }));
    const dialog = screen.getByRole('dialog', { name: 'Editar ideia' });
    expect(within(dialog).queryByRole('checkbox', { name: /Espada de cristal/ })).not.toBeInTheDocument();
    await userEvent.selectOptions(within(dialog).getByLabelText('Prioridade'), 'Alta');
    await userEvent.click(within(dialog).getByRole('checkbox', { name: /Bioma de cristal/ }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Salvar' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const body = server.writes()[0]!.body!;
    expect(body.get('priority')).toBe('high');
    expect(body.get('dependsOn')).toBe(biome.id);
  });

  it('mostra o erro de ciclo sem fechar o modal', async () => {
    const card = aCard({ title: 'Espada de cristal' });
    const server = fakeApi([card, aCard({ title: 'Bioma de cristal' })]);
    server.replyOnce(`PATCH /api/cards/${card.id}`, jsonResponse({ error: 'dependency_cycle' }, 409));
    renderApp();

    await userEvent.click(await screen.findByRole('button', { name: 'Abrir Espada de cristal' }));
    await userEvent.click(screen.getByRole('checkbox', { name: /Bioma de cristal/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('ciclo');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('avisa, sem impedir, ao arrastar um card com dependência pendente', async () => {
    const biome = aCard({ title: 'Bioma de cristal' });
    const sword = aCard({ title: 'Espada de cristal', dependsOn: [biome.id] });
    const server = fakeApi([biome, sword]);
    renderApp();

    await dragCard('Espada de cristal', 'Feito');

    expect(await screen.findByRole('alert')).toHaveTextContent('depende de "Bioma de cristal"');
    await waitFor(() => expect(server.writes()).toHaveLength(1));
    expect(await within(screen.getByRole('region', { name: 'Feito' })).findByText('Espada de cristal')).toBeInTheDocument();
  });
});

describe('editar e excluir', () => {
  it('abre o card, muda o status e o move de coluna', async () => {
    const card = aCard({ title: 'Espada de cristal', description: 'Dropa do Plantera' });
    const server = fakeApi([card]);
    renderApp();

    await userEvent.click(await screen.findByRole('button', { name: 'Abrir Espada de cristal' }));
    const dialog = screen.getByRole('dialog', { name: 'Editar ideia' });
    expect(within(dialog).getByLabelText('Descrição')).toHaveValue('Dropa do Plantera');
    await userEvent.selectOptions(within(dialog).getByLabelText('Status'), 'Em desenvolvimento');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Salvar' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(server.writes()[0]).toMatchObject({ method: 'PATCH', url: `/api/cards/${card.id}` });
    const column = await screen.findByRole('region', { name: 'Em desenvolvimento' });
    expect(await within(column).findByText('Espada de cristal')).toBeInTheDocument();
  });

  it('exclui só depois da confirmação', async () => {
    const card = aCard({ title: 'Espada de cristal' });
    const server = fakeApi([card]);
    renderApp();
    await userEvent.click(await screen.findByRole('button', { name: 'Abrir Espada de cristal' }));

    await userEvent.click(screen.getByRole('button', { name: 'Excluir' }));
    expect(server.writes()).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar exclusão' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(server.writes()).toEqual([expect.objectContaining({ method: 'DELETE', url: `/api/cards/${card.id}` })]);
    await waitFor(() => expect(screen.queryByText('Espada de cristal')).not.toBeInTheDocument());
  });
});
