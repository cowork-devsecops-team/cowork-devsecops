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

## Vérification du contenu de l'artefact

L'artefact `sbom-cyclonedx` du workflow `security-scans` a été téléchargé puis inspecté localement.

Résultats :
- Format : CycloneDX 1.6
- Outil de génération : Trivy 0.70.0
- Nombre de composants : 91
- Nombre d'entrées de dépendances : 92
- Nombre de dépendances directes de l'API : 8
- Métadonnées et relations entre composants présentes.

Les 8 dépendances directes identifiées sont :
- cors 2.8.6
- express-rate-limit 8.7.3
- express 5.3.0
- helmet 8.3.0
- pino-http 11.0.0
- pino 10.4.0
- prom-client 15.1.3
- zod 4.6.7

## Intérêt sécurité

Le SBOM fournit un inventaire des composants et dépendances du projet. Il facilite leur traçabilité et l'identification des composants potentiellement vulnérables.

## Limites

L'inspection confirme la génération d'un inventaire logiciel structuré et la présence de relations entre composants. Elle ne constitue pas, à elle seule, une preuve d'absence de vulnérabilités.