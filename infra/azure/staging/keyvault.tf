resource "azurerm_key_vault" "staging" {
  name                = var.key_vault_name
  location            = azurerm_resource_group.staging.location
  resource_group_name = azurerm_resource_group.staging.name
  tenant_id           = data.azurerm_client_config.current.tenant_id

  sku_name                   = "standard"
  rbac_authorization_enabled = true

  soft_delete_retention_days = 90
  purge_protection_enabled   = true

  public_network_access_enabled = true

  network_acls {
    default_action = "Deny"
    bypass         = "None"

    ip_rules = [
      "${var.admin_public_ip}/32"
    ]

    virtual_network_subnet_ids = [
      azurerm_subnet.staging.id
    ]
  }

  tags = local.tags
}