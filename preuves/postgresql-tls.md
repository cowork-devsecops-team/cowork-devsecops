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

La validation a ete realisee localement avec le client psql.

La configuration TLS est disponible via une surcharge Docker
Compose dediee. Elle ne modifie pas le comportement du Compose
standard.

La connexion TLS du backend Node.js devra etre validee apres
integration des repositories PostgreSQL du Role B.

La compatibilite du pilote Node.js avec les parametres de
verification du certificat devra etre confirmee.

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
Le test de bout en bout API vers PostgreSQL avec TLS reste
a effectuer apres integration du backend du Role B.
