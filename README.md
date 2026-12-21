# FOOTBALL AI PRO

Application web française de sélection de championnats, chargement de matchs et estimation probabiliste.

## Lancer en local
1. Installer Node.js 18 ou plus récent.
2. Copier `.env.example` vers `.env` et renseigner `APIFOOTBALL_KEY`.
3. Installer les dépendances : `npm install`
4. Lancer : `npm start`
5. Ouvrir `http://localhost:3000`

## Déploiement sur Render
- Créer un service Web relié à ce dépôt GitHub.
- Runtime : Node.
- Build command : `npm install`
- Start command : `npm start`
- Dans Environment, ajouter `APIFOOTBALL_KEY` avec la clé API-Football. Ne jamais committer cette clé dans GitHub.

## Limites de cette première version
L'application interroge API-Football depuis le serveur et utilise les statistiques disponibles pour un modèle de Poisson simplifié. Les 12 axes sont affichés, mais plusieurs sont signalés comme non intégrés faute de données dédiées. Ce n'est pas encore un modèle de machine learning entraîné. Les probabilités sont indicatives, jamais garanties.
