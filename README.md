# Unit Memory Graph

Memories placed on a lattice at recall time, and found by coming down its layers.

Open `index.html` in a browser; there is nothing to build and no server. The page explains the model,
draws it, and runs the experiments.

- `umg.js` is the model: placing, gaps, layers and search. Its parameters are at the top.
- `verify.js` holds the experiments behind Tables 1 to 3.

`index.html#run` runs experiments 1 and 2 when the page opens, and `index.html#?scale=40` fills
Table 3 with 1,000 memories.
