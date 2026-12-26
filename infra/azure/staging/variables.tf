variable "location" {
  description = "Region Azure du staging CoWork"
  type        = string
  default     = "spaincentral"
}

variable "project_name" {
  description = "Nom du projet"
  type        = string
  default     = "cowork"
}

variable "environment" {
  description = "Environnement de deploiement"
  type        = string
  default     = "staging"
}

variable "vm_size" {
  description = "Taille de la VM Azure"
  type        = string
  default     = "Standard_D2s_v4"
}

variable "admin_public_ip" {
  description = "Adresse IPv4 publique autorisee sans suffixe CIDR"
  type        = string

  validation {
    condition     = can(cidrnetmask("${var.admin_public_ip}/32"))
    error_message = "Une adresse IPv4 valide sans suffixe CIDR est requise."
  }
}

variable "admin_ssh_public_key" {
  description = "Cle SSH publique de la VM, sans ouverture du port SSH"
  type        = string
}

variable "acr_name" {
  description = "Nom globalement unique du registre Azure"
  type        = string

  validation {
    condition     = can(regex("^[a-z0-9]{5,50}$", var.acr_name))
    error_message = "Le nom ACR doit contenir entre 5 et 50 caracteres alphanumeriques minuscules."
  }
}

variable "key_vault_name" {
  description = "Nom globalement unique du Key Vault"
  type        = string

  validation {
    condition     = can(regex("^[a-z][a-z0-9]{2,23}$", var.key_vault_name))
    error_message = "Le nom doit contenir entre 3 et 24 caracteres alphanumeriques minuscules et commencer par une lettre."
  }
}