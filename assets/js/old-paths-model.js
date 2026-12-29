/**
 * Insel Adventure - what the old stone paths look like.
 *
 * Cuts every path of OldPaths into pieces and builds the stones of a piece
 * when the player first comes near, with the ground they are bedded in: a strip
 * of the same material as the terrain. Standing waymarks are solid.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const Kit = InselAdventure.PlaceParts.Kit;
    const PIECE = 40, ACROSS = [-1, -0.7, -0.35], GREENS = [0xd6ecba, 0xbfe0ae, 0xe8f4d2];

    /* What a kind of stone is of, and how light. */
    const LOOKS = {
        flag: { mat: "stone", tone: 0.92 }, step: { mat: "stone", tone: 0.92 }, post: { mat: "stone", tone: 0.92 },
        kerb: { mat: "rock", tone: 0.95 }, rubble: { mat: "rock", tone: 0.95 }
    };

    /**
     * o: shapes (parts/path-stones: <kind>-<number>, stretched to the size of each stone), paths (OldPaths), materials (of PlaceParts), boxes (SolidBoxes),
     * soil (material of the terrain), skin(x, z) for its colour and cover as six
     * numbers, shrub (geometry), bareAbove (height), low.
     */
    function create(THREE, o) {
        const group = new THREE.Group(), pieces = [], far = o.low ? 110 : 240;
        group.name = "oldPaths";
        /** @type {Record<string, any[]>} */
        const shapes = {}, place = new THREE.Matrix4(), turn = new THREE.Euler(0, 0, 0, "YZX"), way = new THREE.Quaternion();
        Object.keys(o.shapes).forEach(function (name) {
            const shape = o.shapes[name], kind = name.split("-")[0] || name;
            shape.computeBoundingBox();
            (shapes[kind] = shapes[kind] || []).push({ shape: shape, half: shape.boundingBox.getSize(new THREE.Vector3()).multiplyScalar(0.5) });
        });
        o.paths.paths.forEach(function (path) {
            for (let i = 0; i * PIECE < path.length; i++) {
                const inside = function (e) {
                        return Math.floor(e.s / PIECE) === i;
                    }, middle = path.line[Math.min(path.line.length - 1, Math.round((i + 0.5) * PIECE / path.length * path.line.length))];
                pieces.push({ x: middle.x, z: middle.z, y: o.paths.groundAt(middle.x, middle.z), rows: path.rows, from: i * PIECE, to: (i + 1) * PIECE, stones: path.stones.filter(inside), shrubs: path.shrubs.filter(inside), root: null, seed: 9100 + pieces.length * 7 });
            }
            path.stones.forEach(function (s) {
                if (s.kind === "post" && !s.down) {
                    o.boxes.add({ x: s.x, z: s.z, hx: s.hx, hz: s.hz, rot: s.rot, y0: s.y - s.hy, y1: s.y + s.hy });
                }
            });
        });

        function build(piece) {
            const kit = new Kit(THREE, o.materials, piece.seed), root = piece.root = new THREE.Group();
            root.position.set(piece.x, piece.y, piece.z);
            piece.stones.forEach(function (s) {
                const x = s.x - piece.x, y = s.y - piece.y, z = s.z - piece.z, look = LOOKS[s.kind];
                /* Every other one the other way round. */
                const forms = shapes[s.kind] || [], form = forms[Math.floor(kit.r() * forms.length)], back = s.kind !== "post" && kit.r() < 0.5 ? -1 : 1;
                way.setFromEuler(turn.set(s.tiltX, s.rot, s.tiltZ));
                place.compose(new THREE.Vector3(x, y, z), way, new THREE.Vector3(s.hx / form.half.x * back, s.hy / form.half.y, s.hz / form.half.z * back));
                kit.stoneOf(form.shape, place, look.mat, look.tone - s.fallen * 0.12);
                if (!s.carved) {
                    return;
                }
                /* The sign looks at whoever comes from outside. */
                const sin = Math.sin(s.rot), cos = Math.cos(s.rot), off = s.hz + 0.015;
                kit.relief(x + sin * off, y + s.hy * 0.42, z + cos * off, s.hx * 1.6, s.hx * 1.6, s.rot, 1);
            });
            piece.shrubs.forEach(function (s) {
                const y = o.paths.groundAt(s.x, s.z); if (y < o.bareAbove) {
                    kit.shrub(s.x - piece.x, y - piece.y + s.size * 0.25, s.z - piece.z, s.size, GREENS[Math.floor(kit.r() * 3)]);
                }
            });
            kit.finish(root, o.shrub);
            root.add(ground(piece));
            group.add(root);
        }
        /**
         * The ground around the stones, in world coordinates because the terrain
         * material reads its textures from them.
         */
        function ground(piece) {
            const pos = [], nor = [], col = [], cover = [], idx = [], paths = o.paths;
            let wide = 0;
            /** One line of points across the way; ease pulls it down to the old ground. */
            function line(row, u, buried) {
                const stops = [], half = row.half + 0.25, left = paths.reach(row, -1), right = paths.reach(row, 1);
                let i;
                ACROSS.forEach(function (t) {
                    stops.push(-half + (left - half) * t);
                });
                for (i = 0; i <= 10; i++) {
                    stops.push(half * (i / 5 - 1));
                }
                ACROSS.slice().reverse().forEach(function (t) {
                    stops.push(half - (right - half) * t);
                });
                wide = stops.length;
                stops.forEach(function (v) {
                    const x = row.x + row.tz * v + row.tx * u, z = row.z - row.tx * v + row.tz * u, e = 0.12, skin = o.skin(x, z);
                    const gv = (paths.surface(row, u, v + e) - paths.surface(row, u, v - e)) / (2 * e), gu = (paths.surface(row, u + e, v) - paths.surface(row, u - e, v)) / (2 * e);
                    const nx = -gv * row.tz - gu * row.tx, nz = gv * row.tx - gu * row.tz, l = Math.hypot(nx, 1, nz);
                    pos.push(x, buried ? paths.land.height(x, z) - 0.08 : paths.surface(row, u, v), z);
                    nor.push(nx / l, 1 / l, nz / l); col.push(skin[0], skin[1], skin[2]); cover.push(skin[3], skin[4], skin[5]);
                });
            }
            function join() {
                const b = pos.length / 3 - wide, a = b - wide;
                for (let i = 0; i + 1 < wide; i++) {
                    idx.push(a + i, b + i, a + i + 1, b + i, b + i + 1, a + i + 1);
                }
            }
            piece.rows.forEach(function (row, n) {
                if (row.lost || row.s < piece.from || row.s >= piece.to) {
                    return;
                }
                const before = piece.rows[n - 1], after = piece.rows[n + 1], h = row.depth / 2;
                if (!before || before.lost) {
                    line(row, -h - 0.8, true); line(row, -h); join();
                } else {
                    line(before, before.depth / 2); line(row, -h); join();
                }
                line(row, 0); join(); line(row, h); join();
                if (!after || after.lost) {
                    line(row, h + 0.8, true); join();
                }
            });
            const g = new THREE.BufferGeometry();
            g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
            g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setAttribute("aGround", new THREE.Float32BufferAttribute(cover, 3));
            g.setIndex(idx);
            const mesh = new THREE.Mesh(g, o.soil);
            mesh.receiveShadow = true;
            mesh.position.set(-piece.x, -piece.y, -piece.z);
            return mesh;
        }

        let checked = { x: 1e9, z: 1e9 };
        return {
            group: group,
            update: function (x, z) {
                if (Math.hypot(x - checked.x, z - checked.z) < 3) {
                    return;
                }
                checked = { x: x, z: z };
                let built = 0, waiting = false;
                pieces.forEach(function (piece) {
                    const near = Math.hypot(piece.x - x, piece.z - z) < far;
                    /* Not all of them in one frame. */
                    if (near && !piece.root) {
                        if (built++ < 1) {
                            build(piece);
                        } else {
                            waiting = true;
                        }
                    }
                    if (piece.root) {
                        piece.root.visible = near;
                    }
                });
                if (waiting) {
                    checked.x = 1e9;
                }
            }
        };
    }

    InselAdventure.OldPathsModel = { create: create };
})(typeof window !== "undefined" ? window : globalThis);
