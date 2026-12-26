# Permissions du pipeline de deploiement GitHub Actions

data "aws_iam_policy_document" "github_deploy" {
  statement {
    sid       = "ECRAuthentication"
    actions   = ["ecr:GetAuthorizationToken"]
    resources = ["*"]
  }

  statement {
    sid = "PublishCoWorkImage"
    actions = [
      "ecr:BatchCheckLayerAvailability",
      "ecr:InitiateLayerUpload",
      "ecr:UploadLayerPart",
      "ecr:CompleteLayerUpload",
      "ecr:PutImage",
      "ecr:BatchGetImage",
      "ecr:GetDownloadUrlForLayer",
      "ecr:DescribeImages"
    ]
    resources = [
      "arn:aws:ecr:eu-west-3:${data.aws_caller_identity.current.account_id}:repository/cowork-api"
    ]
  }

  statement {
    sid     = "SSMDeploymentDocument"
    actions = ["ssm:SendCommand"]
    resources = [
      "arn:aws:ssm:eu-west-3::document/AWS-RunShellScript"
    ]
  }

  statement {
    sid     = "SSMCoWorkInstance"
    actions = ["ssm:SendCommand"]
    resources = [
      "arn:aws:ec2:eu-west-3:${data.aws_caller_identity.current.account_id}:instance/*"
    ]

    condition {
      test     = "StringEquals"
      variable = "ssm:resourceTag/Name"
      values   = ["cowork-staging"]
    }
  }

  statement {
    sid = "DeploymentStatus"
    actions = [
      "ssm:GetCommandInvocation",
      "ssm:DescribeInstanceInformation",
      "ec2:DescribeInstances"
    ]
    resources = ["*"]
  }
}

resource "aws_iam_role_policy" "github_deploy" {
  name   = "cowork-github-deploy-policy"
  role   = aws_iam_role.github_deploy.name
  policy = data.aws_iam_policy_document.github_deploy.json
}
