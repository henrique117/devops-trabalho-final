# Job Nomad para o microsserviço tarefas-api
# Uso: nomad job run -var="image=ghcr.io/henrique117/devops-trabalho-final:<tag>" nomad/tarefas-api.nomad.hcl

variable "image" {
  type        = string
  description = "Imagem Docker do serviço (o pipeline passa a tag do commit)"
  default     = "ghcr.io/henrique117/devops-trabalho-final:latest"
}

variable "version" {
  type    = string
  default = "1.0.0"
}

job "tarefas-api" {
  datacenters = ["dc1"]
  type        = "service"

  # Atualização gradual: troca uma alocação por vez e só segue se a nova ficar saudável
  update {
    max_parallel      = 1
    min_healthy_time  = "10s"
    healthy_deadline  = "2m"
    progress_deadline = "5m"
    auto_revert       = true
  }

  group "api" {
    count = 1

    network {
      port "http" {
        static = 8080 # porta exposta no host
        to     = 3000 # porta do container
      }
    }

    # Registro no catálogo de serviços nativo do Nomad, com health check HTTP
    service {
      name     = "tarefas-api"
      port     = "http"
      provider = "nomad"

      check {
        type     = "http"
        path     = "/health"
        interval = "10s"
        timeout  = "2s"
      }
    }

    restart {
      attempts = 3
      interval = "5m"
      delay    = "10s"
      mode     = "delay"
    }

    task "server" {
      driver = "docker"

      config {
        image      = var.image
        ports      = ["http"]
        force_pull = false
      }

      env {
        APP_ENV     = "nomad"
        APP_VERSION = var.version
        PORT        = "3000"
      }

      resources {
        cpu    = 200 # MHz
        memory = 128 # MB
      }
    }
  }
}
