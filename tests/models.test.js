"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
/** @type {any} */ (globalThis).self = globalThis;
require("../assets/three.min.js");
require("../assets/gltf-loader.min.js");
const THREE = globalThis.THREE, { load } = require("../assets/js/model-store.js");
/** @type {any} */ // @ts-ignore
const FarShapes = require("../assets/js/far-shapes.js");
const { SURFACES } = require("../assets/js/photo-scans.js");
const { packed, read, names, MODELS } = require("../tools/models/pack.js");

["data/world", "data/meadow", "data/finds", "data/animals", "catalogs", "fruit-trees", "relics", "building-grid", "cooking-model"].forEach((name) => require("../assets/js/" + name + ".js"));
const { Catalogs, FishTrapRules, BuildingGrid, Entities, Abilities } = globalThis.InselAdventure;

/* Parts the game asks for by name, see abilities/. */
const PARTS = { bed: ["foot"], cabinet: ["foot", "doorLeft", "doorRight"], chest: ["foot", "lid"], well: ["foot"],
    campfire: ["embers"], mat: [], hut: ["foot", "ramp", "roof"], house: ["foot", "ramp", "roof"],
    fishTrap: ["stake", "rope", "buoy", "catch1", "catch" + FishTrapRules.MAX_CATCH] };
/* What the game knows the size of by itself. */
const NO_COLLIDER = Object.keys(Catalogs.workshops).concat("campfire", "mat", "hut", "house", "fishTrap");
for (const kind of Object.keys(Catalogs.workshops)) {
    const hearth = Entities.settings(kind, Abilities.Hearth);
    PARTS[kind] = ["foot", "light", ...hearth.glow.map((/** @type {{ part: string }} */ row) => row.part), ...(hearth.smoke ? ["smoke"] : [])];
}
/* Surfaces that are no photographs, see models.look in game-app.js. */
const LOOKS = ["stone", "water"];

async function store() {
    globalThis.InselAdventure.ModelData = read(MODELS);
    return load(THREE);
}

test("the page gets the models as they are in the files (node tools/models/pack.js)", () => {
    assert.equal(fs.readFileSync(path.join(MODELS.dir, MODELS.file), "utf8"), packed(MODELS));
});

test("every building has its parts, a collider and only surfaces the game knows", async () => {
    const models = await store();
    assert.deepEqual(names(MODELS).filter((name) => !name.includes("/")), Object.keys(PARTS).sort());
    for (const [name, parts] of Object.entries(PARTS)) {
        const made = models.make(name, 0);
        for (const part of parts) {
            assert.ok(made.part(part), name + " has no " + part);
        }
        if (!NO_COLLIDER.includes(name)) {
            assert.ok(made.collider && made.collider.hx > 0.2 && made.collider.hz > 0.2 && made.collider.height > 0.2, name + " has no collider");
        }
        assert.equal(made.part("collider"), undefined, "the collider is not drawn");
        let meshes = 0;
        made.group.traverse((o) => {
            if (!o.isMesh) {
                return;
            }
            meshes++;
            const surface = o.material.userData.surface;
            if (surface) {
                assert.ok(SURFACES[surface] || LOOKS.includes(surface), name + ": " + surface);
            }
        });
        assert.ok(meshes > 0 && meshes < 24, name + " is drawn in " + meshes + " pieces");
        const box = new THREE.Box3().setFromObject(made.group);
        assert.ok(box.min.y < 0.1 && box.max.y > (name === "mat" ? 0.2 : 0.4), name + " does not stand on the ground");
    }
});

test("there is a file for every tool, fruit and find, and none too many", () => {
    const { FruitTrees, Relics } = globalThis.InselAdventure, all = names(MODELS), of = (folder) => all.filter((name) => name.startsWith(folder + "/"));
    /* What is drawn in the hand, thrown or cast. */
    const tools = Object.keys(Catalogs.tools).filter((tool) => tool !== "hand").concat("arrow", "float", "torch", "lamp");
    assert.deepEqual(of("tools"), [...new Set(tools)].map((tool) => "tools/" + tool).sort());
    assert.deepEqual(of("food"), ["coconut", "berry", ...FruitTrees.NAMES].map((kind) => "food/" + kind).sort());
    assert.deepEqual(of("finds"), [...new Set(Relics.all().map((relic) => relic.model).filter(Boolean))].sort());
});

