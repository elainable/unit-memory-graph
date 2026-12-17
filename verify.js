// One click to test the theory against what it claims, on topics with hidden themes:
//   1. placing at recall, toward the alike neighbours, puts alike memories next to each other
//   2. an empty cell many edges pass lies between memories of one theme: a missing memory,
//      and the words those memories share name it
// Each claim is measured against placements that drop the rule, over many recall orders.

// the projects of elainable, each a hidden theme; a project's name is never one of its own
// topics, so each project is a memory that is missing. The bridges join two projects
const THEMES = {
    "elc": [
        "self-hosted compiler to C99", "compiler bootstrap fixed point", "generics and static traits",
        "defer and do blocks with yield", "compiler reads C headers", "import namespaces for C headers",
        "Maybe and Result prelude", "bind Maybe with left arrow", "language server completion",
        "language server go to definition", "installed modules found like headers", "generic calls need turbofish",
    ],
    "octagon-ml": [
        "training recipe trained like a fighter", "gym trains the optimizer recipe", "learned optimizer ladder",
        "tuned Adam baseline", "random search baseline recipe", "unseen tasks score",
        "back spin fighter recipe", "shapeshifter fighter recipe", "brawler fighter recipe",
        "legends fight recording", "bold gym recipe",
    ],
    "middle-hangul-tts": [
        "Middle Korean text to speech", "jamo decomposition of old hangul", "old hangul parser",
        "pronunciation rules for old hangul", "tone marks as pitch", "translate old hangul to modern",
        "speech synthesis with VITS", "speech page built to wasm", "configurable pronunciation rules",
        "jamo parser translate speak pipeline",
    ],
    "linux-custom-bms": [
        "seven key rhythm game", "rhythm game renderer on raylib", "rhythm game audio on PipeWire",
        "evdev key input helper", "low latency key input", "note judgement timing",
        "DJ controller pads as keys", "chart parser for BMS files", "keysound playback timing",
    ],
    "mrow": [
        "parser combinator library for Luau", "LPeg style parsing machine", "parser input cursor",
        "sequence and choice combinators", "Luau type annotations for combinators", "rewrite toward a parsing machine",
    ],
    "ashwm": [
        "X11 window manager engine", "default config as a main program", "user config compiled and run",
        "SubstructureRedirect on the root window", "MapRequest event loop", "nested Xephyr window testing",
        "key grabs spawn a terminal", "tiling layout as a pure function", "link joins config and engine",
    ],
    "unit-memory-graph": [
        "one memory per lattice cell", "memory placed at recall time", "link congestion on fine cells",
        "gaps name a missing memory", "search walks the lattice", "neighbour similarity of memories",
        "shared words baseline for gaps", "paper style lattice demo",
    ],
};

const BRIDGES = [
    ["fighter recipes written in elc", ["octagon-ml", "elc"]],
    ["old hangul rules written in elc", ["middle-hangul-tts", "elc"]],
    ["window manager engine imported in elc", ["ashwm", "elc"]],
    ["language server for window manager config", ["elc", "ashwm"]],
    ["parser combinators and the compiler parser", ["mrow", "elc"]],
    ["memory lattice for a window manager", ["unit-memory-graph", "ashwm"]],
    ["rhythm game input like window manager key grabs", ["linux-custom-bms", "ashwm"]],
];

const RUNS = 60;

