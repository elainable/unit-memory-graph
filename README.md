# Unit Memory Graph

Memories placed on a lattice at recall time, and found by descending its layers.

Open `index.html` in a browser; there is nothing to build and no server. The page explains the model,
draws it, and runs the experiments. Its Terminology section gives the words used here and in the code:
memory, cell, place, link, sub-cell, gap, piece, layer, block, name, descend, beam, spread.

- `umg.js` is the model: placing, gaps, layers, descending and spreading. Its parameters are at the top.
- `verify.js` holds the experiments behind Tables 1 to 3.
- `memory.js` searches a folder of markdown memory files with front matter:
  `node memory.js <folder> "<query>"` gives the five memories most like the query, and `--gaps` the memories that look
  missing.

`index.html#run` runs experiments 1 and 2 when the page opens, and `index.html#?scale=40` fills
Table 3 with 1,000 memories.
