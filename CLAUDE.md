# Sumi no Machi (ink edition)

Browser town builder: plain JS and Canvas 2D, opened by double-click, so no modules, fetch or outside files.
The contract is `design/BLUEPRINT.md`. The to-do list is `IDEAS.md`.
The first edition in `../sumi-no-machi` stays unchanged.

## Code map (Graphify)

Use it to find code before reading whole files. Run from this folder:

```powershell
$env:GRAPHIFY_BACKEND = 'none'
$g = 'C:\Users\lunaequin\AppData\Local\Programs\Python\Python313\Scripts\graphify.exe'
& $g update .                 # after changing code
& $g outline js/ui.js         # functions in a file with line numbers
& $g def claimQuest           # where it is defined
& $g callers refreshQuests    # who calls it
& $g query "how do quests reach the player" --budget 1400
```

- Local and code only. Do not use the hosted service or send files to an outside model.
- **It misses calls between files made through `SUMI.*` or an alias** (for example `Art.drawPerson` called in `js/main.js`). Before changing a function, also Grep for its name.
- `js/ink-sprites.js`, `js/ink-backs.js`, `js/ink-more.js`, `js/ink-more-backs.js` and `js/genbei.js` (generated pictures) are left out on purpose. `tools/models.js` shows no functions.
- `graphify-out/` is generated and not committed.

## Version and patch notes

Every change a player can notice gets a new entry at the top of `NEWS` in `js/data.js`, in plain words. The game's version is that entry's number:
small fixes raise the last number (1.2 to 1.2.1), new things raise the middle one (1.2 to 1.3). Changes made before a version is pushed can join its entry.
