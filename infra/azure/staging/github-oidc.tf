# Dedicated GitHub Actions identity for staging CD.
resource "azurerm_user_assigned_identity" "github_staging" {
  name                = "id-cowork-github-staging"
  resource_group_name = azurerm_resource_group.staging.name
  location            = azurerm_resource_group.staging.location

  tags = local.tags
}

# Trust restricted to the GitHub staging environment.
resource "azurerm_federated_identity_credential" "github_staging" {
  name      = "github-staging"
  parent_id = azurerm_user_assigned_identity.github_staging.id

  audience = ["api://AzureADTokenExchange"]
  issuer   = "https://token.actions.githubusercontent.com"
  subject  = "repo:cowork-devsecops-team/cowork-devsecops:environment:staging"
}

# Publish validated images to the staging registry only.
resource "azurerm_role_assignment" "github_acr_push" {
  scope                = azurerm_container_registry.staging.id
  role_definition_name = "AcrPush"
  principal_id         = azurerm_user_assigned_identity.github_staging.principal_id
  principal_type       = "ServicePrincipal"
}

# Custom deployment role without VM management permissions.
resource "azurerm_role_definition" "github_vm_deploy" {
  name        = "CoWork Staging VM Deployment"
  scope       = azurerm_resource_group.staging.id
  description = "Allows GitHub CD to invoke Run Command on the staging VM."

  permissions {
    actions = [
      "Microsoft.Compute/virtualMachines/read",
      "Microsoft.Compute/virtualMachines/runCommand/action"
    ]

    not_actions = []
  }

  assignable_scopes = [
    azurerm_resource_group.staging.id
  ]
}

# Assign the custom role only to the staging VM.
resource "azurerm_role_assignment" "github_vm_deploy" {
  scope              = azurerm_linux_virtual_machine.staging.id
  role_definition_id = azurerm_role_definition.github_vm_deploy.role_definition_resource_id
  principal_id       = azurerm_user_assigned_identity.github_staging.principal_id
  principal_type     = "ServicePrincipal"
}