test("there is a file for all that lies over the fire", () => {
    const { CookingModel } = globalThis.InselAdventure;
    assert.deepEqual(names(MODELS).filter((name) => name.startsWith("cooking/")), Object.keys(CookingModel.TONES).concat("spit", "skewer", "rack", "pan").map((name) => "cooking/" + name).sort());
});

test("props stand on the ground, for scenes to refer to", async () => {
    const models = await store(), props = names(MODELS).filter((name) => name.startsWith("props/"));
    assert.deepEqual(props, ["barrel", "barrel-broken", "beast-bird", "beast-jaguar", "beast-snake", "crate", "crate-open", "flag", "hull", "lantern", "lighthouse", "lorry", "pickaxe", "pot", "pot-broken", "pot-light", "stone-feet", "stone-guardian", "stone-head", "stone-pointer", "stone-snake", "stone-torso"].map((name) => "props/" + name));
    for (const name of props) {
        const low = new THREE.Box3().setFromObject(models.file(name)).min.y;
        /* Statues are put on plinths, into the ground or side by side with others. */
        if (!name.startsWith("props/stone-")) {
            assert.ok(Math.abs(low) < 0.3, name + " " + low);
        }
    }
    assert.ok(models.make("props/lighthouse", 0).part("lamp").material.emissive.getHex() > 0);
});

test("the pieces of a base fit into their cell in every material", async () => {
    const models = await store(), half = BuildingGrid.CELL / 2, sizes = {
        foundation: [half, 0], floor: [half, 0], wall: [half, 3], window: [half, 3], doorway: [half, 3], halfwall: [half, 1.1], stairs: [half, 3], door: [BuildingGrid.DOOR_W, BuildingGrid.DOOR_H],
        /* What the game cuts to size or repeats. */
        roof: [half + 0.24, BuildingGrid.RISE + 0.2], corner: [half + 0.12, BuildingGrid.RISE + 0.35], ridge: [half + 0.16, 0.1], gable: [half, BuildingGrid.RISE + 0.1], skirt: [half, 0],
        post: [0.1, 3], halfpost: [0.13, 1.1], steps: [BuildingGrid.STEPS_W / 2, 0]
    };
    const files = Object.keys(sizes).flatMap((type) => ["branches", "planks", "stone"].map((tier) => "building/" + type + "-" + tier));
    assert.deepEqual(names(MODELS).filter((name) => name.startsWith("building/")), files.sort());
    for (const name of files) {
        const [wide, high] = sizes[name.split("/")[1].split("-")[0]], box = new THREE.Box3();
        models.file(name).traverse((/** @type {any} */ o) => {
            if (o.isMesh && o.parent.userData.part !== "side") {
                box.expandByObject(o);
            }
        });
        assert.ok(box.max.x <= wide + 0.03 && box.max.x > wide - 0.3, name + " " + box.max.x);
        assert.ok(box.max.y <= high + 0.15 && box.max.y > high - 0.35, name + " " + box.max.y);
        models.file(name).traverse((o) => {
            if (o.isMesh) {
                assert.ok(["wood", "thatch", "stone", "clay"].includes(o.material.userData.surface), name);
            }
        });
    }
});

test("a tool is one mesh and keeps lines, lights and named points", async () => {
    const models = await store(), count = (name) => {
        let n = 0; models.piece(name).group.traverse((o) => {
            if (o.isMesh) {
                n++;
            }
        }); return n;
    };
    assert.equal(count("tools/axe"), 1);
    assert.equal(count("tools/shovel"), 2, "the blade is seen from both sides");
    const rod = models.piece("tools/rod"), axe = models.piece("tools/axe").group.children[0].geometry, box = new THREE.Box3().setFromObject(models.piece("tools/axe").group);
    assert.ok(rod.part("idleLine").isLine && rod.part("tip").position.y > 2);
    assert.ok(models.piece("tools/torch").part("flame") && models.piece("tools/lamp").part("light").isMesh);
    assert.ok(box.min.y < -0.15 && box.max.y > 0.5, "the grip is at the origin");
    assert.equal(axe.attributes.aSurface.count, axe.attributes.position.count);
    assert.notEqual(rod.group, models.piece("tools/rod").group);
});

