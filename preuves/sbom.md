# Preuve de génération du SBOM CycloneDX

## Objectif

Démontrer la génération d'un Software Bill of Materials (SBOM) au format CycloneDX dans le pipeline GitHub Actions du projet Cowork DevSecOps.

## Résultat du workflow

Le workflow `security-scans` exécute le job `sbom`, qui génère le fichier SBOM et le publie comme artefact GitHub Actions.

- Workflow : `security-scans`
- Job : `sbom`
- Statut observé : Successful
- Nom de l'artefact : `sbom-cyclonedx`

## Preuve disponible

La capture `sbom-cyclonedx-artefact-github-actions.jpg` montre le job SBOM réussi et l'artefact associé dans GitHub Actions.

## Intérêt sécurité

Le SBOM fournit un inventaire des composants et dépendances du projet. Il facilite leur traçabilité et l'identification des composants potentiellement vulnérables.

## Limite

La capture confirme la génération et la publication de l'artefact. Elle ne constitue pas, à elle seule, une vérification détaillée de l'ensemble de son contenu.