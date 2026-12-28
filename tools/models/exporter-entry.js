import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
globalThis.ModelExport = { GLTFExporter, mergeGeometries, mergeVertices };
