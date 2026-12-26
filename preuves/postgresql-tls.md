# PostgreSQL TLS - Validation de securite CoWork

## 1. Objectif

Mettre en place une configuration PostgreSQL securisee pour le
staging local, conformement aux exigences du Role C :

- Chiffrement des connexions PostgreSQL.
- Verification de l'identite du serveur.
- Authentification SCRAM-SHA-256.
- Respect du principe du moindre privilege.
- Isolation reseau et protection des cles privees.

## 2. Environnement

- Date : 24 decembre 2026.
- PostgreSQL : 16.16.
- Docker Compose.
- Branche : security/postgresql-tls.
- Base : cowork.
- Role applicatif : cowork_app.
- Validation realisee localement avec psql.

## 3. Configuration implementee

- Image PostgreSQL epinglee par digest.
- Autorite de certification locale RSA 3072 bits.
- Certificat serveur RSA 2048 bits, signe en SHA-256.
- SAN : db, localhost et 127.0.0.1.
- TLS minimum : 1.2.
- TLS maximum : 1.3.
- Authentification SCRAM-SHA-256.
- Rejet des connexions TCP non chiffrees.
- Verification du certificat avec sslmode=verify-full.
- Aucun port PostgreSQL publie sur la machine hote.
- Cle privee serveur avec permissions 0600.
- Fichiers de configuration montes en lecture seule.
- Certificats et cles exclus de Git et du contexte Docker.

## 4. Resultats des tests

| Test | Resultat observe | Statut |
|---|---|---|
| Verification du certificat serveur | Certificat valide pour db | PASS |
| Demarrage PostgreSQL | Conteneur healthy | PASS |
| Connexion TLS verifiee | TLS 1.3, code 0 | PASS |
| Configuration SSL | SSL actif, minimum TLS 1.2 | PASS |
| Configuration HBA | Regles valides | PASS |
| Connexion sans chiffrement | Refusee, code 2 | PASS |
| Autorite non approuvee | Refusee, code 2 | PASS |
| Nom de serveur incorrect | Refuse, code 2 | PASS |
| Moindre privilege | Permissions attendues, code 0 | PASS |
| Isolation reseau | Ports 5432 et 5433 inaccessibles | PASS |
| Protection de la cle serveur | Permissions 0600 | PASS |
| Exclusion des certificats de Git | Aucun fichier suivi | PASS |

## 5. Moindre privilege

Le role cowork_app ne dispose pas des privileges suivants :

- SUPERUSER.
- CREATEDB.
- CREATEROLE.
- REPLICATION.
- BYPASSRLS.

Sur la table qr_scans :

- SELECT : autorise.
- INSERT : autorise.
- UPDATE : interdit.
- DELETE : interdit.

Ces permissions ont ete verifiees sur une connexion TLS 1.3
utilisant TLS_AES_256_GCM_SHA384.

## 6. Preuves

- [Certificats](postgresql-tls-certificats.jpg)
- [Demarrage](postgresql-tls-demarrage.jpg)
- [Configuration](postgresql-tls-configuration.jpg)
- [Connexion TLS](postgresql-tls-connexion-verifiee.jpg)
- [Rejet sans chiffrement](postgresql-tls-rejet-sans-chiffrement.jpg)
- [Rejet certificat](postgresql-tls-rejet-certificat.jpg)
- [Rejet hostname](postgresql-tls-rejet-hostname.jpg)
- [Moindre privilege](postgresql-tls-moindre-privilege.jpg)
- [Isolation reseau](postgresql-tls-isolation.jpg)

## 7. Fichiers implementes

- docker-compose.postgresql-tls.yml
- db/tls/postgresql.conf
- db/tls/pg_hba.conf
- db/tls/start-tls.sh
- .gitignore
- .dockerignore

## 8. Limites et integration restante

La validation initiale a ete realisee avec psql, puis completee avec Node.js.

La configuration TLS est disponible via une surcharge Docker
Compose dediee. Elle ne modifie pas le comportement du Compose
standard.

