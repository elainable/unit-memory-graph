// Unit Memory Graph. Every memory sits on one cell of a 2D lattice. A memory is placed when it
// is recalled, next to the cell it was recalled from, toward the memories most like it, and is
// linked to them. A gap, a free sub-cell where links of different memories cross, is a memory
// not written yet. The lattice is stacked into layers of blocks, each block named by every word
// of its memories, and a search descends them from the top and spreads at the bottom.
// The words are those of Terminology in index.html.

// ---- parameters

// placing: how far placing reads around the cell it starts from (cells), how far from it a new
// memory goes when it does not push, and whether a taken cell is made free by pushing
let REACH = 2;
let SPACING = 1;
let PUSH = true;

// how a push makes room: "row" moves the memories in a row on, which grows the lattice into one
// long line; "path" moves those on the shortest way from the cell to the nearest free one, as the
// hole of a sliding puzzle moves, so the lattice grows round
let PUSH_WAY = "path";

// the most memories one row push may move; a longer row is not moved and the memory goes to
// the free cell nearest that way instead
let MAX_PUSH = Infinity;

// gaps: a cell is split into SPLIT × SPLIT sub-cells and a memory sits on the middle one, so links
// can pass between two memories side by side; SPLIT 1 leaves no room between
let SPLIT = 1;

// the spread at the bottom, over the cells around: how much activation is left after a step,
// and how many reads in a row may bring nothing more alike before it stops
let DECAY = 0.85;
let PATIENCE = 30;

// layers: how many blocks of a layer one block of the next holds on a side, and how many of its
// memories must share a word for it to be in the name of a block above the two lowest layers
let BASE = 2;
let NAME_LEAST = 1;

// how many blocks each layer keeps on the way down, for n memories: twice as many for four
// times the memories
function beamFor(n)
{
    return Math.max(4, Math.round(Math.sqrt(n) / 8));
}

// words that say nothing about a text
const STOP = new Set(["a", "an", "the", "of", "for", "to", "in", "on", "and", "or", "with", "as", "at", "by", "is",
    "from", "into", "like"]);

// ---- memories

const grid = new Map();     // "x,y" -> { x, y, text, words, pieces }
const links = [];           // [memory, memory]

function key(x, y)
{
    return x + "," + y;
}

function cell(x, y)
{
    return grid.get(key(x, y));
}

function words(text)
{
    return new Set(text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 0 && !STOP.has(w)));
}

// the three-letter pieces of the words, each word padded with a space on both sides:
// "parser" and "parsing" share " pa", "par", "ars", so they are alike without a dictionary
function pieces(text)
{
    const out = new Set();

    for (const w of words(text))
    {
        const padded = " " + w + " ";

        for (let i = 0; i + 3 <= padded.length; i++)
        {
            out.add(padded.slice(i, i + 3));
        }
    }

    return out;
}

// shared over all, 0 to 1 (Jaccard): of the pieces of two texts
function similar(a, b)
{
    let shared = 0;

    for (const w of a)
    {
        if (b.has(w))
        {
            shared++;
        }
    }

    const all = a.size + b.size - shared;

    return all === 0 ? 0 : shared / all;
}

function put(x, y, text)
{
    const c = { x, y, text, words: words(text), pieces: pieces(text) };

    grid.set(key(x, y), c);

    return c;
}

function link(a, b)
{
    links.push([a, b]);
}

// ---- placing

// the memories placing reads from `from`: those within REACH cells, the most alike first
function neighbours(from, topicPieces)
{
    const found = [];

    for (let dx = -REACH; dx <= REACH; dx++)
    {
        for (let dy = -REACH; dy <= REACH; dy++)
        {
            const c = cell(from.x + dx, from.y + dy);

            if (c)
            {
                found.push({ cell: c, sim: similar(topicPieces, c.pieces) });
            }
        }
    }

    return found.sort((a, b) => b.sim - a.sim);
}

// the empty cell nearest to the point (px, py); ties go to the one nearer `from`
function nearestEmpty(px, py, from)
{
    for (let r = 0; ; r++)
    {
        let best = null;
        let bestScore = Infinity;

        for (let x = Math.floor(px) - r; x <= Math.ceil(px) + r; x++)
        {
            for (let y = Math.floor(py) - r; y <= Math.ceil(py) + r; y++)
            {
                if (cell(x, y))
                {
                    continue;
                }

                const score = Math.hypot(x - px, y - py) + 0.01 * Math.hypot(x - from.x, y - from.y);

                if (score < bestScore)
                {
                    best = { x, y };
                    bestScore = score;
                }
            }
        }

        if (best)
        {
            return best;
        }
    }
}

