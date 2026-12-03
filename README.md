# tarefas-api — Trabalho Final de DevOps

Microsserviço REST de gerenciamento de tarefas (Node.js + Express), com pipeline de CI/CD no GitHub Actions e deploy em **Kubernetes** e **HashiCorp Nomad**.

**Disciplina:** DevOps na Prática — DCC/UFLA, 2026/2
**Aluno:** Henrique Assis Moreira

---

## Estrutura do repositório

```
.
├── src/
│   ├── app.js            # rotas da API (Express)
│   ├── store.js          # armazenamento em memória
│   └── server.js         # ponto de entrada + encerramento gracioso (SIGTERM)
├── tests/
│   └── app.test.js       # testes automatizados (Jest + Supertest)
├── Dockerfile            # build multi-stage, usuário não-root, HEALTHCHECK
├── .github/workflows/
│   └── ci-cd.yml         # pipeline: teste → build → deploy (K8s e Nomad)
├── k8s/                  # manifestos Kubernetes (aplicados via Kustomize)
│   ├── namespace.yaml
│   ├── configmap.yaml
│   ├── deployment.yaml
│   ├── service.yaml
│   └── kustomization.yaml
└── nomad/
    └── tarefas-api.nomad.hcl   # job Nomad
```

## Endpoints

| Método | Rota             | Descrição                                   |
|--------|------------------|---------------------------------------------|
| GET    | `/health`        | Health check (usado pelas probes/checks)    |
| GET    | `/info`          | Versão, ambiente e host que respondeu       |
| GET    | `/tarefas`       | Lista tarefas (`?concluida=true\|false`)    |
| GET    | `/tarefas/:id`   | Busca uma tarefa                            |
| POST   | `/tarefas`       | Cria tarefa — `{ "titulo": "...", "descricao": "..." }` |
| PATCH  | `/tarefas/:id`   | Atualiza `titulo`, `descricao` ou `concluida` |
| DELETE | `/tarefas/:id`   | Remove tarefa                               |

Os dados ficam em memória (o foco do trabalho é a infraestrutura).

## Como executar

### Localmente (Node.js 20+)

```bash
npm install
npm test          # roda os testes com relatório de cobertura
npm start         # sobe em http://localhost:3000
```

```bash
curl localhost:3000/health
curl -X POST localhost:3000/tarefas -H 'Content-Type: application/json' -d '{"titulo":"Estudar"}'
curl localhost:3000/tarefas
```

### Com Docker

```bash
docker build -t tarefas-api .
docker run -p 3000:3000 tarefas-api
```

### No Kubernetes (ex.: kind ou minikube)

```bash
docker build -t tarefas-api:local .
kind create cluster --name devops
kind load docker-image tarefas-api:local --name devops

# aponta o kustomization para a imagem local
sed -i 's|newName:.*|newName: tarefas-api|; s|newTag:.*|newTag: local|' k8s/kustomization.yaml

kubectl apply -k k8s/
kubectl -n tarefas rollout status deployment/tarefas-api
kubectl -n tarefas port-forward svc/tarefas-api 8080:80
curl localhost:8080/info
```

Para usar a imagem publicada no GHCR, basta `kubectl apply -k k8s/` sem alterar o `kustomization.yaml`.

### No Nomad

```bash
sudo nomad agent -dev &                 # em outro terminal
nomad job run -var="image=tarefas-api:local" nomad/tarefas-api.nomad.hcl
nomad job status tarefas-api
curl localhost:8080/info
```

---

## Pipeline de CI/CD

Arquivo: `.github/workflows/ci-cd.yml`. Executa em todo `push` e `pull_request` para `main` e também manualmente (`workflow_dispatch`).

```
          ┌──────────┐      ┌──────────┐      ┌─────────────────────┐
 push ──▶ │  Teste   │ ───▶ │  Build   │ ──┬▶ │ Deploy (Kubernetes) │
          └──────────┘      └──────────┘   │  └─────────────────────┘
                                           │  ┌─────────────────────┐
                                           └▶ │   Deploy (Nomad)    │
                                              └─────────────────────┘
```

| Etapa | O que faz |
|-------|-----------|
| **Teste** | `npm ci` + `npm test` (Jest). Falha se algum teste quebrar ou se a cobertura de linhas ficar abaixo de 80%. O relatório de cobertura vira artefato. |
| **Build** | Gera a imagem Docker com a tag = SHA curto do commit, sobe um container e testa o `/health` (smoke test), exporta a imagem como artefato e, em `push` na `main`, publica no GitHub Container Registry (`ghcr.io`) com a tag do commit e `latest`. |
| **Deploy (Kubernetes)** | Cria um cluster Kubernetes efêmero com **kind**, carrega a imagem gerada, ajusta o `kustomization.yaml` para a tag do commit, aplica os manifestos, espera o rollout e faz um smoke test (health, criação de tarefa e `/info`). |
| **Deploy (Nomad)** | Instala o Nomad, sobe um agente em modo dev, valida e executa o job com a imagem do commit (`nomad job run` só termina com sucesso se o deployment ficar saudável) e faz o smoke test. |

### Decisões tomadas

- **GitHub Actions**: integrado ao repositório, gratuito e sem servidor próprio.
- **Testes como porta de entrada**: o build só roda se os testes passarem (`needs: test`), e o deploy só roda se o build passar.
- **Tag imutável por commit**: cada imagem é identificada pelo SHA, então dá para rastrear exatamente qual código está rodando (`GET /info` mostra a versão no Nomad).
- **Build uma vez, deploy em vários lugares**: a mesma imagem gerada no build é passada como artefato para os dois deploys — o que foi testado é exatamente o que é implantado.
- **Ambientes efêmeros no próprio runner**: como não há cluster permanente disponível, o pipeline cria um cluster kind e um agente Nomad dentro do runner. Isso prova que os manifestos e o job funcionam de verdade, sem precisar de credenciais externas. Para um ambiente real, bastaria trocar essa etapa por um `kubeconfig`/`NOMAD_ADDR` guardado em *secrets*.
- **Zero downtime**: `RollingUpdate` com `maxUnavailable: 0` no Kubernetes e `update { max_parallel = 1, auto_revert = true }` no Nomad.

## Kubernetes — resumo dos manifestos

- **Namespace** `tarefas`: isola os recursos da aplicação.
- **ConfigMap**: variáveis de ambiente (`APP_ENV`, `PORT`) separadas da imagem.
- **Deployment**: 2 réplicas, rolling update sem indisponibilidade, `readinessProbe` e `livenessProbe` em `/health`, limites de CPU/memória e execução como usuário não-root.
- **Service** (ClusterIP): expõe os pods na porta 80 → 3000 dentro do cluster.
- **Kustomization**: agrupa os manifestos e centraliza qual imagem/tag será usada.

## Nomad — resumo do job

- Job do tipo `service` no datacenter `dc1`, driver `docker`.
- Variável `image` permite ao pipeline escolher a imagem sem editar o arquivo.
- Porta estática 8080 no host mapeada para 3000 no container.
- Registro no catálogo de serviços nativo do Nomad com health check HTTP em `/health`.
- Política de `update` com rollback automático e política de `restart` em caso de falha.
- Recursos reservados: 200 MHz de CPU e 128 MB de memória.
