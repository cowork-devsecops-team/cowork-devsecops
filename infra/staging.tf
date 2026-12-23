# Staging CoWork : une instance EC2 (Docker), administree par SSM, sans port SSH.
# Aucun deploiement applicatif pour le moment.
# Ne pas appliquer avant validation du compte AWS et du budget.

variable "allowed_cidr" {
  type        = string
  description = "Adresse IPv4 autorisee a joindre l'API, au format /32."

  validation {
    condition = (
      can(cidrnetmask(var.allowed_cidr)) &&
      try(split("/", var.allowed_cidr)[1] == "32", false)
    )
    error_message = "Fournir une seule adresse IPv4 au format CIDR /32."
  }
}

data "aws_vpc" "default" {
  default = true
}

data "aws_subnets" "default" {
  filter {
    name   = "vpc-id"
    values = [data.aws_vpc.default.id]
  }
}

data "aws_ssm_parameter" "al2023" {
  name = "/aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-x86_64"
}

# HTTPS sortant necessaire a SSM et aux telechargements.
# Exception a reexaminer avec des VPC Endpoints.
#trivy:ignore:AVD-AWS-0104
resource "aws_security_group" "staging" {
  name        = "cowork-staging"
  description = "API CoWork en staging"
  vpc_id      = data.aws_vpc.default.id

  ingress {
    description = "API, depuis une seule adresse autorisee"
    from_port   = 3000
    to_port     = 3000
    protocol    = "tcp"
    cidr_blocks = [var.allowed_cidr]
  }

  egress {
    description = "HTTPS sortant"
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

resource "aws_iam_role" "staging" {
  name = "cowork-staging"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Action    = "sts:AssumeRole"
      Principal = { Service = "ec2.amazonaws.com" }
    }]
  })
}

resource "aws_iam_role_policy_attachment" "ssm" {
  role       = aws_iam_role.staging.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}

resource "aws_iam_instance_profile" "staging" {
  name = "cowork-staging"
  role = aws_iam_role.staging.name
}

resource "aws_instance" "staging" {
  ami                         = data.aws_ssm_parameter.al2023.value
  instance_type               = "t3.small"
  subnet_id                   = data.aws_subnets.default.ids[0]
  vpc_security_group_ids      = [aws_security_group.staging.id]
  iam_instance_profile        = aws_iam_instance_profile.staging.name
  associate_public_ip_address = true

  metadata_options {
    http_tokens = "required"
  }

  root_block_device {
    encrypted   = true
    volume_size = 20
  }

  user_data = <<-EOT
    #!/bin/bash
    dnf install -y docker
    systemctl enable --now docker
  EOT

  tags = {
    Name = "cowork-staging"
  }
}

output "staging_ip" {
  value = aws_instance.staging.public_ip
}