// a small seeded random, so a run can be told again
function random(seed)
{
    return () =>
    {
        seed |= 0;
        seed = seed + 0x6d2b79f5 | 0;

        let t = Math.imul(seed ^ seed >>> 15, 1 | seed);

        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;

        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}

function shuffle(list, rand)
{
    const out = list.slice();

    for (let i = out.length - 1; i > 0; i--)
    {
        const j = Math.floor(rand() * (i + 1));

        [out[i], out[j]] = [out[j], out[i]];
    }

    return out;
}

function topics()
{
    const out = [];

    for (const [theme, list] of Object.entries(THEMES))
    {
        for (const topic of list)
        {
            out.push({ topic, themes: [theme] });
        }
    }

    for (const [topic, themes] of BRIDGES)
    {
        out.push({ topic, themes });
    }

    return out;
}

function reset()
{
    grid.clear();
    edges.length = 0;
}

// a recall of a topic starts at the memory most like it; the first one at (0, 0)
function start(topic)
{
    const w = grams(topic);
    let best = null;
    let bestSim = -1;

    for (const c of grid.values())
    {
        const s = similar(w, c.grams);

        if (s > bestSim)
        {
            best = c;
            bestSim = s;
        }
    }

    return best ? { x: best.x, y: best.y } : { x: 0, y: 0 };
}

// the same recall and links, but the cell is a free one next to the start in any direction:
// what is left when the "toward the alike" rule is dropped
function placeAnywhere(from, topic, rand)
{
    const angle = rand() * Math.PI * 2;
    const at = cell(from.x, from.y)
        ? nearestEmpty(from.x + SPACING * Math.cos(angle), from.y + SPACING * Math.sin(angle), from) : from;

    return placeAt(from, at, topic);
}

// the same links again, the cell anywhere in a square big enough for all
function placeRandom(from, topic, rand, side)
{
    let at;

    do
    {
        at = { x: Math.floor(rand() * side) - (side >> 1), y: Math.floor(rand() * side) - (side >> 1) };
    } while (cell(at.x, at.y));

    return placeAt(from, at, topic);
}

// put topic at `at`, linked as place() links: to the start and to the alike ones near it
function placeAt(from, at, topic)
{
    const found = recall(from, grams(topic));
    const origin = cell(from.x, from.y);
    const placed = put(at.x, at.y, topic);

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

function build(order, how, rand)
{
    const side = (Math.ceil(Math.sqrt(order.length)) + 2) * SPACING;
    const theme = new Map();

    reset();

    for (const t of order)
    {
        const from = start(t.topic);
        const c = how === "rule" ? place(from, t.topic)
            : how === "anywhere" ? placeAnywhere(from, t.topic, rand)
            : placeRandom(from, t.topic, rand, side);

        theme.set(c, t.themes);
    }

    return theme;
}

// claim 1: how alike the memories in touching cells are, on average
function neighbourSimilarity()
{
    let sum = 0;
    let pairs = 0;

    for (const c of grid.values())
    {
        for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]])
        {
            const n = cell(c.x + dx, c.y + dy);

            if (n)
            {
                sum += similar(c.grams, n.grams);
                pairs++;
            }
        }
    }

    return pairs === 0 ? 0 : sum / pairs;
}

// claim 2: for each gap, the memories at the ends of the edges through it: the share of the
// most common theme among them, and whether the word most of them share is one of that theme
function gapReport(theme)
{
    const found = missing();
    let purity = 0;
    let named = 0;

    for (const g of found)
    {
        const count = new Map();

        for (const c of g.ends)
        {
            for (const t of theme.get(c))
            {
                count.set(t, (count.get(t) || 0) + 1);
            }
        }

        let top = null;

        for (const [t, n] of count)
        {
            if (top === null || n > count.get(top))
            {
                top = t;
            }
        }

        purity += count.get(top) / g.ends.size;

        // a word at least two of the theme's topics carry
        const themeWords = new Map();

        for (const topic of THEMES[top])
        {
            for (const w of words(topic))
            {
                themeWords.set(w, (themeWords.get(w) || 0) + 1);
            }
        }

        if (g.name.length > 0 && (themeWords.get(g.name[0]) || 0) >= 2)
        {
            named++;
        }
    }

    return {
        gaps: found,
        purity: found.length === 0 ? 0 : purity / found.length,
        named: found.length === 0 ? 0 : named / found.length,
    };
}

function mean(list)
{
    return list.reduce((a, b) => a + b, 0) / list.length;
}

// every placement on the same RUNS recall orders; the rule's last run is left on the grid
function verify()
{
    const all = topics();
    const result = {};

    for (const how of ["random", "anywhere", "rule"])
    {
        const sims = [];
        const purities = [];
        const names = [];
        const counts = [];

        for (let run = 0; run < RUNS; run++)
        {
            const rand = random(run + 1);
            const theme = build(shuffle(all, rand), how, rand);
            const gap = gapReport(theme);

            sims.push(neighbourSimilarity());
            counts.push(gap.gaps.length);

            if (gap.gaps.length > 0)
            {
                purities.push(gap.purity);
                names.push(gap.named);
            }
        }

        result[how] = {
            similarity: mean(sims),
            gaps: mean(counts),
            purity: purities.length ? mean(purities) : 0,
            named: names.length ? mean(names) : 0,
        };
    }

    return result;
}

