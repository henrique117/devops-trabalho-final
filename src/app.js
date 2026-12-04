const express = require('express');
const os = require('os');
const { TaskStore } = require('./store');

function validarTarefa(body, parcial = false) {
  const erros = [];
  if (!parcial || body.titulo !== undefined) {
    if (typeof body.titulo !== 'string' || body.titulo.trim().length === 0) {
      erros.push('"titulo" é obrigatório e deve ser um texto não vazio');
    }
  }
  if (body.descricao !== undefined && typeof body.descricao !== 'string') {
    erros.push('"descricao" deve ser um texto');
  }
  if (body.concluida !== undefined && typeof body.concluida !== 'boolean') {
    erros.push('"concluida" deve ser booleano');
  }
  return erros;
}

function createApp(store = new TaskStore()) {
  const app = express();
  app.use(express.json());

  // Health check usado pelas probes do Kubernetes e pelo check do Nomad
  app.get('/health', (req, res) => {
    res.json({ status: 'ok', uptime: process.uptime() });
  });

  // Informações da instância: ajuda a mostrar no vídeo qual versão/pod respondeu
  app.get('/info', (req, res) => {
    res.json({
      servico: 'tarefas-api',
      versao: process.env.APP_VERSION || 'dev',
      ambiente: process.env.APP_ENV || 'local',
      host: os.hostname(),
<<<<<<< HEAD
=======
      mensagem: 'Trabalho final de DevOps'
>>>>>>> 904b206 (feat: adiciona mensagem no /info)
    });
  });

  app.get('/tarefas', (req, res) => {
    let tarefas = store.list();
    if (req.query.concluida !== undefined) {
      const filtro = req.query.concluida === 'true';
      tarefas = tarefas.filter((t) => t.concluida === filtro);
    }
    res.json(tarefas);
  });

  app.get('/tarefas/:id', (req, res) => {
    const task = store.get(Number(req.params.id));
    if (!task) return res.status(404).json({ erro: 'Tarefa não encontrada' });
    res.json(task);
  });

  app.post('/tarefas', (req, res) => {
    const erros = validarTarefa(req.body || {});
    if (erros.length) return res.status(400).json({ erros });
    const task = store.create({
      titulo: req.body.titulo.trim(),
      descricao: req.body.descricao,
    });
    res.status(201).json(task);
  });

  app.patch('/tarefas/:id', (req, res) => {
    const erros = validarTarefa(req.body || {}, true);
    if (erros.length) return res.status(400).json({ erros });
    const task = store.update(Number(req.params.id), req.body);
    if (!task) return res.status(404).json({ erro: 'Tarefa não encontrada' });
    res.json(task);
  });

  app.delete('/tarefas/:id', (req, res) => {
    const removida = store.remove(Number(req.params.id));
    if (!removida) return res.status(404).json({ erro: 'Tarefa não encontrada' });
    res.status(204).send();
  });

  app.use((req, res) => res.status(404).json({ erro: 'Rota não encontrada' }));

  return app;
}

module.exports = { createApp };
