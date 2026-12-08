# Quanto Fico 💸

App para eventos (viagem, festa, saída...) em que cada participante lança atividades
com o custo, escolhe **quem divide a conta** e anexa **fotos dos comprovantes**.
O app calcula o total por participante e sugere quem paga quem.

Feito com **Expo (React Native) + TypeScript**, com um único código que roda
no **Android e no iPhone**.

## Funcionalidades (fase 1 — offline)

- ✅ Criar eventos com nome, tipo e período (opcional)
- ✅ Adicionar/remover participantes
- ✅ Lançar atividades: nome, valor, quem pagou e quem divide (divisão igual)
- ✅ Anexar fotos dos comprovantes (câmera ou galeria)
- ✅ Resumo do evento: total, saldo de cada pessoa ("a receber" / "deve")
- ✅ Sugestão de acerto ("Ana paga R$ 40 para Bob")
- ✅ Finalizar evento + relatório de acerto ("quem paga para quem"), com pagamentos e comprovantes
- ✅ Extrato individual por pessoa (estilo banco: onde pagou, o que consome, saldo correndo)
- ✅ Convite por link/código: compartilha no WhatsApp, Telegram ou copia — quem recebe importa o evento no app
- ✅ Perfil de pagamento por pessoa: Pix (chave com tipo detectado: CPF/telefone/e-mail/aleatória), banco com agência/conta e cartão — aparece no relatório para facilitar o acerto
- ✅ Salvar tudo no próprio celular (funciona sem internet)

No MVP fase 1 os dados ficam **no aparelho** — a estrutura já foi preparada para a
fase 2 (login e sincronização entre participantes, ex. com Supabase).

## Rodando no seu celular

1. Instale o app **Expo Go**:
   - [Google Play (Android)](https://play.google.com/store/apps/details?id=host.exp.exponent)
   - [App Store (iPhone)](https://apps.apple.com/app/expo-go/id982107779)
2. Neste projeto, rodar:
   ```bash
   npm install
   npx expo start
   ```
3. Abra o **Expo Go** no celular e escaneie o QR code que aparece no terminal.
   - iPhone: também dá para abrir direto pela câmera do aparelho.
   - O celular e o computador precisam estar na mesma rede Wi-Fi.

As primeiras aberturas do bundle demoram um pouco; depois é quase instantâneo.

## Depurando no VS Code

O projeto já vem com `.vscode/launch.json`, `tasks.json` e recomendações de extensão.

1. Abra o projeto no VS Code e aceite a sugestão de instalar as extensões
   **React Native Tools** e **Expo Tools** (ou instale manualmente).
2. Rode a task **`Expo: iniciar dev server`** (Ctrl+Shift+B ou menu Terminal → Run Task)
   — equivalente a `npx expo start`.
3. Abra o app no celular pelo Expo Go (QR code).
4. Vá na aba **Run and Debug** (F5), escolha **"Expo: anexar ao app (Metro :8081)"** e o VS Code
   se conecta ao bundle rodando no celular: breakpoints, console, stack e inspeção de variáveis.
5. Tasks úteis: `Expo: iniciar dev server (limpar cache)` e `TypeScript: verificar tipos`.

## Estrutura principal

```
src/
  app/                       rotas (expo-router, baseado em arquivos)
    index.tsx                lista de eventos
    evento/novo.tsx          criar evento
    evento/[id].tsx          detalhe: resumo, saldos, acerto, atividades
    evento/[id]/participantes.tsx
    evento/[id]/atividade/nova.tsx          lançar atividade
    evento/[id]/atividade/[activityId].tsx  ver/editar/excluir atividade
  lib/
    types.ts                 tipos: Evento, Participante, Atividade
    store.ts                 dados + persistência (zustand + AsyncStorage)
    split.ts                 divisão em centavos, saldos e acerto sugerido
    format.ts                moeda/datas (pt-BR)
    files.ts                 cópia dos comprovantes (expo-file-system)
    theme.ts                 paleta clara/escura
  components/
    ui.tsx                   botões, inputs, cards, chips...
    participant-picker.tsx   seleção de participantes
    activity-form.tsx        formulário de atividade (criar/editar)
```

## Publicando a versão web (teste)

O bundle já validado fica em `dist/` depois de:

```bash
npx expo export --platform web
```

Opções gratuitas de publicação:

- **Netlify (mais simples)**: em app.netlify.com → "Add new site" → "Deploy manually" →
  arraste a pasta `dist`. Ou via CLI: `npm i -g netlify-cli; netlify deploy --prod --dir dist`.
  O arquivo `public/_redirects` (copiado para `dist/`) faz o fallback de rotas.
- **Vercel**: `npm i -g vercel; vercel --prod` (no deploy de pasta estática, aponte o
  output para `dist` e o projeto cuida do restante).
- **EAS Hosting (oficial da Expo)**: `npm i -g eas-cli; npx eas deploy` — integra com
  `eas update` na fase final.

Limitações da versão de teste web: dados por navegador (localStorage, sem sync entre
dispositivos), comprovantes válidos por sessão e login/sincronização chegam na fase 2.

## Fase 2 — contas e sincronização (Supabase)

O app já tem o cliente, as telas de **Conta** e o motor de sincronização local-first.
Para ativar (~10 min):

1. Crie a conta/projeto em [supabase.com](https://supabase.com) (plano gratuito)
2. **SQL Editor** → cole o conteúdo de `supabase/schema.sql` → **Run** (cria tabelas, RLS, RPC de entrada por código e o bucket privado de comprovantes)
3. **Project Settings → API** → copie a `URL` e a `anon key` → preencha o `.env` (use o `.env.example` como modelo)
4. Reinicie o dev server (`npx expo start --clear`) → tela **"👤 Conta e sincronização"** → criar conta → **sync**

Como funciona: tudo continua salvo no aparelho (offline-first). Logado, cada alteração
é empurrada ao Supabase automaticamente (quem editou por último vence) e o pull traz
as atualizações ao abrir o app. **Convite por código agora conecta a pessoa ao evento
real** — e o perfil de pagamento de cada um vai junto com o convite.

Ainda em breve (fase 2b): upload dos comprovantes no Storage, sincronização ao vivo
(realtime) e convite por QRCode.

## Pipeline de deploys (web)

**Um comando no seu terminal:**
```bash
npm run deploy:web        # exporta o bundle e publica em produção
npm i -g netlify-cli; netlify link   # (uma única vez: vincular o site)
```

**Automático no push (GitHub Actions)** — `.github/workflows/deploy-web.yml`: a cada `push`
no branch principal roda tsc → exporta o bundle → publica na Netlify usando dois
segredos do repositório (`NETLIFY_AUTH_TOKEN` e `NETLIFY_SITE_ID`; gerados em
Netlify → Account settings → Applications e Site overview → Site ID).
Também dá para disparar manualmente na aba "Actions" (Run workflow).

## Próximos passos

1. ~~Login + sync com Supabase~~ ✔ feito na fase 2
2. ~~Convite por código para entrar no mesmo evento~~ ✔ feito na fase 2
3. Build de produção com EAS: `npx eas build` (APK/IPA) e envio às lojas.
4. Divisão com pesos/percentuais e "quem pagou o quê" por item.
5. Upload dos comprovantes no Storage + realtime (fase 2b/2c).