// ---- experiment 2: does the lattice add anything over simpler ways to find what is missing?
// The theme names never appear in the topics, and some words cross themes on purpose.

const THEMES2 = {
    "compiler": [
        "syntax tree nodes", "lexer reads tokens", "tokens into syntax", "type rules for generics",
        "generics instantiation", "register allocation", "emit machine registers", "bootstrap fixed point",
    ],
    "window manager": [
        "X11 event loop", "event mask on root", "tiling layout of windows", "windows focus border",
        "border width pixels", "key grab on root", "nested X server", "X server reparenting",
    ],
    "speech": [
        "vocoder waveform", "waveform sample rate", "tone contour rules", "pronunciation rules table",
        "phoneme alignment", "phoneme duration model", "pitch contour", "duration and pitch",
    ],
    "memory": [
        "lattice cells", "cells placed at recall", "recall from neighbours", "neighbours similarity",
        "edge congestion", "congestion map layout", "graph of links", "links crossing cells",
    ],
};

function topics2()
{
    const out = [];

    for (const [theme, list] of Object.entries(THEMES2))
    {
        for (const topic of list)
        {
            out.push({ topic, themes: [theme] });
        }
    }

    return out;
}

// sessions: a theme at a time, two to four of its topics in a row, as one thinks of a thing
function sessions(all, rand)
{
    const left = new Map();

    for (const t of shuffle(all, rand))
    {
        const theme = t.themes[0];

        left.set(theme, (left.get(theme) || []).concat([t]));
    }

    const order = [];

    while (left.size > 0)
    {
        const themes = [...left.keys()];
        const theme = themes[Math.floor(rand() * themes.length)];
        const list = left.get(theme);
        const n = 2 + Math.floor(rand() * 3);

        for (const t of list.splice(0, n))
        {
            order.push({ ...t, session: true });
        }

        order[order.length - Math.min(n, order.length)].session = false;

        if (list.length === 0)
        {
            left.delete(theme);
        }
    }

    return order;
}

// place an order by the rule; inside a session a recall goes on from the memory just placed
function build2(order)
{
    const theme = new Map();
    let last = null;

    reset();

    for (const t of order)
    {
        const from = t.session && last ? { x: last.x, y: last.y } : start(t.topic);

        last = place(from, t.topic);
        theme.set(last, t.themes);
    }

    return theme;
}

// what each method says is missing: { members: Set of memories, name: [words] }
function proposeLattice()
{
    return missing().map(g => ({ members: g.ends, name: g.name }));
}

// no lattice: every word two or more memories share is a missing memory named by it
function proposeWords()
{
    const by = new Map();

    for (const c of grid.values())
    {
        for (const w of c.words)
        {
            by.set(w, (by.get(w) || new Set()).add(c));
        }
    }

    return [...by].filter(([w, m]) => m.size >= 2).map(([w, m]) => ({ members: m, name: [w] }));
}

// no lattice, the same links: a memory linked to three or more, with them
function proposeGraph()
{
    const near = new Map();

    for (const [a, b] of edges)
    {
        near.set(a, (near.get(a) || new Set([a])).add(b));
        near.set(b, (near.get(b) || new Set([b])).add(a));
    }

    return [...near.values()].filter(m => m.size >= 4).map(m => ({ members: m, name: gapName(m) }));
}

// a proposal is good when three quarters of its memories are of one theme and its first
// word is that theme's: in two or more of its topics and in more of them than of any other
function judge(proposals, theme, themes)
{
    const count = (t, w) => themes[t].filter(topic => words(topic).has(w)).length;
    let good = 0;
    const found = new Set();

    for (const p of proposals)
    {
        const share = new Map();

        for (const c of p.members)
        {
            for (const t of theme.get(c))
            {
                share.set(t, (share.get(t) || 0) + 1);
            }
        }

        let top = null;

        for (const [t, n] of share)
        {
            if (top === null || n > share.get(top))
            {
                top = t;
            }
        }

        const pure = share.get(top) / p.members.size >= 0.75;
        const w = p.name[0];
        const named = w !== undefined && count(top, w) >= 2
            && Object.keys(themes).every(t => t === top || count(t, w) < count(top, w));

        if (pure && named)
        {
            good++;
            found.add(top);
        }
    }

    return {
        proposals: proposals.length,
        precision: proposals.length === 0 ? 0 : good / proposals.length,
        themes: found.size,
    };
}

