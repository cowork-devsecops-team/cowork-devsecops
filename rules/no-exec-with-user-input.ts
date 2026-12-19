/**
 * Cas de test Semgrep pour les regles no-exec-with-user-input
 * et no-spawn-shell-with-user-input.
 *
 * Convention semgrep --test :
 *   - "ruleid: <id>"    -> ligne attendue comme TROUVEE (finding attendu)
 *   - "ok"              -> ligne attendue comme PROPRE  (pas de finding)
 *
 * Executer avec :
 *   semgrep --test rules/
 */
import { exec, execSync, spawn, spawnSync } from "child_process";
import { Request, Response } from "express";

// ==================================================================
// REGLE 1 : no-exec-with-user-input
// exec/execSync ouvrent un shell — toute entree HTTP est dangereuse.
// ==================================================================

// Positif 1 : exec() avec req.query
export function listFilesQuery(req: Request, res: Response): void {
  const dir = req.query["dir"] as string;
  // ruleid: no-exec-with-user-input
  exec(`ls ${dir}`, (_err, stdout) => { res.send(stdout); });
}

// Positif 2 : execSync() avec req.body
export function runCommandBody(req: Request, res: Response): void {
  const cmd = (req.body as Record<string, string>)["command"];
  // ruleid: no-exec-with-user-input
  const result = execSync(`echo ${cmd}`);
  res.send(result);
}

// Positif 3 : exec() avec req.params
export function pingHost(req: Request, res: Response): void {
  const host = req.params["host"];
  // ruleid: no-exec-with-user-input
  exec(`ping -c 1 ${host}`, (_err, stdout) => { res.send(stdout); });
}

// Positif 4 : variable intermediaire issue de req.query
export function execViaIntermediate(req: Request, res: Response): void {
  const userInput = req.query["cmd"] as string;
  const cmd = `ls ${userInput}`;
  // ruleid: no-exec-with-user-input
  exec(cmd, (_err, stdout) => { res.send(stdout); });
}

// Negatif 1 : constante litterale, pas d'entree utilisateur
export function safeExecLiteral(_req: Request, res: Response): void {
  // ok
  exec("ls /tmp", (_err, stdout) => { res.send(stdout); });
}

// Negatif 2 : argument entierement determine cote serveur
export function safeExecServerSide(_req: Request, res: Response): void {
  const allowedDirs = ["/tmp", "/var/log"];
  const idx = 0; // constante, pas de req
  const cmd = `ls ${allowedDirs[idx]}`;
  // ok
  exec(cmd, (_err, stdout) => { res.send(stdout); });
}

// ==================================================================
// REGLE 2 : no-spawn-shell-with-user-input
// spawn/spawnSync sans shell:true ne sont PAS des sinks dangereux.
// Avec shell:true, ils le deviennent (equivalent a exec).
// ==================================================================

// Positif 5 : spawn avec shell:true et req.query -> injection shell
export function spawnShellQuery(req: Request, res: Response): void {
  const arg = req.query["arg"] as string;
  // ruleid: no-spawn-shell-with-user-input
  const child = spawn("ls", [arg], { shell: true });
  child.stdout.pipe(res);
}

// Positif 6 : spawnSync avec shell:true et req.body
export function spawnSyncShellBody(req: Request, res: Response): void {
  const arg = (req.body as Record<string, string>)["arg"];
  // ruleid: no-spawn-shell-with-user-input
  const result = spawnSync("echo", [arg], { shell: true });
  res.send(result.stdout);
}

// Negatif 3 : spawn SANS shell:true, premier arg litteral, args litteraux
// (execution directe, pas de shell, pas d'injection shell possible)
export function safeSpawnNoShell(_req: Request, res: Response): void {
  // ok
  const child = spawn("ls", ["-la", "/tmp"]);
  child.stdout.pipe(res);
}

// Negatif 4 : spawn SANS shell:true, args venant de req
// (risque CWE-88 argument injection, hors perimetre de ces regles)
export function spawnNoShellWithReq(req: Request, res: Response): void {
  const arg = req.query["path"] as string;
  // ok
  const child = spawn("ls", [arg]);
  child.stdout.pipe(res);
}

// Negatif 5 : spawnSync SANS shell:true, arguments litteraux
export function safeSpawnSyncNoShell(_req: Request, res: Response): void {
  // ok
  const result = spawnSync("date", []);
  res.send(result.stdout);
}
