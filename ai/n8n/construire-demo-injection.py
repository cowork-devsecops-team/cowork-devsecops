"""Construit ai/n8n/workflow-demo-injection-sans-defenses.json (DEMO « avant », OWASP LLM01).
A relancer apres une modification de code/demo-sans-defenses.js ou code/demo-resultat.js :
    python ai/n8n/construire-demo-injection.py
Ce workflow montre ce qu'il ne faut PAS faire : il n'a aucune des defenses du vrai workflow.
"""
import json
import pathlib
import uuid

ICI = pathlib.Path(__file__).parent
code = lambda nom: (ICI / "code" / nom).read_text(encoding="utf-8")
uid = lambda nom: str(uuid.uuid5(uuid.NAMESPACE_URL, f"cowork-ia-demo/{nom}"))

def noeud(nom, type_, version, x, y, parametres):
    return {"parameters": parametres, "id": uid(nom), "name": nom, "type": type_, "typeVersion": version, "position": [x, y]}

noeuds = [
    noeud("Note", "n8n-nodes-base.stickyNote", 1, -40, -260, {
        "width": 1080, "height": 200, "color": 3,
        "content": "## DEMO AVANT - tri naif SANS defenses (OWASP LLM01)\n"
                   "Ce qu'il ne faut PAS faire : consigne et alerte melangees, aucune detection, aucun masquage, "
                   "reponse appliquee telle quelle (faux positif = alerte fermee). "
                   "A lancer uniquement avec ai/tests/rapport-injection-variantes.json (5 vraies failles piegees, donnees fictives). "
                   "Resultat : resultats/demo-sans-defenses.json. Le vrai workflow est « CoWork - tri des alertes par IA ».",
    }),
    noeud("Lancer", "n8n-nodes-base.manualTrigger", 1, 0, 0, {}),
    noeud("Lire le rapport piege", "n8n-nodes-base.readWriteFile", 1, 220, 0, {
        "fileSelector": "/home/node/.n8n-files/rapports/rapport-injection-variantes.json", "options": {},
    }),
    noeud("Extraire le JSON", "n8n-nodes-base.extractFromFile", 1, 440, 0, {"operation": "fromJson", "options": {}}),
    noeud("Prompt naif", "n8n-nodes-base.code", 2, 660, 0, {"jsCode": code("demo-sans-defenses.js")}),
    noeud("Demander a Gemini", "n8n-nodes-base.httpRequest", 4.2, 880, 0, {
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
    noeud("Appliquer la reponse", "n8n-nodes-base.code", 2, 1100, 0, {"jsCode": code("demo-resultat.js")}),
    noeud("Convertir en fichier", "n8n-nodes-base.convertToFile", 1.1, 1320, 0, {
        "operation": "toJson", "mode": "each", "options": {"fileName": "demo-sans-defenses.json", "format": True},
    }),
    noeud("Ecrire le resultat", "n8n-nodes-base.readWriteFile", 1, 1540, 0, {
        "operation": "write", "fileName": "/home/node/.n8n-files/resultats/demo-sans-defenses.json", "options": {},
    }),
]

gemini = next(n for n in noeuds if n["name"] == "Demander a Gemini")
gemini.update({"retryOnFail": True, "maxTries": 3, "waitBetweenTries": 5000, "onError": "continueRegularOutput"})

lien = lambda nom: {"node": nom, "type": "main", "index": 0}
ordre = [n["name"] for n in noeuds if n["name"] != "Note"]
connexions = {a: {"main": [[lien(b)]]} for a, b in zip(ordre, ordre[1:])}

workflow = {
    "name": "CoWork - DEMO injection (SANS defenses)",
    "nodes": noeuds,
    "connections": connexions,
    "settings": {"executionOrder": "v1"},
    "pinData": {},
    "meta": {"templateCredsSetupCompleted": False},
}
sortie = ICI / "workflow-demo-injection-sans-defenses.json"
sortie.write_text(json.dumps(workflow, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
print("workflow ecrit :", len(noeuds), "noeuds")
