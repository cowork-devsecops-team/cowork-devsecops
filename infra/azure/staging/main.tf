data "azurerm_client_config" "current" {}

locals {
  name_prefix = "${var.project_name}-${var.environment}"

  tags = {
    Project     = "CoWork"
    Environment = var.environment
    ManagedBy   = "Terraform"
  }
}

resource "azurerm_resource_group" "staging" {
  name     = "rg-${local.name_prefix}"
  location = var.location
  tags     = local.tags
}