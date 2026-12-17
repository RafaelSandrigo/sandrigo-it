# 0003 — Sem indexação em buscadores (permanente)

- **Status:** Aceito
- **Data:** 2026-12-17

## Contexto
O mural é de um grupo fechado de amigos e não tem login. O site não deve aparecer no Google nem em outros
buscadores, inclusive as imagens.

## Decisão
Três camadas:
1. Header `X-Robots-Tag: noindex, nofollow` em **todas** as respostas do nginx (páginas, API e imagens),
   com `always`, para valer também em erros.
2. `<meta name="robots" content="noindex, nofollow">` no `index.html`.
3. `robots.txt` **liberando** o rastreamento. Se o `robots.txt` bloquear (`Disallow: /`), o buscador não baixa as
   páginas, não vê o `noindex` e pode listar a URL mesmo assim, só sem conteúdo.

O header fica no nginx do projeto, e não no proxy reverso, para que a garantia acompanhe o projeto em qualquer
ambiente. Um teste de fumaça confere o header na página, na API e numa imagem.

## Consequências
- O site não aparece em buscadores. Quem tiver o link continua acessando: isso não é controle de acesso.
- Se o projeto um dia precisar de login ou de acesso restrito, isso será outra decisão.
