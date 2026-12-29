/**
 * Insel Adventure - glTF files made small for the way to the player.
 *
 * tools/models/pack.js packs the .glb files of assets/models and assets/scenes,
 * ModelStore unpacks them. The files themselves keep every digit. Packed:
 *
 *   json   the document of the file, numbers cut to six digits. An accessor
 *          with like holds the same numbers as that other accessor.
 *   data   base64 of the numbers of all accessors, one after the other:
 *          directions and numbers of bones in 8 bits, corners of triangles in 16, all else
 *          in 16 (paint and weights of bones in 8) between min and max of the accessor, the
 *          rest pose of bones as it is. Corners and texture coordinates
 *          as the step from the one before, and every accessor begins on a full
 *          group of base64: both let the server squeeze equal pieces better.
 *
 * A file with more than shapes and bones (pictures, animations, ...) is packed whole, as
 * a base64 string. No DOM, no Three.js.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    const FLOAT = 5126, SHORT = 5123, WIDTH = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 }, ITEMS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

    function bytesOf(text) {
        const raw = global.atob(text), bytes = new Uint8Array(raw.length);
        for (let i = 0; i < raw.length; i++) {
            bytes[i] = raw.charCodeAt(i);
        }
        return bytes;
    }
    function textOf(bytes) {
        let raw = "";
        for (let i = 0; i < bytes.length; i += 8192) {
            raw += String.fromCharCode.apply(null, bytes.slice(i, i + 8192));
        }
        return global.btoa(raw);
    }

    /**
     * An object that stands for a model (property model, place-scenes.js) shows it in the
     * editor only: its mesh is left out, and what no other object needs.
     */
    function withoutPreviews(json) {
        const kept = { meshes: [], materials: [], accessors: [] }, now = { meshes: {}, materials: {}, accessors: {} };
        if (!(json.nodes || []).some(function (node) {
            return node.extras && node.extras.model && node.mesh != null;
        })) {
            return;
        }
        function keep(list, i) {
            if (i == null) {
                return i;
            }
            if (now[list][i] == null) {
                now[list][i] = kept[list].push(json[list][i]) - 1;
            }
            return now[list][i];
        }
        json.nodes.forEach(function (node) {
            if (node.extras && node.extras.model) {
                delete node.mesh;
            }
            if (node.mesh == null) {
                return;
            }
            const first = now.meshes[node.mesh] == null, mesh = json.meshes[node.mesh];
            node.mesh = keep("meshes", node.mesh);
            if (first) {
                mesh.primitives.forEach(function (p) {
                    p.material = keep("materials", p.material);
                    p.indices = keep("accessors", p.indices);
                    [p.attributes].concat(p.targets || []).forEach(function (/** @type {any} */ list) {
                        Object.keys(list).forEach(function (name) {
                            list[name] = keep("accessors", list[name]);
                        });
                    });
                });
            }
        });
        Object.keys(kept).forEach(function (list) {
            if (kept[list].length) {
                json[list] = kept[list];
            } else {
                delete json[list];
            }
        });
    }
    /** What each accessor is for: "INDEX" or the name of the attribute. */
    function uses(json) {
        const use = [];
        (json.meshes || []).forEach(function (mesh) {
            mesh.primitives.forEach(function (p) {
                Object.keys(p.attributes).forEach(function (name) {
                    use[p.attributes[name]] = name;
                });
                (p.targets || []).forEach(function (target) {
                    Object.keys(target).forEach(function (name) {
                        use[target[name]] = "MORPH_" + name;
                    });
                });
                if (p.indices != null) {
                    use[p.indices] = "INDEX";
                }
            });
        });
        (json.skins || []).forEach(function (skin) {
            if (skin.inverseBindMatrices != null) {
                use[skin.inverseBindMatrices] = "REST";
            }
        });
        return use;
    }
    /** How the numbers of an accessor are kept: bytes each, and whether as steps. */
    function way(use) {
        const bytes = use === "REST" ? 4 : /^(NORMAL|JOINTS_0|WEIGHTS_0|COLOR_0|_COLOR_.*)$/.test(use) ? 1 : 2;
        return { bytes: bytes, top: bytes === 1 ? 255 : 65535, steps: use === "INDEX" || use === "TEXCOORD_0", whole: use === "INDEX" || use === "JOINTS_0" };
    }

    function plain(json, use) {
        return !json.images && !json.animations && !json.extensionsRequired && (json.buffers || []).length === 1 &&
      json.meshes.every(function (mesh) {
          return mesh.primitives.every(function (p) {
              return !p.extensions;
          });
      }) &&
      json.accessors.every(function (a, i) {
          return use[i] && a.bufferView != null && !a.sparse && ITEMS[a.type] && way(use[i]).whole === (a.componentType !== FLOAT);
      });
    }
    function short(_key, value) {
        return typeof value !== "number" || Number.isInteger(value) ? value : Math.abs(value) < 1e-9 ? 0 : Number(value.toPrecision(6));
    }

    /** bytes: a .glb file (Uint8Array). */
    function pack(bytes) {
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), length = view.getUint32(12, true), body = 28 + length;
        const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + length))), data = [], known = {};
        if (!json.images && !json.skins && !json.animations) {
            withoutPreviews(json);
        }
        const use = uses(json);
        if (!plain(json, use)) {
            return textOf(bytes);
        }
        /* Corners above 16 bits do not fit. */
        if (json.accessors.some(function (a, i) {
            return use[i] !== "INDEX" && a.count > 65535;
        })) {
            return textOf(bytes);
        }
        json.accessors = json.accessors.map(function (a, i) {
            const from = json.bufferViews[a.bufferView], items = ITEMS[a.type], width = WIDTH[a.componentType], stride = from.byteStride || items * width;
            const start = body + (from.byteOffset || 0) + (a.byteOffset || 0), kept = way(use[i]);
            let numbers = [];
            const own = [];
            let n;
            for (n = 0; n < a.count * items; n++) {
                const at = start + Math.floor(n / items) * stride + n % items * width;
                numbers.push(width === 1 ? view.getUint8(at) : a.componentType === SHORT ? view.getUint16(at, true) : a.componentType === FLOAT ? view.getFloat32(at, true) : view.getUint32(at, true));
            }
            const made = { componentType: kept.whole ? SHORT : FLOAT, count: a.count, type: a.type };
            if (use[i] === "REST") {
                numbers = Array.from(new Uint8Array(new Float32Array(numbers).buffer));
            } else if (use[i] === "NORMAL") {
                numbers = numbers.map(function (v) {
                    return Math.round(v * 127) & 255;
                });
            } else if (!kept.whole) {
                made.min = []; made.max = [];
                for (let c = 0; c < items; c++) {
                    let low = Infinity, high = -Infinity;
                    for (n = c; n < numbers.length; n += items) {
                        low = Math.min(low, numbers[n]); high = Math.max(high, numbers[n]);
                    }
                    made.min.push(low = short("", low)); made.max.push(high = short("", high));
                    for (n = c; n < numbers.length; n += items) {
                        numbers[n] = Math.max(0, Math.min(kept.top, Math.round((numbers[n] - low) / (high - low || 1) * kept.top)));
                    }
                }
            }
            if (kept.steps) {
                for (n = numbers.length - 1; n >= items; n--) {
                    numbers[n] = numbers[n] - numbers[n - items] & 65535;
                }
            }
            numbers.forEach(function (v) {
                own.push(v & 255); if (kept.bytes === 2) {
                    own.push(v >> 8);
                }
            });
            const key = kept.steps + ":" + kept.bytes + ":" + own.join();
            if (known[key] != null) {
                made.like = known[key]; return made;
            }
            known[key] = i;
            while (own.length % 3) {
                own.push(0);
            }
            own.forEach(function (b) {
                data.push(b);
            });
            return made;
        });
        delete json.bufferViews;
        delete json.buffers;
        return { json: JSON.parse(JSON.stringify(json, short)), data: textOf(data) };
    }

    /** What pack() made, as a .glb file (ArrayBuffer) again. */
    function unpack(packed) {
        if (typeof packed === "string") {
            return bytesOf(packed).buffer;
        }
        const data = bytesOf(packed.data), json = Object.assign({}, packed.json), use = uses(json), starts = [];
        let next = 0, size = 0;
        /* Floats before shorts, so that everything lies where its width allows. */
        const places = [], order = json.accessors.map(function (_a, i) {
            return i;
        }).sort(function (a, b) {
            return json.accessors[b].componentType - json.accessors[a].componentType || a - b;
        });
        order.forEach(function (i) {
            const a = json.accessors[i]; places[i] = size; size += a.count * ITEMS[a.type] * WIDTH[a.componentType];
        });
        size = Math.ceil(size / 4) * 4;
        const body = new ArrayBuffer(size);
        json.accessors = json.accessors.map(function (a, i) {
            const items = ITEMS[a.type], count = a.count * items, kept = way(use[i]), last = [0, 0, 0, 0];
            if (a.like == null) {
                starts[i] = next; next += Math.ceil(count * kept.bytes / 3) * 3;
            } else {
                starts[i] = starts[a.like];
            }
            const out = new (a.componentType === FLOAT ? Float32Array : Uint16Array)(body, places[i], count);
            if (use[i] === "REST") {
                new Uint8Array(body, places[i], count * 4).set(data.subarray(starts[i], starts[i] + count * 4));
            } else {
                for (let n = 0, at = starts[i]; n < count; n++, at += kept.bytes) {
                    const c = n % items;
                    let v = kept.bytes === 2 ? data[at] | data[at + 1] << 8 : data[at];
                    if (kept.steps) {
                        v = last[c] = last[c] + v & 65535;
                    }
                    out[n] = kept.whole ? v : use[i] === "NORMAL" ? (v > 127 ? v - 256 : v) / 127 : a.min[c] + v / kept.top * (a.max[c] - a.min[c]);
                }
            }
            const made = Object.assign({ bufferView: 0, byteOffset: places[i] }, a);
            delete made.like;
            /* As the numbers themselves are: three.js takes the box of a shape from here. */
            if (a.min) {
                made.min = a.min.map(Math.fround); made.max = a.max.map(Math.fround);
            }
            return made;
        });
        json.bufferViews = [{ buffer: 0, byteLength: size }];
        json.buffers = [{ byteLength: size }];
        const text = new TextEncoder().encode(JSON.stringify(json)), length = Math.ceil(text.length / 4) * 4, file = new ArrayBuffer(28 + length + size), head = new DataView(file), all = new Uint8Array(file);
        all.fill(32, 20, 20 + length);
        all.set(text, 20);
        all.set(new Uint8Array(body), 28 + length);
        [[0, 0x46546C67], [4, 2], [8, file.byteLength], [12, length], [16, 0x4E4F534A], [20 + length, size], [24 + length, 0x004E4942]].forEach(function (h) {
            head.setUint32(h[0], h[1], true);
        });
        return file;
    }

    InselAdventure.ModelPacking = { pack: pack, unpack: unpack };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.ModelPacking;
    }
})(typeof window !== "undefined" ? window : globalThis);
