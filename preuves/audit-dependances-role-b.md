# Audit des dépendances de développement — Role B

Audit local effectué le 24 décembre 2026 sur `integration/role-b-followups`,
branche non publiée basée sur le SHA `e24a0aa30725e221107a75db186100ccc074b174`.

## Résultat avant et après

| Contrôle | Avant | Après |
|---|---:|---:|
| `npm audit` complet | 26 modérées, 0 high/critical | 18 modérées, 0 high/critical |
| `npm audit --omit=dev --audit-level=moderate` | 0 | 0 |

La correction ciblée a été appliquée avec
`npm update --save=false eslint typescript-eslint`. `eslint` est passé de
10.14.0 à 10.17.0 et `typescript-eslint` de 8.72.1 à 8.77.0, versions
compatibles avec les plages déjà déclarées dans `package.json`. Le manifeste
n'a pas changé; les modifications de résolution sont dans `package-lock.json`.
Cette mise à jour a retiré les vulnérabilités rattachées à ESLint et
TypeScript-ESLint.

Des corrections patch compatibles supplémentaires ont ensuite été appliquées
sans `--force` : `glob` 13.0.6 → 13.0.7 et `babel-plugin-istanbul`
8.0.0 → 8.0.2. Elles n'ont modifié que `package-lock.json`; le total npm
reste à 18, car les chemins Jest conservent d'autres avis applicables.

## Vulnérabilités restantes et chemins

Les 18 entrées modérées restantes sont les dépendances transitives de Jest
affectées par deux familles de paquets et quatre avis :

| Paquet / chemin verrouillé | Dépendance amont | Avis |
|---|---|---|
| `node_modules/glob` 13.0.7 | `@jest/reporters` 30.5.2 → `@jest/core` 30.5.2 → Jest 30.5.2 | [GHSA-qxr8-q827-836c](https://github.com/advisories/GHSA-qxr8-q827-836c); GHSA-3g3m-2fjr-6pw4 est corrigé pour cette copie |
| `node_modules/test-exclude/node_modules/glob` 10.5.0 | `test-exclude` 7.0.2 → `babel-plugin-istanbul` 8.0.2 → `@jest/transform` 30.5.2 → Jest | [GHSA-3g3m-2fjr-6pw4](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4) |
| `node_modules/minimatch` 10.2.6 | Résolution hoistée requise par la chaîne Jest/glob et `test-exclude` | [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249), [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4) |
| `node_modules/test-exclude/node_modules/glob/node_modules/minimatch` 9.0.9 | `glob` 10.5.0 | [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249), [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4) |

Voici tous les nœuds déclarés vulnérables par `npm audit` après la mise à
jour. Les entrées autres que `glob` et `minimatch` sont des parents ou
consommateurs dans les chaînes ci-dessus, pas des vulnérabilités
indépendantes supplémentaires.

| Entrée de l'audit | Chemin installé |
|---|---|
| `@jest/core` | `node_modules/@jest/core` |
| `@jest/expect` | `node_modules/@jest/expect` |
| `@jest/globals` | `node_modules/@jest/globals` |
| `@jest/reporters` | `node_modules/@jest/reporters` |
| `@jest/transform` | `node_modules/@jest/transform` |
| `babel-jest` | `node_modules/babel-jest` |
| `babel-plugin-istanbul` | `node_modules/babel-plugin-istanbul` |
| `glob` | `node_modules/glob`; `node_modules/test-exclude/node_modules/glob` |
| `jest` | `node_modules/jest` |
| `jest-circus` | `node_modules/jest-circus` |
| `jest-cli` | `node_modules/jest-cli` |
| `jest-config` | `node_modules/jest-config` |
| `jest-resolve-dependencies` | `node_modules/jest-resolve-dependencies` |
| `jest-runner` | `node_modules/jest-runner` |
| `jest-runtime` | `node_modules/jest-runtime` |
| `jest-snapshot` | `node_modules/jest-snapshot` |
| `minimatch` | `node_modules/minimatch`; `node_modules/test-exclude/node_modules/glob/node_modules/minimatch` |
| `test-exclude` | `node_modules/test-exclude` |

## Limite de correction sûre

Les versions fixes disponibles observées sont `glob` 15.0.10 et
`minimatch` 11.0.22. Le patch `glob` 13.0.7 corrige le premier avis sur cette
copie, mais la copie imbriquée `glob` 10.5.0 et l'avis GHSA-qxr8-q827-836c
restent affectés. La chaîne verrouillée de Jest exige actuellement
`glob` 13.x et `minimatch` 10.x; forcer ces dépendances hors de leurs plages
serait un changement majeur non validé. npm propose aussi Jest 30.4.2, une
rétrogradation hors de la plage déclarée `^30.5.2`; elle n'a pas été
appliquée. Aucun override global, contournement, `npm audit fix --force` ou
exception de scanner n'a été utilisé.

La PR [#54](https://github.com/cowork-devsecops-team/cowork-devsecops/pull/54)
propose séparément Helmet 8.3.0 → 9.0.0 sur `main`. C'est une mise à niveau
majeure et elle ne corrige pas ces avis de développement; elle n'a pas été
intégrée à cette branche de suivi.

La remédiation restante dépend d'une version amont de Jest/Babel compatible
avec les versions corrigées, ou d'une décision explicite d'accepter et de
tester un changement majeur. Le contrôle de production reste propre; l'audit
complet de développement retourne toujours un code non nul à cause des 18
avis modérés.

## Vérifications après mise à jour

- `npm test` : 192 réussis; 12 tests d'intégration ignorés par cette suite.
- `npm run test:integration` : 12 réussis sur PostgreSQL 16.
- `npm run lint` : réussi.
- `npm run build` : réussi.
- Validation OpenAPI avec le validateur utilisé par CI : réussi.
- `npm audit --omit=dev --audit-level=moderate` : 0 vulnérabilité.
- `npm audit` : code 1; 18 modérées restantes.
- `git diff --check` : réussi.

## Vérification complémentaire du 24 décembre 2026

Un nouvel `npm audit --json` confirme 18 vulnérabilités modérées, 0 élevée et
0 critique; `npm audit --omit=dev --json` retourne 0 vulnérabilité. Les
versions du lockfile concernées restent `glob` 13.0.7 et 10.5.0, ainsi que
`minimatch` 10.2.6 et 9.0.9. Les dépendances de Jest indiquent des plages
`glob` 13.x/10.x et `minimatch` 10.x/9.x; les versions corrigées actuellement
publiées sont `glob` 15.0.10 et `minimatch` 11.0.22, hors de ces plages.

La consultation du registre indique que `jest@latest` reste 30.5.2, identique
à la version du projet. Le correctif proposé par `npm audit` est Jest 30.4.2,
une rétrogradation hors de la plage déclarée `^30.5.2`; elle n'est pas
appliquée. Aucun override majeur ou autre mise à jour sûre compatible n'a été
identifié. Les 18 avis restent donc ouverts jusqu'à une version amont
compatible ou une décision de changement majeur suivie d'une validation.

Le check GitHub `npm-audit` de la PR #61 est réussi parce que le workflow
exécute `npm audit --omit=dev`; il ne signifie pas que l'audit complet des
dépendances de développement est vide. Le workflow CI exécute aussi
`npm audit --audit-level=moderate` sur l'arbre complet, mais cette étape porte
`continue-on-error: true`; seul l'audit de production est bloquant à ce
stade.
