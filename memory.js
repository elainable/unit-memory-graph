// Searching a folder of memory files with the unit memory graph.
//
//   node memory.js <folder> "<query>"     the five memories most like the query
//   node memory.js <folder> --gaps        the memories that look missing: gaps and what is around them
//
// A memory file is markdown with front matter (name, description); its description and every
// sentence of its body are one memory each. They are placed in the order of the first date in
// their file, one file at a time, so the lattice is the same every time for the same files.

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const here = __dirname;
const ctx = vm.createContext({ console, Math, Map, Set, Object, String, JSON });

vm.runInContext(fs.readFileSync(path.join(here, "umg.js"), "utf8"), ctx);
vm.runInContext(fs.readFileSync(path.join(here, "verify.js"), "utf8"), ctx);

function memories(folder)
{
    const out = [];

    for (const file of fs.readdirSync(folder).sort())
    {
        if (!file.endsWith(".md") || file === "MEMORY.md")
        {
            continue;
        }

        const text = fs.readFileSync(path.join(folder, file), "utf8");
        const parts = text.split(/^---$/m);

        if (parts.length < 3)
        {
            continue;
        }

        const head = parts[1];
        const name = (head.match(/^name: *(.*)$/m) || [null, file.replace(/\.md$/, "")])[1].trim();
        const said = (head.match(/^description: *(.*)$/m) || [null, ""])[1].trim().replace(/^"|"$/g, "");
        const date = (text.match(/20\d\d-\d\d-\d\d/) || ["9999"])[0];
        const lines = [said];

        for (const line of parts.slice(2).join("---").split("\n"))
        {
            const clean = line.replace(/^\s*[-*]\s*/, "").replace(/\*\*|\[\[|\]\]|`/g, "").trim();

            for (const sentence of clean.split(/(?<=[.;:])\s+(?=[A-Z"'(\p{Script=Hangul}])/u))
            {
                if (sentence.split(/\s+/).length >= 4)
                {
                    lines.push(sentence);
                }
            }
        }

        for (const text of lines.filter(l => l.length > 0))
        {
            out.push({ file: name, text, date });
        }
    }

    return out.sort((a, b) => a.date.localeCompare(b.date) || a.file.localeCompare(b.file));
}

function main()
{
    const [folder, ...rest] = process.argv.slice(2);

    if (!folder || rest.length === 0)
    {
        console.error('usage: node memory.js <folder> "<query>" | --gaps');
        process.exit(2);
    }

    ctx.list = memories(folder);
    ctx.ask = rest.join(" ");

    vm.runInContext(`
        PUSH = true;
        PUSH_WAY = "path";
        reset();

        const fileOf = new Map();
        let last = null;
        let lastFile = null;

        // one file at a time: its memories are placed on from each other
        for (const f of list)
        {
            const from = last && f.file === lastFile ? { x: last.x, y: last.y } : start(f.text);

            last = place(from, f.text);
            fileOf.set(last, f.file);
            lastFile = f.file;
        }

        if (ask === "--gaps")
        {
            SPLIT = 3;

            // a word in many memories, or a number, names nothing
            const many = new Map();

            for (const c of grid.values())
            {
                for (const w of c.words)
                {
                    many.set(w, (many.get(w) || 0) + 1);
                }
            }

            const names = w => !/^[0-9]+$/.test(w) && many.get(w) <= grid.size / 30;
            const seen = new Set();

            for (const g of namedGaps(3))
            {
                const files = [...new Set([...g.ends].map(c => fileOf.get(c)))].sort();
                const sign = files.join(" ");

                g.name = g.name.filter(names);

                if (g.name.length === 0 || seen.has(sign))
                {
                    continue;
                }

                seen.add(sign);
                console.log(g.n + " links | " + g.name.slice(0, 5).join(" ") + " | " + files.join(", "));

                if (seen.size >= 12)
                {
                    break;
                }
            }
        }
        else
        {
            const stack = layers();
            const found = descend(stack, ask, beamFor(grid.size));

            console.log("read " + found.read + " names and memories, of " + grid.size + " memories");

            for (const f of found.results)
            {
                console.log(f.sim.toFixed(2) + " " + fileOf.get(f.cell) + " | " + f.cell.text);
            }
        }
    `, ctx);
}

main();
