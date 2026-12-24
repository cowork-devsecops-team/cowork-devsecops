# Gestion des secrets (rôle C)

## Où sont les secrets
- GitHub Secrets : POSTGRES_PASSWORD, APP_DB_PASSWORD, QR_SIGNING_KEY (capture : secrets-github-actions.jpg, noms seulement).
- En local : fichier .env, ignoré par Git (.gitignore) et par Docker (.dockerignore).
- .env.example ne contient que des valeurs factices.
- Prévu : coffre du cloud et état Terraform distant chiffré (aucun secret dans le code Terraform).

## Contrôles
- `gitleaks-sans-resultat.jpg` est une capture historique et ne démontre pas
  l'absence de résultats sur les révisions suivantes.
- Trivy configuration (Dockerfile, docker-compose) : aucun résultat HIGH ou CRITICAL (rapports/trivy/trivy-config.json).
- Image : aucun fichier .env dans /app (capture : image-sans-env.jpg).
- docker-compose.yml refuse de démarrer si un secret manque (syntaxe :? sur les variables).

### Résultats Gitleaks et Secrets Scan

| Révision | CI `secrets-scan` | Gitleaks | Preuve |
|---|---|---|---|
| Ancienne tête `74ca513972845f909a274745c7fc8cf4110d09e4` | échec | échec | [CI run 51219177124](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51219177124), [Gitleaks run 51219176930](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51219176930) |
| Tête publiée de la PR #59 `e24a0aa30725e221107a75db186100ccc074b174` | échec | échec | [CI run 51648819364](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51648819364), [Gitleaks run 51648819359](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51648819359) |

Les rapports Gitleaks des têtes `74ca513` et `e24a0aa`, consultés sans
afficher les valeurs, contiennent les mêmes deux détections de règle `jwt` à
la ligne 1 de `preuves/auth/step2/sqli-before.txt` et
`preuves/auth/step3/jwt-response-before.txt`. Ils les rattachent
respectivement aux commits `59f15e8caeb35bb6b0a00e3ad3c3ca1127e0a82a` et
`569fc9710d90941d5e7e9c818ecccc4e1b0eb7d8`. L'échec du job `secrets-scan`
est rapporté séparément; ses journaux n'ont pas été utilisés pour inférer de
nouvelles valeurs ou détections.

Ces résultats ne déterminent pas si les valeurs étaient signées avec une clé
jetable ou réelle/partagée. Une expiration éventuelle ne prouve ni
l'innocuité d'une exposition ni l'invalidité de la clé. Mohamed doit confirmer
la nature de la clé avant toute révocation, rotation ou modification des
preuves. Aucun fichier historique, scanner ou contrôle n'a été modifié ou
exclu.

### Actions conditionnelles après confirmation de Mohamed

- **Clé de démonstration jetable confirmée :** documenter qui l'a créée, son
  périmètre et la confirmation qu'elle n'a jamais été partagée ou utilisée
  hors démonstration. Aucune rotation d'une clé réelle n'est alors nécessaire;
  désactiver/détruire la clé de démonstration selon son propriétaire et
  conserver les preuves historiques inchangées.
- **Clé réelle, partagée ou incertaine :** révoquer les tokens concernés,
  faire tourner la clé, invalider les sessions/tokens associés et vérifier
  les journaux d'accès. Toute modification d'historique ou des preuves
  nécessite une autorisation distincte.

## Incident évité
Des valeurs de test générées pendant la mise en place ont été exposées dans une conversation. Elles ont été considérées comme compromises, jamais utilisées, et régénérées. Règle retenue : un secret exposé est remplacé, même en environnement de test.