function verify2()
{
    const all = topics2();
    const result = {};

    for (const mode of ["random", "sessions"])
    {
        const sums = { lattice: [], words: [], graph: [] };

        for (let run = 0; run < RUNS; run++)
        {
            const rand = random(1000 + run);
            const order = mode === "random" ? shuffle(all, rand) : sessions(all, rand);
            const theme = build2(order);

            sums.lattice.push(judge(proposeLattice(), theme, THEMES2));
            sums.words.push(judge(proposeWords(), theme, THEMES2));
            sums.graph.push(judge(proposeGraph(), theme, THEMES2));
        }

        result[mode] = {};

        for (const [how, list] of Object.entries(sums))
        {
            result[mode][how] = {
                proposals: mean(list.map(r => r.proposals)),
                precision: mean(list.map(r => r.precision)),
                themes: mean(list.map(r => r.themes)),
            };
        }
    }

    return result;
}

// ---- many made-up memories, for experiment 3

// made-up words, so no two themes share one by chance
// made-up words of five to seven letters, so words of different themes share few pieces by
// chance; words of a few syllables share so many that the most alike memory is often of
// another theme
function wordsOf(rand, n)
{
    const letters = "abcdefghijklmnopqrstuvwxyz";
    const out = new Set();

    while (out.size < n)
    {
        const len = 5 + Math.floor(rand() * 3);
        let w = "";

        for (let i = 0; i < len; i++)
        {
            w += letters[Math.floor(rand() * letters.length)];
        }

        out.add(w);
    }

    return [...out];
}

// themes × per memories of three theme words and one word every theme uses
function bigTopics(themes, per, rand)
{
    const all = wordsOf(rand, themes * 8 + 20);
    const common = all.slice(themes * 8);
    const out = [];

    for (let t = 0; t < themes; t++)
    {
        const own = all.slice(t * 8, t * 8 + 8);

        for (let i = 0; i < per; i++)
        {
            const w = shuffle(own, rand).slice(0, 3);

            w.push(common[Math.floor(rand() * common.length)]);
            out.push({ topic: w.join(" "), themes: [String(t)], words: w });
        }
    }

    return out;
}

// ---- experiment 3: layers against grep. themes × 25 made-up memories placed in sessions;
// questions come in sessions too, each search starting where the last one ended
function verify3(themes, questions = 240)
{
    const rand = random(4242 + themes);
    const all = bigTopics(themes, 25, rand);

    PUSH = true;
    UNIT = 1;
    SPACING = 1;
    REACH = 2;
    PATIENCE = 60;
    build2(sessions(all, rand));

    const cells = [...grid.values()];
    const themeOfTopic = new Map(all.map(x => [x.topic, x.themes[0]]));
    const byTheme = new Map();

    for (const c of cells)
    {
        const t = themeOfTopic.get(c.topic);

        byTheme.set(t, (byTheme.get(t) || []).concat([c]));
    }

    const was = BASE;

    BASE = 2;

    const stack = layers();
    const beam = beamFor(cells.length);
    const result = {};

    for (const how of ["grep", "top"])
    {
        const r2 = random(77);
        const keys = [...byTheme.keys()];
        const tally = { right: 0, reads: 0 };
        let n = 0;

        while (n < questions)
        {
            const t = keys[Math.floor(r2() * keys.length)];
            const k = 3 + Math.floor(r2() * 4);

            for (let i = 0; i < k && n < questions; i++, n++)
            {
                const list = byTheme.get(t);
                const target = list[Math.floor(r2() * list.length)];
                const query = shuffle(target.topic.split(" "), r2).slice(0, 2).join(" ");
                const q = grams(query);
                const want = similar(q, target.grams);
                let found;

                if (how === "grep")
                {
                    let top = null;

                    for (const c of cells)
                    {
                        const s = similar(q, c.grams);

                        if (!top || s > top.sim)
                        {
                            top = { cell: c, sim: s };
                        }
                    }

                    found = { results: [top], read: cells.length };
                }
                else
                {
                    found = descend(stack, query, beam);
                }

                const right = found.results.length > 0 && found.results[0].sim >= want;

                tally.right += right;
                tally.reads += found.read;
            }
        }

        result[how] = {
            right: tally.right / questions,
            reads: tally.reads / questions,
        };
    }

    BASE = was;
    result.memories = cells.length;
    result.beam = beam;

    return result;
}