// the cell next to `from` in step (dx, dy) is the new memory's; when it is taken, the memories
// in a row from it move one step on, as in putting a value into an array, so what is together
// stays together
function makeRoom(from, dx, dy)
{
    const at = { x: from.x + dx, y: from.y + dy };
    let end = { x: at.x, y: at.y };

    if (!cell(at.x, at.y))
    {
        return at;
    }

    if (PUSH_WAY === "path")
    {
        return slide(from, at);
    }

    let row = 0;

    while (cell(end.x, end.y))
    {
        end = { x: end.x + dx, y: end.y + dy };
        row++;
    }

    if (row > MAX_PUSH)
    {
        return nearestEmpty(at.x, at.y, from);
    }

    // from the free end back to `at`, each memory one step on
    for (let x = end.x - dx, y = end.y - dy; ; x -= dx, y -= dy)
    {
        const c = cell(x, y);

        if (!c)
        {
            break;
        }

        grid.delete(key(x, y));
        c.x = x + dx;
        c.y = y + dy;
        grid.set(key(c.x, c.y), c);

        if (x === at.x && y === at.y)
        {
            break;
        }
    }

    return at;
}

// the free cell nearest `at` by steps through taken cells (not through `from`), then every
// memory on that way moves one step toward it, so `at` is free and each moved memory stays
// next to where it was
function slide(from, at)
{
    const back = new Map([[key(at.x, at.y), null]]);
    let line = [at];
    let free = null;

    while (!free)
    {
        const next = [];

        for (const p of line)
        {
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
            {
                const q = { x: p.x + dx, y: p.y + dy };
                const k = key(q.x, q.y);

                if (back.has(k) || (q.x === from.x && q.y === from.y))
                {
                    continue;
                }

                back.set(k, p);

                if (!cell(q.x, q.y))
                {
                    free = q;
                    break;
                }

                next.push(q);
            }

            if (free)
            {
                break;
            }
        }

        line = next;
    }

    // from the free cell back to `at`, each memory one step on
    for (let q = free, p = back.get(key(free.x, free.y)); p; q = p, p = back.get(key(p.x, p.y)))
    {
        const c = cell(p.x, p.y);

        grid.delete(key(p.x, p.y));
        c.x = q.x;
        c.y = q.y;
        grid.set(key(q.x, q.y), c);
    }

    return at;
}

// place text one cell from `from`, toward the neighbours most like it:
// the direction is Σ sim × (n − from). An empty `from` is the place itself.
// it is linked to the memory at `from` and to the alike ones placing read
function place(from, text)
{
    const found = neighbours(from, pieces(text));
    const origin = cell(from.x, from.y);
    let at = { x: from.x, y: from.y };

    if (origin)
    {
        let vx = 0;
        let vy = 0;

        for (const f of found)
        {
            vx += f.sim * (f.cell.x - from.x);
            vy += f.sim * (f.cell.y - from.y);
        }

        const len = Math.hypot(vx, vy);

        if (len === 0)
        {
            // nothing alike around: the nearest free cell
            at = nearestEmpty(from.x, from.y, from);
        }
        else if (PUSH)
        {
            // right next to the start, toward the alike, room made by pushing
            at = makeRoom(from, Math.round(vx / len), Math.round(vy / len));
        }
        else
        {
            at = nearestEmpty(from.x + SPACING * vx / len, from.y + SPACING * vy / len, from);
        }
    }

    const placed = put(at.x, at.y, text);

    if (origin)
    {
        link(origin, placed);
    }

    for (const f of found.slice(0, 3))
    {
        if (f.sim > 0 && f.cell !== origin)
        {
            link(f.cell, placed);
        }
    }

    return placed;
}

// ---- gaps

// the memory on sub-cell (fx, fy), if any
function owner(fx, fy)
{
    return fx % SPLIT === 0 && fy % SPLIT === 0 ? cell(fx / SPLIT, fy / SPLIT) : undefined;
}

// the sub-cells an link passes, without its two ends: sampled along the segment
function passes(a, b)
{
    const cells = new Set();
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) * SPLIT * 4);

    for (let i = 1; i < steps; i++)
    {
        const fx = Math.round((a.x + (b.x - a.x) * i / steps) * SPLIT);
        const fy = Math.round((a.y + (b.y - a.y) * i / steps) * SPLIT);
        const o = owner(fx, fy);

        if (o !== a && o !== b)
        {
            cells.add(key(fx, fy));
        }
    }

    return cells;
}