test("fruit is white where the tree gives it a colour", async () => {
    const models = await store();
    const colors = (kind) => {
        const c = models.shape("food/" + kind).attributes.color; return Array.from({ length: c.count }, (_, i) => [c.getX(i), c.getY(i), c.getZ(i)]);
    };
    for (const kind of ["pear", "plum", "orange"]) {
        assert.ok(colors(kind).some((c) => c.every((v) => Math.abs(v - 1) < 0.02)), kind);
    }
    assert.ok(colors("apple").filter((c) => Math.abs(c[0] - 0.95) < 0.12).length > 40, "streaks only");
    assert.ok(colors("cherry").every((c) => c[1] < 0.5), "is red by itself");
});

test("there is a file for every plant that is sown or picked, with leaves on the sheet of photographs", async () => {
    const models = await store();
    const wanted = new Set(["reed", "seedling", "lily-pad", "water-lily", "wheat"]);
    for (const plant of globalThis.InselAdventure.GameData.meadow) {
        wanted.add(plant.kind);
    }
    const { Wilds, WildAbilities: { Patch } } = /** @type {any} */ (globalThis).InselAdventure;
    for (const { kind } of Wilds.able(Patch)) {
        for (const model of Wilds.get(kind).models) {
            wanted.add(model.replace("plants/", ""));
        }
    }
    assert.ok(wanted.size > 30);
    assert.deepEqual(names(MODELS).filter((name) => name.startsWith("plants/")), [...wanted].map((name) => "plants/" + name).sort());
    for (const name of wanted) {
        const plant = models.shape("plants/" + name), uv = plant.attributes.uv.array;
        assert.ok(plant.attributes.position.array.every(Number.isFinite), name);
        if (plant.userData.surface !== "leaves") {
            continue;
        }
        assert.ok(uv.every((v) => v >= 0 && v <= 1), name + " lies beside the sheet");
        assert.ok(Math.max(...uv) > 0, name + " is not on the sheet");
    }
});

test("every island on the horizon has land, woods and foam at the shore", async () => {
    const models = await store(), places = globalThis.InselAdventure.GameData.world.horizon;
    assert.deepEqual(names(MODELS).filter((/** @type {string} */ name) => name.startsWith("horizon/")), places.map((/** @type {any} */ place) => place.model).sort());
    for (const place of places) {
        const root = models.file(place.model), box = new THREE.Box3().setFromObject(root);
        for (const part of ["land", "woods", "foam"]) {
            assert.ok(root.getObjectByName(part), place.model + ": " + part);
        }
        assert.equal(root.getObjectByName("foam").material.userData.surface, "surf");
        assert.ok(box.min.y < -5 && box.max.y > 15, place.model + " reaches from the seabed to its peak");
        assert.ok(Math.hypot(place.x, place.z) - Math.max(box.max.x, box.max.z, -box.min.x, -box.min.z) > 2600, place.model + " is far out");
    }
});

test("rocks in the sea stand in the water, with a simpler one for far away", async () => {
    const models = await store(), box = (g) => {
        g.computeBoundingBox(); return g.boundingBox;
    };
    for (const name of ["sea-stack-1", "sea-stack-2", "sea-stack-3", "sea-stack-4", "sea-arch"]) {
        const near = models.shape("nature/" + name), far = FarShapes.of(THREE, near), a = box(near), b = box(far);
        assert.ok(a.min.y < -0.2 && a.max.y > 0.9 && a.max.y < 1.4, name);
        assert.ok(far.index.count < near.index.count * 0.4, name);
        assert.ok(a.min.distanceTo(b.min) < 0.3 && a.max.distanceTo(b.max) < 0.3, name + ": both have the same size");
    }
    for (const name of ["sea-boulder-1", "sea-boulder-2", "sea-boulder-3", "sea-boulder-4", "sea-rock"]) {
        const b = box(models.shape("nature/" + name));
        assert.ok(b.min.y < -0.5 && b.max.y > 0.5, name + " has its origin in the middle");
    }
});

