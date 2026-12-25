# VM : lecture des images Docker uniquement
resource "azurerm_role_assignment" "vm_acr_pull" {
  scope                = azurerm_container_registry.staging.id
  role_definition_name = "AcrPull"
  principal_id         = azurerm_linux_virtual_machine.staging.identity[0].principal_id
  principal_type       = "ServicePrincipal"
}

# VM : lecture des secrets applicatifs
resource "azurerm_role_assignment" "vm_keyvault_secrets" {
  scope                = azurerm_key_vault.staging.id
  role_definition_name = "Key Vault Secrets User"
  principal_id         = azurerm_linux_virtual_machine.staging.identity[0].principal_id
  principal_type       = "ServicePrincipal"
}

# Administrateur : gestion des secrets hors Terraform
resource "azurerm_role_assignment" "admin_keyvault_secrets" {
  scope                = azurerm_key_vault.staging.id
  role_definition_name = "Key Vault Secrets Officer"
  principal_id         = data.azurerm_client_config.current.object_id
  principal_type       = "User"
}