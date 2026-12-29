/**
 * What the type check (tsconfig.json) has to know about the page: names that
 * other scripts put there. Not loaded by the game.
 */

/** Everything the scripts share; each one adds its part. tests/wiring.test.js checks the names. */
interface GameParts { [name: string]: any }

declare var InselAdventure: GameParts;
declare var InselAdventureGame: any;
declare var InselBuilds: any;
/** Three.js, assets/three.min.js or assets/three.webgpu.min.js. */
declare var THREE: any;
declare var Peer: any;

/** Node.js, where the tests load the scripts. */
declare var module: any;
declare function require(file: string): any;

interface Window {
  InselAdventure: GameParts;
  InselAdventureGame: any;
  InselBuilds: any;
  THREE: any;
  Peer: any;
  webkitAudioContext: any;
}
interface Navigator { gpu: any }
interface Performance { memory: any }

/* What kind of element an id or a selector finds is up to index.html. */
interface Document { getElementById(id: string): any }
interface ParentNode {
  querySelector(selector: string): any;
  querySelectorAll(selector: string): NodeListOf<any>;
}
interface Element { closest(selector: string): any }

/** How big a tree is for the camera (tree-fading.js); crownStart: share of the height, 0 to 1. */
interface TreeMeasures {
    x: number; z: number; baseY: number; height: number;
    crownR: number; trunkR: number; crownStart: number;
}
