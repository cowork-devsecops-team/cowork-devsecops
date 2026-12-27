# Federation GitHub Actions vers AWS sans cles permanentes

resource "aws_iam_openid_connect_provider" "github" {
  url            = "https://token.actions.githubusercontent.com"
  client_id_list = ["sts.amazonaws.com"]
}

# Seul le depot CoWork et son environnement staging sont autorises
data "aws_iam_policy_document" "github_trust" {
  statement {
    effect  = "Allow"
    actions = ["sts:AssumeRoleWithWebIdentity"]

    principals {
      type        = "Federated"
      identifiers = [aws_iam_openid_connect_provider.github.arn]
    }

    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:aud"
      values   = ["sts.amazonaws.com"]
    }

    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:sub"
      values   = ["repo:cowork-devsecops-team/cowork-devsecops:environment:staging"]
    }
  }
}

resource "aws_iam_role" "github_terraform" {
  name                 = "cowork-github-terraform"
  assume_role_policy   = data.aws_iam_policy_document.github_trust.json
  max_session_duration = 3600
}

resource "aws_iam_role" "github_deploy" {
  name                 = "cowork-github-deploy"
  assume_role_policy   = data.aws_iam_policy_document.github_trust.json
  max_session_duration = 3600
}

output "github_terraform_role_arn" {
  description = "ARN du role Terraform utilise par GitHub Actions"
  value       = aws_iam_role.github_terraform.arn
}

output "github_deploy_role_arn" {
  description = "ARN du role de deploiement utilise par GitHub Actions"
  value       = aws_iam_role.github_deploy.arn
}
