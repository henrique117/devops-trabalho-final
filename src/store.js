// Armazenamento em memória das tarefas.
// Mantido isolado para facilitar a troca por um banco de dados no futuro.

class TaskStore {
  constructor() {
    this.reset();
  }

  reset() {
    this.tasks = new Map();
    this.nextId = 1;
  }

  list() {
    return Array.from(this.tasks.values());
  }

  get(id) {
    return this.tasks.get(id) || null;
  }

  create({ titulo, descricao = '' }) {
    const agora = new Date().toISOString();
    const task = {
      id: this.nextId++,
      titulo,
      descricao,
      concluida: false,
      criadaEm: agora,
      atualizadaEm: agora,
    };
    this.tasks.set(task.id, task);
    return task;
  }

  update(id, campos) {
    const task = this.tasks.get(id);
    if (!task) return null;
    const permitidos = ['titulo', 'descricao', 'concluida'];
    for (const campo of permitidos) {
      if (campos[campo] !== undefined) task[campo] = campos[campo];
    }
    task.atualizadaEm = new Date().toISOString();
    return task;
  }

  remove(id) {
    return this.tasks.delete(id);
  }
}

module.exports = { TaskStore };
