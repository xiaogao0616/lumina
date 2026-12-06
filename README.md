<div align="center">

# ⚡ Automata Lab

**Learn automata theory by building the machines yourself.**

Draw DFAs, NFAs, pushdown automata and Turing machines, write context-free grammars, and watch a string walk through each one until it's accepted or rejected. It comes with hands-on lessons for complete beginners, from a first DFA to P vs NP. Everything runs in your browser: no account, no server, and there's a cat.

[![Open Automata Lab](https://img.shields.io/badge/▶_Open_Automata_Lab-xiaogao0616.github.io%2Flumina-ffd23f?style=for-the-badge&labelColor=121212)](https://xiaogao0616.github.io/lumina/)

![Next.js](https://img.shields.io/badge/Next.js_16-000?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React_19-20232a?logo=react&logoColor=61dafb)
![React Flow](https://img.shields.io/badge/React_Flow-ff0072?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178c6?logo=typescript&logoColor=white)
![Tests](https://img.shields.io/badge/tests-172_passing-34d399)
![No backend](https://img.shields.io/badge/backend-none-67e8f9)
![License: MIT](https://img.shields.io/badge/license-MIT-a78bfa)

<img src="docs/screenshot-home.jpg" alt="The Automata Lab home page: the headline One workspace, five rulebooks, an animated automaton reading aab, and a yellow banner linking to ten interactive lessons, from DFAs to P vs NP" width="100%">

</div>

<div align="center">
<img src="docs/demo.gif" alt="A 20-second tour: a DFA runs the string abab, lesson 7's diagonal table gets flipped into the machine D, and the NP reduction lab finds a 3-clique in the graph built from a formula" width="100%">
<br><sub>Twenty seconds of it: run a DFA, flip the diagonal in lesson 7, find a clique in the NP reduction lab.</sub>
</div>

## Where to start

| If you… | Go to |
| --- | --- |
| have never seen an automaton | [**The lessons**](https://xiaogao0616.github.io/lumina/learn/): ten short ones, from your first DFA to NP-completeness |
| want to check a homework machine or grammar | [**A workspace**](https://xiaogao0616.github.io/lumina/dfa/): draw it, run strings, convert it, export it |
| want practice that grades itself | **Practice** in any DFA/NFA toolbar: 12 languages, each answer checked exactly |
| are working on proofs | The [**pumping lemma game**](https://xiaogao0616.github.io/lumina/pumping/) the [**deciders**](https://xiaogao0616.github.io/lumina/deciders/) from Sipser chapter 4, and the [**NP reduction lab**](https://xiaogao0616.github.io/lumina/np-lab/) from chapter 7 |

## 📖 Lessons

[`/learn`](https://xiaogao0616.github.io/lumina/learn/) follows Sipser chapters 1, 2, 4, 5 and 7 and assumes nothing. Each step asks you to *do* something, like press buttons, tap a state, predict an answer, or write a regex or a grammar. **Continue** unlocks only once you've done it.

| # | Lesson | You will… |
| --- | --- | --- |
| 1 | [What is a DFA?](https://xiaogao0616.github.io/lumina/learn/dfa/) | open a two-button lock, look inside it, name the parts, and finish your first machine |
| 2 | [Machines that can guess](https://xiaogao0616.github.io/lumina/learn/nfa/) | watch an NFA split into copies, follow ε-arrows, and meet its subset-construction DFA |
| 3 | [Regular expressions](https://xiaogao0616.github.io/lumina/learn/regex/) | predict what union, concatenation and star match, then write a regex that's checked on every string up to length 7 |
| 4 | [What finite memory can't do](https://xiaogao0616.github.io/lumina/learn/nonregular/) | break a DFA that tries to count aⁿbⁿ and discover the pumping lemma yourself |
| 5 | [Grammars that grow strings](https://xiaogao0616.github.io/lumina/learn/cfg/) | derive strings by tapping rules, then write a grammar for even palindromes |
| 6 | [Questions with guaranteed answers](https://xiaogao0616.github.io/lumina/learn/decidable/) | watch a Turing machine run forever, then play the A<sub>DFA</sub>, E<sub>DFA</sub> and EQ<sub>DFA</sub> deciders by hand |
| 7 | [Questions no machine can answer](https://xiaogao0616.github.io/lumina/learn/undecidable/) | flip the diagonal of a table to build a machine that contradicts itself, and see why A<sub>TM</sub> is undecidable |
| 8 | [Passing the hardness along](https://xiaogao0616.github.io/lumina/learn/reductions/) | turn a halting decider into an A<sub>TM</sub> decider, build A<sub>TM</sub> ≤<sub>m</sub> HALT<sub>TM</sub> cell by cell, and sort questions with Rice’s theorem |
| 9 | [How long it takes](https://xiaogao0616.github.io/lumina/learn/time/) | time a real Turing machine as inputs double, read off big-O, sort running times into polynomial and not, and run Euclid’s algorithm |
| 10 | [Easy to check, hard to find](https://xiaogao0616.github.io/lumina/learn/np/) | check a certificate, turn a formula into a graph and find its clique, and place problems on the map of P, NP, NP-complete and NP-hard |

Your progress is saved in the browser. A lesson you leave halfway reopens on the step you still have to do. A lesson you've finished opens with every step unlocked, so you can jump back to any part of it.

<table>
<tr>
<td width="50%"><img src="docs/screenshot-lesson.jpg" alt="Lesson 2, One letter, two arrows: an NFA for strings ending in ab with two states lit after typing a b"><br><sub>Lesson 2: press <b>a</b> and <b>b</b> and watch the NFA's copies split and die.</sub></td>
<td width="50%"><img src="docs/screenshot-diagonal.jpg" alt="Lesson 7, Flip the diagonal: a table of four machines on four descriptions, with the diagonal highlighted and the row for D filled in with its opposite"><br><sub>Lesson 7: build D by flipping the diagonal, then watch it contradict itself.</sub></td>
</tr>
</table>

## 🧰 Five workspaces, one window

Each kind of machine gets its own workspace. They open as tabs side by side, so a grammar can sit next to the PDA you built from it. Conversions always open a **new tab**, so they never overwrite your work, and every tab saves itself as you go.

| Workspace | What's special there |
| --- | --- |
| [**DFA**](https://xiaogao0616.github.io/lumina/dfa/) | Diagnostics name every missing arrow. **Validate DFA** explains what's wrong in plain words and can fill the gaps with a sink state. Minimize, complement, convert to a regex. |
| [**NFA**](https://xiaogao0616.github.io/lumina/nfa/) | ε-moves and branching. **Run animated** lights the whole set of current states after each character, with a row of the sets underneath, and traces one accepting path at the end. Build one from a regex (Thompson's construction) and convert it to a DFA (subset construction). |
| [**PDA**](https://xiaogao0616.github.io/lumina/pda/) | Rules like `a, X → YZ` on the arrows, and a stack panel that follows the run move by move. |
| [**TM**](https://xiaogao0616.github.io/lumina/tm/) | Single-tape and deterministic, as in Sipser. A tape panel follows the head at a pace you can read, and runs that loop are caught. Examples include `w#w`, `0^(2ⁿ)` and `aⁿbⁿcⁿ`. |
| [**CFG**](https://xiaogao0616.github.io/lumina/cfg/) | Type rules like `S → aSb \| ε` and get a parse tree and leftmost derivation. You can also convert to Chomsky normal form step by step, check for ambiguity, or convert to a PDA. |

**Every workspace can:**

- Add a state by dragging a component onto the canvas or just tapping it. Click one state, then another, to draw an arrow.
- **Run animated** to watch the string walk through the machine, or **Run instantly** for just the verdict.
- Generate accepted strings shortest-first, or fill in a random test string.
- Export JSON, SVG or LaTeX (TikZ), and make a **share link** that packs the whole tab into the URL.
- Undo and redo with `Ctrl+Z` / `Ctrl+Shift+Z`.
- Keep the canvas clear: close the hint at the bottom, fold the minimap into a small button, or tuck the cat away. Each choice is remembered.

The first time you open a DFA, NFA, PDA or TM tab, a three-step tour dims the page and points at the components panel, a transition and the test row in turn. A CFG tab gets a single tip pointing at the rules box. Both can be shown again from the **?** help in the side panel.

<table>
<tr>
<td width="50%"><img src="docs/screenshot-nfa.jpg" alt="An NFA for strings containing aa or bb, with ε-moves into two branches"><br><sub>An NFA with ε-moves into two branches.</sub></td>
<td width="50%"><img src="docs/screenshot-tm.jpg" alt="Sipser's w#w Turing machine mid-run with the tape panel"><br><sub>Sipser's <code>w#w</code> machine, mid-run.</sub></td>
</tr>
<tr>
<td><img src="docs/screenshot-cfg.jpg" alt="The parse tree and leftmost derivation of x+x*x"><br><sub>A grammar's parse tree and leftmost derivation.</sub></td>
<td><img src="docs/screenshot-pda.jpg" alt="The palindrome PDA in the dark theme, mid-run, with the stack panel"><br><sub>A PDA in the dark theme, with its stack.</sub></td>
</tr>
</table>

## 🎓 Practice and proofs

- **Practice**: build a DFA or NFA for one of 12 languages. *Check my answer* decides exactly whether your machine is right, so any correct design passes. If it's wrong, it shows the shortest string it gets wrong. Solved exercises keep their check mark, and **Open** takes you back to the tab where you built one.
- **Compare or combine** two tabs: test whether they're equivalent (with the shortest counterexample), or build their union, intersection or difference.
- **Pumping lemma game**: the computer picks *p* and the split, and you pick *s* and *i*. A table shows whether your *s* beats every split, and the languages you've won on get a badge.
- **Deciders** (Sipser chapter 4): A<sub>DFA</sub>, A<sub>NFA</sub>, A<sub>REX</sub>, E<sub>DFA</sub>, EQ<sub>DFA</sub>, A<sub>CFG</sub> and E<sub>CFG</sub>, each run the way the proof does it, step by step, along with why it always halts. A last panel shows why A<sub>TM</sub> has none.
- **NP reduction lab** (Sipser chapter 7): type a 3-CNF formula and watch it become a CLIQUE graph (Theorem 7.32) or a VERTEX-COVER graph (Theorem 7.44). Pick nodes yourself or let the lab search, and the solution is read back as a satisfying assignment. A satisfying assignment can also be mapped forward into the graph.

<table>
<tr>
<td width="50%"><img src="docs/screenshot-practice.jpg" alt="A practice exercise showing the shortest string the machine gets wrong"><br><sub>Practice names the shortest string you get wrong.</sub></td>
<td width="50%"><img src="docs/screenshot-pumping.jpg" alt="The pumping lemma game splitting aaaabbbb"><br><sub>The pumping lemma as a two-player game.</sub></td>
</tr>
<tr>
<td><img src="docs/screenshot-deciders.jpg" alt="The EQ_DFA decider building the symmetric-difference DFA C and marking its reachable states round by round"><br><sub>EQ<sub>DFA</sub>: build C, then mark its states round by round.</sub></td>
<td><img src="docs/screenshot-np-lab.jpg" alt="The NP reduction lab: a formula with four clauses turned into a CLIQUE graph, with a 4-clique found and highlighted"><br><sub>3SAT → CLIQUE: the lab found a 4-clique and reads the assignment back.</sub></td>
</tr>
</table>

## ✦ Build with AI

The pink **✦ AI** button builds a machine from a description ("strings over {a, b} that end in ab") or from a photo of a hand-drawn diagram. You can choose the machine type or let the model pick. It runs in the background while you keep working.

The result has to pass the same checks as an imported file before it opens in a new tab, and it can have at most 30 states, so a Turing machine can't sprawl. Busy servers are retried, and broken answers are repaired or sent back to the model once. If something still fails, the error says what to do: check the key, wait out the quota, or rephrase.

It uses **your own API key**, called straight from the browser: Google Gemini (free key from [AI Studio](https://aistudio.google.com/apikey)), Anthropic, or any OpenAI-compatible endpoint. The key stays in this browser and goes only to the address you set.

## 📱 On a phone, too

On a narrow screen the canvas takes the full width and the page scrolls, with the panels underneath. The components panel tucks into a side rail. Since phones can't drag, tapping a component drops a new state into an empty spot. The lessons work on a phone as well.

<div align="center">
<img src="docs/screenshot-phone.jpg" alt="Automata Lab on a phone: the NFA workspace with the canvas at full width, and lesson 2 with the a and b buttons" width="560">
</div>

## 🌗 The look

It's neo-brutalist on purpose: thick ink outlines, hard shadows, a grid-paper canvas, with Bricolage Grotesque, Space Grotesk and JetBrains Mono for type. It opens in the light theme; switch to dark and that choice is remembered, with no flash on load.

A cat sits at the corner of the canvas. It follows your pointer, cheers when a string is accepted, sulks when one is rejected, and falls asleep if you leave it alone. Its × button tucks it into a paw if you'd rather work without it.

## 🚀 Run it yourself

```bash
git clone https://github.com/xiaogao0616/lumina.git
cd lumina
npm install
npm run dev          # http://localhost:3000
```

```bash
npm test             # 172 tests with node --test
npm run typecheck    # route types + tsc --noEmit
npm run build        # static export into out/
```

Every push to `main` is built and published to GitHub Pages by [`deploy.yml`](.github/workflows/deploy.yml). The site lives under `/lumina`, so the workflow builds with `NEXT_PUBLIC_BASE_PATH=/lumina`. Locally the variable is empty and the app runs at `/`.

The published site counts page views with [GoatCounter](https://www.goatcounter.com/): no cookies and no personal data, only the page path. Local runs and Vercel previews aren't counted. To turn it off, empty `GOATCOUNTER_CODE` in [`components/analytics.tsx`](components/analytics.tsx).

<details>
<summary><b>Three short walkthroughs</b></summary>

**Regex → NFA → minimal DFA**
1. Open **NFA**, then **NFA tools → Regex → NFA…**, type `a(b|c)*d` and press **Generate**.
2. Run `abcbd` animated and watch the set of current states move through it to the accept state.
3. **NFA tools → Convert to DFA** opens the deterministic version in a new tab. **DFA tools → Minimize** shrinks it.

**Watch a PDA use its stack**
1. Open **PDA**. It starts with a machine for palindromes over `{a, b}`.
2. Run `abbba` animated. `$` goes on first, the first half is pushed, the machine guesses the middle, and then the stack is popped one symbol per character.
3. Try `abab`: no guess of the middle works, so it's rejected.

**From a grammar to a PDA**
1. Open **CFG**, then **CFG tools → Example: Arithmetic expressions**.
2. Run `x+x*x` and watch the parse tree grow alongside the leftmost derivation.
3. **CFG tools → Convert to PDA** opens the equivalent PDA. Run the same string there.

</details>

<details>
<summary><b>Notation</b> (Sipser's conventions)</summary>

**DFA.** Exactly one arrow for every state and letter, and no ε. Validate and tests wait until the machine is complete. **Complete with sink** adds the missing arrows for you.

**PDA rules** are `a, X → YZ`: read `a`, pop `X`, push `YZ`.
- Any part can be ε.
- The first pushed character ends up on top.
- The stack starts empty, so most machines begin with `ε, ε → $`.
- A string is accepted when all of it is read and some run is in an accepting state. The stack doesn't need to be empty.
- Runs are searched breadth-first with a cap on stack depth. If a run hits the cap, the result says so.

**TM rules** are `0 → x, R`: read, write, move. `_` is the blank ⊔.
- The tape is infinite to the right, and moving left from the first cell stays put.
- Entering an accepting state accepts. A missing rule rejects.
- A repeated configuration is reported as looping forever. A run with no verdict after 20,000 moves stops there.

**Grammars** use one or more rules per line, like `S → aSb | ε`.
- `->` and `::=` also work for the arrow.
- Nonterminals are single uppercase letters. Every other character is a terminal, and spaces are ignored.
- `ε` or an empty alternative is the empty string.
- The first rule's left side is the start symbol.
- Lines starting with `#` or `//` are comments.

</details>

<details>
<summary><b>Under the hood</b></summary>

All the theory is plain, tested TypeScript in [`lib/`](lib/), kept apart from the UI. The lessons reuse it through `components/lesson-kit.tsx`.

| Module | What it does |
| --- | --- |
| `automata-simulator.ts` | Accept or reject, following ε-closures |
| `automata-dfa.ts` | DFA rules: conflicts, missing arrows, completing with a sink |
| `nfa-to-dfa.ts` / `dfa-minimize.ts` | Subset construction, and minimization of reachable states |
| `regex-to-nfa.ts` | Thompson construction for `\| * + ? ( )` and `\` escapes |
| `regular-ops.ts` | Equivalence with shortest counterexamples, product constructions, complement, state elimination to regex |
| `pda.ts` / `turing.ts` | Bounded runs with the stack or tape at every move, examples, branching and loop detection |
| `cfg.ts` / `cfg-transform.ts` | Grammar parsing and checks, Earley parsing with a parse tree, CFG → PDA, Chomsky normal form, ambiguity search |
| `deciders.ts` / `decider-examples.ts` | The chapter 4 deciders with a trace of every stage |
| `complexity.ts` | The O(n²) zig-zag Turing machine for 0<sup>k</sup>1<sup>k</sup> and the Euclidean algorithm, for lesson 9 |
| `np.ts` | 3-CNF parsing, brute-force SAT, and the 3SAT → CLIQUE and 3SAT → VERTEX-COVER reductions with solutions mapped both ways |
| `exercises.ts` / `pumping.ts` | The practice checker, and the pumping lemma game's languages and splits |
| `accepted-strings.ts` / `path-animation.ts` | Accepted strings in shortlex order, and the walks behind the animation |
| `ai-automaton.ts` | Prompts for the AI builder, plus repair and validation of what comes back |
| `edge-geometry.ts` / `graph-svg.ts` / `graph-tikz.ts` | Edge routing, SVG export and TikZ/LaTeX export |
| `editor-storage.ts` / `share-link.ts` / `lessons.ts` | Validated local saves, share links, and lesson progress |

```mermaid
flowchart LR
    R["Regex"] -- Thompson --> N["NFA"]
    N -- subset construction --> D["DFA"]
    D -- complete with sink --> C["Complete DFA"]
    C -- minimize --> M["Minimal DFA"]
    D & N -- state elimination --> R
    G["CFG"] -- standard construction --> P["PDA"]
    AI["✦ AI: text or photo"] -. new tab .-> N & D & P & G
```

</details>

## License

[MIT](LICENSE). Use it, fork it, or share it with your class.

---

<div align="center">
<sub>Built with Next.js and React Flow · Your work never leaves your browser unless you ask the AI</sub>
</div>
