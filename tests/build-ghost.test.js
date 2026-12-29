"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const loaded = require("../assets/three.min.js");
require("../assets/js/build-ghost.js");
const { BuildGhost } = globalThis.InselAdventure, THREE = loaded.Group ? loaded : globalThis.THREE;

function model() {
    const group = new THREE.Group(), box = new THREE.BoxGeometry(1, 1, 1);
    const wood = new THREE.MeshStandardMaterial({ color: 0x75543a }), stone = new THREE.MeshStandardMaterial({ color: 0x8d8578 });
    const smoke = new THREE.Mesh(box.clone(), wood);
    smoke.visible = false;
    const door = new THREE.Group();
    door.add(new THREE.Mesh(box.clone(), wood));
    group.add(new THREE.Mesh(box.clone(), wood), new THREE.Mesh(box.clone(), stone), door, smoke, new THREE.PointLight());
    return { group, wood, stone };
}

test("shows every visible part transparent, without lights and smoke", () => {
    const { group, wood } = model(), ghost = new BuildGhost(THREE, group);
    let lights = 0, seen = 0;
    group.traverse((o) => {
        if (o.isLight) {
            lights++;
        } if (o.isMesh && o.material !== ghost.depth) {
            seen++; assert.ok(o.material.transparent && !o.castShadow);
        }
    });
    assert.equal(lights, 0);
    assert.equal(seen, 3);
    assert.equal(ghost.looks.length, 2, "parts of one colour share a material");
    assert.equal(wood.transparent, false, "the real material stays as it is");
});

test("turns red where nothing can be built, and back", () => {
    const ghost = new BuildGhost(THREE, model().group), color = ghost.looks[0].color;
    const before = color.getHex();
    ghost.show(0.7, true);
    assert.notEqual(color.getHex(), before);
    assert.equal(ghost.looks[0].opacity, 0.7);
    ghost.show(0.7, false);
    assert.equal(color.getHex(), before);
});

test("leaves the world when disposed", () => {
    const scene = new THREE.Scene(), ghost = new BuildGhost(THREE, model().group);
    scene.add(ghost.group);
    ghost.dispose();
    assert.equal(scene.children.length, 0);
});
