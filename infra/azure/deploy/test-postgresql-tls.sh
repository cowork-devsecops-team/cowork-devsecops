#!/usr/bin/env bash
set -euo pipefail
set +x

echo "===== POSTGRESQL TLS VALIDATION ====="

docker exec -i cowork-staging-api-1 node - <<'NODE'
const { Client } = require("pg");
const fs = require("fs");
const assert = require("node:assert/strict");

async function main() {
    assert.equal(process.env.DATABASE_SSL, "true");

    const ca = fs.readFileSync(
        process.env.DATABASE_SSL_CA_FILE,
        "utf8"
    );

    const client = new Client({
        connectionString: process.env.DATABASE_URL,
        ssl: {
            rejectUnauthorized: true,
            ca
        },
        connectionTimeoutMillis: 5000
    });

    try {
        await client.connect();

        const result = await client.query(`
            SELECT current_user AS db_user,
                   ssl, version, cipher, bits
            FROM pg_stat_ssl
            WHERE pid = pg_backend_pid()
        `);

        const row = result.rows[0];

        assert.equal(row.db_user, "cowork_app");
        assert.equal(row.ssl, true);
        assert.ok(["TLSv1.2", "TLSv1.3"].includes(row.version));

        console.log(JSON.stringify(row, null, 2));
        console.log("POSTGRESQL_TLS_PASS");

        const roles = await client.query(`
            SELECT rolsuper, rolcreatedb, rolcreaterole
            FROM pg_roles
            WHERE rolname = current_user
        `);

        const role = roles.rows[0];

        assert.equal(role.rolsuper, false);
        assert.equal(role.rolcreatedb, false);
        assert.equal(role.rolcreaterole, false);

        console.log(JSON.stringify(role, null, 2));
        console.log("POSTGRESQL_LEAST_PRIVILEGE_PASS");

    } finally {
        await client.end();
    }

    console.log("===== UNENCRYPTED CONNECTION TEST =====");

    const insecure = new Client({
        connectionString: process.env.DATABASE_URL,
        ssl: false,
        connectionTimeoutMillis: 5000
    });

    let rejected = false;

    try {
        await insecure.connect();
    } catch (error) {
        if (error.code === "28000" &&
            /pg_hba\.conf/i.test(error.message)) {
            rejected = true;
        } else {
            throw error;
        }
    } finally {
        await insecure.end().catch(() => {});
    }

    assert.equal(rejected, true);

    console.log("POSTGRESQL_PLAINTEXT_REJECTED");

    console.log("===== UNTRUSTED CA TEST =====");

    const untrusted = new Client({
        connectionString: process.env.DATABASE_URL,
        ssl: {
            rejectUnauthorized: true
        },
        connectionTimeoutMillis: 5000
    });

    let certificateRejected = false;

    try {
        await untrusted.connect();
    } catch (error) {
        certificateRejected = [
            "SELF_SIGNED_CERT_IN_CHAIN",
            "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
            "UNABLE_TO_GET_ISSUER_CERT_LOCALLY",
            "UNABLE_TO_GET_ISSUER_CERT",
            "DEPTH_ZERO_SELF_SIGNED_CERT"
        ].includes(error.code);

        if (!certificateRejected) throw error;
    } finally {
        await untrusted.end().catch(() => {});
    }

    assert.equal(certificateRejected, true);

    console.log("POSTGRESQL_UNTRUSTED_CA_REJECTED");
    console.log("POSTGRESQL_TLS_VALIDATION_SUCCESS");
}

main().catch(error => {
    console.error("VALIDATION_FAILED:", error.code || error.name);
    process.exitCode = 1;
});
NODE