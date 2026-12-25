resource "azurerm_linux_virtual_machine" "staging" {
  name                = "vm-${local.name_prefix}"
  resource_group_name = azurerm_resource_group.staging.name
  location            = azurerm_resource_group.staging.location
  size                = var.vm_size

  admin_username                  = "coworkadmin"
  disable_password_authentication = true
  provision_vm_agent              = true
  allow_extension_operations      = true
  secure_boot_enabled             = true
  vtpm_enabled                    = true

  network_interface_ids = [
    azurerm_network_interface.staging.id
  ]

  admin_ssh_key {
    username   = "coworkadmin"
    public_key = var.admin_ssh_public_key
  }

  identity {
    type = "SystemAssigned"
  }

  os_disk {
    name                 = "osdisk-${local.name_prefix}"
    caching              = "ReadWrite"
    storage_account_type = "StandardSSD_LRS"
    disk_size_gb         = 32
  }

  source_image_reference {
    publisher = "Canonical"
    offer     = "ubuntu-24_04-lts"
    sku       = "server"
    version   = "24.04.202612220"
  }

  boot_diagnostics {}

  depends_on = [
    azurerm_network_interface_security_group_association.staging
  ]

  tags = local.tags
}