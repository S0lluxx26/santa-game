# SANTA

## [▶ Play now in your browser](https://s0lluxx26.github.io/santa-game/)

**https://s0lluxx26.github.io/santa-game/**

Free, no installation. It works on a computer and on a phone, in Korean, Chinese, Japanese, English and Vietnamese.

[![SANTA title screen. Click to play.](docs/title.jpg)](https://s0lluxx26.github.io/santa-game/)

You lead the Santa team. Wishes arrive at the Christmas trees, and your workers gather, carry and deliver
everything before Christmas.

<table>
<tr>
<td width="50%"><img src="docs/island.jpg" alt="Winter island with a Christmas tree, workers and wish cards"><br><b>Make wishes come true.</b> Workers gather the materials of each island.</td>
<td width="50%"><img src="docs/map.jpg" alt="Map with six islands"><br><b>Connect six islands.</b> A new island opens as the years pass.</td>
</tr>
<tr>
<td><img src="docs/plan.jpg" alt="Santa's plan window with the next letters, stock and elves"><br><b>Plan ahead.</b> See the next letters, keep a stock and choose helper elves.</td>
<td><img src="docs/gift.jpg" alt="Three New Year gift cards"><br><b>Choose a gift.</b> One of three cards every New Year.</td>
</tr>
</table>

# About the web version

A light version of the game for the browser, made with [three.js](https://threejs.org). It needs no Unity, no
installation and no build step. The music is loaded only after the first click.
Story mode spans eight years and six islands. Short and Daily run for four years with five playable islands.

## Run it on your computer

The files must come from a web server, so double-clicking `index.html` is not enough. From the project folder:

    npx http-server .

Then open the address it prints.

Run the game logic tests with Node.js 22.12 or newer using `node --test tests/world.test.mjs`.

The first wish has guided buttons for selecting a worker, gathering a material and opening the tree.
On later wishes, use **Gather** on a card to put an idle worker on a missing local material.
The star timer shows the bonus for completing another wish before the combo expires.

The first reward uses a transparent image rendered in Blender. To regenerate it with Blender 5, run
`blender -b -t 4 --factory-startup -P tools/render_gift.py` from this folder. Players only download the PNG.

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
