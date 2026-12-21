# SANTA, web version

A light version of the game for the browser, made with [three.js](https://threejs.org). It needs no Unity, no
installation and no build step. The whole folder is about 8 MB, and the music is loaded only after the first click.
[DESIGN.md](DESIGN.md) explains the rules that only the web version has, and why they were added.

## Run it on your computer

The files must come from a web server, so double-clicking `index.html` is not enough. From the project folder:

    npx http-server SANTA_Web

Then open the address it prints.

## Put it online

Copy the contents of this folder to any static host. On GitHub Pages, publish the branch that holds these files.

## What is where

| File | Job |
| --- | --- |
| `js/world.js` | The rules. They follow `PrototypeWorld.cs` in Unity and use the same save format. Direct orders to workers (`gatherByHand`, `sendByHand`) exist only here. |
| `js/balance.js` | Upgrade values, prices, game modes, gift cards, weather and the switches for all rules that Unity does not have. |
| `js/view.js` | The island map, drawn with three.js. |
| `js/scenery.js` | The 3D models and where they stand on each island. |
| `js/effects.js` | Sparkles, falling leaves and petals, and the presents that jump out of a tree. |
| `assets/models.bin` | All 3D models, made by the scripts in `tools/blender`. |
| `js/ui.js`, `style.css` | All screens, buttons and labels. |
| `js/settings.js` | Language, sound, saved game (kept in the browser). |
| `js/texts.js` | Story and other texts of the web version, in five languages. |
| `js/data.js`, `assets/trees.bin` | Made from the Unity project. Do not edit them by hand. |

After changing numbers, wishes, texts or tree models in Unity, run:

    node SANTA_Web/tools/make-data.mjs

If a rule changes in `PrototypeWorld.cs`, change `js/world.js` too. Pictures and music were made smaller by hand
from `SANTA_Project/Assets`, so a new picture must be copied to `assets/` again.

## Change the 3D models

The shapes are in `tools/blender/shapes.py`. Build them again with Blender 5 (from this folder), then copy them to Unity:

    blender --background --python tools/blender/make_models.py
    node tools/export-unity.mjs

Unity reads `SANTA_Project/Assets/Resources/SantaModels.bytes`, so run the second line after every change to the models or to an island layout.