test("small animals have the parts that move", async () => {
    const models = await store();
    const legs = ["left", "right"].flatMap((side) => [1, 2, 3, 4].map((i) => "leg-" + side + "-" + i));
    for (const part of ["body", "claw-left", "claw-right", ...legs]) {
        assert.ok(models.file("animals/crab").getObjectByName(part), "crab: " + part);
    }
    for (const part of ["body", "wing-left", "wing-right"]) {
        assert.ok(models.file("animals/butterfly").getObjectByName(part), "butterfly: " + part);
    }
    const frog = models.shape("animals/frog"), leap = frog.morphAttributes.position[0];
    assert.equal(leap.count, frog.attributes.position.count);
    assert.ok(Math.max(...leap.array) > 0.1, "the frog stretches out when it leaps");
});

test("animals are one skin over the bones the game moves", async () => {
    const models = await store(), all = names(MODELS).filter((name) => name.startsWith("animals/"));
    const legs = ["front-left", "front-right", "hind-left", "hind-right"].flatMap((leg) => ["upper", "lower", "foot"].map((part) => leg + "-" + part));
    const four = ["rump", "chest", "neck", "head", "tail", "tail-tip", ...legs];
    const wings = ["wing-left", "wing-left-tip", "wing-right", "wing-right-tip"];
    const bones = { shark: ["head", "neck", "middle", "tail", "tail-fin"], manta: ["middle", ...wings], macaw: ["body-bone", ...wings],
        turtle: ["shell", "flipper-left", "flipper-right", "paddle-left", "paddle-right", "head"],
        /* A long neck and tail bend at many joints, not at one. */
        diplodocus: [...four, "jaw", "neck-2", "neck-3", "neck-4", "neck-5", "tail-2", "tail-3", "tail-4", "tail-5", "tail-6", "tail-7", "tail-8"] };
    for (const kind of ["deer", "boar", "monkey", "iguana", "horse"]) {
        bones[kind] = four;
    }
    for (const [name, wanted] of Object.entries(bones)) {
        assert.ok(all.includes("animals/" + name), name);
        const skins = [];
        models.file("animals/" + name).traverse((o) => {
            if (o.isSkinnedMesh) {
                skins.push(o);
            }
        });
        assert.equal(skins.length, 1, name);
        assert.deepEqual(skins[0].skeleton.bones.map((bone) => bone.name), wanted, name + ": the order counts");
        if (name.startsWith("horse")) {
            for (const { name: coat } of /** @type {any} */ (globalThis).InselAdventure.Animals.settings("horse", /** @type {any} */ (globalThis).InselAdventure.AnimalAbilities.Coats).coats) {
                assert.ok(coat === "bay" || skins[0].geometry.attributes["_color_" + coat], name + " in " + coat);
            }
        }
    }
    for (const name of ["deer", "boar"]) {
        assert.ok(models.file("animals/" + name).getObjectByName("antlers"), name);
    }
});

test("the figure has its joints, and a place in the hand and on the body for every tool", async () => {
    const models = await store(), tools = Object.keys(Catalogs.tools).filter((tool) => tool !== "hand");
    const joints = ["hips", "spine", "torso", "head", "armL", "elbowL", "handL", "armR", "elbowR", "handR", "legL", "kneeL", "footL", "legR", "kneeR", "footR"];
    for (const name of ["figure/figure"]) {
        const file = models.file(name), meshes = [], box = new THREE.Box3().setFromObject(file);
        file.traverse((o) => {
            if (o.isSkinnedMesh) {
                meshes.push(o);
            }
        });
        assert.deepEqual(meshes.map((mesh) => mesh.name).sort(), ["cloth", "hair", "leftFist", "leftOpen", "outfit", "rightFist", "rightOpen", "skin"]);
        for (const mesh of meshes) {
            assert.deepEqual(mesh.skeleton.bones.map((bone) => bone.name), joints);
        }
        assert.ok(Math.abs(box.min.y) < 0.03 && box.max.y > 1.7 && box.max.y < 1.95, name + " is " + box.max.y + " m tall");
        for (const tool of tools) {
            for (const place of ["hold-", "stow-"]) {
                assert.ok(file.getObjectByName(place + tool), name + ": " + place + tool);
            }
        }
    }
});

