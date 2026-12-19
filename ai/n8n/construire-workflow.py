"""Construit ai/n8n/workflow-tri-alertes.json a partir des fichiers de ai/n8n/code/.
A relancer apres toute modification du code des noeuds :  python ai/n8n/construire-workflow.py
"""
import json
import pathlib
import uuid

ICI = pathlib.Path(__file__).parent
code = lambda nom: (ICI / "code" / nom).read_text(encoding="utf-8")
uid = lambda nom: str(uuid.uuid5(uuid.NAMESPACE_URL, f"cowork-ia/{nom}"))

def noeud(nom, type_, version, x, y, parametres):
    return {"parameters": parametres, "id": uid(nom), "name": nom, "type": type_, "typeVersion": version, "position": [x, y]}

noeuds = [
    noeud("Note", "n8n-nodes-base.stickyNote", 1, -40, -260, {
        "width": 1080, "height": 200,
        "content": "## CoWork - tri des alertes de securite par IA (role D)\n"
                   "Lit les rapports (ZAP JSON, SARIF) du dossier rapports/, ecarte les alertes qui contiennent un secret, "
                   "masque les donnees interdites, "
                   "demande un avis a Gemini en JSON impose, reverifie chaque reponse, puis ecrit resultats/triage.json.\n"
                   "L'IA ne bloque, ne corrige et ne ferme rien : regles dans docs/regles-usage-ia.md. "
                   "Le code des noeuds Code vient de ai/n8n/code/ (teste par tests/ia-triage.test.ts).",
    }),
    noeud("Lancer", "n8n-nodes-base.manualTrigger", 1, 0, 0, {}),
    noeud("Lire les rapports", "n8n-nodes-base.readWriteFile", 1, 220, 0, {
        "fileSelector": "/home/node/.n8n-files/rapports/*.{json,sarif}", "options": {},
    }),
    noeud("Extraire le JSON", "n8n-nodes-base.extractFromFile", 1, 440, 0, {"operation": "fromJson", "options": {}}),
    noeud("Preparer les alertes", "n8n-nodes-base.code", 2, 660, 0, {"jsCode": code("preparer.js")}),
    # Garde-fou : une alerte qui contient un secret ne part jamais chez Google.
    noeud("Secret detecte ?", "n8n-nodes-base.if", 2, 880, 0, {
        "conditions": {
            "options": {"caseSensitive": True, "leftValue": "", "typeValidation": "strict"},
            "conditions": [{
                "id": uid("condition-bloque"),
                "leftValue": "={{ $json.bloque }}",
                "rightValue": "",
                "operator": {"type": "boolean", "operation": "true", "singleValue": True},
            }],
            "combinator": "and",
        },
        "options": {},
    }),
    noeud("Non envoyee (secret)", "n8n-nodes-base.noOp", 1, 1100, -200, {}),
    noeud("Demander a Gemini", "n8n-nodes-base.httpRequest", 4.2, 1100, 0, {
        "method": "POST",
        "url": "=https://generativelanguage.googleapis.com/v1beta/models/{{ $json.modele }}:generateContent",
        "authentication": "genericCredentialType",
        "genericAuthType": "httpHeaderAuth",
        "sendBody": True,
        "specifyBody": "json",
        "jsonBody": "={{ JSON.stringify($json.requete) }}",
        "options": {
            "batching": {"batch": {"batchSize": 1, "batchInterval": 7000}},
            "timeout": 300000,
        },
    }),
    noeud("Valider la reponse", "n8n-nodes-base.code", 2, 1320, 0, {"mode": "runOnceForEachItem", "jsCode": code("valider.js")}),
    noeud("Faire la synthese", "n8n-nodes-base.code", 2, 1540, 0, {"jsCode": code("synthese.js")}),
    noeud("Convertir en fichier", "n8n-nodes-base.convertToFile", 1.1, 1760, 0, {
        "operation": "toJson", "mode": "each", "options": {"fileName": "triage.json", "format": True},
    }),
    noeud("Ecrire triage.json", "n8n-nodes-base.readWriteFile", 1, 1980, 0, {
        "operation": "write", "fileName": "/home/node/.n8n-files/resultats/triage.json", "options": {},
    }),
]

# Gemini surcharge (503) ou trop lent : jusqu'a 3 essais, 5 s d'ecart.
# Apres le dernier echec, l'erreur continue vers « Valider la reponse », qui la classe « incertain ».
gemini = next(n for n in noeuds if n["name"] == "Demander a Gemini")
gemini.update({"retryOnFail": True, "maxTries": 3, "waitBetweenTries": 5000, "onError": "continueRegularOutput"})

lien = lambda nom: {"node": nom, "type": "main", "index": 0}
ordre = ["Lancer", "Lire les rapports", "Extraire le JSON", "Preparer les alertes", "Secret detecte ?"]
connexions = {a: {"main": [[lien(b)]]} for a, b in zip(ordre, ordre[1:])}
# Sortie 0 du IF = vrai (secret) : l'alerte s'arrete la. Sortie 1 = faux : elle part chez Gemini.
connexions["Secret detecte ?"] = {"main": [[lien("Non envoyee (secret)")], [lien("Demander a Gemini")]]}
suite = ["Demander a Gemini", "Valider la reponse", "Faire la synthese", "Convertir en fichier", "Ecrire triage.json"]
connexions.update({a: {"main": [[lien(b)]]} for a, b in zip(suite, suite[1:])})

workflow = {
    "name": "CoWork - tri des alertes par IA",
    "nodes": noeuds,
    "connections": connexions,
    "settings": {"executionOrder": "v1"},
    "pinData": {},
    "meta": {"templateCredsSetupCompleted": False},
}
(ICI / "workflow-tri-alertes.json").write_text(json.dumps(workflow, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
print("workflow ecrit :", len(noeuds), "noeuds")
