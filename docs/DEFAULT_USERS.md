# Usuários padrão do IX

**Status:** implementação inicial em branch de feature.  
**Escopo:** contas locais de demonstração para os cinco papéis do IX.  
**Segurança:** nenhuma senha padrão é versionada no Git.

## Contas provisionadas

Com `IX_DEMO_USERS_ENABLED=true`, o startup provisiona estas contas no SQLite:

| E-mail | Nome | Papel |
|---|---|---|
| `cliente@ix.local` | Cliente IX | `client` |
| `cam@ix.local` | Provedor CAM IX | `cam_provider` |
| `logistica@ix.local` | Logística IX | `logistics` |
| `fornecedor@ix.local` | Fornecedor IX | `supplier` |
| `compute@ix.local` | Nó Computacional IX | `compute_node` |

São identidades locais de demonstração. Não representam pessoas ou organizações reais e não devem ser habilitadas em produção.

## Configuração inicial

O seed é opt-in. Sem `IX_DEMO_USERS_ENABLED=true`, nenhuma conta padrão é criada.

Quando habilitado, **as cinco variáveis de senha são obrigatórias**, cada uma com no mínimo 12 caracteres. Se faltar uma variável ou ela for curta, o startup falha explicitamente. Isso evita contas parcialmente provisionadas ou credenciais previsíveis.

Configure no ambiente protegido do processo:

- `IX_DEMO_USERS_ENABLED=true`
- `IX_DEMO_CLIENT_PASSWORD`
- `IX_DEMO_CAM_PASSWORD`
- `IX_DEMO_LOGISTICS_PASSWORD`
- `IX_DEMO_SUPPLIER_PASSWORD`
- `IX_DEMO_COMPUTE_PASSWORD`

Não coloque valores reais em arquivos versionados, issues, PRs ou comandos registrados no histórico do shell. Em desenvolvimento local, use um arquivo `.env` com permissão restrita (`chmod 600 .env`). O `.env` é ignorado pelo Git neste repositório. Em serviços gerenciados, prefira variáveis protegidas ou um secret manager.

## Comportamento do seed

- O seed usa os e-mails como chaves naturais e pode ser executado em todo startup.
- Contas existentes são preservadas: o seed **não redefine senha, papel ou perfil**.
- Se uma conta já existir, a variável correspondente não é usada para alterar suas credenciais.
- Não há senha fallback, senha compartilhada ou senha embutida no código.
- O banco guarda hash scrypt e salt aleatório exclusivo por usuário.
- Contas OAuth/offline sem senha não executam scrypt para gerar uma senha fictícia.
- Autenticação local (`proprietary`/`email`) exige senha; não é permitido entrar omitindo-a.

## Alterar a senha de uma conta

A alteração exige uma sessão autenticada do próprio usuário.

**Endpoint:** `POST /api/auth/change-password`

**Corpo JSON:**

```json
{
  "currentPassword": "<senha atual>",
  "newPassword": "<nova senha com pelo menos 12 caracteres>"
}
```

Exemplo HTTP (mantenha o cookie de sessão em arquivo local protegido; nunca publique o cookie):

```bash
curl -X POST http://127.0.0.1:3000/api/auth/change-password \
  -H 'Content-Type: application/json' \
  -b ./ix-session.cookies \
  --data-binary @password-change.json
```

Crie `password-change.json` localmente com os dois campos, proteja-o (`chmod 600 password-change.json`) e apague-o após a operação. Não o adicione ao Git. Uma resposta HTTP 200 confirma a troca; depois, encerre a sessão e autentique novamente com a nova senha.

Regras:
1. A sessão precisa pertencer ao usuário cuja senha será alterada.
2. A senha atual é verificada antes da troca.
3. A nova senha precisa ter pelo menos 12 caracteres.
4. A troca gera um novo salt aleatório e recalcula o hash scrypt.
5. Senha incorreta, sessão ausente ou usuário inexistente não alteram o banco.

## Rotação das senhas de provisionamento

As variáveis `IX_DEMO_*_PASSWORD` só são usadas na criação inicial. Alterá-las depois **não** troca a senha de contas já existentes. Use o endpoint autenticado acima para a rotação normal.

Se uma conta perder acesso, não apague nem recrie o usuário: isso pode quebrar referências de projetos, chat e ledger. Um procedimento administrativo de recuperação deve ser definido antes de qualquer uso produtivo.

## Migração de hashes legados

A coluna `password_salt` é adicionada automaticamente a bancos existentes. No primeiro login local válido de um registro legado, o hash é verificado com o salt legado e imediatamente regravado com salt aleatório exclusivo. A migração não exige apagar usuários nem recriar o banco.

## Checklist de implantação

- [ ] Configurar as seis variáveis no ambiente protegido.
- [ ] Confirmar que as cinco senhas são diferentes e têm pelo menos 12 caracteres.
- [ ] Iniciar o IX e confirmar os cinco e-mails no banco sem consultar/exibir hashes.
- [ ] Testar login de cada perfil.
- [ ] Alterar a senha de uma conta de teste pela sessão autenticada.
- [ ] Confirmar que a senha antiga falha e a nova funciona.
- [ ] Desabilitar o seed de demonstração em produção (`IX_DEMO_USERS_ENABLED` ausente ou `false`).
