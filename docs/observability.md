# Observabilidade operacional

## Objetivo e limites

Este stack fornece sinais operacionais para diagnosticar disponibilidade,
latencia, erros HTTP, banco e correlacao de requisicoes. Ele nao transforma
logs em trilha de auditoria e nao deve receber senha, token, corpo de
requisicao, query string ou dados pessoais desnecessarios.

O overlay e opcional. A aplicacao continua funcionando com o compose base e
com `OTEL_SDK_ENABLED=false`.

## Arquitetura

- Spring Boot Actuator e Micrometer exportam `/actuator/prometheus` e as
  metricas detalhadas em `/actuator/metrics`.
- Spring Boot OpenTelemetry cria traces e os envia por OTLP HTTP para o Tempo
  quando `OTEL_SDK_ENABLED=true`.
- Prometheus coleta o backend, o postgres-exporter e probes Blackbox para
  Caddy, frontend e health do backend.
- Grafana provisiona Prometheus, Tempo e o dashboard operacional.
- Alertmanager envia alertas para o webhook interno configurado.
- Docker limita cada arquivo de log a 10 MB, com no maximo 5 arquivos por
  servico.

O endpoint direto do backend e acessivel apenas pela rede interna do compose.
O Caddy preserva o prefixo `/api`; por isso `/api/actuator/prometheus` e
`/api/actuator/metrics` continuam exigindo autenticacao.

## Ativar localmente ou na VM

Preencha no `.env` os valores abaixo. O webhook deve apontar para um canal
interno controlado pela equipe:

```dotenv
ENABLE_OBSERVABILITY=true
GRAFANA_ADMIN_PASSWORD=uma-senha-forte-e-unica
ALERTMANAGER_WEBHOOK_URL=https://seu-canal-interno.example/alertas
PROMETHEUS_PORT=9090
GRAFANA_PORT=3000
```

Valide a composicao antes de iniciar os containers:

```bash
docker compose --env-file .env \
  -f docker-compose.yml \
  -f docker-compose.observability.yml config --quiet

docker compose --env-file .env \
  -f docker-compose.yml \
  -f docker-compose.observability.yml up -d
```

Na VM, o workflow de deploy seleciona o overlay quando
`ENABLE_OBSERVABILITY=true`. O acesso administrativo deve usar tunel SSH:

```bash
ssh -N -L 3000:127.0.0.1:3000 -L 9090:127.0.0.1:9090 usuario@host
```

Depois, abra `http://localhost:3000` para o Grafana ou
`http://localhost:9090` para o Prometheus. Nao publique essas portas no
firewall da VM.

## Correlacao e privacidade

O `RequestIdFilter` aceita ou gera um UUID em `X-Request-Id`, devolve o mesmo
valor na resposta e registra metodo, rota, status e duracao. Quando tracing
estiver ativo, `traceId` e `spanId` aparecem no mesmo padrao de log. Esses
identificadores permitem cruzar proxy, backend e traces sem registrar credenciais.

Antes de adicionar qualquer novo campo de log, confirme que ele nao contem
token, senha, cookie, e-mail, IP, corpo ou query string. Para uma investigacao,
preserve o `requestId` e o intervalo UTC; nao copie o payload da requisicao.

## Dashboard e alertas

O dashboard `Terrarium - Visao operacional` mostra scrape do backend, probes do
frontend, volume de requisicoes, taxa de 5xx, p95 de latencia e estado do
exporter PostgreSQL. As regras alertam, entre outros casos:

- indisponibilidade de backend, frontend, proxy ou banco por 2 minutos;
- taxa de 5xx acima de 5% por 5 minutos;
- p95 de requisicoes acima de 1 segundo por 5 minutos.

Alertmanager agrupa alertas por nome e severidade e envia estados novos e
resolvidos para `ALERTMANAGER_WEBHOOK_URL`. O procedimento inicial e confirmar
o alerta no Grafana, localizar o `requestId` no intervalo informado, verificar
`docker compose ps`/logs e checar o ultimo deploy. Nao reinicie o banco ou
remova volumes antes de preservar evidencias e obter aprovacao do responsavel.

## Retencao e acesso

- Logs Docker: 10 MB por arquivo, 5 arquivos por servico.
- Prometheus: 15 dias no volume `prometheus_data`.
- Tempo: 7 dias de blocos no volume `tempo_data`.
- Grafana e Alertmanager: dados persistidos nos volumes nomeados respectivos.

O acesso aos volumes e aos containers deve ficar restrito ao operador da VM.
Inclua a limpeza/backup desses volumes na rotina operacional e remova dados
fora do periodo de retencao conforme a politica do projeto.
