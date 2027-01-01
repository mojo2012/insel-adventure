/**
 * Insel Adventure - the player character.
 *
 * The figure is a file (assets/models/figure): head, hair, hands and clothes with their
 * pictures over one skeleton, about 1.83 m tall, looking along +Z, its left side is +X; the
 * empties hold-<tool> and stow-<tool> say where a tool is held and where it hangs otherwise.
 * "cloth" is what takes the colour of a player in multiplayer. Here it gets bones of its own
 * and the tools (assets/models/tools).
 *
 * InselAdventure.PlayerModel.create(THREE, options) returns the root group
 * and the named joints that player-animation.js moves.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    /* ---------- Assembly ---------- */
    /** options: models (ModelStore), coarse: the simple figure, for others and slow machines. */
    function create(THREE, options) {
        const file = options.models.file("figure/figure");
        const root = new THREE.Group(), body = new THREE.Group(), parts = { body: body };
        /* What the own eyes never see, marked in the file with the property ownHead. */
        /** @type {any[]} */
        const ownHead = parts.ownHead = [];
        let triangles = 0;
        root.add(body);
        const hips = file.getObjectByName("hips").clone(true);
        body.add(hips);
        hips.traverse(function (o) {
            if (o.isBone) {
                parts[o.name] = o;
            }
            if (o.userData.ownHead) {
                ownHead.push(o);
            }
        });
        root.updateMatrixWorld(true);

        let skeleton = null;
        file.traverse(function (o) {
            if (!o.isSkinnedMesh) {
                return;
            }
            skeleton = skeleton || new THREE.Skeleton(o.skeleton.bones.map(function (bone) {
                return parts[bone.name];
            }));
            const simpler = InselAdventure.FarShapes.of(THREE, o.geometry), shape = options.coarse ? simpler : o.geometry;
            const mesh = new THREE.SkinnedMesh(shape, o.name === "cloth" ? o.material.clone() : o.material);
            triangles += shape.index.count / 3;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            mesh.frustumCulled = false;   // always on screen; bounds ignore the pose
            root.add(mesh);
            mesh.bind(skeleton, mesh.matrixWorld);
            parts[o.name + "Mesh"] = mesh;
            if (o.userData.ownHead) {
                ownHead.push(mesh);
            }
        });

        /* Where the figure looks from: an empty object on the head. */
        parts.eyes = hips.getObjectByName("eyes");

        /* Tools: equipped in the right hand, otherwise stowed. */
        parts.handTools = {};
        parts.beltTools = {};
        const /** @type {Record<string, any>} */ strings = {};   // of what shoots
        Object.assign(parts, { strings });
        file.traverse(function (o) {
            if (o.name.indexOf("hold-") !== 0) {
                return;
            }
            const type = o.name.slice(5), held = hips.getObjectByName(o.name), stowed = hips.getObjectByName("stow-" + type);
            const tool = options.models.piece("tools/" + type), toolModel = tool.group;
            held.add(toolModel);
            toolModel.children.forEach(function (c) {
                if (c.isMesh || c.isLine) {
                    stowed.add(c.clone());
                }
            });
            held.visible = stowed.visible = false;
            parts.handTools[type] = held;
            parts.beltTools[type] = stowed;
            const shoots = InselAdventure.Tools.skill(type, InselAdventure.ToolAbilities.Shoots);
            if (shoots) {
                const nocked = tool.part("nocked");
                nocked.add(options.models.piece("tools/" + shoots.missile).group);
                strings[type] = { up: tool.part("stringUp"), down: tool.part("stringDown"), nocked: nocked, rest: nocked.position.z };
            }
            if (InselAdventure.Tools.skill(type, InselAdventure.ToolAbilities.CastsLine)) {
                parts.rodTip = tool.part("tip");
                parts.rodIdleLine = tool.part("idleLine");
            }
        });
        /* In the file the arms are spread, for clean shoulders. */
        parts.armL.rotation.z = 0.10;
        parts.armR.rotation.z = -0.10;
        /* Each hand is there open and as a fist; only one of the two is shown. */
        parts.leftFistMesh.visible = parts.rightFistMesh.visible = false;
        return { root: root, parts: parts, triangles: triangles };
    }

    InselAdventure.PlayerModel = { create: create };
})(typeof window !== "undefined" ? window : globalThis);
