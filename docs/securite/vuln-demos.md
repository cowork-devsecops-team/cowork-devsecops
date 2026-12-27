# Démonstration IDOR — réservations (Rôle B)

> Branche cible : `vuln/idor-demo` — **à créer sur accord explicite, jamais
> fusionnée, jamais déployée.** Base : `main` (ou `integration/role-b-main`
> pour inclure la version corrigée à comparer).

## Vulnérabilité

`GET /bookings/:bookingId` et `GET /bookings/:bookingId/qr` retournent la
réservation sans vérifier que `booking.userId === req.userId`.

## Modification vulnérable (diff conceptuel)

Dans `src/routes/bookings.ts`, supprimer le contrôle de propriété :

```diff
  // src/routes/bookings.ts — GET /:bookingId et GET /:bookingId/qr
- const booking = await bookings.findById(bookingId);
- const userId = currentUserId(req);
- if (!booking || booking.userId !== userId) {
-   throw new AppError(404, "not_found", "Ressource introuvable");
- }
+ const booking = await bookings.findById(bookingId);
+ if (!booking) throw new AppError(404, "not_found", "Ressource introuvable");
```

## Test de détection (à exécuter sur la branche vulnérable)

```ts
it("refuse l'acces a la reservation d'un autre utilisateur", async () => {
  // user A cree la reservation ; user B tente GET /bookings/:id
  const res = await request(app)
    .get(`/bookings/${bookingA.id}`)
    .set("Authorization", "Bearer token-user-B");
  expect(res.status).toBe(404); // ÉCHOUE sur la version vulnérable (200)
});
```

Sur la branche vulnérable ce test **échoue** (le serveur répond 200 avec la
réservation d'autrui) → preuve « avant ». Sur `main`/`integration` il passe →
preuve « après ».

## Preuves à capturer

- `images/0X-idor/01-acces-etranger-200-avant.png` : réponse 200 avec la
  réservation d'un autre utilisateur.
- `images/0X-idor/02-acces-etranger-404-apres.png` : même requête → 404 après
  correction.
- Sortie Jest avant/après dans `preuves/`.

## Correction

Déjà présente sur `integration/role-b-main` : comparaison
`booking.userId !== req.userId` → 404 (voir `docs/securite/api-role-b.md` §3).

---

# Démonstration QR Replay (Rôle B)

> Branche cible : `vuln/qr-replay-demo` — **à créer sur accord explicite,
> jamais fusionnée, jamais déployée.**

## Vulnérabilité

`POST /qr/verify` accepte deux fois le même jeton : la vérification de
signature et de fenêtre `nbf/exp` passe à chaque appel. L'anti-rejeu repose
sur `scanStore.markUsed(jti, bid)` qui retourne `false` si le `jti` est déjà
consommé (`INSERT ... ON CONFLICT (jti) DO NOTHING` en base, ou `Set` en
mémoire) ; le handler répond alors `{ valid:false, reason:"already_used" }`.

## Modification vulnérable (diff conceptuel)

Dans `src/repositories/qr-scan.ts`, court-circuiter l'anti-rejeu :

```diff
  async markUsed(jti: string, bookingId: string): Promise<boolean> {
-   const result = await this.pool.query(
-     `INSERT INTO qr_scans (jti, booking_id)
-      VALUES ($1, $2)
-      ON CONFLICT (jti) DO NOTHING
-      RETURNING id`,
-     [jti, bookingId],
-   );
-   return (result.rowCount ?? 0) === 1;
+   // démo vulnérable : tout jti est accepté à chaque appel
+   return true;
  }
```

ou, plus réaliste : remplacer `PgScanStore` par `InMemoryScanStore` sur une
base sans contrainte `UNIQUE(jti)` — le rejeu passe tant que le processus vit
et disparaît au redémarrage.

## Test de détection

```ts
it("refuse un QR deja scanne (replay)", async () => {
  const token = /* QR de la reservation payee */;
  const r1 = await postVerify(token);            // 1er scan → { valid: true }
  const r2 = await postVerify(token);            // 2e scan
  expect(r2.body).toMatchObject({ valid: false, reason: "already_used" });
  // ÉCHOUE sur la version vulnérable : r2.body.valid === true
});
```

Sur la branche vulnérable : les deux scans répondent `{ valid: true }` →
preuve « avant ». Sur `integration/role-b-main` : second scan →
`{ valid:false, reason:"already_used" }` via `PgScanStore` → preuve « après ».

## Preuves à capturer

- `images/0X-qr-replay/01-double-scan-valide-avant.png`
- `images/0X-qr-replay/02-double-scan-already-used-apres.png`
- `preuves/` : sortie `npm run test:integration` (5/5) sur la version corrigée.

## Correction

`src/repositories/qr-scan.ts` (`PgScanStore`) + `db/init/01-schema.sql`
(`UNIQUE(jti)`) + `tests/integration/qr-scan-pg.test.ts`. Voir
`docs/securite/qr-signing-key.md` §1 et §7.
