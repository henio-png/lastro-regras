# Regras do Lastro

Perguntas e respostas sobre MEI e CPF usadas pelo aplicativo Lastro, e um robô que consulta sites oficiais uma vez por dia.

**Este projeto não é do governo** e não substitui um contador. As respostas são orientações gerais: confirme sempre na fonte indicada em cada uma.

- [Painel](PAINEL.md): última consulta, fontes, falhas e novidades.
- [`regras/mei.json`](regras/mei.json) e [`regras/cpf.json`](regras/cpf.json): as respostas, cada uma com fonte e data de conferência.
- `robo/`: o robô. Sem inteligência artificial e sem serviço pago.

## Como uma mudança chega ao aplicativo

1. O robô encontra uma publicação e abre um aviso em [Issues](../../issues), com a etiqueta **aguardando revisão**.
2. Uma pessoa lê a publicação na fonte oficial e decide. O robô nunca altera as respostas.
3. Se a regra mudou: editar a resposta em `regras/`, atualizar `updatedOn` (dia da conferência) e aumentar `version` no começo do arquivo.
4. A validação confere tudo. Se passar, o arquivo `regras/indice.json` recebe a versão nova.
5. Fechar o aviso. Se nada mudou, basta fechar, com um comentário.

Situação de um aviso: aberto = aguardando revisão; fechado como concluído = publicado ou sem mudança; fechado como não planejado = descartado.

## Limites

- Notícia não é regra, e projeto de lei não é lei.
- O robô procura palavras no título. Uma mudança com título diferente pode passar: por isso cada resposta tem também um dia marcado para nova conferência (`reviewOn`).
- Algumas fontes não permitem consulta automática e precisam ser conferidas à mão. Estão no painel.