test("the own eyes sit in the head of the figure, and what they leave out is all of the head and nothing else", async () => {
    const file = (await store()).file("figure/figure"), /** @type {any[]} */ left = [], head = file.getObjectByName("head"), eyes = file.getObjectByName("eyes");
    file.updateMatrixWorld(true);
    file.traverse((/** @type {any} */ o) => {
        if (o.userData.ownHead) {
            left.push(o);
        }
    });
    assert.deepEqual(left.map((/** @type {any} */ o) => o.name).sort(), ["hair", "skin"]);
    assert.equal(eyes.parent, head);
    const at = eyes.getWorldPosition(new THREE.Vector3()), box = new THREE.Box3().setFromObject(file.getObjectByName("skin"));
    assert.ok(box.containsPoint(at), "eyes at " + at.toArray());
    file.traverse((/** @type {any} */ o) => {
        if (o.isSkinnedMesh && !o.userData.ownHead) {
            assert.ok(new THREE.Box3().setFromObject(o).max.y < at.y, o.name + " is below the eyes");
        }
    });
});

test("only the foot of a model on a slope reaches down, and each has its own", async () => {
    const models = await store(), flat = models.make("chest", 0), slope = models.make("chest", 0.5);
    const low = (o) => new THREE.Box3().setFromObject(o).min.y, high = (o) => new THREE.Box3().setFromObject(o).max.y;
    assert.ok(Math.abs(low(flat.part("foot")) - low(slope.part("foot")) - 0.5) < 1e-6);
    assert.equal(high(flat.part("foot")), high(slope.part("foot")));
    assert.equal(low(flat.part("lid")), low(slope.part("lid")));
    assert.equal(low(models.make("chest", 0).part("foot")), low(flat.part("foot")));
});

test("equal stones are drawn in one go, each where the file has it", async () => {
    const models = await store(), sets = [];
    models.look("stone", (mesh, given) => {
        mesh.material = new THREE.MeshBasicMaterial({ name: "stone " + given.moss });
    });
    const well = models.make("well", 0).group;
    well.traverse((o) => {
        if (o.isInstancedMesh) {
            sets.push(o);
        }
    });
    assert.equal(sets.reduce((sum, set) => sum + set.count, 0), 22, "two rings of eleven stones");
    assert.ok(sets.every((set) => set.material.name === "stone 0.75"), "the look of the game");
    const at = new THREE.Matrix4();
    for (const set of sets) {
        for (let i = 0; i < set.count; i++) {
            set.getMatrixAt(i, at);
            assert.ok(Math.abs(Math.hypot(at.elements[12], at.elements[14]) - 1.3) < 1e-4);
        }
    }
});

test("the pieces of ladder, rope and bridge fit together, and the songbird has wings", async () => {
    const models = await store(), box = (g) => {
            g.computeBoundingBox(); return g.boundingBox;
        }, near = (a, b, text) => assert.ok(Math.abs(a - b) < 0.01, text + ": " + a);
    assert.deepEqual(names(MODELS).filter((name) => name.startsWith("parts/")), ["bridge-log", "cracks", "cuts", "embers", "ivy", "ladder", "litter", "path-stones", "rope", "soil"].map((name) => "parts/" + name));
    const { pole, rung } = models.shapes("parts/ladder"), { wrap, line, knotted } = models.shapes("parts/rope"), { skin, ends } = models.shapes("parts/bridge-log");
    for (const [name, shape] of Object.entries({ pole, line })) {
        near(box(shape).min.y, 0, name); near(box(shape).max.y, 1, name);
    }
    near(box(rung).max.x, 0.32, "a rung reaches over the poles");
    near(box(knotted).max.y, 0.75, "the next knotted piece begins where this one ends");
    assert.ok(box(wrap).max.x > 1 && box(wrap).max.y < 0.05);
    for (const shape of [skin, ends]) {
        near(box(shape).min.y, -0.5, "log"); near(box(shape).max.y, 0.5, "log");
    }
    for (const part of ["body", "wing-left", "wing-right"]) {
        assert.ok(models.file("animals/songbird").getObjectByName(part), "songbird: " + part);
    }
});

test("what is dug, cut, burnt and laid has its shapes", async () => {
    const models = await store(), wanted = {
        embers: ["bed", "coals"], cuts: ["cut", "torn", "bare", "notch"], litter: ["leaves", "chips", "twigs", "twigs-birch"], cracks: ["crack-1"],
        soil: ["clod-1", "root"], "path-stones": ["flag-1", "step-1", "kerb-1", "rubble-1", "post-1"]
    };
    for (const [file, parts] of Object.entries(wanted)) {
        for (const part of parts) {
            assert.ok(models.shapes("parts/" + file)[part], file + " has no " + part);
        }
    }
    const { cut, torn } = models.shapes("parts/cuts"), wide = (/** @type {any} */ g) => {
        const at = g.attributes.position; return Math.max(...Array.from({ length: at.count }, (_, i) => Math.hypot(at.getX(i), at.getZ(i))));
    };
    assert.ok(Math.abs(wide(cut) - 1) < 0.001, "a cut reaches to the bark");
    assert.ok(wide(torn) <= 1.05 && wide(torn) > 0.95);
});

