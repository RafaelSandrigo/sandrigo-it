# 0002 — Imagens em volume local, atrás de uma interface de armazenamento

- **Status:** Aceito
- **Data:** 2026-12-17

## Contexto
Cada card pode ter uma imagem. O volume esperado é pequeno (dezenas a centenas de imagens). Um serviço de
armazenamento de objetos próprio (MinIO, Garage, SeaweedFS) seria mais um container para operar sem ganho real
nesse porte.

## Decisão
- A API grava as imagens num volume Docker por meio de uma interface `ImageStorage` (`save`, `delete`), com uma
  única implementação em disco. Trocar por S3 ou R2 no futuro significa escrever outra implementação.
- Todo upload passa pelo sharp: decodificado, redimensionado para no máximo 1600 px, sem metadados (EXIF, GPS)
  e regravado como WebP. O nome do arquivo é aleatório (`<32 hex>.webp`) e não vem do cliente.
- O nginx monta o volume em modo só leitura e serve apenas nomes nesse formato, com cache longo
  (o nome nunca é reaproveitado, então o arquivo é imutável).
- Trocar ou remover a imagem de um card apaga o arquivo antigo. A exclusão lógica do card mantém a imagem.

## Consequências
- Um arquivo que não é imagem nunca chega ao disco, e nenhum dado pessoal das fotos é publicado.
- O backup precisa incluir o volume de uploads além do banco.
- Imagens de cards apagados logicamente continuam ocupando espaço até uma limpeza manual.
