# Cronograma TJCE com persistência em TXT

Esta pasta contém a aplicação e o backend PHP. O estado completo do cronograma é salvo em `dados/cronograma.txt` e recarregado quando a página é aberta novamente.

## Como executar

É necessário ter PHP 7.4 ou superior e abrir a aplicação por um servidor PHP; abrir o arquivo diretamente com `file://` não permite acessar o backend.

No terminal, dentro desta pasta, execute:

```powershell
php -S localhost:8000
```

Depois acesse `http://localhost:8000` no navegador.

O usuário que executa o PHP precisa ter permissão de escrita na pasta `dados`. O arquivo `.htaccess` impede o acesso direto ao TXT quando a aplicação é publicada em Apache; o acesso normal aos dados ocorre exclusivamente por `api.php`.

## Atualizar a base pelo CSV

O utilitário abaixo lê o CSV em Windows-1252, atualiza os dados incorporados na aplicação e recria o TXT inicial:

```powershell
node scripts/atualizar-dados-csv.mjs "..\..\DADOS(LOCAIS) (2).csv"
```

## Arquivos

- `index.html`: interface do cronograma.
- `api.php`: API para ler e gravar o modelo.
- `dados/cronograma.txt`: persistência em texto no formato JSON.
- `scripts/atualizar-dados-csv.mjs`: atualização auditável da base a partir do CSV.

## Publicar no Render

A pasta já contém `Dockerfile`, configuração do Apache e `render.yaml`. O disco persistente é obrigatório, pois o sistema de arquivos comum do Render é temporário.

1. Crie um repositório no GitHub contendo o conteúdo desta pasta na raiz.
2. Envie os arquivos ao repositório. O `.gitignore` evita enviar alterações locais do `cronograma.txt`.
3. No Render, escolha **New > Blueprint** e conecte o repositório.
4. Confirme a criação do Web Service Docker e do disco configurado em `/var/www/html/dados`.
5. Escolha um plano compatível com disco persistente e conclua o deploy.
6. Abra a URL `onrender.com` apresentada ao final.

Também é possível escolher **New > Web Service**, selecionar **Docker** e configurar manualmente um disco com o caminho `/var/www/html/dados`.

O Apache usa automaticamente a variável `PORT` do Render. O diretório `dados` e arquivos ocultos ficam bloqueados para acesso HTTP direto; somente `api.php` lê e grava o TXT.

> Atenção: a aplicação ainda não possui autenticação. Qualquer pessoa com acesso à URL poderá alterar o cronograma.
# cronograma_tj
