## Identificação da Equipe

- **Disciplina:** Programação para Dispositivos Móveis
- **Período:** 2026.2
- **Projeto:** Night Radio — Sistema de Transmissão de Áudio para a GameNight
- **Equipe:** 6

| Nome completo | Matrícula | Turma | Turno | GitHub |
| :--- | :--- | :--- | :--- | :--- |
| Victor Farias da Silva | 567680 | [Turma] | Noite | [@vistomia](https://github.com/vistomia) |
| Herlei da Silva Batista | 570623 | [Turma] | Noite | [@herleii](https://github.com/herleii) |

### Descrição do projeto

Durante o evento **GameNight**, realizado na Universidade Federal do Ceará (UFC) — Campus Quixadá, a sonorização do ambiente (músicas de fundo, trilhas temáticas e avisos sobre a programação de torneios) costuma depender de controle manual descentralizado, dificultando o atendimento ordenado de pedidos do público e a comunicação rápida de avisos importantes.

O **Night Radio** resolve esse problema oferecendo uma plataforma de rádio interna com **API REST**, motor de transmissão contínua em **HLS** e **aplicativo mobile**. O público-alvo são os universitários e organizadores do Campus Quixadá, divididos em três perfis de acesso:

- **Ouvinte (`common`):** participante do evento que acompanha em tempo real o que está tocando, ouve a transmissão ao vivo, consulta playlists e envia pedidos de músicas (via URL do YouTube) acompanhados de recados para os narradores.
- **Validador / Operador (`validator`):** membro regular da organização responsável por moderar (aprovar ou rejeitar) pedidos de música, montar playlists, gerenciar a fila de reprodução (`PlayoutQueue`), controlar o player (play, pause e skip) e enviar avisos ao vivo.
- **Administrador (`admin`):** responsável pela operação completa da transmissão, curadoria do acervo, playlists e administração de usuários e permissões.

**Caso de uso concreto:** Durante um campeonato na GameNight, um participante abre o aplicativo **Night Radio**, faz login e envia o link de uma trilha sonora de jogo no YouTube com uma mensagem de incentivo para os competidores. A API baixa o áudio automaticamente com `yt-dlp` e o registra como `pending`. Na mesa de som, um operador (`validator`) visualiza o pedido no **DJ Panel**, aprova o áudio (`active`) e o insere na fila de reprodução. O servidor decodifica e transmite a fila continuamente via `FFmpeg` em fluxo HLS (`/stream/stream.m3u8`) para as caixas de som e dispositivos conectados. Quando a final de um torneio está prestes a começar, o narrador dispara um aviso de voz pelo canal direto (`/playoutQueue/recorder`), que pausa automaticamente a faixa em execução, reproduz o comunicado ao vivo e retoma a música ao término do anúncio.

**Funcionalidades implementadas:**
- Cadastro e autenticação de usuários com JWT e controle de acesso por papel (`common`, `validator`, `admin`).
- Solicitação de áudios por URL do YouTube com extração automática de metadados e download em MP3 (`yt-dlp`).
- Fluxo de moderação de pedidos (`pending`, `active`, `rejected`, `inactive`) com registro de solicitante e validador.
- CRUD completo de playlists e associação ordenada de áudios às playlists.
- Gerenciamento da fila de reprodução (`PlayoutQueue`) e transmissão contínua em HLS via `FFmpeg` com comandos `play`, `pause`, `skip` e canal de avisos ao vivo (`recorder`).
- Aplicativo mobile em React Native (Expo) integrado à API, com telas de Login, Ouvinte, Playlists, Painel DJ, Acervo e Conta.

### API REST

#### Tecnologias
- **Linguagem e Runtime:** TypeScript e Node.js
- **Framework HTTP:** Express 5
- **ORM e Banco de Dados:** TypeORM + SQLite (`better-sqlite3`)
- **Validação e Segurança:** Zod, jwt e bcrypt
- **Processamento e Streaming de Áudio:** `yt-dlp` (download do YouTube) e `FFmpeg` / `ffprobe` (decodificação e transmissão HLS `.m3u8`/`.ts`)
- **Testes:** Jest, Supertest, `@swc/jest` e `oxfmt`

#### Execução
- **Pré-requisitos:** Node.js (v20+), Yarn, `ffmpeg` e `ffprobe` disponíveis no `PATH`, e o binário `yt-dlp` em `backend/yt-dlp`.
- **Instalação:**
  ```bash
  cd backend
  yarn install
  ```
- **Variáveis de ambiente:** crie o arquivo `backend/.env` a partir de [`backend/.env.example`](./backend/.env.example):
  ```env
  SECRET=sua_chave_secreta_jwt
  PORT=3000
  ```
- **Comandos principais (na pasta `backend/`):**
  ```bash
  yarn dev          # Compila TypeScript em watch mode e inicia a API (porta padrão 3000)
  yarn build        # Gera build de produção em backend/dist
  yarn test         # Executa a suíte de testes automatizados (Jest + Supertest)
  yarn format       # Formata o código com oxfmt
  ```

#### Entidades
![Diagrama de Entidades](./erd.png)

- **`User`**: `id`, `login`, `password` (hash `bcrypt`, `select: false`), `email` (`unique`), `type` (`"common" | "validator" | "admin"`).
- **`Audio`**: `id`, `title`, `path`, `duration_seconds`, `type` (`"mp3" | "wav" | "ogg" | "aac" | "m4a" | "flac" | "webm"`), `from_url`, `creator`, `other_details` (JSON com `duration_string` e `thumbnail`), `message`, `status` (`"pending" | "active" | "rejected" | "inactive"`), `user_requester` (FK `User`), `user_validator` (FK `User`), `audioPlaylists`.
- **`Playlist`**: `id`, `title`, `description`, `photo` (`string | null`), `audioPlaylists`.
- **`AudioPlaylist`**: tabela associativa entre `Playlist` e `Audio` com `id`, `position`, `playlist` (`onDelete: CASCADE`) e `audio` (`onDelete: CASCADE`).
- **`PlayoutQueue`**: `id`, `position`, `status` (`"not_played" | "playing" | "played" | "skipped"`), `duration_seconds`, `audio` (FK `Audio`, `onDelete: CASCADE`).

#### Endpoints

> Rotas autenticadas exigem o cabeçalho `Authorization: Bearer <token>`. Rotas de listagem (`GET`) suportam paginação via query params `?limit=20&skip=0` (`limit` máximo de 100).

| Recurso | Método | Rota | Acesso | Finalidade |
| :--- | :--- | :--- | :--- | :--- |
| **Sistema / Stream** | `GET` | `/` | Público | Verificação de saúde da API (`{ "message": "opa mundo" }`). |
| | `GET` | `/stream/stream.m3u8` | Público | Playlist HLS ao vivo e respectivos segmentos `.ts`. |
| **Usuários** | `POST` | `/users` | Público | Cadastra um novo usuário com papel padrão `common`. |
| | `POST` | `/users/login` | Público | Autentica usuário por e-mail/senha e retorna JWT (validade de 24h). |
| | `GET` | `/users` | Público | Lista usuários cadastrados (sem expor `password`). |
| | `GET` | `/users/:id` | Público | Retorna os dados públicos de um usuário por ID. |
| | `GET` | `/users/:id/audios` | Público | Lista áudios solicitados por um usuário específico. |
| | `PUT` | `/users/:id` | Autenticado (próprio ou `admin`) | Atualiza integralmente `login`, `password` e `email` do usuário. |
| | `PATCH` | `/users/:id` | Autenticado (próprio ou `admin`) | Atualiza parcialmente dados do usuário (`type` apenas `admin`). |
| | `DELETE` | `/users/:id` | `admin` | Remove um usuário pelo ID. |
| **Áudios** | `GET` | `/audios` | Público | Lista todos os áudios com solicitante e validador. |
| | `GET` | `/audios/:id` | Público | Retorna os detalhes de um áudio por ID. |
| | `POST` | `/audios` | Autenticado | Cria pedido de áudio via URL do YouTube (baixa via `yt-dlp` com status `pending`). |
| | `PUT` | `/audios/:id` | `validator`, `admin` | Substitui todos os campos editáveis de um áudio. |
| | `PATCH` | `/audios/:id` | Autenticado (`validator`/`admin` para `active`/`rejected`) | Atualiza `status` e/ou `other_details`, registrando `user_validator`. |
| | `DELETE` | `/audios/:id` | `validator`, `admin` | Remove um áudio pelo ID. |
| **Playlists** | `GET` | `/playlists` | Público | Lista playlists e seus áudios ordenados por `position`. |
| | `GET` | `/playlists/:id` | Público | Retorna uma playlist específica com seus áudios. |
| | `POST` | `/playlists` | `validator`, `admin` | Cria uma nova playlist. |
| | `PUT` | `/playlists/:id` | `validator`, `admin` | Atualiza todos os campos da playlist (`title`, `description`, `photo`). |
| | `PATCH` | `/playlists/:id` | `validator`, `admin` | Atualiza parcialmente uma playlist. |
| | `DELETE` | `/playlists/:id` | `validator`, `admin` | Exclui uma playlist (e seus vínculos em cascata). |
| | `POST` | `/playlists/:id/audios` | `validator`, `admin` | Vincula um áudio à playlist (`{ "audio_id": number }`). |
| | `DELETE` | `/playlists/:id/audios/:audioId` | `validator`, `admin` | Remove o vínculo de um áudio da playlist. |
| **Fila & Player** | `GET` | `/playoutQueue` | Público | Lista itens da fila de reprodução com os dados do áudio. |
| | `GET` | `/playoutQueue/:id` | Público | Retorna um item específico da fila. |
| | `GET` | `/playoutQueue/status` | Público | Retorna estado do player (`idle`, `playing`, `paused`), anúncio ativo e `streamUrl`. |
| | `GET` | `/playoutQueue/current` | Público | Retorna o áudio ou anúncio em reprodução no momento. |
| | `POST` | `/playoutQueue` | `validator`, `admin` | Adiciona um áudio `active` à fila de reprodução. |
| | `PUT` | `/playoutQueue/:id` | `validator`, `admin` | Atualiza integralmente um item da fila. |
| | `PATCH` | `/playoutQueue/:id` | `validator`, `admin` | Atualiza parcialmente posição, status, duração ou áudio do item. |
| | `DELETE` | `/playoutQueue/:id` | `validator`, `admin` | Remove um item da fila. |
| | `POST` | `/playoutQueue/play` | `validator`, `admin` | Inicia ou retoma a transmissão HLS da fila. |
| | `POST` | `/playoutQueue/pause` | `validator`, `admin` | Pausa temporariamente a reprodução atual. |
| | `POST` | `/playoutQueue/skip` | `validator`, `admin` | Pula o anúncio ou faixa atual e avança para o próximo item. |
| | `POST` | `/playoutQueue/recorder` | `validator`, `admin` | Dispara um aviso ao vivo (aceita áudio binário `audio/*`, JSON com `audio_base64`, `audio_id` ou `path` permitido), interrompendo a faixa atual e retomando ao final. |

**Exemplos de entrada e saída:**

- **Login (`POST /users/login`)**
  - Entrada:
    ```json
    {
      "email": "dj@ufc.br",
      "password": "minha_senha_segura"
    }
    ```
  - Saída (`200 OK`):
    ```json
    {
      "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
      "user": {
        "id": 1,
        "login": "dj_gamenight",
        "email": "dj@ufc.br",
        "type": "validator"
      }
    }
    ```

- **Pedido de áudio (`POST /audios` — requer Bearer Token)**
  - Entrada:
    ```json
    {
      "from_url": "https://www.youtube.com/watch?v=HXYNW0ft5o4",
      "message": "Toca essa na abertura da final!"
    }
    ```
  - Saída (`201 Created`):
    ```json
    {
      "id": 10,
      "title": "Main Theme",
      "path": "./downloads/HXYNW0ft5o4.mp3",
      "duration_seconds": 185,
      "type": "mp3",
      "from_url": "https://www.youtube.com/watch?v=HXYNW0ft5o4",
      "creator": "Canal Exemplo",
      "other_details": "{\"duration_string\":\"3:05\",\"thumbnail\":\"https://...\"}",
      "message": "Toca essa na abertura da final!",
      "status": "pending",
      "user_requester": { "id": 2, "login": "ouvinte1", "email": "ouvinte@ufc.br", "type": "common" }
    }
    ```

- **Status do player (`GET /playoutQueue/status`)**
  - Saída (`200 OK`):
    ```json
    {
      "state": "playing",
      "announcing": false,
      "current": {
        "id": 4,
        "position": 1,
        "status": "playing",
        "duration_seconds": 185,
        "audio": { "id": 10, "title": "Main Theme", "status": "active" }
      },
      "announcement": null,
      "streamUrl": "/stream/stream.m3u8"
    }
    ```

#### Validações
- **Schemas Zod (`backend/src/schemas/` + `validateBody`):**
  - Usuários: `login` não vazio, `email` em formato válido e único no banco, `password` com no mínimo 8 caracteres no cadastro e `type` restrito a `common | validator | admin`.
  - Áudios: `from_url` obrigatória com protocolo `http` ou `https`, `status` em `pending | active | rejected | inactive` e `type` em `mp3 | wav | ogg | aac | m4a | flac | webm`.
  - Playlists e Fila: `title` não vazio, `audio_id` inteiro positivo, `position` inteiro não negativo, `duration_seconds` positivo e `status` da fila restrito ao enum `PlayoutQueueStatus`.
- **Regras de negócio e segurança:**
  - IDs de rota validados como inteiros positivos (`parseId`); apenas áudios com status `active` podem ser inseridos em `POST /playoutQueue`.
  - Autenticação via JWT (`authenticate`) e autorização por papel (`authorize`); usuários `common` só podem atualizar a própria conta e não podem alterar `type` nem aprovar/rejeitar áudios.
  - Em `POST /playoutQueue/recorder`, caminhos de arquivo enviados por `path` são restringidos aos diretórios `backend/downloads/` e `backend/recordings/` (limite de 25 MB).
- **Respostas de erro padronizadas:**
  - `400 Bad Request`: falha de validação Zod (`{ "message": "Validation failed", "errors": [...] }`), ID inválido (`{ "message": "Invalid <resource> ID" }`) ou regra de domínio (`{ "message": "Audio not active" }`).
  - `401 Unauthorized`: token ausente (`{ "message": "Token não fornecido" }`) ou credenciais inválidas (`{ "message": "Credenciais inválidas" }`).
  - `403 Forbidden`: token inválido/expirado (`{ "message": "Token inválido ou expirado" }`) ou falta de permissão (`{ "message": "Permissão insuficiente" }`).
  - `404 Not Found`: recurso inexistente (`{ "message": "<Entity> not found" }`) ou nenhum item tocando (`{ "message": "Nenhum áudio a tocar no momento" }`).
  - `409 Conflict`: e-mail duplicado (`{ "message": "Email já cadastrado" }`).
  - `500 Internal Server Error`: erro inesperado no servidor (`{ "message": "Internal Server Error" }`).

#### Persistência
- **Banco de dados:** arquivo SQLite local em `backend/database.sqlite`, gerenciado pelo TypeORM com o driver `better-sqlite3` (com sincronização automática em desenvolvimento e banco em memória `:memory:` com `dropSchema: true` durante `NODE_ENV=test`).
- **Arquivos de áudio e streaming:**
  - `backend/downloads/`: arquivos `.mp3` baixados via `yt-dlp`.
  - `backend/recordings/`: gravações temporárias de avisos ao vivo enviadas para `/playoutQueue/recorder`, removidas automaticamente após o fim da reprodução.
  - `backend/stream/`: manifestos HLS (`stream.m3u8`) e segmentos (`segment_XXXXX.ts`) gerados em tempo real pelo `FFmpeg` e servidos estaticamente em `/stream`.

### Aplicação mobile

- **Protótipo:** [Inserir link acessível do protótipo no Figma com pelo menos três telas]
- **Tecnologias:** React Native, Expo, React Navigation (`@react-navigation/native` e `@react-navigation/bottom-tabs`) e `@expo/vector-icons` (`Ionicons`).
- **Identidade visual:** tema escuro inspirado na GameNight (`#09090B` fundo, `#876BB2` roxo primário e `#FEBF59` amarelo de destaque).
- **Telas já implementadas (`frontend/src/screens/`):**
  1. **Entrar (`LoginScreen`):** login com JWT, modal de cadastro de conta, acesso como convidado, indicador de status da rádio e modal para configurar/testar a URL do servidor da API.
  2. **Ouvinte (`ListenerScreen`):** exibição da faixa atual e próximos itens da fila, reprodução do stream HLS (`/stream/stream.m3u8`), busca no catálogo, envio de pedidos de música (URL do YouTube + mensagem) e acompanhamento do status dos próprios pedidos.
  3. **Playlists (`PlaylistsScreen`):** listagem e busca de playlists com faixas ordenadas; para `validator`/`admin`, criação, edição, exclusão, vínculo/desvínculo de áudios e envio da playlist para a fila.
  4. **DJ Panel (`DjPanelScreen`):** painel restrito a `validator`/`admin` com controles de transmissão (`play`, `pause`, `skip`), moderação de pedidos pendentes (aprovar/rejeitar), fila ativa/histórico e envio de avisos ao vivo (`/playoutQueue/recorder`).
  5. **Acervo (`CatalogScreen`):** catálogo administrativo com filtros por status, cadastro de áudio por URL, edição, exclusão e associação a playlists.
  6. **Conta (`ProfileScreen`):** edição do próprio perfil, ajuste da URL da API e, para `admin`, gerenciamento de usuários e papéis.
- **Execução do app mobile:**
  ```bash
  cd frontend
  yarn install
  # Opcional: definir a URL da API (padrão: http://10.0.2.2:3000 no Android e http://localhost:3000 nos demais)
  # EXPO_PUBLIC_API_URL=http://<SEU_IP_LOCAL>:3000 yarn start
  yarn start
  ```

### Organização Git

- **Repositório:** [github.com/vistomia/night-radio](https://github.com/vistomia/night-radio)
- **`main`:** versão estável e entregável do projeto, atualizada exclusivamente via Pull Requests após validação na `develop` (ex.: [PR #6](https://github.com/vistomia/night-radio/pull/6)).
- **`develop`:** branch principal de integração contínua das funcionalidades em desenvolvimento (API REST, autenticação JWT, streaming FFmpeg/HLS e aplicativo mobile).
- **`feature/*` (branches de funcionalidade):** branches específicas para isolar cada entrega antes da integração na `develop`:
  - `feat/novos-endpoints`: endpoints de áudios por usuário e controle da `PlayoutQueue` ([PR #2](https://github.com/vistomia/night-radio/pull/2)).
  - `feat-zod`: criação dos schemas e middlewares de validação com Zod ([PR #3](https://github.com/vistomia/night-radio/pull/3), [PR #5](https://github.com/vistomia/night-radio/pull/5)).
  - `feat/frontend`: estrutura inicial do aplicativo Expo e implementação das telas base ([branch `feat/frontend`](https://github.com/vistomia/night-radio/tree/feat/frontend)).
  - `feat/ffmpeg`: integração do serviço de reprodução HLS com FFmpeg e conexão completa do frontend com a API.
- **Contribuições:**
  - **Victor Farias da Silva ([@vistomia](https://github.com/vistomia)):**
    - Arquitetura da API REST em camadas (entidades TypeORM, repositórios, serviços, controladores e rotas), modelagem do ERD e configuração do SQLite (`better-sqlite3`) — commits [`cd99959`](https://github.com/vistomia/night-radio/commit/cd99959), [`3447731`](https://github.com/vistomia/night-radio/commit/3447731), [`5484fd2`](https://github.com/vistomia/night-radio/commit/5484fd2).
    - Validação de schemas com Zod e testes automatizados — [PR #3](https://github.com/vistomia/night-radio/pull/3), [PR #5](https://github.com/vistomia/night-radio/pull/5), [PR #6](https://github.com/vistomia/night-radio/pull/6), commits [`bc731d3`](https://github.com/vistomia/night-radio/commit/bc731d3), [`7e8d07f`](https://github.com/vistomia/night-radio/commit/7e8d07f).
    - Autenticação JWT, middleware de autorização por papéis, `dotenv`, CORS e unicidade de e-mail — commits [`22195ed`](https://github.com/vistomia/night-radio/commit/22195ed), [`7f07433`](https://github.com/vistomia/night-radio/commit/7f07433), [`c95036c`](https://github.com/vistomia/night-radio/commit/c95036c), [`aeacc51`](https://github.com/vistomia/night-radio/commit/aeacc51), [`8731d53`](https://github.com/vistomia/night-radio/commit/8731d53).
    - Integração com `yt-dlp`, serviço de reprodução HLS com `FFmpeg`, ajustes de `PlayoutQueue`/`Playlist` e integração final da interface — commits [`a44f8ad`](https://github.com/vistomia/night-radio/commit/a44f8ad), [`5e972c6`](https://github.com/vistomia/night-radio/commit/5e972c6), [`323ca1d`](https://github.com/vistomia/night-radio/commit/323ca1d), [`4e379ea`](https://github.com/vistomia/night-radio/commit/4e379ea) e ajustes recentes na branch `develop`/`feat/ffmpeg`.
  - **Herlei da Silva Batista ([@herleii](https://github.com/herleii)):**
    - Endpoints de áudios do usuário (`GET /users/:id/audios`) e controle da fila de reprodução (`PlayoutQueue`: `/current`, `/play`, `/pause`, `/skip`, `/recorder`) — [PR #2](https://github.com/vistomia/night-radio/pull/2), commit [`292eec9`](https://github.com/vistomia/night-radio/commit/292eec9).
    - Estrutura inicial do aplicativo mobile em React Native / Expo, navegação por abas e telas base (`Login`, `Ouvinte`, `Playlists`, `DJ Panel`, `Acervo`, `Conta`) — commit [`ba7396c`](https://github.com/vistomia/night-radio/commit/ba7396c).
