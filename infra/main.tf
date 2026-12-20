terraform {
  required_version = ">= 1.10"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }

  backend "s3" {
    key          = "cowork/terraform.tfstate"
    region       = "eu-west-3"
    encrypt      = true
    use_lockfile = true
  }
}

provider "aws" {
  region = var.region
}

variable "region" {
  type    = string
  default = "eu-west-3"
}

# Cle KMS du projet : secrets, depot d'images (rotation annuelle automatique)
resource "aws_kms_key" "cowork" {
  description             = "Cle CoWork : secrets et depot d'images"
  enable_key_rotation     = true
  deletion_window_in_days = 7
}

resource "aws_kms_alias" "cowork" {
  name          = "alias/cowork"
  target_key_id = aws_kms_key.cowork.key_id
}

# Depot d'images de l'API
resource "aws_ecr_repository" "api" {
  name                 = "cowork-api"
  image_tag_mutability = "IMMUTABLE"
  image_scanning_configuration {
    scan_on_push = true
  }
  encryption_configuration {
    encryption_type = "KMS"
    kms_key         = aws_kms_key.cowork.arn
  }
}

# Coffres de secrets : seuls les conteneurs sont crees ici, jamais les valeurs
resource "aws_secretsmanager_secret" "postgres_password" {
  name       = "cowork/postgres-password"
  kms_key_id = aws_kms_key.cowork.arn
}

resource "aws_secretsmanager_secret" "app_db_password" {
  name       = "cowork/app-db-password"
  kms_key_id = aws_kms_key.cowork.arn
}

resource "aws_secretsmanager_secret" "qr_signing_key" {
  name       = "cowork/qr-signing-key"
  kms_key_id = aws_kms_key.cowork.arn
}

resource "aws_secretsmanager_secret" "jwt_signing_key" {
  name       = "cowork/jwt-signing-key"
  kms_key_id = aws_kms_key.cowork.arn
}

resource "aws_secretsmanager_secret" "jwt_refresh_secret" {
  name       = "cowork/jwt-refresh-secret"
  kms_key_id = aws_kms_key.cowork.arn
}

resource "aws_secretsmanager_secret" "stripe_api_key" {
  name       = "cowork/stripe-api-key"
  kms_key_id = aws_kms_key.cowork.arn
}

resource "aws_secretsmanager_secret" "stripe_webhook_secret" {
  name       = "cowork/stripe-webhook-secret"
  kms_key_id = aws_kms_key.cowork.arn
}