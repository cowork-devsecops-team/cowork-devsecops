terraform {
  backend "azurerm" {
    key              = "staging/terraform.tfstate"
    use_azuread_auth = true
    use_cli          = true
  }
}
