const request = require('supertest');
const { createApp } = require('../src/app');
const { TaskStore } = require('../src/store');

describe('tarefas-api', () => {
  let app;

  beforeEach(() => {
    app = createApp(new TaskStore());
  });

  test('GET /health retorna status ok', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  test('GET /info retorna dados da instância', async () => {
    const res = await request(app).get('/info');
    expect(res.status).toBe(200);
    expect(res.body.servico).toBe('tarefas-api');
    expect(res.body).toHaveProperty('versao');
    expect(res.body).toHaveProperty('host');
  });

  test('GET /tarefas começa vazio', async () => {
    const res = await request(app).get('/tarefas');
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  test('POST /tarefas cria uma tarefa', async () => {
    const res = await request(app)
      .post('/tarefas')
      .send({ titulo: 'Gravar vídeo', descricao: 'Trabalho de DevOps' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      id: 1,
      titulo: 'Gravar vídeo',
      descricao: 'Trabalho de DevOps',
      concluida: false,
    });
  });

  test('POST /tarefas sem título retorna 400', async () => {
    const res = await request(app).post('/tarefas').send({ descricao: 'x' });
    expect(res.status).toBe(400);
    expect(res.body.erros.length).toBeGreaterThan(0);
  });

  test('GET /tarefas/:id busca por id e retorna 404 se não existir', async () => {
    await request(app).post('/tarefas').send({ titulo: 'A' });
    const ok = await request(app).get('/tarefas/1');
    expect(ok.status).toBe(200);
    expect(ok.body.titulo).toBe('A');

    const naoExiste = await request(app).get('/tarefas/99');
    expect(naoExiste.status).toBe(404);
  });

  test('PATCH /tarefas/:id marca como concluída', async () => {
    await request(app).post('/tarefas').send({ titulo: 'A' });
    const res = await request(app).patch('/tarefas/1').send({ concluida: true });
    expect(res.status).toBe(200);
    expect(res.body.concluida).toBe(true);
  });

  test('PATCH com tipo inválido retorna 400', async () => {
    await request(app).post('/tarefas').send({ titulo: 'A' });
    const res = await request(app).patch('/tarefas/1').send({ concluida: 'sim' });
    expect(res.status).toBe(400);
  });

  test('GET /tarefas?concluida=true filtra as concluídas', async () => {
    await request(app).post('/tarefas').send({ titulo: 'A' });
    await request(app).post('/tarefas').send({ titulo: 'B' });
    await request(app).patch('/tarefas/2').send({ concluida: true });

    const res = await request(app).get('/tarefas?concluida=true');
    expect(res.body).toHaveLength(1);
    expect(res.body[0].titulo).toBe('B');
  });

  test('DELETE /tarefas/:id remove a tarefa', async () => {
    await request(app).post('/tarefas').send({ titulo: 'A' });
    const del = await request(app).delete('/tarefas/1');
    expect(del.status).toBe(204);

    const depois = await request(app).get('/tarefas/1');
    expect(depois.status).toBe(404);

    const denovo = await request(app).delete('/tarefas/1');
    expect(denovo.status).toBe(404);
  });

  test('rota inexistente retorna 404', async () => {
    const res = await request(app).get('/nao-existe');
    expect(res.status).toBe(404);
  });
});
