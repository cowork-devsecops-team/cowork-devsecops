output "resource_group_name" {
  description = "Resource Group du staging"
  value       = azurerm_resource_group.staging.name
}

output "vm_name" {
  description = "Nom de la VM staging"
  value       = azurerm_linux_virtual_machine.staging.name
}

output "vm_public_ip" {
  description = "Adresse IP publique du staging"
  value       = azurerm_public_ip.staging.ip_address
}

output "acr_name" {
  description = "Nom du registre Docker"
  value       = azurerm_container_registry.staging.name
}

output "acr_login_server" {
  description = "Endpoint du registre Docker"
  value       = azurerm_container_registry.staging.login_server
}

output "key_vault_name" {
  description = "Nom du Key Vault"
  value       = azurerm_key_vault.staging.name
}

output "key_vault_uri" {
  description = "Endpoint du Key Vault"
  value       = azurerm_key_vault.staging.vault_uri
}