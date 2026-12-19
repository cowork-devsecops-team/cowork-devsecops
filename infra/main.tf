terraform {
  required_version = ">= 1.6"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }
  # Etat distant chiffre : a activer apres creation du bucket S3 (voir README)
  # backend "s3" {}
}

provider "aws" {
  region = var.region
}

variable "region" {
  type    = string
  default = "eu-west-3"
}

# Depot d'images de l'API
resource "aws_ecr_repository" "api" {
  name                 = "cowork-api"
  image_tag_mutability = "IMMUTABLE"
  image_scanning_configuration {
    scan_on_push = true
  }
}

# Coffres de secrets : seuls les conteneurs sont crees ici, jamais les valeurs
resource "aws_secretsmanager_secret" "postgres_password" {
  name = "cowork/postgres-password"
}

resource "aws_secretsmanager_secret" "app_db_password" {
  name = "cowork/app-db-password"
}

resource "aws_secretsmanager_secret" "qr_signing_key" {
  name = "cowork/qr-signing-key"
}

# DEMONSTRATION : erreur volontaire pour bloquer la gate (ne jamais fusionner)
resource "aws_security_group" "demo_ouvert" {
  name        = "demo-ouvert"
  description = "Demonstration gate securite"

  ingress {
    description = "SSH ouvert a tout Internet"
    from_port   = 22
    to_port     = 22
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }
}
