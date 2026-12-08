# Arène Polygone

Jeu de survie en **3D low poly** dans le navigateur : affronte des vagues d’ennemis, choisis une amélioration après chaque vague et essaie de battre ton record.

Le rendu 3D vient d’un **petit moteur WebGL écrit à la main**. Il n’y a ni Three.js ni aucune autre bibliothèque.

## Contrôles

| Action | Touche |
|---|---|
| Se déplacer | Z Q S D (AZERTY), W A S D (QWERTY) ou flèches |
| Viser | Souris |
| Tirer | Clic gauche maintenu |
| Esquive | Espace |
| Pause | Échap ou P |
| Choisir une amélioration | 1, 2 ou 3 |

Les touches sont lues selon leur position sur le clavier (`event.code`), donc ZQSD en AZERTY et WASD en QWERTY marchent tous les deux sans réglage.

## Contenu

- **6 types d’ennemis** : Gelée, Fléchette (rapide), Tourelle (tire à distance), Bloc (très résistant), Prisme (se divise en éclats) et Éclat.
- **Un boss toutes les 5 vagues**, le Colosse, qui tire des salves en cercle et charge de temps en temps.
- **12 améliorations** : tir multiple, perforation, coups critiques, satellites, vampirisme, régénération…
- Soins qui tombent des ennemis, esquive avec invincibilité, tremblement de l’écran, particules.
- Record enregistré dans le navigateur.

## Le moteur 3D (`js/engine.js`)

- Matrices 4×4 (perspective, caméra, position/rotation/échelle) écrites à la main.
- Formes générées par le code : cube, cylindre, cône, icosaèdre, disque avec relief. Leurs faces sont orientées automatiquement vers l’extérieur.
- Shader avec lumière directionnelle, éclairage du ciel et du sol, brouillard et objets lumineux. Les normales restent correctes même quand un objet est étiré dans un seul sens.
- Visée à la souris : un rayon part de la caméra et on calcule où il touche le sol.

## Structure

```
index.html
css/style.css
js/engine.js   moteur 3D WebGL
js/game.js     logique : joueur, ennemis, vagues, améliorations
js/render.js   dessin de la scène
js/main.js     boucle, contrôles, interface
```

## Lancer le jeu

Ouvre `index.html` dans un navigateur récent, ou publie le dépôt avec **GitHub Pages**.