test("trunks, limbs and reeds are much simpler far away, and as high", async () => {
    const models = await store(), high = (/** @type {any} */ g) => {
        g.computeBoundingBox(); return g.boundingBox.max.y;
    };
    /** @type {[string, number][]} */
    const most = [["nature/tree-trunk", 30], ["nature/pine-trunk", 30], ["nature/palm-trunk", 60], ["nature/tree-limb", 8], ["plants/reed", 54]];
    for (const [name, count] of most) {
        const near = models.shape(name), far = FarShapes.of(THREE, near), uv = far.attributes.uv;
        assert.ok(far.index.count / 3 <= count && far.index.count / 3 > count / 2, name + ": " + far.index.count / 3 + " triangles");
        assert.ok(Math.abs(high(near) - high(far)) < 0.11, name);
        if (!/trunk/.test(name)) {
            continue;
        }
        /* Bark runs once around: no triangle takes it back from the end to the beginning. */
        for (let i = 0; i < far.index.count; i += 3) {
            const u = [0, 1, 2].map((k) => uv.getX(far.index.getX(i + k)));
            assert.ok(Math.max(...u) - Math.min(...u) < 0.35, name + " has torn bark");
        }
    }
});

test("whole trees have all their parts, and far fewer triangles further away", async () => {
    const file = (await store()).file("nature/birch"), count = (/** @type {string[]} */ ...names) => names.reduce((sum, name) => {
        const part = file.getObjectByName(name);
        assert.ok(part, name);
        assert.ok(part.geometry.attributes.uv && part.geometry.attributes.normal, name);
        return sum + part.geometry.index.count / 3;
    }, 0);
    for (const n of [1, 2]) {
        const near = count(`trunk-${n}`, `foot-${n}`, `limbs-${n}`, `leaves-${n}`), less = count(`trunk-${n}-less`, `limbs-${n}-less`, `leaves-${n}-less`);
        assert.ok(near < 6500 && less < near * 0.45, `${near} and ${less}`);
        const box = new THREE.Box3();
        for (const part of ["trunk", "limbs", "leaves"]) {
            box.expandByObject(file.getObjectByName(`${part}-${n}`));
        }
        assert.ok(Math.abs(box.max.y - 1) < 0.01, "one unit high");
        /* A bough lies on the ground along z, bushy, but no higher than a knee. */
        const lies = new THREE.Box3().expandByObject(file.getObjectByName(`bough-${n}`)), twigs = new THREE.Box3().expandByObject(file.getObjectByName(`twigs-${n}`));
        assert.ok(count(`bough-${n}`, `twigs-${n}`) < 300);
        assert.ok(lies.min.y > -0.01 && lies.min.z > -0.1 && Math.abs(lies.max.z - 1) < 0.1, "along z, one unit long");
        assert.ok(twigs.min.y >= 0 && twigs.max.y > 0.15 && twigs.max.y < 0.6, "twigs up to " + twigs.max.y);
    }
});

test("a ladder and a rope reach from the ground to where they are tied", async () => {
    const { TreeGear } = /** @type {any} */ (require("../assets/js/catalogs.js"), globalThis.InselAdventure), gear = TreeGear.models(THREE, await store());
    const at = { a: 0.6, x: 1, y: 2, z: 3, tx: 0.5, ty: 7, tz: 2.7 };
    for (const kind of ["ladder", "rope"]) {
        const made = gear.draw(new TreeGear.GearBook().set("r1", kind, at, 1)), box = new THREE.Box3().setFromObject(made);
        assert.ok(made.children.length <= 3, kind + " takes few draw calls");
        assert.ok(Math.abs(box.min.y - at.y) < 0.2 && box.max.y > at.ty && box.max.y < at.ty + 0.5, kind + " " + box.min.y + " " + box.max.y);
        gear.dispose(made);
    }
});
