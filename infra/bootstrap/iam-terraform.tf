# Acces du pipeline Terraform a son etat distant

data "aws_iam_policy_document" "github_terraform_state" {
  statement {
    sid       = "ListStateBucket"
    actions   = ["s3:ListBucket"]
    resources = [aws_s3_bucket.state.arn]

    condition {
      test     = "StringLike"
      variable = "s3:prefix"
      values   = ["cowork/*"]
    }
  }

  statement {
    sid = "ReadWriteTerraformState"
    actions = [
      "s3:GetObject",
      "s3:PutObject"
    ]
    resources = [
      "${aws_s3_bucket.state.arn}/cowork/terraform.tfstate"
    ]
  }

  statement {
    sid = "ManageTerraformLock"
    actions = [
      "s3:GetObject",
      "s3:PutObject",
      "s3:DeleteObject"
    ]
    resources = [
      "${aws_s3_bucket.state.arn}/cowork/terraform.tfstate.tflock"
    ]
  }

  statement {
    sid = "UseStateEncryptionKey"
    actions = [
      "kms:Encrypt",
      "kms:Decrypt",
      "kms:GenerateDataKey",
      "kms:DescribeKey"
    ]
    resources = [aws_kms_key.state.arn]
  }
}

resource "aws_iam_role_policy" "github_terraform_state" {
  name   = "cowork-github-terraform-state"
  role   = aws_iam_role.github_terraform.name
  policy = data.aws_iam_policy_document.github_terraform_state.json
}