La connexion TLS du backend Node.js a ete validee apres
integration locale du backend du Role B.

La compatibilite du pilote Node.js avec les parametres de
verification du certificat a ete confirmee.

TLS 1.3 a ete negocie avec succes. TLS 1.2 est autorise par
la configuration, mais sa negociation effective n'a pas ete testee.

Le deploiement AWS et la gestion des certificats en production
ne sont pas valides en raison de l'absence de compte AWS.

Cette validation concerne le chiffrement en transit et ne
constitue pas une preuve de chiffrement des donnees au repos.

## 9. Conclusion

Les controles PostgreSQL TLS testes localement sont valides.

Les connexions non chiffrees, les certificats non approuves
et les identites serveur incorrectes sont rejetes.

Le principe du moindre privilege et l'isolation reseau sont
respectes dans l'environnement de validation.

## Compatibilite avec le Role B

La configuration Docker Compose a ete adaptee aux variables
utilisees par le backend du Role B :

- DATABASE_SSL=true
- DATABASE_SSL_CA_FILE=/etc/postgresql-ca/ca.crt
- DATABASE_URL sans parametres TLS dans la chaine de connexion.
- Certificat CA monte en lecture seule.

Le code du Role B configure le pilote PostgreSQL avec
rejectUnauthorized: true pour verifier le certificat serveur.

Les tests psql precedents restent valides.
La connexion du backend Node.js vers PostgreSQL avec TLS a ete
validee lors de l'integration locale du backend du Role B.

## 10. Permissions du certificat CA pour le backend non-root

Lors de l'integration locale B+C, le certificat public
ca.crt appartenait a root avec les permissions 0600.

Le backend Node.js (UID 1000) ne pouvait pas le lire.
La validation Zod refusait alors le demarrage de l'API.

### Procedure de correction

Apres generation des certificats, executer sous PowerShell :

    $certDir = (Resolve-Path "db/tls/certs").Path
    docker run --rm --mount "type=bind,source=$certDir,target=/certs" alpine:latest sh -c 'chmod 644 /certs/ca.crt && ls -l /certs/ca.crt /certs/ca.key /certs/server.key'

Permissions attendues :

| Fichier | Permissions | Nature |
|---|---|---|
| ca.crt | 0644 | Certificat public |
| ca.key | 0600 | Cle privee CA |
| server.key | 0600 | Cle privee serveur |

Ne jamais appliquer chmod 644 aux cles privees.
Ne pas desactiver rejectUnauthorized.

Les ACL Windows doivent egalement etre protegees.

### Resultats avant et apres correction

| Controle | Avant | Apres |
|---|---|---|
| Lecture CA | CA_NOT_READABLE | CA_READABLE |
| Demarrage API | Echec | Reussi |
| Verification TLS | Non testable | Active |
| Execution non-root | Maintenue | Maintenue |

## 11. Validation complementaire avec le Role B

Date : 24 decembre 2026.
Branche locale : test/integration-role-b-c.
Commit teste : 8f995cf.

Le backend utilise createPool avec DATABASE_SSL=true
et rejectUnauthorized=true.

| Test | Resultat |
|---|---|
| Connexion PostgreSQL depuis Node.js | PASS |
| TLS 1.3 negocie | PASS |
| TLS_AES_256_GCM_SHA384 | PASS |
| Rejet sans chiffrement, SQLSTATE 28000 | PASS |
| Rejet CA non approuvee | PASS |
| Moindre privilege cowork_app | PASS |
| Anti-rejeu QR sequentiel | PASS |
| Anti-rejeu QR concurrent | PASS |
| Persistance unique du JTI | PASS |
| UPDATE et DELETE interdits | PASS |

Le test concurrent a produit une seule insertion
pour dix tentatives utilisant le meme JTI.

Rapport et neuf captures disponibles dans la PR #58 :

https://github.com/cowork-devsecops-team/cowork-devsecops/pull/58

Cette validation locale ne couvre pas le deploiement AWS,
le parcours HTTP QR complet ni la persistance de tous
les repositories applicatifs.
