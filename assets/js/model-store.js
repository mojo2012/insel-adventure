/**
 * Insel Adventure - models from files.
 *
 * What was drawn in an editor instead of by code: glTF files (.glb) in assets/models,
 * packed into models.js there, because a page opened straight from disk may not
 * fetch files. Names in the file say what a part is for (assets/models/README.md):
 *
 *   collider   box that stands in the way; never drawn. Its property radius is the
 *              round collider in the open.
 *   foot       reaches down to the ground on a slope.
 *   others     whatever the game asks for by name, like lid or fire.
 *
 * A material with the property surface gets that photographed texture of the game, or a
 * look of its own (see look). Parts that share a mesh are drawn in one go.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  function bytesOf(text) {
    var raw = global.atob(text), bytes = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    return bytes.buffer;
  }

  /** The box of the part named collider, in the frame of the model: { hx, hz, height, radius } or null. */
  function takeCollider(THREE, root) {
    var part = root.getObjectByName("collider");
    if (!part) return null;
    root.updateMatrixWorld(true);
    var box = new THREE.Box3().setFromObject(part), size = box.getSize(new THREE.Vector3()), radius = part.userData.radius;
    part.removeFromParent();
    return { hx: size.x / 2, hz: size.z / 2, height: box.max.y, radius: radius || Math.max(size.x, size.z) / 2 };
  }

  /** The same shape with its lowest points further down; one of its own for every place. */
  function reaching(geometry, down) {
    var made = geometry.clone(), at = made.attributes.position, low = Infinity, i;
    for (i = 0; i < at.count; i++) low = Math.min(low, at.getY(i));
    for (i = 0; i < at.count; i++) if (at.getY(i) < low + 0.001) at.setY(i, low - down);
    made.computeBoundingBox();
    made.computeBoundingSphere();
    return made;
  }

  /** Meshes side by side with the same shape and material become one instanced mesh. */
  function gather(THREE, parent) {
    var sets = [];
    parent.children.forEach(function (o) {
      gather(THREE, o);
      if (!o.isMesh || o.children.length) return;
      var set = sets.find(function (list) { return list[0].geometry === o.geometry && list[0].material === o.material; });
      if (set) set.push(o); else sets.push([o]);
    });
    sets.forEach(function (list) {
      if (list.length < 2) return;
      var all = new THREE.InstancedMesh(list[0].geometry, list[0].material, list.length);
      all.name = list[0].name;
      list.forEach(function (o, i) { o.updateMatrix(); all.setMatrixAt(i, o.matrix); });
      parent.remove.apply(parent, list);
      parent.add(all);
    });
  }

  class ModelStore {
    constructor(THREE) {
      this.THREE = THREE;
      this.models = {};
      this.looks = {};
    }
    /** What a surface that is no photograph looks like: dress(mesh, properties of the material) gives it that. */
    look(surface, dress) { this.looks[surface] = dress; }
    add(name, root) {
      gather(this.THREE, root);
      root.traverse(function (o) {
        if (!o.isMesh) return;
        o.castShadow = o.receiveShadow = !o.material.emissive || !o.material.emissive.getHex();
        /* Texture coordinates from the editor stay; without any the game lays its own. */
        o.geometry.userData.ownUv = !!o.geometry.attributes.uv;
      });
      this.models[name] = { root: root, collider: takeCollider(this.THREE, root), dressed: false };
    }
    /** One more of a model: { group, collider, part(name) }. down: metres the foot reaches deeper. */
    make(name, down) {
      var model = this.models[name], looks = this.looks;
      if (!model.dressed) {
        model.dressed = true;
        model.root.traverse(function (o) {
          var given = o.isMesh && o.material.userData, dress = given && looks[given.surface];
          if (dress) dress(o, given);
        });
      }
      var group = model.root.clone(true), foot = down > 0 && group.getObjectByName("foot");
      if (foot) foot.traverse(function (o) { if (o.isMesh) o.geometry = reaching(o.geometry, down); });
      return { group: group, collider: model.collider, part: function (part) { return group.getObjectByName(part); } };
    }
  }

  /** Resolves to the packed files { name: base64 } as Three.js scenes { name: scene }. */
  function parse(data) {
    var loader = new InselAdventure.GLTFLoader(), scenes = {};
    return Promise.all(Object.keys(data).map(function (name) {
      return loader.parseAsync(bytesOf(data[name]), "").then(function (gltf) { scenes[name] = gltf.scene; });
    })).then(function () { return scenes; });
  }
  /** Resolves to the store with every model of assets/models. */
  function load(THREE) {
    var data = InselAdventure.ModelData || {};
    InselAdventure.ModelData = null;
    return parse(data).then(function (scenes) {
      var store = new ModelStore(THREE);
      Object.keys(scenes).forEach(function (name) { store.add(name, scenes[name]); });
      return store;
    });
  }
  /** Resolves to the furnished places of assets/scenes, see place-scenes.js. */
  function loadScenes() {
    var data = InselAdventure.SceneData || {};
    InselAdventure.SceneData = null;
    return parse(data);
  }

  InselAdventure.ModelStore = { load: load, loadScenes: loadScenes };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.ModelStore;
})(typeof window !== "undefined" ? window : globalThis);
