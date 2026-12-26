/* The Three.js the page has already loaded, for the add-ons bundled here. After a new
   version of Three.js, in a folder with these files and npm install three esbuild:

   npx esbuild loader-entry.js --bundle --minify --alias:three=./three.js \
     --alias:three/addons=./node_modules/three/examples/jsm --outfile=gltf-loader.min.js

   The same with exporter-entry.js makes gltf-exporter.min.js. */
module.exports = globalThis.THREE;
