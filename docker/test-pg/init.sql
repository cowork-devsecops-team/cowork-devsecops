-- =============================================================================
-- SCHÉMA PROVISOIRE DE TEST — RÔLE B (CoWork DevSecOps)
-- =============================================================================
-- Ce fichier est utilisé UNIQUEMENT par le conteneur Docker de test d'intégration
-- (cowork-test-pg, port 5433). Il n'est jamais exécuté en production.
--
-- ⚠️  PROVISOIRE : le schéma officiel (tables, contraintes, index, politiques RLS)
--     sera livré par le rôle C. Ce fichier sera remplacé dès réception.
--     Il modélise uniquement ce que src/repositories/qr-scan.ts requiert :
--       - une table bookings avec une colonne id UUID (clé primaire),
--       - une table qr_scans avec UNIQUE(jti) et FK vers bookings(id),
--       - le rôle cowork_app avec INSERT + SELECT sur ces deux tables,
--         sans UPDATE ni DELETE (vérification des permissions, cas 4 et 5).
-- =============================================================================

-- Rôle applicatif : mot de passe fixe accepté uniquement pour les tests locaux.
-- Ne pas réutiliser ce mot de passe hors de ce conteneur éphémère.
CREATE ROLE cowork_app WITH LOGIN PASSWORD 'cowork_test_pwd';

-- Droits de connexion à la base créée par Docker (POSTGRES_DB=cowork_test).
GRANT CONNECT ON DATABASE cowork_test TO cowork_app;

-- Accès au schéma public.
GRANT USAGE ON SCHEMA public TO cowork_app;

-- -------------------------------------------------------------------------
-- Table bookings (version minimale — clé primaire UUID uniquement).
-- Le schéma officiel de C contiendra les colonnes métier complètes.
-- -------------------------------------------------------------------------
CREATE TABLE bookings (
    id UUID PRIMARY KEY
);

-- -------------------------------------------------------------------------
-- Table qr_scans.
-- Contraintes critiques vérifiées par les tests d'intégration :
--   - UNIQUE(jti)          : garantit l'anti-rejeu atomique (cas 1 et 2).
--   - FK booking_id        : déclenche 23503 si booking inexistant (cas 3).
--   - scanned_at DEFAULT   : non testée ici, présente pour proximité du schéma réel.
-- -------------------------------------------------------------------------
CREATE TABLE qr_scans (
    id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    jti         TEXT        NOT NULL,
    booking_id  UUID        NOT NULL REFERENCES bookings(id),
    scanned_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT  qr_scans_jti_unique UNIQUE (jti)
);

-- Permissions cowork_app sur bookings :
--   INSERT : nécessaire pour insérer le booking de test (fixture).
--   SELECT : lecture pour vérification.
--   Pas d'UPDATE ni DELETE : la réservation est immuable côté rôle B.
GRANT INSERT, SELECT ON bookings TO cowork_app;

-- Permissions cowork_app sur qr_scans :
--   INSERT : seule opération d'écriture autorisée (markUsed).
--   SELECT : lecture pour vérification.
--   UPDATE et DELETE sont volontairement absents : vérifiés par les cas 4 et 5.
GRANT INSERT, SELECT ON qr_scans TO cowork_app;