// for each sub-cell, the links that pass it: "fx,fy" -> [link]
function crossing()
{
    const at = new Map();

    for (const e of links)
    {
        for (const k of passes(e[0], e[1]))
        {
            if (!at.has(k))
            {
                at.set(k, []);
            }

            at.get(k).push(e);
        }
    }

    return at;
}

// for each sub-cell, how many links pass it: "fx,fy" -> count
function congestion()
{
    const heat = new Map();

    for (const [k, list] of crossing())
    {
        heat.set(k, list.length);
    }

    return heat;
}

// two of the links share no end: they cross here, not only leave one memory together
function crosses(list)
{
    for (let i = 0; i < list.length; i++)
    {
        for (let j = i + 1; j < list.length; j++)
        {
            const [a, b] = list[i];
            const [c, d] = list[j];

            if (a !== c && a !== d && b !== c && b !== d)
            {
                return true;
            }
        }
    }

    return false;
}

// the free sub-cells where at least `least` links pass and two of them cross: where a memory
// is missing; with the memories at the ends of those links
function gaps(least = 2)
{
    const found = [];

    for (const [k, list] of crossing())
    {
        const [fx, fy] = k.split(",").map(Number);

        if (list.length >= least && !owner(fx, fy) && crosses(list))
        {
            const around = new Set();

            for (const [a, b] of list)
            {
                around.add(a);
                around.add(b);
            }

            found.push({ fx, fy, x: fx / SPLIT, y: fy / SPLIT, n: list.length, ends: around });
        }
    }

    return found.sort((a, b) => b.n - a.n);
}

// the words at least half of the memories share, the most shared first: the name of what
// is missing between them
function gapName(memories)
{
    const count = new Map();

    for (const c of memories)
    {
        for (const w of c.words)
        {
            count.set(w, (count.get(w) || 0) + 1);
        }
    }

    return [...count].filter(([w, n]) => n >= Math.max(2, memories.size / 2))
        .sort((a, b) => b[1] - a[1]).map(([w]) => w);
}

// the missing memories: each gap with the memories around it and its name
function namedGaps(least = 2)
{
    return gaps(least).map(g =>
    {
        g.name = gapName(g.ends);

        return g;
    });
}

// ---- the spread at the bottom

// the memories on the cells around c
function around(c)
{
    const out = new Set();

    for (let dx = -1; dx <= 1; dx++)
    {
        for (let dy = -1; dy <= 1; dy++)
        {
            const n = cell(c.x + dx, c.y + dy);

            if (n && n !== c)
            {
                out.add(n);
            }
        }
    }

    return out;
}

// search by spreading activation from `from`, not by reading every memory. The start has
// activation 1; a memory passes DECAY × (0.2 + its likeness to the query) of its own to the
// memories around it, so the spread runs toward what is alike. The most active memory is
// read next; after PATIENCE reads with nothing more alike the search stops. Gives the path
// to the best, the best five read, and how many memories were read
function spread(text, from)
{
    const q = pieces(text);
    const active = new Map();
    const parent = new Map();
    const read = new Map();
    let start = cell(from.x, from.y);

    // a free cell: the nearest memory on the lattice
    if (!start)
    {
        let d = Infinity;

        for (const c of grid.values())
        {
            const e = Math.hypot(c.x - from.x, c.y - from.y);

            if (e < d)
            {
                d = e;
                start = c;
            }
        }
    }

    if (!start)
    {
        return { path: [], results: [], read: 0, total: 0 };
    }

    active.set(start, 1);

    let best = null;
    let still = 0;

    while (active.size > 0 && still < PATIENCE)
    {
        let c = null;

        for (const [m, a] of active)
        {
            if (c === null || a > active.get(c))
            {
                c = m;
            }
        }

        const a = active.get(c);
        const sim = similar(q, c.pieces);

        active.delete(c);
        read.set(c, sim);

        if (best === null || sim > read.get(best))
        {
            best = c;
            still = 0;
        }
        else
        {
            still++;
        }

        const pass = a * DECAY * (0.2 + sim);

        for (const n of around(c))
        {
            if (!read.has(n) && pass > (active.get(n) || 0))
            {
                active.set(n, pass);
                parent.set(n, c);
            }
        }
    }

    const path = [];

    for (let c = best; c; c = parent.get(c))
    {
        path.unshift(c);
    }

    const results = [...read].filter(([c, sim]) => sim > 0).sort((a, b) => b[1] - a[1]).slice(0, 5)
        .map(([c, sim]) => ({ cell: c, sim }));

    return { path, results, read: read.size, total: grid.size };
}

