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

Run both game logic suites with Node.js 22.12 or newer using `npm test`.

The first wish has guided buttons for selecting a worker, gathering a material and opening the tree.
On later wishes, use **Gather** on a card to put an idle worker on a missing local material.
The star timer shows the bonus for completing another wish before the combo expires.

## Santa’s Journal

After the first guided wish, tap **✦** on the map, open **Plan → Journal** or press **J**.
The clock pauses while you read. The new decisions are optional in Story mode.
Short and Daily keep their four-year rules.

| When | What to try |
| --- | --- |
| Years 2 and 4 | Open **Promises**. Choose the shared pantry for reliable supplies or the market for 30 gold per trade. Then repair the beacon for faster flights or host a feast for better wish pay. These decisions lead to four different endings. |
| From June of Year 1 | Use **Trade** twice a year, or three times with the pantry. Exchange one spare specialty for one local specialty at another island. Your accepted wishes and pending deliveries keep their supplies. |
| Each August and September from Year 2 | Check **Trade** for the forecast. One specialty’s usual 20% gathering time discount drops to 10% on Easy, 5% on Normal or 0% on Hard. You can still gather it. Stock up in **Plan**, trade, choose the pantry to prevent shortages or simply keep playing. |
| After 1, 8, 24 and 55 wishes | Spend a point in **Skills**. Each of the three paths has two levels. Pick gathering, flight or earnings, or mix them. Choices last for this run. |
| On every island | Complete a wish or buy an upgrade, then tap the gold envelope by the tree. **Letters → Visit** takes you to the island. Read past finds in **Records** on this browser. |
| Year 8, October 1 through December 24 | Fill the Christmas Eve sleigh with one spare specialty from each island. Use **Gather missing specialties**, let the workers return, then **Pack all spares**. All six earn 300 gold once. Missing the launch costs no hearts. Collect all six letters in the same run and finish the game with a full sleigh for a secret ending. |

The six specialties are pine cones, snow, acorns, pearls, melons and glass, in island order.
Normal wish deadlines and trust still decide whether you win. Existing Story saves can continue.

## Build a village

In Story mode, look for the star on **Plan** after Winter 2 opens in June.
Each year a different pair of islands can light a route. Spend two supplies from
the sending island before Christmas or keep them for upcoming wishes.
Choose either 35% faster new flights across the team for the rest of the year
or protection against one lost heart at Christmas. A missed wish still counts
as missed. The beacons stay lit across years and saves.

Buy upgrades at an island tree. The first adds a lodge, the third adds a workshop and the sixth
adds a tower. Lanterns appear along the path. Existing saves use the same upgrade totals.
Open **Plan → Village** to choose an island, change its lights and assign a captain. Santa keeps
the original rules. Momo cuts gathering time by 20% and Lulu speeds up flights by 20% for new trips.
Complete 3 or 12 wishes in one run to unlock the Snowcap and Crown outfits in this browser.

- In Daily mode, complete the day's target of 3–5 wishes to earn 50 gold once per run.
- Look for a ★ ×2 letter in Plan. This golden wish pays double and follows normal wish deadlines.
- During a blizzard, open the red rescue button. Gather the indicated material if needed, then
  return and spend one unit before the timer expires. Earn 35 gold and clear the storm for new flights.
- Reindeer pull the sleighs on requests and deliveries. The reduced-motion setting limits their movement.

Rebuild the optional 3D assets with `blender -b --factory-startup -P tools/village.py`.
The script exports `assets/village.bin` using the same mesh format as the island scenery.

The first reward uses a transparent image rendered in Blender. To regenerate it with Blender 5, run
`blender -b -t 4 --factory-startup -P tools/render_gift.py` from this folder. Players only download the PNG.

## Put it online

Copy the contents of this folder to any static host. On GitHub Pages, publish the branch that holds these files.

## What is where

| File | Job |
| --- | --- |
| `js/world.js` | The rules. They follow `PrototypeWorld.cs` in Unity and use the same save format. Direct orders to workers (`gatherByHand`, `sendByHand`) exist only here. |
| `js/campaign.js` | Story choices, specialties, supply forecasts, skills, letters, finale and save state. |
| `js/journal.js`, `js/journal-text.js` | The Journal interface and its five translations. |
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
