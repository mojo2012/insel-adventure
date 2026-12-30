/**
 * Insel Adventure - runs our GLSL as nodes of Three.js, for WebGPU.
 *
 * All shaders of the game are written once, in GLSL. WebGL compiles that text
 * itself; for WebGPU this module reads it and builds the same calculation out
 * of TSL nodes, from which Three.js writes WGSL. It knows the part of GLSL the
 * game uses: functions (written into the place of their call), if, for,
 * textures, uniforms, attributes, varyings and the preprocessor. It does not
 * know structs, while, or a return inside a loop, and says so.
 *
 * parse() needs nothing but text. Program needs Three.js's WebGPU build.
 */
(function (global) {
    "use strict";
    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    /* ---------- Text to tree ---------- */
    const TYPE = /^(void|float|int|uint|bool|[iub]?vec[234]|mat[234]|sampler2D|sampler2DShadow|samplerCube)$/;
    const QUALIFIER = /^(uniform|attribute|varying|const|flat|in|out|inout|highp|mediump|lowp)$/;
    const TOKEN = /\s*(\d+\.\d*(?:[eE][-+]?\d+)?|\.\d+(?:[eE][-+]?\d+)?|\d+[eE][-+]?\d+|\d+u?|[A-Za-z_]\w*|\+\+|--|[-+*/]=|[<>=!]=|&&|\|\||\^\^|[-+*/%<>=!?:;,.(){}[\]&|])/y;

    function expand(line, macros, busy) {
        return line.replace(/[A-Za-z_]\w*/g, function (word, at) {
            if (/[\w.]/.test(line[at - 1] || " ") || !Object.prototype.hasOwnProperty.call(macros, word) || (busy && busy[word])) {
                return word;
            }
            const inside = Object.assign({}, busy); inside[word] = true;
            return expand(String(macros[word]), macros, inside);
        });
    }
    function holds(condition, macros) {
        let text = condition.replace(/defined\s*(?:\(\s*(\w+)\s*\)|(\w+))/g, function (_, a, b) {
            return Object.prototype.hasOwnProperty.call(macros, a || b) ? "1" : "0";
        });
        text = expand(text, macros).replace(/[A-Za-z_]\w*/g, "0");
        return !!worth(parse("void main() { return " + (text.trim() || "0") + "; }", {}).functions.main[0].body.list[0].value);
    }
    /** Value of an expression made of numbers, for #if. */
    function worth(e) {
        if (e.k === "number") {
            return e.value;
        }
        if (e.k === "unary") {
            return e.op === "!" ? Number(!worth(e.a)) : -worth(e.a);
        }
        if (e.k !== "binary") {
            throw new Error("#if with " + e.k);
        }
        const a = worth(e.a), b = worth(e.b);
        return Number({ "||": a || b, "&&": a && b, "==": a === b, "!=": a !== b, "<": a < b, ">": a > b, "<=": a <= b, ">=": a >= b, "+": a + b, "-": a - b, "*": a * b, "/": a / b }[e.op]);
    }
    /** Leaves out comments and what #if rules out, and writes macros out. */
    function preprocess(source, defines) {
        const macros = Object.assign({}, defines), stack = [], out = [];
        source.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, "").split("\n").forEach(function (line) {
            const on = stack.every(function (s) {
                    return s.on;
                }), m = /^\s*#\s*(\w+)\s*(.*)$/.exec(line);
            if (!m) {
                if (on) {
                    out.push(expand(line, macros));
                } return;
            }
            const word = m[1], rest = m[2].trim(), top = stack[stack.length - 1], has = Object.prototype.hasOwnProperty.call(macros, rest);
            if (word === "ifdef") {
                stack.push({ on: has, done: has });
            } else if (word === "ifndef") {
                stack.push({ on: !has, done: !has });
            } else if (word === "if") {
                const yes = on && holds(rest, macros); stack.push({ on: yes, done: yes });
            } else if (word === "elif") {
                top.on = !top.done && holds(rest, macros); top.done = top.done || top.on;
            } else if (word === "else") {
                top.on = !top.done; top.done = true;
            } else if (word === "endif") {
                stack.pop();
            } else if (word === "define" && on) {
                const /** @type {any} */ d = /^(\w+)\s*(.*)$/.exec(rest); macros[d[1]] = d[2];
            } else if (word === "undef" && on) {
                delete macros[rest];
            } else if (word === "include") {
                throw new Error("unknown " + line.trim());
            }
        });
        return out.join("\n");
    }
    function tokens(text) {
        const list = [], end = text.trimEnd().length;
        let m;
        TOKEN.lastIndex = 0;
        while (TOKEN.lastIndex < end) {
            const at = TOKEN.lastIndex;
            if (!(m = TOKEN.exec(text))) {
                throw new Error("GLSL not understood: " + text.slice(at, at + 60));
            }
            list.push(m[1]);
        }
        return list;
    }

    const BINARY = [["||"], ["^^"], ["&&"], ["|"], ["&"], ["==", "!="], ["<", ">", "<=", ">="], ["+", "-"], ["*", "/", "%"]];
    /** Returns { globals: [declarations], functions: { name: [{ type, params, body }] } }. */
    function parse(source, defines) {
        const t = tokens(preprocess(source, defines));
        let i = 0;
        const globals = [], functions = {};
        function is(x) {
            return t[i] === x;
        }
        function take(x) {
            if (t[i] !== x) {
                throw new Error("GLSL: expected " + x + " at " + t.slice(Math.max(0, i - 8), i + 8).join(" "));
            } i++;
        }
        function may(x) {
            if (t[i] === x) {
                i++; return true;
            } return false;
        }

        function primary() {
            const w = t[i++];
            let e;
            if (w === "(") {
                e = expression(); take(")");
            } else if (/^[\d.]/.test(w)) {
                e = { k: "number", value: parseFloat(w), int: /^\d+u?$/.test(w) };
            } else if (w === "true" || w === "false") {
                e = { k: "bool", value: w === "true" };
            } else if (/^[A-Za-z_]/.test(w)) {
                if (may("(")) {
                    e = { k: "call", name: w, args: /** @type {any[]} */ ([]) };
                    if (!may(")")) {
                        do {
                            e.args.push(assignment());
                        } while (may(",")); take(")");
                    }
                } else {
                    e = { k: "name", name: w };
                }
            } else {
                throw new Error("GLSL: unexpected " + w + " at " + t.slice(Math.max(0, i - 8), i + 8).join(" "));
            }
            for (;;) {
                if (may(".")) {
                    e = { k: "field", of: e, name: t[i++] };
                } else if (may("[")) {
                    e = { k: "index", of: e, at: expression() }; take("]");
                } else if (is("++") || is("--")) {
                    e = { k: "assign", op: t[i++][0] + "=", to: e, value: { k: "number", value: 1, int: true } };
                } else {
                    return e;
                }
            }
        }
        function unary() {
            if (is("-") || is("!") || is("+")) {
                const op = t[i++], a = unary(); return op === "+" ? a : { k: "unary", op: op, a: a };
            }
            if (is("++") || is("--")) {
                const step = t[i++][0]; return { k: "assign", op: step + "=", to: unary(), value: { k: "number", value: 1, int: true } };
            }
            return primary();
        }
        function binary(level) {
            if (level === BINARY.length) {
                return unary();
            }
            let a = binary(level + 1);
            while (BINARY[level].indexOf(t[i]) >= 0) {
                const op = t[i++]; a = { k: "binary", op: op, a: a, b: binary(level + 1) };
            }
            return a;
        }
        function assignment() {
            const a = binary(0);
            if (may("?")) {
                const yes = assignment(); take(":"); return { k: "choice", test: a, yes: yes, no: assignment() };
            }
            if (/^[-+*/]?=$/.test(t[i] || "")) {
                const op = t[i++]; return { k: "assign", op: op, to: a, value: assignment() };
            }
            return a;
        }
        function expression() {
            return assignment();
        }

        function qualifiers() {
            const q = {}; while (QUALIFIER.test(t[i])) {
                q[t[i++]] = true;
            } return q;
        }
        /** Everything after the type of a declaration. */
        function names(type, q) {
            const list = [];
            do {
                const d = { name: t[i++], type: type, q: q, size: null, init: null };
                if (may("[")) {
                    d.size = expression(); take("]");
                }
                if (may("=")) {
                    d.init = assignment();
                }
                list.push(d);
            } while (may(","));
            take(";");
            return { k: "declare", list: list };
        }
        function block() {
            const list = []; take("{"); while (!may("}")) {
                list.push(statement());
            } return { k: "block", list: list };
        }
        function statement() {
            if (is("{")) {
                return block();
            }
            if (may(";")) {
                return { k: "block", list: [] };
            }
            if (may("if")) {
                take("("); const test = expression(); take(")");
                const yes = statement(), no = may("else") ? statement() : null;
                return { k: "if", test: test, yes: yes, no: no };
            }
            if (may("for")) {
                take("("); const start = statement(), until = expression(); take(";"); const step = expression(); take(")");
                return { k: "for", start: start, until: until, step: step, body: statement() };
            }
            if (may("return")) {
                const value = is(";") ? null : expression(); take(";"); return { k: "return", value: value };
            }
            if (is("discard") || is("continue") || is("break")) {
                const word = t[i++]; take(";"); return { k: word };
            }
            if (QUALIFIER.test(t[i]) || TYPE.test(t[i]) && t[i + 1] !== "(") {
                const q = qualifiers(); return names(t[i++], q);
            }
            const e = expression(); take(";");
            return { k: "do", e: e };
        }

        while (i < t.length) {
            if (may(";")) {
                continue;
            }
            if (may("precision")) {
                i += 2; take(";"); continue;
            }
            const q = qualifiers(), type = t[i++];
            if (!TYPE.test(type)) {
                throw new Error("GLSL: no type: " + type);
            }
            if (t[i + 1] !== "(") {
                Array.prototype.push.apply(globals, names(type, q).list); continue;
            }
            const f = { type: type, name: t[i], params: /** @type {any[]} */ ([]), body: null };
            i += 2;
            if (!may(")")) {
                do {
                    const pq = qualifiers(), pt = t[i++];
                    if (pt !== "void") {
                        f.params.push({ q: pq, type: pt, name: t[i++] });
                    }
                } while (may(","));
                take(")");
            }
            if (may(";")) {
                continue;
            }
            f.body = block();
            (functions[f.name] || (functions[f.name] = [])).push(f);
        }
        return { globals: globals, functions: functions, words: new Set(t) };
    }

    function returns(s) {
        if (!s) {
            return false;
        }
        if (s.k === "return") {
            return true;
        }
        if (s.k === "block") {
            return s.list.some(returns);
        }
        if (s.k === "if") {
            return returns(s.yes) || returns(s.no);
        }
        if (s.k === "for") {
            return returns(s.body);
        }
        return false;
    }

    /* ---------- Tree to nodes ---------- */
    const OPS = { "+": "add", "-": "sub", "*": "mul", "/": "div", "<": "lessThan", ">": "greaterThan", "<=": "lessThanEqual", ">=": "greaterThanEqual", "==": "equal", "!=": "notEqual", "&&": "and", "||": "or", "^^": "xor", "&": "bitAnd", "|": "bitOr" };
    const SAME = ["sin", "cos", "tan", "asin", "acos", "exp", "exp2", "log", "log2", "sqrt", "abs", "sign", "floor", "ceil", "fract", "min", "max", "clamp", "mix", "step", "length", "distance", "dot", "cross", "normalize", "reflect", "refract", "pow", "atan", "dFdx", "dFdy", "fwidth", "transpose", "inverse", "radians"];
    const WIDTH = { mat2: 2, mat3: 3, mat4: 4 };

    /** Nodes for uniforms { value } that several materials share. */
    const linked = new WeakMap();
    function link(THREE, holder, type, size) {
        const T = THREE.TSL;
        let node = linked.get(holder);
        const v = holder.value;
        if (node) {
            if (node.holder && v) {
                node.value = v;   // a shader built anew asks what kind of texture it is now
            }
            return node;
        }
        function live(first, read) {
            return T.uniform(first).setGroup(T.renderGroup).onRenderUpdate(read);
        }
        if (size) {
            if (/vec/.test(type) && ArrayBuffer.isView(v)) {
                const wide = Number(type.slice(-1)), Vector = THREE["Vector" + wide];
                node = [];
                for (let i = 0; i < size; i++) {
                    (function (at) {
                        const part = new Vector();
                        node.push(live(part, function () {
                            part.fromArray(holder.value, at);
                        }));
                    })(i * wide);
                }
            } else {
                node = T.uniformArray(v, type).setGroup(T.renderGroup);
            }   // or things that do not move, like the ground, keep the first values
        } else if (/^vec/.test(type) && ArrayBuffer.isView(v)) {
            const whole = new THREE["Vector" + type.slice(-1)]();
            node = live(whole, function () {
                whole.fromArray(holder.value);
            });
        } else if (/^sampler/.test(type)) {
            node = T.texture(v || new THREE.DataTexture(new Uint8Array(4), 1, 1));
            node.holder = holder;
        } else if (type === "int" || type === "bool") {
            node = T.uniform(Number(v), "int").setGroup(T.renderGroup).onRenderUpdate(function () {
                return Number(holder.value);
            });
        } else {
            node = live(v, function () {
                return holder.value;
            });
        }
        linked.set(holder, node);
        return node;
    }

    /** The entry of a short list of nodes at a number only the graphics card knows. */
    function pick(T, list, at) {
        return list.slice(0, -1).reduceRight(function (rest, node, i) {
            return T.select(at.equal(T.int(i)), node, rest);
        }, list[list.length - 1]);
    }

    /**
     * One stage of a shader while Three.js puts its nodes together.
     * names: nodes, or objects with nodes as fields, for the names Three.js
     * provides; hold: { name: type } of those that are computed; uniforms: { name: { value } }; geometry: for its attributes.
     */
    class Program {
        constructor(THREE, tree, options) {
            this.THREE = THREE; this.T = THREE.TSL; this.tree = tree; this.uniforms = options.uniforms || {};
            this.geometry = options.geometry; this.names = options.names || {}; this.hooks = options.hooks || {};
            this.topDown = !!options.topDown; this.hold = options.hold || {};
            this.tag = options.tag || "";   // a second program in the same shader needs names of its own
            this.scope = Object.create(null);
            this.begun = false;
            this.count = 0;   // from the start every time: equal text shares one pipeline
        }
        /** Runs main(). hooks: functions for calls that only mark a place, such as cut(). */
        main() {
            this.begin();
            this.list(this.tree.functions.main[0].body.list, Object.create(this.scope), { type: "void" }, 0);
        }
        begin() {
            if (this.begun) {
                return;
            }
            this.begun = true;
            /* Three.js keeps a computed node where it is first used. Inside an if
               the value would be missing for everything after it. */
            Object.keys(this.hold).forEach((name) => {
                if (!this.tree.words.has(name)) {
                    return;
                }
                this.scope[name] = this.variable(name, this.hold[name]);
                this.scope[name].assign(this.names[name]);
            });
            this.tree.globals.forEach((d) => {
                this.global(d);
            });
        }
        global(d) {
            const size = d.size && d.size.value;
            if (d.q.uniform) {
                const holder = this.uniforms[d.name];
                if (holder) {
                    this.scope[d.name] = link(this.THREE, holder, d.type, size);
                } else if (!(d.name in this.names)) {
                    throw new Error("GLSL: no uniform " + d.name);
                }
            } else if (d.q.attribute) {
                this.scope[d.name] = this.attribute(d.name, d.type);
            } else if (d.q.varying) {
                this.scope[d.name] = this.varying(d.name, d.type, d.q.flat);
            } else {
                this.declare(d, this.scope);
            }
        }
        attribute(name, type) {
            if (this.names[name] && this.names[name].isNode) {
                return this.names[name];
            }
            if (this.geometry.hasAttribute(name)) {
                return this.T.attribute(name, type);
            }
            return type === "vec4" ? this.T.vec4(0, 0, 0, 1) : this.T[type](0);   // as in WebGL
        }
        varying(name, type, flat) {
            const node = this.T.varyingProperty(type, name);
            if (flat) {
                const write = node.generate;
                node.generate = function (builder) {
                    builder.getVaryingFromNode(node, name, type, "flat", "either"); return write.apply(node, arguments);
                };
            }
            return node;
        }
        /** GLSL does not allow two underscores next to each other. */
        unique(name) {
            return name.replace(/_+$/, "") + "_" + this.tag + (++this.count);
        }
        variable(name, type) {
            return this.T.property(type, this.unique(name));
        }
        keep(type, value) {
            const v = this.variable("t", type); v.assign(value); return v;
        }
        declare(d, scope) {
            if (d.size) {
                throw new Error("GLSL: no local arrays: " + d.name);
            }
            const value = d.init ? this.evaluate(d.init, scope) : null, node = this.variable(d.name, d.type);
            if (value) {
                node.assign(value);
            }
            scope[d.name] = node;
        }

        /** Statements from number i on; call: the function they belong to. */
        list(list, scope, call, i) {
            const self = this;
            for (; i < list.length; i++) {
                const s = list[i];
                if (s.k === "return") {
                    if (s.value) {
                        call.result.assign(this.evaluate(s.value, scope));
                    } return;
                }
                if (s.k === "block" && returns(s)) {
                    this.list(s.list.concat(list.slice(i + 1)), Object.create(scope), call, 0); return;
                }
                if (s.k === "if" && returns(s)) {
                    /* What follows belongs to the ways that have not returned. */
                    const rest = list.slice(i + 1), no = s.no ? [s.no] : [];
                    const branch = this.T.If(this.evaluate(s.test, scope), function () {
                        self.list([s.yes].concat(self.ends(s.yes) ? [] : rest), Object.create(scope), call, 0);
                    });
                    if (no.length || rest.length) {
                        branch.Else(function () {
                            self.list(no.concat(s.no && self.ends(s.no) ? [] : rest), Object.create(scope), call, 0);
                        });
                    }
                    return;
                }
                this.run(s, scope, call);
            }
        }
        ends(s) {
            return s.k === "return" || (s.k === "block" && s.list.some(this.ends, this)) || (s.k === "if" && !!s.no && this.ends(s.yes) && this.ends(s.no));
        }
        run(s, scope, call) {
            const T = this.T, self = this;
            if (s.k === "declare") {
                s.list.forEach((d) => {
                    this.declare(d, scope);
                });
            } else if (s.k === "do") {
                this.evaluate(s.e, scope);
            } else if (s.k === "block") {
                this.list(s.list, Object.create(scope), call, 0);
            } else if (s.k === "if") {
                const branch = T.If(this.evaluate(s.test, scope), function () {
                    self.run(s.yes, Object.create(scope), call);
                });
                if (s.no) {
                    branch.Else(function () {
                        self.run(s.no, Object.create(scope), call);
                    });
                }
            } else if (s.k === "for") {
                this.loop(s, scope, call);
            } else if (s.k === "discard") {
                T.Discard();
            } else if (s.k === "continue") {
                T.Continue();
            } else if (s.k === "break") {
                T.Break();
            } else {
                throw new Error("GLSL: no " + s.k + " here");
            }
        }
        loop(s, scope, call) {
            const d = s.start.k === "declare" && s.start.list[0], u = s.until, self = this;
            if (returns(s.body)) {
                throw new Error("GLSL: return inside a loop");
            }
            if (!d || u.k !== "binary" || u.a.name !== d.name || s.step.k !== "assign" || s.step.op !== "+=" || !s.step.value.value) {
                throw new Error("GLSL: only for (int i = a; i < b; i += c)");
            }
            const name = this.unique(d.name);
            this.T.Loop({ start: this.evaluate(d.init, scope), end: this.evaluate(u.b, scope), type: d.type, condition: u.op, update: s.step.value.value, name: name }, function (at) {
                const inside = Object.create(scope);
                inside[d.name] = at[name];
                self.run(s.body, inside, call);
            });
        }

        look(name, scope) {
            if (name in scope) {
                return scope[name];
            }
            if (name in this.names) {
                const v = this.names[name]; return typeof v === "function" && !v.isNode ? v() : v;
            }
            throw new Error("GLSL: unknown name " + name);
        }
        evaluate(e, scope) {
            const T = this.T;
            let a, b;
            if (e.k === "number") {
                return e.int ? T.int(e.value) : T.float(e.value);
            }
            if (e.k === "bool") {
                return T.bool(e.value);
            }
            if (e.k === "name") {
                return this.look(e.name, scope);
            }
            if (e.k === "field") {
                return this.evaluate(e.of, scope)[e.name];
            }
            if (e.k === "index") {
                a = this.evaluate(e.of, scope);
                if (Array.isArray(a) && e.at.k === "number") {
                    return a[e.at.value];
                }
                if (Array.isArray(a)) {
                    return pick(T, a, this.evaluate(e.at, scope));
                }
                return a.element(e.at.k === "number" ? T.int(e.at.value) : this.evaluate(e.at, scope));
            }
            if (e.k === "unary") {
                return e.op === "!" ? this.evaluate(e.a, scope).not() : this.evaluate(e.a, scope).negate();
            }
            if (e.k === "binary") {
                a = this.evaluate(e.a, scope); b = this.evaluate(e.b, scope);
                return e.op === "%" ? a.mod(b) : T[OPS[e.op]](a, b);
            }
            if (e.k === "choice") {
                return T.select(this.evaluate(e.test, scope), this.evaluate(e.yes, scope), this.evaluate(e.no, scope));
            }
            if (e.k === "assign") {
                b = this.evaluate(e.value, scope);
                a = this.evaluate(e.to, scope);
                if (e.op !== "=") {
                    b = T[OPS[e.op[0]]](this.evaluate(e.to, scope), b);
                }
                a.assign(b);
                return a;
            }
            return this.call(e, scope);
        }
        call(e, scope) {
            const T = this.T, name = e.name, self = this;
            if (this.hooks[name]) {
                return this.hooks[name]();
            }
            if (this.tree.functions[name]) {
                return this.inline(e, scope);
            }
            if (/^texture|^texel/.test(name)) {
                return this.sample(e, scope);
            }
            const args = e.args.map(function (a) {
                return self.evaluate(a, scope);
            });
            if (name in WIDTH && args.length > 1) {
                const n = WIDTH[name];
                let columns = args;
                /* Column by column, as GLSL has it. */
                if (args.length === n * n) {
                    columns = []; for (let i = 0; i < n; i++) {
                        columns.push(T["vec" + n].apply(T, args.slice(i * n, i * n + n)));
                    }
                }
                return T[name].apply(T, columns);
            }
            if (TYPE.test(name)) {
                return T[name].apply(T, args);
            }
            if (name === "mod") {
                return args[0].sub(args[1].mul(T.floor(args[0].div(args[1]))));
            }
            if (name === "smoothstep") {
                /* GLSL lets the first edge be the larger one, WGSL does not. */
                const t = e.args.slice(0, 2).map(function (a) {
                    return a.k === "number" ? a.value : a.k === "unary" && a.a.k === "number" ? -a.a.value : NaN;
                });
                if (t[0] < t[1]) {
                    return T.smoothstep(args[0], args[1], args[2]);
                }
                const x = args[2].sub(args[0]).div(args[1].sub(args[0])).clamp(0, 1);
                return x.mul(x).mul(T.float(3).sub(x.mul(2)));
            }
            if (name === "saturate") {
                return args[0].clamp(0, 1);
            }
            if (name === "inversesqrt") {
                return T.inverseSqrt(args[0]);
            }
            if (SAME.indexOf(name) < 0) {
                throw new Error("GLSL: unknown function " + name);
            }
            return T[name].apply(T, args);
        }
        sample(e, scope) {
            const T = this.T, map = this.evaluate(e.args[0], scope);
            let at = e.args[1] && this.evaluate(e.args[1], scope);
            const third = e.args[2] && this.evaluate(e.args[2], scope);
            /* WebGPU stores pictures it has drawn from the top down. */
            const drawn = map.value.isRenderTargetTexture || map.value.isDepthTexture, turned = drawn && this.topDown;
            if (e.name === "textureSize") {
                return T.textureSize(this.follow(T.textureLoad(map.value), map), third || at);
            }
            if (e.name === "texelFetch") {
                return this.follow(T.textureLoad(map.value, turned ? T.ivec2(at.x, T.textureSize(this.follow(T.textureLoad(map.value), map), T.int(0)).y.sub(1).sub(at.y)) : at, third), map);
            }
            if (map.value.compareFunction) {
                return T.texture(map.value, T.vec2(at.x, turned ? at.y.oneMinus() : at.y)).compare(at.z);
            }   // shadow map
            if (turned) {
                at = T.vec2(at.x, at.y.oneMinus());
            }
            if (e.name === "textureLod") {
                return this.follow(T.texture(map.value, at, third), map);
            }
            return this.follow(third ? T.texture(map.value, at).bias(third) : T.texture(map.value, at), map);
        }
        /**
         * A uniform may get another texture later. Three.js forgets onUpdate() of a
         * texture when it builds the shader, and asks only once per texture and
         * picture; so the node keeps its wish to be asked every time.
         */
        follow(/** @type {any} */ node, map) {
            const holder = map.holder, update = node.update;
            if (!holder) {
                return node;
            }
            Object.defineProperty(node, "updateType", { get: function () {
                return "object";
            }, set: function () {} });
            node.update = /** @this {any} */ function () {
                if (holder.value && this.value !== holder.value) {
                    this.value = holder.value;
                }
                if (this._matrixUniform || this._flipYUniform) {
                    update.call(this);
                }
            };
            return node;
        }
        inline(e, scope) {
            const self = this, f = this.tree.functions[e.name].find(function (g) {
                    return g.params.length === e.args.length;
                }), inside = Object.create(this.scope), back = [];
            if (!f) {
                throw new Error("GLSL: " + e.name + " called wrongly");
            }
            f.params.forEach(function (p, i) {
                if (/^sampler/.test(p.type)) {
                    inside[p.name] = self.evaluate(e.args[i], scope); return;
                }
                const v = self.variable(p.name, p.type);
                if (!p.q.out) {
                    v.assign(self.evaluate(e.args[i], scope));
                }
                if (p.q.out || p.q.inout) {
                    back.push([e.args[i], v]);
                }
                inside[p.name] = v;
            });
            const result = f.type === "void" ? null : this.variable(e.name, f.type);
            this.list(f.body.list, inside, { type: f.type, result: result }, 0);
            back.forEach(function (b) {
                self.evaluate(b[0], scope).assign(b[1]);
            });
            return result;
        }
    }

    InselAdventure.GlslNodes = { preprocess: preprocess, parse: parse, link: link, pick: pick, Program: Program };
    if (typeof module !== "undefined") {
        module.exports = InselAdventure.GlslNodes;
    }
})(typeof window !== "undefined" ? window : globalThis);