// ---- layers

// the same lattice stacked up, y + 1 each time. A block of layer k covers BASE^k cells of the
// lattice on a side and holds the blocks of layer k − 1 under it. It is named by the words its
// memories share, more of them the wider it is, so a wide block does not lose the small themes
// in it
function layers(top = 16)
{
    const out = [];
    let below = [...grid.values()].map(c => ({ cells: [c], under: [], x: c.x, y: c.y, memory: c }));

    out.floor = new Map(below.map(u => [u.memory, u]));

    // up until the top layer has `top` blocks or fewer
    for (let k = 1; below.length > top; k++)
    {
        const size = BASE ** k;
        const blocks = new Map();

        for (const u of below)
        {
            const c = u.cells[0];
            const bx = Math.floor(c.x / size);
            const by = Math.floor(c.y / size);
            const key = bx + "," + by;

            if (!blocks.has(key))
            {
                blocks.set(key, { k, bx, by, cells: [], under: [], side: new Set() });
            }

            const block = blocks.get(key);

            block.cells.push(...u.cells);
            block.under.push(u);
            u.up = block;
        }

        // the blocks of the layer side by side
        for (const block of blocks.values())
        {
            for (let dx = -1; dx <= 1; dx++)
            {
                for (let dy = -1; dy <= 1; dy++)
                {
                    const n = blocks.get((block.bx + dx) + "," + (block.by + dy));

                    if (n && n !== block)
                    {
                        block.side.add(n);
                    }
                }
            }
        }

        for (const block of blocks.values())
        {
            const count = new Map();

            for (const c of block.cells)
            {
                for (const w of c.words)
                {
                    count.set(w, (count.get(w) || 0) + 1);
                }
            }

            // every word two or more of its memories share, the most shared first: the wider the
            // block, the more names. Blocks of the two lowest layers are small, so every word of theirs
            const named = [...count].filter(([w, n]) => n >= (k <= 2 ? 1 : NAME_LEAST)).sort((a, b) => b[1] - a[1]);

            block.name = named.map(([w]) => w);
            block.pieces = pieces(block.name.join(" "));
            block.pieces.words = new Set(block.name);
        }

        below = [...blocks.values()];
        out.push(below);
    }

    return out;
}

// the query: the pieces of all of it, and its words as they are
function query(text)
{
    const q = pieces(text);

    q.plain = [...words(text)];

    return q;
}

// how much of the query a block's name holds, 0 to 1: the share of its words the name has as
// they are, a little more for its pieces. A wide name holds pieces of almost any word, but not
// every word
function holds(q, name)
{
    let n = 0;

    for (const w of q.plain)
    {
        n += name.words.has(w) ? 1 : 0;
    }

    return q.plain.length === 0 ? 0 : n / q.plain.length + 0.01 * covers(q, name);
}

// how much of the query a name holds, 0 to 1: a long name is not worth less for being long
function covers(q, name)
{
    let n = 0;

    for (const g of q)
    {
        if (name.has(g))
        {
            n++;
        }
    }

    return q.size === 0 ? 0 : n / q.size;
}

// from the top layer down: keep the `beam` blocks whose names cover the query most, look at the
// blocks under them, and so on down to layer 1; then spread below from the memory most like
// the query among those of the best block's first blocks. Reads count every name and memory read
function descend(stack, text, beam = 4, trace = [])
{
    const q = query(text);
    let reads = 0;
    let keep = stack.length ? stack[stack.length - 1] : [];

    for (let level = stack.length - 1; level >= 0; level--)
    {
        const scored = keep.map(u => ({ u, s: holds(q, u.pieces) }));

        reads += scored.length;
        scored.sort((a, b) => b.s - a.s);

        const top = scored.slice(0, beam).map(x => x.u);

        trace.push({ k: level + 1, looked: keep, kept: top, down: true });
        keep = level > 0 ? top.flatMap(u => u.under) : top;
    }

    // the start: the memory most like the query in every block kept at the bottom
    let start = null;
    let best = -1;

    for (const c of keep.flatMap(u => u.under).flatMap(u => u.cells))
    {
        const s = similar(q, c.pieces);

        reads++;

        if (s > best)
        {
            best = s;
            start = c;
        }
    }

    const found = start ? spread(text, { x: start.x, y: start.y }) : { results: [], read: 0, path: [] };

    found.read += reads;
    found.trace = trace;

    return found;
}
